# アクセスログ (alp)

スロークエリログでは、遅い SQL が分かりました。今度はアクセスログを解析して、**どの URL の処理に時間がかかっているのか**を調べましょう。

このページと次のページで、もう 1 周します。ここでは**遅い URL** を見つけて、[次のページ](./3-pprof)で**遅い関数**まで絞り込んで直します。

## アクセスログとは

サーバーに来たリクエストの記録です。いつ、どの URL に来て、返すまでに何秒かかったのかなどが、1 行ずつ書かれています。

このサーバーでは、リクエストを最初に受け取るのは **nginx** です。nginx は、`:80`に来たリクエストを、`127.0.0.1:3000`で動いている Go のアプリケーションに渡しています。すべてのリクエストが nginx を通るので、nginx のログを見れば全部分かります。

## アクセスログ解析ツールの導入
今回は`alp`というアクセスログ解析ツールを使います。  
URI ごとの処理時間の合計や平均、何回リクエストが来たかなどを見やすく集計してくれます。  
以下のコマンドを実行して、`alp`をインストールします。
```shell [サーバー]
mkdir -p ~/tools
cd ~/tools
wget https://github.com/tkuchiki/alp/releases/download/v1.0.21/alp_linux_amd64.tar.gz
tar zxvf alp_linux_amd64.tar.gz
sudo install alp /usr/local/bin
```

## nginx のアクセスログの形式を変更する

初期状態のログには、**処理にかかった時間が書かれていません**。`alp`で集計できるように、形式を変えましょう。

サーバー上で、設定ファイルをコピーしてから開きます。
```shell [サーバー]
sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak
sudo nano /etc/nginx/nginx.conf
```

`Ctrl + W`で`access_log`を探します。その行を`Ctrl + K`で消して、代わりに次の内容を追加します。
```nginx
access_log  /var/log/nginx/access.log  main; // [!code --]
log_format ltsv "time:$time_local" // [!code ++]
                "\thost:$remote_addr" // [!code ++]
                "\tforwardedfor:$http_x_forwarded_for" // [!code ++]
                "\treq:$request" // [!code ++]
                "\tstatus:$status" // [!code ++]
                "\tmethod:$request_method" // [!code ++]
                "\turi:$request_uri" // [!code ++]
                "\tsize:$body_bytes_sent" // [!code ++]
                "\treferer:$http_referer" // [!code ++]
                "\tua:$http_user_agent" // [!code ++]
                "\treqtime:$request_time" // [!code ++]
                "\tcache:$upstream_http_x_cache" // [!code ++]
                "\truntime:$upstream_http_x_runtime" // [!code ++]
                "\tapptime:$upstream_response_time" // [!code ++]
                "\tvhost:$host"; // [!code ++]

access_log /var/log/nginx/access.log ltsv; // [!code ++]
```
`reqtime`が、リクエストを受け取ってから返し終わるまでの時間です。

書き換えたら、以下のコマンドで文法をチェックして、設定を反映させましょう。
```shell [サーバー]
sudo nginx -t
sudo systemctl reload nginx
```
これで準備完了です！

