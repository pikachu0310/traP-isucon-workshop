# 最速で環境構築をする
以下、ISUCON9予選問題 前提です。(まだ2024年度のISUCON11に書き換えてないです！)  

:::danger このページは過去の問題用のメモです
サーバー構成、設定ファイルの場所、ポート番号、サービス名が現在の講習会とは異なります。現在の環境にそのままコピペせず、詳しい手順は第2章・第3章を使ってください。このページは「慣れたあとに自分用の手順書を作ると、これくらい短くできる」という歴史的な参考資料として残しています。
:::

コピペするときは以下の値を自分のに置き換えてください。置換でいけます。
```
グローバルIP: `203.0.113.10`
ローカル公開鍵: `YOUR_PUBLIC_KEY`
gitメアド: "YOUR_EMAIL"
gitユーザーネーム: "YOUR_NAME"
gitリポジトリ名: "YOUR_REPOSITORY"
```
`https://piscon.trap.jp/team`でインスタンスを立てる。  
:::details サーバーの接続設定
ローカルPC上で以下のコマンドを実行。
```shell
cat >> ~/.ssh/config <<'EOL'

Host isucon9-1
  HostName 203.0.113.10
  IdentityFile ~/.ssh/id_ed25519
  User isucon
EOL
cat ~/.ssh/id_ed25519.pub
chmod 600 ~/.ssh/config
ssh isucon@203.0.113.10
```
サーバー上で以下のコマンドを実行。
```shell
mkdir -p ~/.ssh && chmod 700 ~/.ssh
echo "YOUR_PUBLIC_KEY" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```
:::
:::details ベンチマークが動くようにする設定
```shell
sudo bash -c 'cat <<EOL > /etc/nginx/sites-available/isucari.conf
server {
        # listen 443 ssl;
        # server_name isucon9.catatsuy.org;

        # ssl_certificate //etc/nginx/sites-available/isucari.confssl/fullchain.pem;
        # ssl_certificate_key //etc/nginx/sites-available/isucari.confssl/privkey.pem;

        location / {
                        proxy_pass http://127.0.0.1:8000;
        }
}
EOL
'
sudo nginx -t
sudo systemctl reload nginx
```
:::
:::details githubの設定
```shell
cd ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy_key
cat >> ~/.ssh/config <<'EOL'
Host github.com
  HostName github.com
  IdentityFile ~/.ssh/github_deploy_key
  User git
  IdentitiesOnly yes
EOL
chmod 600 config github_deploy_key
chmod 644 github_deploy_key.pub
cat github_deploy_key.pub
```
https://github.com/new でレポジトリ作ってデプロイキー登録。
```shell
ssh -T git@github.com
cd ~/isucari
echo "isucari" >> webapp/go/.gitignore
echo "initial.sql" >> webapp/sql/.gitignore
git init
git config user.email "YOUR_EMAIL"
git config user.name "YOUR_NAME"
git add webapp/README.md webapp/go webapp/sql webapp/docs
git commit -m ":tada: Initial commit"
git branch -M main
git remote add origin git@github.com:YOUR_ACCOUNT/YOUR_REPOSITORY.git
git push -u origin main
```
:::
:::details スロークエリログ:pt-query-digestの導入
```shell
sudo bash -c 'cat <<EOL >> /etc/mysql/mysql.conf.d/mysqld.cnf
slow_query_log         = 1
slow_query_log_file    = /var/log/mysql/mysql-slow.log
long_query_time = 0
EOL
'
sudo systemctl restart mysql
mkdir -p ~/tools
cd ~/tools
wget https://github.com/percona/percona-toolkit/archive/refs/tags/v3.5.5.tar.gz
tar zxvf v3.5.5.tar.gz
sudo install ./percona-toolkit-3.5.5/bin/pt-query-digest /usr/local/bin
mkdir -p ~/isucari/log
```
:::
:::details アクセスログ:alpの導入
```shell
wget https://github.com/tkuchiki/alp/releases/download/v1.0.21/alp_linux_amd64.tar.gz
tar zxvf alp_linux_amd64.tar.gz
sudo install alp /usr/local/bin

sudo bash -c 'cat <<EOL > /etc/nginx/nginx.conf
user www-data;
worker_processes 1;
pid /run/nginx.pid;
include /etc/nginx/modules-enabled/*.conf;

error_log  /var/log/nginx/error.log error;

events {
    worker_connections 1024;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    server_tokens off;
    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 120;
    client_max_body_size 10m;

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

    # TLS configuration
    ssl_protocols TLSv1.2;
    ssl_prefer_server_ciphers on;
    ssl_ciphers 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384';

    include conf.d/*.conf;
    include sites-enabled/*.conf;
}
EOL
'
sudo nginx -t
sudo systemctl reload nginx
```
:::
:::details pprofとfgprofの導入
```shell
sudo apt update
sudo apt install graphviz
```
```go
package main

import (
	_ "net/http/pprof" // [!code ++]
	"github.com/felixge/fgprof" // [!code ++]
)
```
次に、`main.go` の `main()` 関数の先頭に、次の3行を書き加えます。
```go
func main() {
	http.DefaultServeMux.Handle("/debug/fgprof", fgprof.Handler()) // [!code ++]
	go func() { // [!code ++]
		log.Println(http.ListenAndServe("localhost:6060", nil)) // [!code ++]
	}() // [!code ++]

	// 後略
}
```
:::
:::details fgprofの導入
```go
package main

import "github.com/felixge/fgprof" // [!code ++]
```
次に、`main.go` の `main()` 関数の先頭に、次の3行を書き加えます。
```go
func main() {
	http.DefaultServeMux.Handle("/debug/fgprof", fgprof.Handler()) // [!code ++]
	go func() { // [!code ++]
		log.Println(http.ListenAndServe("localhost:6060", nil)) // [!code ++]
	}() // [!code ++]

	// 後略
}
```
:::
:::details ベンチマークの前や後、ベンチマーク中に回すコマンド
```shell
cd ~/isucari && git pull --ff-only
cd ~/isucari/webapp/go && make isucari && sudo systemctl restart isucari.golang.service
sudo pt-query-digest /var/log/mysql/mysql-slow.log > ~/isucari/log/$(date +mysql-slow.log-%m-%d-%H-%M -d "+9 hours") && sudo truncate -s 0 /var/log/mysql/mysql-slow.log
sudo cat /var/log/nginx/access.log | alp ltsv -m "/users/\d+.json","/items/\d+.json","/new_items/\d+.json","/upload/.+.jpg","/transactions/\d+.png" --sort sum -r > ~/isucari/log/$(date +access.log-%m-%d-%H-%M -d "+9 hours") && sudo truncate -s 0 /var/log/nginx/access.log
```
```shell
go tool pprof http://localhost:6060/debug/pprof/profile?seconds=60
ssh -L 6070:localhost:6070 isucon9
go tool pprof -http=localhost:6070 /home/isucon/pprof/pprof.isucari.samples.cpu.001.pb.gz
cd ~/isucari/log
```
:::
