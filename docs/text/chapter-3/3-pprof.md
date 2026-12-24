# pprof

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
Flame Graph を見ると、main.getTrend が一番横に大きく、CPU時間を使っていることがわかります。  
また、main.getIsuCondition や main.postIsuCondition もそれなりにCPU時間を使っていることがわかります。  
これで、今現在は main.getTrend がボトルネックになっていそうだということが分かり、他にも改善の余地があることがわかりました！  

ここまでで、計測に必要なツールの使い方が分かりました！  
次のページでは、実際に 計測、ボトルネックの発見、改善 を行いましょう！
