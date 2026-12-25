# 課題: 自分で改善してみよう

ここからは、自分の力で改善していきます！  
課題は、簡単な順に並べました。前のページと同じように、**1 つ直すたびに計測**しましょう。

:::tip 進め方
まずは答えを見ないで、計測結果とコードから理由を考えてみましょう。10 分考えて分からなければ、ヒントや答えを見て大丈夫です。
:::

## 計測結果のどこを見る？ {#where-to-look}

直す前と後で、次の数字を比べてみましょう。スコアがあまり変わらなくても、**狙った数字が減っていれば改善は成功**です！

| 課題 | 見る数字 | 練習用の環境での変化 |
| --- | --- | --- |
| 1 | `getTrend`が使う`SELECT isu`の`Bytes sent`（返したデータの量） | 2.74 GB → 11.8 MB |
| 2 | `/assets/`の`SUM` | ほぼ 0 になる |
| 3 | `/icon`の`COUNT` | 26,101 回 → 5,689 回 |
| 4 | `ADMIN PREPARE`の`Calls` | 330,523 回 → 0 回 |
| 5 | 最新の状態を取る`SELECT`の`Calls` | 336,788 回 → 9,378 回 |
| 6 | 状態を取る`SELECT`の、1 回の`Rows sent` | 平均 370 行 → 20 行 |
| 7 | グラフ用の`SELECT`の、1 回の`Rows sent` | 平均 421 行 → 53 行 |
| 8 | `INSERT`の`R/Call` | 0.0077 秒 → 0.0024 秒 |
| 9 | スコア | 75,445 点 → 118,293 点 |

`Bytes sent`と`Rows sent`は、スロークエリログの結果の`# Query 1:`のような詳しい部分にあります。`~/log`に保存した一番新しい結果を開いて探しましょう。
```shell [サーバー]
less $(ls -t ~/log/mysql-slow.log-* | head -n 1)
```

:::details スコアはどのくらい伸びる？
練習用の環境で、課題 1 から順番に改善したときの例です。サーバーの性能が違うので、前のページの点数とは比べられません。

| ここまでやった | スコア |
| --- | ---: |
| 前のページまで | 28702 |
| 課題 1: 使わない画像を取得しない | 24765 |
| 課題 2: 静的ファイルを nginx から配信する | 24421 |
| 課題 3: アイコンをキャッシュさせる | 32787 |
| 課題 4: データベースとの通信を減らす | 34445 |
| 課題 5: N+1 クエリをなくす | 31425 |
| 課題 6: 必要な件数だけ取得する | 36117 |
| 課題 7: 必要な期間だけ取得する | 35166 |
| 課題 8: 書き込みを速くする | 47489 |
| 課題 9: 捨てている状態を保存する | 56968 |

途中で何度か下がっていますね。スコアは実行するたびに変わるので、1 回の結果だけでは決められません。  
**直したクエリや URL の時間が短くなっているか**を見て、良くなったかどうかを判断しましょう。
:::

## 課題 1: 使わない画像を取得しない

`getTrend`と`getIsuList`は、`SELECT * FROM isu`で椅子の情報を取得しています。でも、この中には**使っていないのに、とても大きいデータ**が入っています。  
何が入っているか調べて、必要なものだけ取得しましょう。

:::details ヒント
`sql/0_Schema.sql`の`isu`テーブルを見て、一番大きそうなカラムを探してみましょう。
:::

::::details 答え
`image`に、椅子の画像がそのまま入っています。`*`をやめて、使うカラムだけを書きます。

`getTrend`では、`id`と`jia_isu_uuid`しか使っていません。
```go
err = db.Select(&isuList,
	"SELECT * FROM `isu` WHERE `character` = ?", // [!code --]
	"SELECT `id`, `jia_isu_uuid` FROM `isu` WHERE `character` = ?", // [!code ++]
	character.Character,
)
```

`getIsuList`では、名前と性格も使います。
```go
"SELECT * FROM `isu` WHERE `jia_user_id` = ? ORDER BY `id` DESC", // [!code --]
"SELECT `id`, `jia_isu_uuid`, `name`, `character` FROM `isu` WHERE `jia_user_id` = ? ORDER BY `id` DESC", // [!code ++]
```
::::

## 課題 2: 静的ファイルを nginx から配信する

