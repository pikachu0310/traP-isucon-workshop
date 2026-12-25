# pprof

**Go のどの関数が遅いのか**を見つけて、最初のコードの改善をします。このページの最後で、スコアが上がります！

## pprofとは

[pprof](https://pkg.go.dev/net/http/pprof) は、Go言語用の計測データ解析・視覚化ツールです。
アプリケーションのどの関数や行でCPUを使っているかを計測・可視化できます。

:::info データベースを待っている時間は見えない
pprofで分かるのは、GoのアプリケーションがCPUを使っている時間です。データベースの応答を待っている時間は、スロークエリログで調べましょう。
:::

## 導入方法

計測の準備をします。

### ソースコードの変更

自分の PC のエディタで、`go/main.go` を書き換えます。

まず、先頭に `import _ "net/http/pprof"` と書き加えます。

```go
package main

import _ "net/http/pprof" // [!code ++]
```

次に、`main.go` の `main()` 関数の先頭に、次の3行を書き加えます。

```go
func main() {
	go func() { // [!code ++]
		fmt.Println(http.ListenAndServe("localhost:6060", nil)) // [!code ++]
	}() // [!code ++]

	// 後略
}
```

書き換えたら、GitHub に送ります。

```shell [自分の PC]
git add go/main.go
git commit -m ":chart_with_upwards_trend: 計測のためpprofの設定を追加"
git push
```

### サーバー上への反映

サーバーで変更を取り込んで、ビルドして、再起動します。Go のコードを変えたときは、**ビルドと再起動をしないと反映されません**。

```shell [サーバー]
cd ~/webapp
git pull --ff-only
cd go
go build -o isucondition .
sudo systemctl restart isucondition.go.service
```

エラーが出なければ成功です。（初めてのビルドでは、`go: downloading ...`と表示されます。）`./main.go:10:5: ...`のようなエラーが出たら、表示された行番号の所を直しましょう。

結果をグラフで表示するためのツールも入れておきます。

```shell [サーバー]
sudo apt update
sudo apt install -y graphviz
```

## アプリケーションの計測

### 計測の実行

計測は、**ベンチマークで負荷がかかっている間**に行います。

1. ベンチマークを開始する
2. 結果に `===> LOAD` と表示されたら、次のコマンドを実行する（30秒間計測します）

```shell [サーバー]
go tool pprof http://localhost:6060/debug/pprof/profile?seconds=30
```

30秒たつと、次のように表示されます。`Saved profile in`の後ろが、計測結果のファイルです。

```
Saved profile in /home/isucon/pprof/pprof.isucondition.samples.cpu.001.pb.gz
(省略)
(pprof)
```

`(pprof)` と表示されたら、`exit` と入力して抜けます。

### 計測結果の可視化

計測結果を、自分の PC のブラウザで見てみましょう。

サーバーの `6070` 番のポートを、自分の PC からも見られるようにして接続します。**新しいターミナル**を開いて実行してください。

```shell [自分の PC]
ssh -L 6070:localhost:6070 isucon@パブリックIPアドレス
```

サーバーに入れたら、そのまま、一番新しい計測結果を表示するコマンドを実行します。

```shell [サーバー]
go tool pprof -no_browser -http=localhost:6070 "$(ls -t ~/pprof/*.pb.gz | head -n 1)"
```

`Serving web UI on http://localhost:6070` と表示されたら、**自分の PC のブラウザ**で `http://localhost:6070` を開きましょう。グラフが表示されれば成功です！  
見終わったら、ターミナルで `Ctrl + C` を押して終了します。

:::details うまくいかないとき
- `connection refused` と出て計測できない: pprof が動いていません。`go/main.go` の変更を push したか、サーバーでビルドと再起動をしたかを確認しましょう。
- `address already in use` と出る: 前に開いた pprof が残っています。そのターミナルで `Ctrl + C` を押しましょう。
- ブラウザで開けない: `-L 6070:localhost:6070` を付けて接続したターミナルを、開いたままにしているか確認しましょう。
:::

## 計測結果の解読

最初に表示されるのは、関数の呼び出しをたどれるグラフです。箱が大きいほど、CPU を長く使っています。

![](3-img/img.png)

左上の「View」から「Flame Graph」を選ぶと、次の表示になります。**横に長い関数ほど、CPU を長く使っています**。上から下に、呼び出した順番で並んでいます。  
見ている情報は同じなので、見やすい方を使いましょう。この講習会では Flame Graph を使います。

![](3-img/img_2.png)

## ボトルネックを発見する
Flame Graph を見ると、`main.getTrend`が一番横に大きく、CPU時間を使っていることがわかります。  
`main.getIsuCondition`や`main.postIsuCondition`もそれなりに使っているので、他にも改善の余地がありそうです。まずは、一番大きい`getTrend`から直しましょう！

:::tip アクセスログの 1 位は`postIsuCondition`だったのに？
アクセスログの時間には、データベースを待っている時間や、順番待ちの時間も入っています。pprof で見えるのは、Go が CPU を使っている時間だけです。  
`getTrend`が CPU を空ければ、ほかのリクエストも速くなります。`postIsuCondition`は、次のページで直します。
:::

## getTrend を直す {#fix-gettrend}

`getTrend`は、トップページの「みんなのISU」を作る関数です。自分の PC で`go/main.go`を開いて、`func getTrend`で検索しましょう。  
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

保存したら、GitHub に送ります。
```shell [自分の PC]
git add go/main.go
git commit -m ":zap: getTrend で最新の 1 件だけ取得する"
git push
```
サーバーで取り込んで、ビルドと再起動をします。前のログも空にしておきましょう。
```shell [サーバー]
cd ~/webapp
git pull --ff-only
cd go
go build -o isucondition .
sudo systemctl restart isucondition.go.service
sudo truncate -s 0 /var/log/mysql/mariadb-slow.log /var/log/nginx/access.log
```
ベンチマークを回しましょう！
```
18:33:09.894377 score: 26328(26330 - 2) : pass
18:33:09.894388 deduction: 0 / timeout: 22
```
スコアが伸びました！やった！  
初めて、**自分でコードを直して**速くしましたね！

もう一度 pprof で計測すると、`getTrend`の幅がずっと狭くなりました。練習用の環境では、全体の約 4 割から約 1 割に減っています。

![getTrendを改善したあとのFlame Graph](4-img/img.png)

:::details スコアが変わらない、ベンチマークが失敗するとき
- `go build`でエラーが出ていませんか？表示された行番号の所を直して、push からやり直しましょう。
- サーバーで`grep -n "timestamp DESC LIMIT 1" ~/webapp/go/main.go`を実行してみましょう。何も出なければ、変更がサーバーに届いていません。push と`git pull`を確認しましょう。
- ビルドと再起動を忘れていませんか？
:::

:::tip `getTrend`は、まだ速くできる
`getTrend`は、椅子の数だけクエリを実行しています。これが、[遅くなる原因](/text/chapter-1/3-WhySlow)で紹介した N+1 クエリです。1 回のクエリで全部の椅子の最新の状態を取れれば、もっと速くなります。[課題 5](./5-Challenge#n-plus-1)で挑戦します。
:::

これで、計測に必要なツールの使い方が分かって、計測 → 原因 → 改善 の流れも 1 周できました！  
次のページでは、この流れをどんどん繰り返して、スコアを伸ばしていきます！
