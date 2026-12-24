# 計測、ボトルネックの発見、改善！

いよいよ、アプリケーションを改善していきます！この章では、次の 4 つを順番に改善します。

| やること | スコア |
| --- | ---: |
| 前の章まで（複合 Index を追加） | 20824 |
| [`getTrend`で、最新の 1 件だけ取る](#gettrend-の改善) | 26328 |
| [`postIsuCondition`で、まとめて INSERT する](#postisucondition-の改善) | 29936 |
| [不要なトランザクションを削除する](#remove-transactions) | 30770 |
| [不要なログを削除する](#remove-logs) | 36141 |

スコアは 2024 年に計測したときの例です。実行するたびに変わるので、**改善する前の自分のスコア**と比べましょう。

:::tip 答えが見たくなったら
この章でやっている改善は、すべて[このリポジトリのコミット](https://github.com/pikachu0310/PISCON2024-workshop/commits/main/)で見られます。
:::

## 計測をコマンド 1 つでできるようにする

これから「直す → ベンチマーク → 解析」を何度も繰り返します。毎回コマンドを打つのは大変なので、スクリプトにまとめましょう。  
サーバー上で、以下のコマンドを実行してください。

```shell
cat > ~/before.sh <<'EOF'
#!/bin/bash
# ベンチマークの前に実行する。最新のコードを反映して、ログを空にする
set -e
cd ~/webapp
git pull --ff-only
cd go
go build -o isucondition .
sudo systemctl restart isucondition.go.service
sudo truncate -s 0 /var/log/mysql/mariadb-slow.log /var/log/nginx/access.log
echo "準備OK！ベンチマークを実行しよう"
EOF

cat > ~/after.sh <<'EOF'
#!/bin/bash
# ベンチマークの後に実行する。ログを解析して、~/log に保存する
mkdir -p ~/log
now=$(date +%m-%d-%H-%M -d "+9 hours")
sudo pt-query-digest /var/log/mysql/mariadb-slow.log > ~/log/mysql-slow.log-$now
sudo cat /var/log/nginx/access.log | alp ltsv --sort sum -r -o count,method,uri,sum,avg,p95 -m "^/api/isu/[^/]+/icon$,^/api/isu/[^/]+/graph$,^/api/isu/[^/]+$,^/api/condition/[^/]+$,^/isu/[^/]+/graph$,^/isu/[^/]+/condition$,^/isu/[^/]+$,^/assets/" > ~/log/access.log-$now
grep -A 10 '^# Profile' ~/log/mysql-slow.log-$now
head -n 13 ~/log/access.log-$now
EOF

chmod +x ~/before.sh ~/after.sh
```

これからは、次の順番で計測します。

1. `~/before.sh`を実行する
2. ベンチマークを開始する
3. 負荷がかかっている間に、`go tool pprof http://localhost:6060/debug/pprof/profile?seconds=30`を実行する（終わったら`exit`で抜ける）
4. ベンチマークが終わったら、`~/after.sh`を実行する

pprof の結果は、[前の章](./3-pprof#計測結果の可視化)と同じ方法でブラウザに表示できます。最新のファイルは、次のコマンドで開けます。
```shell
go tool pprof -no_browser -http=localhost:6070 "$(ls -t ~/pprof/*.pb.gz | head -n 1)"
```

では、計測してみましょう！複合 Index を貼ったあとの結果は、次のようになりました。

```
# Profile
# Rank Query ID                            Response time Calls  R/Call V/M
# ==== =================================== ============= ====== ====== ===
#    1 0x931A992E852C61FC6D46141A39DEF4FE  44.3574 33.0%  15928 0.0028  0.01 SELECT isu_condition
#    2 0xFFFCA4D67EA0A788813031B8BBC3B329  39.4337 29.3%   9213 0.0043  0.00 COMMIT
#    3 0xB8B32624C3268C0925657C305C0ED778  14.8722 11.1%  73074 0.0002  0.00 INSERT isu_condition
#    4 0x9C6C682008AE0D08F3E2A0049B030C70  14.1167 10.5%   3253 0.0043  0.01 SELECT isu_condition
#    5 0xDA556F9115773A1A99AA0165670CE848  12.1349  9.0% 139535 0.0001  0.00 ADMIN PREPARE
```
```
+-------+--------+----------------------------+---------+-------+-------+
| COUNT | METHOD | URI                        | SUM     | AVG   | P95   |
+-------+--------+----------------------------+---------+-------+-------+
| 74401 | POST   | /api/condition/[a-f0-9\-]+ | 550.121 | 0.007 | 0.052 |
| 8988  | GET    | /api/isu/[a-f0-9\-]+       | 303.594 | 0.034 | 0.088 |
| 207   | GET    | /api/trend                 | 197.143 | 0.952 | 1.008 |
| 3940  | GET    | /api/condition/[a-f0-9\-]+ | 192.482 | 0.049 | 0.112 |
| 985   | GET    | /api/isu                   | 51.072  | 0.052 | 0.112 |
+-------+--------+----------------------------+---------+-------+-------+
```
:::info アクセスログの出力例について
この章の出力例は、`$`の付いていない正規表現で集計したものです。`/api/isu/（UUID）/icon`と`/graph`も、`/api/isu/[a-f0-9\-]+`の行にまとまっています。
:::
![複合Indexを貼ったあとのFlame Graph](3-img/img_2.png)

## getTrend の改善
Flame Graph を見ると、`getTrend`が大量に処理時間を消費しています。`go/main.go`の`getTrend`を見てみましょう。  
椅子 1 つごとに、次の処理をしています。

```go
conditions := []IsuCondition{}
err = db.Select(&conditions,
	"SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? ORDER BY timestamp DESC",
	isu.JIAIsuUUID,
)
if err != nil {
	c.Logger().Errorf("db error: %v", err)
	return c.NoContent(http.StatusInternalServerError)
}

if len(conditions) > 0 {
	isuLastCondition := conditions[0]
	// (省略)
```

`conditions[0]`、つまり**最新の 1 件しか使っていない**のに、全件を取得していますね！  
しかも、このクエリはスロークエリログの 1 位と一致しています。これこそがボトルネックです！

SQL の最後に`LIMIT 1`を付けて、1 件だけ取得するようにしましょう。

```go
err = db.Select(&conditions,
	"SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? ORDER BY timestamp DESC", // [!code --]
	"SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? ORDER BY timestamp DESC LIMIT 1", // [!code ++]
	isu.JIAIsuUUID,
)
```

commit して push したら、`~/before.sh`を実行して、ベンチマークを回しましょう！
```
18:33:09.894377 score: 26328(26330 - 2) : pass
18:33:09.894388 deduction: 0 / timeout: 22
```
スコアが伸びました！やった！本当に狙ったところが改善されたのか、計測結果も見ましょう。

```
# Profile
# Rank Query ID                            Response time Calls  R/Call V/M
# ==== =================================== ============= ====== ====== ===
#    1 0xFFFCA4D67EA0A788813031B8BBC3B329  37.6853 32.0%  10285 0.0037  0.00 COMMIT
#    2 0x9C6C682008AE0D08F3E2A0049B030C70  20.0148 17.0%   4151 0.0048  0.01 SELECT isu_condition
#    3 0xDA556F9115773A1A99AA0165670CE848  18.4219 15.6% 180079 0.0001  0.00 ADMIN PREPARE
#    4 0xAC9E2250E1642BFE9823A9B9ECA1A419  14.4006 12.2%  28162 0.0005  0.00 SELECT isu_condition
#    5 0xB8B32624C3268C0925657C305C0ED778  13.3736 11.3%  74874 0.0002  0.00 INSERT isu_condition
```
```
+-------+--------+----------------------------+---------+-------+-------+
| COUNT | METHOD | URI                        | SUM     | AVG   | P95   |
+-------+--------+----------------------------+---------+-------+-------+
| 75638 | POST   | /api/condition/[a-f0-9\-]+ | 445.796 | 0.006 | 0.040 |
| 15237 | GET    | /api/isu/[a-f0-9\-]+       | 334.256 | 0.022 | 0.052 |
| 362   | GET    | /api/trend                 | 313.036 | 0.865 | 1.004 |
| 5158  | GET    | /api/condition/[a-f0-9\-]+ | 158.344 | 0.031 | 0.068 |
| 1694  | GET    | /api/isu                   | 65.640  | 0.039 | 0.072 |
+-------+--------+----------------------------+---------+-------+-------+
```
![getTrendを改善したあとのFlame Graph](4-img/img.png)

1 位だった`SELECT`がなくなり、`LIMIT 1`を付けたクエリが 4 位に入りました。1 回の時間（`R/Call`）も、`0.0028`秒から`0.0005`秒になっています。改善されましたね！

:::tip `getTrend`は、まだ速くできる
`getTrend`は、椅子の数だけクエリを実行しています。これが、[遅くなる原因](/text/chapter-1/3-WhySlow)で紹介した N+1 クエリです。1 回のクエリで全部の椅子の最新の状態を取れれば、もっと速くなります。
:::

## postIsuCondition の改善
次に、アクセスログ 1 位の`POST /api/condition/`の処理、`postIsuCondition`を見ていきます。

```go
for _, cond := range req {
	timestamp := time.Unix(cond.Timestamp, 0)

	if !isValidConditionFormat(cond.Condition) {
		return c.String(http.StatusBadRequest, "bad request body")
	}

	_, err = tx.Exec(
		"INSERT INTO `isu_condition`"+
			"	(`jia_isu_uuid`, `timestamp`, `is_sitting`, `condition`, `message`)"+
			"	VALUES (?, ?, ?, ?, ?)",
		jiaIsuUUID, timestamp, cond.IsSitting, cond.Condition, cond.Message)
	if err != nil {
		c.Logger().Errorf("db error: %v", err)
		return c.NoContent(http.StatusInternalServerError)
	}
}
```

パフォーマンスチューニングでまず見たいのは、**ループの中身**です。ここでは、for 文の中で`INSERT`を 1 件ずつ実行していますね。  
件数の分だけデータベースと通信するので、遅くなってしまいます。

そこで、複数の行を 1 回の`INSERT`でまとめて追加しましょう。これを Bulk Insert と言います。for 文を、次のように書き換えます。

```go
values := []interface{}{}
query := "INSERT INTO `isu_condition` (`jia_isu_uuid`, `timestamp`, `is_sitting`, `condition`, `message`) VALUES "

for i, cond := range req {
	timestamp := time.Unix(cond.Timestamp, 0)

	if !isValidConditionFormat(cond.Condition) {
		return c.String(http.StatusBadRequest, "bad request body")
	}

	if i > 0 {
		query += ", "
	}
	query += "(?, ?, ?, ?, ?)"
	values = append(values, jiaIsuUUID, timestamp, cond.IsSitting, cond.Condition, cond.Message)
}

_, err = tx.Exec(query, values...)
if err != nil {
	c.Logger().Errorf("db error: %v", err)
	return c.NoContent(http.StatusInternalServerError)
}
```

高速化が期待できますが、計測するまでわからない！改善したら、計測！
```
19:12:47.735673 score: 29936(29938 - 2) : pass
19:12:47.735696 deduction: 0 / timeout: 24
```
スコア上がった！計測結果を解析！

```
# Profile
# Rank Query ID                            Response time Calls  R/Call V/M
# ==== =================================== ============= ====== ====== ===
#    1 0xFFFCA4D67EA0A788813031B8BBC3B329  38.0499 37.1%  10806 0.0035  0.00 COMMIT
#    2 0x9C6C682008AE0D08F3E2A0049B030C70  17.0417 16.6%   4434 0.0038  0.00 SELECT isu_condition
#    3 0xAC9E2250E1642BFE9823A9B9ECA1A419  16.5273 16.1%  43022 0.0004  0.00 SELECT isu_condition
#    4 0xDA556F9115773A1A99AA0165670CE848  13.4826 13.1% 144896 0.0001  0.00 ADMIN PREPARE
#    5 0xB8B32624C3268C0925657C305C0ED778   3.7965  3.7%   7485 0.0005  0.00 INSERT isu_condition
```
```
+-------+--------+----------------------------+---------+-------+-------+
| COUNT | METHOD | URI                        | SUM     | AVG   | P95   |
+-------+--------+----------------------------+---------+-------+-------+
| 548   | GET    | /api/trend                 | 369.344 | 0.674 | 1.000 |
| 76750 | POST   | /api/condition/[a-f0-9\-]+ | 359.549 | 0.005 | 0.020 |
| 18944 | GET    | /api/isu/[a-f0-9\-]+       | 342.503 | 0.018 | 0.040 |
| 5609  | GET    | /api/condition/[a-f0-9\-]+ | 138.698 | 0.025 | 0.052 |
| 2120  | GET    | /api/isu                   | 78.644  | 0.037 | 0.068 |
+-------+--------+----------------------------+---------+-------+-------+
```
![postIsuConditionを改善したあとのFlame Graph](4-img/img_1.png)

`INSERT`の回数（`Calls`）が、`74874`回から`7485`回に減りました！`POST /api/condition/`も、アクセスログの 2 位に下がっています。

## 不要なトランザクションを削除する {#remove-transactions}
スロークエリログの 1 位は`COMMIT`です。これは、トランザクションの終わりに実行されます。

:::tip トランザクションって何？
データベースへの複数の処理をひとまとめにする仕組みです。途中で失敗したら全部なかったことにしたり、処理の途中でほかの人の変更が混ざらないようにしたりします。
:::

`go/main.go`を`db.Beginx`で検索すると、4 箇所で使われています。それぞれ、本当に必要か見てみましょう。

| 関数 | やっていること | トランザクション |
| --- | --- | --- |
| `getIsuList` | 読み込みだけ | 削除して良さそう |
| `getIsuGraph` | 読み込みだけ | 削除して良さそう |
| `postIsuCondition` | 椅子があるか確認して、1 回だけ`INSERT`する | 削除して良さそう（先ほどの改善で、`INSERT`が 1 回になったため） |
| `postIsu` | 椅子を追加して、外部の API を呼んで、更新する | 途中で失敗したら戻す必要があるので、残す |

:::warning 速そうだからという理由だけで外さない
書き込みが複数あるときや、読み込んだ値をもとに書き込むときは、トランザクションがないとデータがおかしくなることがあります。必ずコードを読んで、外しても大丈夫か確認しましょう。
:::

上の 3 つの関数で、`db.Beginx()`、`tx.Rollback()`、`tx.Commit()`と、そのエラー処理を消して、残った`tx`を`db`に置き換えましょう。`generateIsuGraphResponse`の引数の型も、`*sqlx.Tx`から`*sqlx.DB`に変えます。  
[変更の例](https://github.com/pikachu0310/PISCON2024-workshop/compare/ecb87d4...3051f9a)

```
21:33:06.915302 score: 30770(30772 - 2) : pass
21:33:06.915313 deduction: 0 / timeout: 28
```
スコアはちょっと上がったかな...？

```
# Profile
# Rank Query ID                            Response time Calls  R/Call V/M
# ==== =================================== ============= ====== ====== ===
#    1 0xB8B32624C3268C0925657C305C0ED778  54.8096 37.1%   8842 0.0062  0.00 INSERT isu_condition
#    2 0xAC9E2250E1642BFE9823A9B9ECA1A419  24.8300 16.8%  65251 0.0004  0.00 SELECT isu_condition
#    3 0x9C6C682008AE0D08F3E2A0049B030C70  22.9734 15.6%   5142 0.0045  0.01 SELECT isu_condition
#    4 0xDA556F9115773A1A99AA0165670CE848  20.4267 13.8% 180606 0.0001  0.00 ADMIN PREPARE
#    5 0x5F580A12ADA1633C9634298BE5BD9422   7.3857  5.0%   1778 0.0042  0.01 SELECT isu_condition
```
```
+-------+--------+----------------------------+---------+-------+-------+
| COUNT | METHOD | URI                        | SUM     | AVG   | P95   |
+-------+--------+----------------------------+---------+-------+-------+
| 773   | GET    | /api/trend                 | 606.216 | 0.784 | 1.000 |
| 19828 | GET    | /api/isu/[a-f0-9\-]+       | 349.196 | 0.018 | 0.040 |
| 88301 | POST   | /api/condition/[a-f0-9\-]+ | 285.259 | 0.003 | 0.020 |
| 6405  | GET    | /api/condition/[a-f0-9\-]+ | 165.320 | 0.026 | 0.056 |
| 2399  | GET    | /api/isu                   | 125.901 | 0.052 | 0.108 |
+-------+--------+----------------------------+---------+-------+-------+
```
![トランザクションを削除したあとのFlame Graph](4-img/img_2.png)

`COMMIT`が消えました！その代わりに、`INSERT isu_condition`が 1 位になりましたね。  
これまで`COMMIT`のときに行われていたディスクへの書き込みが、`INSERT`のときに行われるようになったためです。

## 不要なログを削除する {#remove-logs}
`htop`を見ると、`systemd-journald`が CPU を使っています。
![](4-img/img_3.png)
また、Flame Graph の`postIsuCondition`の中には`log.(*Logger).Warnf`があります。どちらも、**ログの出力**に時間がかかっているということです。

`go/main.go`を`Logger`で検索すると、ベンチマーク中に何度も出力されているログが見つかります。次の 3 つを変更しましょう。

```go
e := echo.New()
e.Debug = true // [!code --]
e.Logger.SetLevel(log.DEBUG) // [!code --]
e.Debug = false // [!code ++]
e.Logger.SetLevel(log.ERROR) // [!code ++]

e.Use(middleware.Logger()) // [!code --]
```
```go
if rand.Float64() <= dropProbability {
	c.Logger().Warnf("drop post isu condition request") // [!code --]
	return c.NoContent(http.StatusAccepted)
}
```

`middleware.Logger()`はリクエストのたびにログを出しますが、同じ情報は nginx のアクセスログに残っています。  
`c.Logger().Errorf`は、エラーの原因を調べるときに必要なので、残しておきましょう。

```
21:42:40.354121 score: 36141(36144 - 3) : pass
21:42:40.354132 deduction: 0 / timeout: 31
```
結構スコアが上がりました！初期状態の 4 倍近いスコアです！！！

## 課題: 次のボトルネックを改善しよう
ここからは、答えがありません。自分で計測して、一番遅いところを見つけて、改善してみましょう！  
何から始めれば良いか分からないときは、次のどれかに挑戦してみてください。

- `getTrend`の N+1 クエリをなくす
- 画像や JavaScript（`/assets/`）を、アプリケーションではなく nginx から配信する
- `getIsuConditions`で、必要な件数だけデータベースから取得する

::::details ヒント
- `getTrend`: 椅子ごとの最新の状態だけを入れるテーブルを作って、`postIsuCondition`で更新する方法があります。
- `/assets/`: nginx の設定に`location /assets/`を追加して、`root /home/isucon/webapp/public;`を指定します。
- `getIsuConditions`: 1 ページに表示するのは 20 件です。SQL に`LIMIT`を付けるだけだと、あとから条件で絞り込んでいる分が足りなくなるので気をつけましょう。
::::

## 複数台のサーバーを活用する {#multiple-servers}
1 台のサーバーを使い切ったら、サーバーを増やして役割を分けましょう。最初は、**データベースだけを 2 台目に移す**のがおすすめです。

1. 2 台目のデータベースが、ほかのサーバーからの接続を受け付けるようにする（`50-server.cnf`の`bind-address`と、接続を許可するユーザーの追加）
2. 1 台目の`~/env.sh`の`MYSQL_HOST`を、2 台目の**プライベート IP アドレス**に変える
3. 1 台目のアプリケーションを再起動して、ベンチマークを回す

いきなり全部のサーバーを変えると、どこで壊れたのか分からなくなります。1 つ変えるたびにベンチマークを回しましょう。
