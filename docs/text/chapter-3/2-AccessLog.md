# アクセスログ (alp)

アクセスログを解析して、**どの URL の処理を調べるか**を決めましょう。

## nginx について
nginxはWebサーバーアプリケーションで、リバースプロキシやロードバランサ、HTTPキャッシュなどの様々な機能を持っています。  
ISUCONでは、サーバーに来たリクエストをメインのアプリケーションに転送するリバースプロキシとして初期状態から稼働していることが多いです。

現在の状態では、`:80`に来たリクエストを`127.0.0.1:3000`で稼働している`isucondition.go.service`に転送する設定がされています。
## nginx のアクセスログについて
nginx は、アクセスログを出力します。  
アクセスログとは、サーバーに来たリクエストの情報を記録したログのことです。  
アクセスログを解析することで、どのようなリクエストが来ているか、どのリクエストがどのくらいの時間がかかっているかなどが分かります。   

## アクセスログ解析ツールの導入
今回は`alp`というアクセスログ解析ツールを使います。  
URI ごとの処理時間の合計や平均、何回リクエストが来たかなどを見やすく集計してくれます。  
以下のコマンドを実行して、`alp`をインストールします。
```shell
mkdir -p ~/tools
cd ~/tools
wget https://github.com/tkuchiki/alp/releases/download/v1.0.21/alp_linux_amd64.tar.gz
tar zxvf alp_linux_amd64.tar.gz
sudo install alp /usr/local/bin
```

## nginx のアクセスログの形式を変更する
nginx のアクセスログの形式を変更します。  
`/etc/nginx/nginx.conf`を開き、nginx の設定ファイルを書き換えます。   
まずは元に戻せるように、設定ファイルをコピーしておきます。
```shell
sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak
```
`sudo nano /etc/nginx/nginx.conf`で、以下の様に`access_log`の所を消し、`log_format`と`access_log`を追加しましょう。

変更前:
```nginx:line-numbers=20
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';

    access_log  /var/log/nginx/access.log  main;

    sendfile        on;
    #tcp_nopush     on;
```
変更後:
```nginx:line-numbers=20
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;
    
    log_format ltsv "time:$time_local"
                    "\thost:$remote_addr"
                    "\tforwardedfor:$http_x_forwarded_for"
                    "\treq:$request"
                    "\tstatus:$status"
                    "\tmethod:$request_method"
                    "\turi:$request_uri"
                    "\tsize:$body_bytes_sent"
                    "\treferer:$http_referer"
                    "\tua:$http_user_agent"
                    "\treqtime:$request_time"
                    "\tcache:$upstream_http_x_cache"
                    "\truntime:$upstream_http_x_runtime"
                    "\tapptime:$upstream_response_time"
                    "\tvhost:$host";
    
    access_log /var/log/nginx/access.log ltsv;
    
    sendfile        on;
    #tcp_nopush     on;
```
書き換えたら、以下のコマンドで文法をチェックして、設定を反映させましょう。
```shell
sudo nginx -t
sudo systemctl reload nginx
```
これで準備完了です！

## アクセスログを計測する
計測する前に、既にあるアクセスログを空にしましょう。
```shell
sudo truncate -s 0 /var/log/nginx/access.log
```
その後、ベンチマークを実行しましょう。終わったら、以下のコマンドでアクセスログを解析しましょう。
```shell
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
```shell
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
:::
## アクセスログの解析結果からボトルネックを特定する
`SUM`が一番大きいのは、`POST /api/condition/（UUID）`です。椅子から状態が送られてくるリクエストですね。  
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

`alp`を使って、`postIsuCondition`という関数に時間がかかっている所まで分かりました。しかし、長い関数なので、中のどこが遅いのかまでは分かりません。  
しかし、Goにはとんでもない神ツールがあります。次のページで紹介する計測ツール、`pprof`を使ってみましょう！

## ログを空にする
アクセスログも、スロークエリログと同じように、前のベンチマークの分が残ります。解析したら空にしておきましょう。
```shell
sudo truncate -s 0 /var/log/nginx/access.log
```