`/assets/`の JavaScript や CSS は、いつも同じ中身です。Go のアプリケーションを通さずに、nginx から直接返しましょう。

:::details ヒント
ファイルは、サーバーの`/home/isucon/webapp/public/assets/`にあります。nginx の`location`と`root`を調べてみましょう。
:::

::::details 答え
`sudo nano /etc/nginx/sites-available/isucondition.conf`で、`location /`の上に追加します。
```nginx
server {
    location /assets/ { // [!code ++]
        root /home/isucon/webapp/public; // [!code ++]
    } // [!code ++]

    location / {
        proxy_set_header Host $http_host;
        proxy_pass http://127.0.0.1:3000;
    }
}
```
文法をチェックして、反映させます。
```shell [サーバー]
sudo nginx -t
sudo systemctl reload nginx
```
ブラウザでアプリを開いて、画面が崩れていなければ成功です。
::::

## 課題 3: アイコンをブラウザにキャッシュさせる

椅子のアイコン（`GET /api/isu/:jia_isu_uuid/icon`）は、一度登録すると変わりません。なのに、画面を開くたびに同じ画像を送っています。  
2 回目からは、ブラウザが持っている画像を使ってもらいましょう。

:::details ヒント
レスポンスに`Cache-Control`というヘッダーを付けると、ブラウザがどのくらいの間キャッシュしてよいかを伝えられます。
:::

::::details 答え
`getIsuIcon`の最後で、ヘッダーを付けます。
```go
c.Response().Header().Set("Cache-Control", "private, max-age=3600") // [!code ++]
return c.Blob(http.StatusOK, "", image)
```
アイコンは、持ち主だけが見られるものです。ほかの人と共有されないように、`private`を付けておきます。
::::

## 課題 4: データベースとの通信を減らす

Go とデータベースの間では、クエリのほかにも、次のような通信をしています。

- **接続**: 使い終わった接続を切ってしまい、次に使うときにまたつなぎ直している
- **準備（`ADMIN PREPARE`）**: クエリを実行するたびに、先に「準備」の通信をしている

どちらも、`go/main.go`の設定を変えるだけで減らせます。

:::details ヒント
- 接続: `db.SetMaxOpenConns`は、同時に使う接続の最大数です。使っていない接続を何本残しておくかは、`db.SetMaxIdleConns`で決めます。何も書かないと 2 本しか残りません。
- 準備: [スロークエリログのページ](./1-SlowQueryLog)の「`ADMIN PREPARE`って何？」を見てみましょう。
:::

::::details 答え
`main`関数で、接続の数を増やして、使い終わった接続も残しておきます。
```go
db.SetMaxOpenConns(10) // [!code --]
db.SetMaxOpenConns(50) // [!code ++]
db.SetMaxIdleConns(50) // [!code ++]
```

`ConnectDB`関数で、接続するときの文字列の最後に`&interpolateParams=true`を追加します。
```go
dsn := fmt.Sprintf("%v:%v@tcp(%v:%v)/%v?parseTime=true&loc=Asia%%2FTokyo", mc.User, mc.Password, mc.Host, mc.Port, mc.DBName) // [!code --]
dsn := fmt.Sprintf("%v:%v@tcp(%v:%v)/%v?parseTime=true&loc=Asia%%2FTokyo&interpolateParams=true", mc.User, mc.Password, mc.Host, mc.Port, mc.DBName) // [!code ++]
```
スロークエリログから`ADMIN PREPARE`が消えていれば成功です。
::::

## 課題 5: getTrend の N+1 クエリをなくす {#n-plus-1}

`getTrend`は、椅子 1 つごとに、最新の状態を取得するクエリを実行しています。椅子が増えると、クエリの数もどんどん増えてしまいます。  
**1 回のクエリで、全部の椅子の最新の状態**を取得しましょう。

:::details ヒント
1. `GROUP BY`と`MAX`を使うと、椅子ごとの一番新しい`timestamp`が分かります。
2. その結果と`isu_condition`を`JOIN`すると、最新の状態だけが残ります。
3. Go では、`map`に入れておくと、椅子の UUID からすぐに取り出せます。
:::