## アクセスログを計測する
計測する前に、既にあるアクセスログを空にしましょう。
```shell [サーバー]
sudo truncate -s 0 /var/log/nginx/access.log
```
その後、ベンチマークを実行しましょう。終わったら、以下のコマンドでアクセスログを解析しましょう。
```shell [サーバー]
sudo cat /var/log/nginx/access.log | alp ltsv
```
```
+-------+-----+------+-----+-----+-----+--------+-----------------------------------------------------+-------+-------+---------+
| COUNT | 1XX | 2XX  | 3XX | 4XX | 5XX | METHOD |                         URI                         |  MIN  |  MAX  |   SUM   | (省略)
+-------+-----+------+-----+-----+-----+--------+-----------------------------------------------------+-------+-------+---------+
| 1     | 0   | 1    | 0   | 0   | 0   | GET    | /api/isu/b82dcff4-8fae-4773-9956-22ab354adb7e       | 0.004 | 0.004 | 0.004   |
| 1     | 0   | 1    | 0   | 0   | 0   | GET    | /isu/8469e6f6-0d29-4052-87cf-dd9bfde45014/graph     | 0.000 | 0.000 | 0.000   |
| 1     | 0   | 1    | 0   | 0   | 0   | GET    | /api/isu/328f8053-64ab-4336-b400-728d873982f2/icon  | 0.000 | 0.000 | 0.000   |
(省略)
```
`/api/isu/b82dcff4-8fae-4773-9956-22ab354adb7e`や、`/api/isu/328f8053-64ab-4336-b400-728d873982f2/icon`など、同じような URL が多数あります。  
これらは同じ関数で処理されるので、`-m`オプションに正規表現を渡して、1 行にまとめましょう。見たい列だけを`-o`で選び、`--sort sum -r`で合計時間が長い順に並べます。
```shell [サーバー]
sudo cat /var/log/nginx/access.log | alp ltsv --sort sum -r -o count,method,uri,sum,avg,p95 -m "^/api/isu/[^/]+/icon$,^/api/isu/[^/]+/graph$,^/api/isu/[^/]+$,^/api/condition/[^/]+$,^/isu/[^/]+/graph$,^/isu/[^/]+/condition$,^/isu/[^/]+$,^/assets/"
```
```
+-------+--------+------------------------+----------+-------+-------+
| COUNT | METHOD |          URI           |   SUM    |  AVG  |  P95  |
+-------+--------+------------------------+----------+-------+-------+
| 68242 | POST   | ^/api/condition/[^/]+$ | 1173.813 | 0.017 | 0.094 |
| 2403  | GET    | ^/api/isu/[^/]+/icon$  | 240.515  | 0.100 | 0.396 |
| 2097  | GET    | ^/api/condition/[^/]+$ | 183.592  | 0.088 | 0.245 |
| 95    | GET    | /api/trend             | 87.934   | 0.926 | 1.022 |
| 394   | GET    | /api/isu               | 64.622   | 0.164 | 0.997 |
| 703   | GET    | ^/api/isu/[^/]+/graph$ | 57.215   | 0.081 | 0.237 |
| 440   | GET    | ^/api/isu/[^/]+$       | 28.856   | 0.066 | 0.198 |
| 438   | POST   | /api/auth              | 13.280   | 0.030 | 0.104 |
(省略)
+-------+--------+------------------------+----------+-------+-------+
```
:::tip 正規表現の`^`と`$`
`^`は先頭、`$`は末尾を表します。`$`を付けないと、`/api/isu/[^/]+`が`/api/isu/（UUID）/icon`にも当てはまってしまい、別の処理が 1 行にまとまってしまいます。
:::
参考: [alpの使い方(基本編)](https://zenn.dev/tkuchiki/articles/how-to-use-alp)
:::tip 結局どこ見ればよいの？
1番重要な情報は`SUM`(合計処理時間)です。上位にあるリクエストが、ボトルネックの候補です。

`SUM`が大きい理由は、`COUNT`(回数)と`AVG`(平均時間)を見ると分かります。
- `AVG`が大きい: 1 回の処理が遅い
- `COUNT`が大きい: 1 回は速いけど、たくさん呼ばれている

`P95`は、速い順に並べて 95% の所にあるリクエストの時間です。`AVG`よりずっと大きければ、一部のリクエストだけが長く待たされています。
:::
## アクセスログの解析結果からボトルネックを特定する
`SUM`が一番大きいのは、`POST /api/condition/（UUID）`です。椅子から状態が送られてくるリクエストですね。（どの URL が何なのかは、[この表](/text/chapter-2/4-UseWebApp#map)にまとめています。）  
`AVG`は`0.017`秒と短いですが、`COUNT`が 6 万回を超えています。**1 回は速いけど、たくさん呼ばれている**のが原因だと分かりました！

## コードを見てみる
手元にクローンしたリポジトリの`go/main.go`をエディタで開いて、`/api/condition`で検索しましょう。処理をしている関数が見つかります。
```go
// POST /api/condition/:jia_isu_uuid
// ISUからのコンディションを受け取る
func postIsuCondition(c echo.Context) error {
	// TODO: 一定割合リクエストを落としてしのぐようにしたが、本来は全量さばけるようにすべき
	dropProbability := 0.9
	if rand.Float64() <= dropProbability {
		c.Logger().Warnf("drop post isu condition request")
		return c.NoContent(http.StatusAccepted)
	}
	// (省略)
```
なんか凄いことが書かれていませんか！？9割のリクエストを無視しているようです。その上でここまで遅い..... 楽しくなってきましたね！  

`alp`を使って、`postIsuCondition`という関数に時間がかかっている所まで分かりました。でも、長い関数なので、中のどこが遅いのかまでは分かりません。  
しかし、Goにはとんでもない神ツールがあります。次のページで紹介する計測ツール、`pprof`を使ってみましょう！

## ログを空にする
アクセスログも、スロークエリログと同じように、前のベンチマークの分が残ります。解析したら空にしておきましょう。
```shell [サーバー]
sudo truncate -s 0 /var/log/nginx/access.log
```