::::details 答え
`res := []TrendResponse{}`の前に、まとめて取得する処理を追加します。
```go
latestConditions := []IsuCondition{} // [!code ++]
err = db.Select(&latestConditions, // [!code ++]
	"SELECT c.* FROM `isu_condition` AS c"+ // [!code ++]
		"	JOIN (SELECT `jia_isu_uuid`, MAX(`timestamp`) AS `timestamp` FROM `isu_condition` GROUP BY `jia_isu_uuid`) AS latest"+ // [!code ++]
		"	ON c.`jia_isu_uuid` = latest.`jia_isu_uuid` AND c.`timestamp` = latest.`timestamp`", // [!code ++]
) // [!code ++]
if err != nil { // [!code ++]
	c.Logger().Errorf("db error: %v", err) // [!code ++]
	return c.NoContent(http.StatusInternalServerError) // [!code ++]
} // [!code ++]
latest := map[string]IsuCondition{} // [!code ++]
for _, condition := range latestConditions { // [!code ++]
	latest[condition.JIAIsuUUID] = condition // [!code ++]
} // [!code ++]

res := []TrendResponse{}
```

椅子ごとのループでは、クエリの代わりに`latest`から取り出します。
```go
for _, isu := range isuList {
	conditions := []IsuCondition{} // [!code --]
	err = db.Select(&conditions, // [!code --]
		"SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? ORDER BY timestamp DESC LIMIT 1", // [!code --]
		isu.JIAIsuUUID, // [!code --]
	) // [!code --]
	if err != nil { // [!code --]
		c.Logger().Errorf("db error: %v", err) // [!code --]
		return c.NoContent(http.StatusInternalServerError) // [!code --]
	} // [!code --]

	if len(conditions) > 0 { // [!code --]
		isuLastCondition := conditions[0] // [!code --]
	if isuLastCondition, ok := latest[isu.JIAIsuUUID]; ok { // [!code ++]
		// (省略)
```

`MAX(timestamp)`を速く取得できるのは、`jia_isu_uuid`と`timestamp`の複合 Index を貼ってあるからです。
::::

## 課題 6: 必要な件数だけ取得する

`GET /api/condition/:jia_isu_uuid`が返すのは、最大 20 件です。でも、`getIsuConditionsFromDB`は条件に合う状態を**全部**取得してから、最後に 20 件だけ残しています。  
データベースから 20 件だけ取得するようにしましょう。

:::details ヒント
SQL に`LIMIT 20`を付けるだけだと、件数が足りなくなることがあります。  
取得したあとに Go で`info`・`warning`・`critical`を絞り込んでいるためです。絞り込みも SQL で行いましょう。`calculateConditionLevel`を見ると、何で決まるのかが分かります。
:::

::::details 答え
状態の悪さは、`condition`に入っている`=true`の数で決まります。全部`=false`なら`info`、全部`=true`なら`critical`、混ざっていれば`warning`です。

`var err error`から、データベースのエラー処理の手前までを、次のように書き換えます。
```go
levels := []string{}
if _, ok := conditionLevel["info"]; ok {
	levels = append(levels, "`condition` NOT LIKE '%=true%'")
}
if _, ok := conditionLevel["warning"]; ok {
	levels = append(levels, "(`condition` LIKE '%=true%' AND `condition` LIKE '%=false%')")
}
if _, ok := conditionLevel["critical"]; ok {
	levels = append(levels, "`condition` NOT LIKE '%=false%'")
}
if len(levels) == 0 {
	return []*GetIsuConditionResponse{}, nil
}

query := "SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? AND `timestamp` < ?" +
	" AND (" + strings.Join(levels, " OR ") + ")"
args := []interface{}{jiaIsuUUID, endTime}
if !startTime.IsZero() {
	query += " AND ? <= `timestamp`"
	args = append(args, startTime)
}
query += " ORDER BY `timestamp` DESC LIMIT ?"
args = append(args, limit)

err := db.Select(&conditions, query, args...)
```
::::

## 課題 7: 必要な期間だけ取得する

`GET /api/isu/:jia_isu_uuid/graph`が返すのは、1 日分のグラフです。`generateIsuGraphResponse`の SQL を見て、無駄を探しましょう。

::::details 答え
椅子の状態を**最初から全部**取得して、あとから 1 日分だけ残しています。期間の条件を SQL に追加します。
```go
rows, err := db.Queryx("SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? ORDER BY `timestamp` ASC", jiaIsuUUID) // [!code --]
rows, err := db.Queryx("SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = ? AND ? <= `timestamp` AND `timestamp` < ? ORDER BY `timestamp` ASC", // [!code ++]
	jiaIsuUUID, graphDate, graphDate.Add(24*time.Hour)) // [!code ++]
```
::::

## 課題 8: 書き込みを速くする

データベースは、データが消えないように、`INSERT`のたびにディスクへの書き込みが終わるのを待っています。この待ち時間を減らしましょう。

:::details ヒント
`innodb_flush_log_at_trx_commit`という設定を調べてみましょう。
:::

::::details 答え
`sudo nano /etc/mysql/mariadb.conf.d/50-server.cnf`で、`[mariadb]`の下に 1 行追加します。
```txt
[mariadb]
innodb_flush_log_at_trx_commit = 2 // [!code ++]
slow_query_log
```
データベースを再起動して、反映させます。
```shell [サーバー]
sudo systemctl restart mysql
```

ディスクへの書き込みを、毎回ではなく約 1 秒ごとにまとめる設定です。
::::

:::warning 消えることがあるデータ
サーバーの電源が突然切れると、最後の約 1 秒分のデータが消えることがあります。`sudo reboot`のような普通の再起動では消えません。  
実際のサービスで使うときは、消えても大丈夫なデータなのかを考えましょう。
:::

## 課題 9: 捨てている状態を保存する {#save-all}

`postIsuCondition`は、送られてきた状態の 9 割を捨てています。全部保存すると、グラフのデータが欠けなくなり、点数が高くなります。

```go
dropProbability := 0.9 // [!code --]
dropProbability := 0.0 // [!code ++]
```

ただし、保存する量は 10 倍になります。ほかの改善が足りないと、サーバーが耐えられずに**スコアが下がります**。下がったら元に戻して、もう一度計測から始めましょう。

:::tip 改善する順番も大事
練習用の環境では、課題 4・7・8 をやる前に全部保存すると、30087 点から 13403 点に下がりました。課題 8 まで終わらせてからだと、47489 点から 56968 点に上がりました。
:::

## 課題 10: データベースを 2 台目に移す {#multiple-servers}

1 台のサーバーを使い切ったら、サーバーを増やして役割を分けます。最初は、データベースだけを 2 台目に移すのがおすすめです。

1 台目から 2 台目へは、**プライベート IP アドレス**で接続します。

### 2 台目: ほかのサーバーから接続できるようにする
初期状態のデータベースは、同じサーバーの中からしか接続できません。2 台目のサーバー上で、以下のコマンドを実行してください。

```shell [サーバー]
sudo sed -i 's/^bind-address.*/bind-address = 0.0.0.0/' /etc/mysql/mariadb.conf.d/50-server.cnf
sudo systemctl restart mysql
sudo mysql -e "CREATE USER 'isucon'@'%' IDENTIFIED BY 'isucon'; GRANT ALL PRIVILEGES ON isucondition.* TO 'isucon'@'%';"
```

### 1 台目: 接続先を変える
まず、1 台目のサーバー上から、2 台目のデータベースに接続できるか確認します。

```shell [サーバー]
mysql -h 2台目のプライベートIPアドレス -u isucon -pisucon isucondition -e 'SELECT 1'
```

`1`と表示されれば成功です。次に、`nano ~/env.sh`で`MYSQL_HOST`を書き換えます。

```shell
MYSQL_HOST="127.0.0.1" // [!code --]
MYSQL_HOST="2台目のプライベートIPアドレス" // [!code ++]
```

アプリケーションを再起動して、使わなくなった 1 台目のデータベースを止めます。

```shell [サーバー]
sudo systemctl restart isucondition.go.service
sudo systemctl disable --now mariadb
```

ベンチマークを回しながら、両方のサーバーで`htop`を見てみましょう。`mysqld`が 2 台目で動いていれば成功です！

:::warning スロークエリログも 2 台目に移る
スロークエリログの設定と`pt-query-digest`は、2 台目にも必要です。`~/before.sh`と`~/after.sh`の中の、スロークエリログを扱う行も 2 台目で実行しましょう。
:::

:::details 接続できないとき
- `Can't connect`と出る: 2 台目の`bind-address`と、使っている IP アドレスがプライベートかを確認しましょう。それでもだめなら、サーバー同士の 3306 番ポートの通信が許可されていないかもしれません。
- `Access denied`と出る: 2 台目で`CREATE USER`を実行できているか確認しましょう。
:::
