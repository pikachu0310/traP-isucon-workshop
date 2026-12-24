# チートシート - 最速で環境構築をする

[実習編](/text/chapter-3/0-Github)でやった準備を、上から順番にコピペするだけで終わるようにまとめました。2 回目からの練習や、自分用のチートシートを作るときに使ってください。

ISUCON11 予選（PISCON）の環境に合わせています。別の問題で使うときは、[場所や名前の調べ方](#find)を見て書き換えましょう。

## 1. ベンチマークが動くようにする

サーバー上で実行します。2 台目以降のサーバーでは、`isucondition-1`の数字を、そのサーバーの番号に変えてください。

```shell [サーバー]
sudo cp /etc/nginx/sites-available/isucondition.conf /etc/nginx/sites-available/isucondition.conf.bak
sudo tee /etc/nginx/sites-available/isucondition.conf > /dev/null <<'EOF'
server {
    location / {
        proxy_set_header Host $http_host;
        proxy_pass http://127.0.0.1:3000;
    }
}
EOF
cp ~/env.sh ~/env.sh.bak
sed -i 's#^POST_ISUCONDITION_TARGET_BASE_URL=.*#POST_ISUCONDITION_TARGET_BASE_URL="http://isucondition-1.t.isucon.dev"#' ~/env.sh
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl restart isucondition.go.service
```

## 2. 計測ツールを入れる

```shell [サーバー]
mkdir -p ~/tools && cd ~/tools
wget https://github.com/percona/percona-toolkit/archive/refs/tags/v3.6.0.tar.gz
tar zxf v3.6.0.tar.gz
sudo install ./percona-toolkit-3.6.0/bin/pt-query-digest /usr/local/bin
wget https://github.com/tkuchiki/alp/releases/download/v1.0.21/alp_linux_amd64.tar.gz
tar zxf alp_linux_amd64.tar.gz
sudo install alp /usr/local/bin
sudo apt update && sudo apt install -y graphviz
pt-query-digest --version && alp --version && dot -V
```

## 3. スロークエリログとアクセスログを設定する

```shell [サーバー]
sudo cp /etc/mysql/mariadb.conf.d/50-server.cnf /etc/mysql/mariadb.conf.d/50-server.cnf.bak
sudo sed -i -e 's/^#slow_query_log_file/slow_query_log_file/' -e 's/^#long_query_time.*/long_query_time = 0/' -e 's/^\[mariadb\]$/[mariadb]\nslow_query_log/' /etc/mysql/mariadb.conf.d/50-server.cnf
sudo systemctl restart mysql
mysql -u isucon -pisucon -e "show variables like 'slow_query_log%'; show variables like 'long_query_time'"

sudo cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak
sudo sed -i '/^ *access_log /d' /etc/nginx/nginx.conf
sudo tee /etc/nginx/conf.d/ltsv.conf > /dev/null <<'EOF'
log_format ltsv "time:$time_local"
                "\thost:$remote_addr"
                "\treq:$request"
                "\tstatus:$status"
                "\tmethod:$request_method"
                "\turi:$request_uri"
                "\tsize:$body_bytes_sent"
                "\tua:$http_user_agent"
                "\treqtime:$request_time"
                "\tapptime:$upstream_response_time";
access_log /var/log/nginx/access.log ltsv;
EOF
sudo nginx -t && sudo systemctl reload nginx
```

`slow_query_log`が`ON`、`long_query_time`が`0.000000`、nginx が`test is successful`になっていれば成功です。

## 4. GitHub に上げる

サーバー用の鍵を作ります。
```shell [サーバー]
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy_key -N ""
cat >> ~/.ssh/config <<'EOF'
Host github.com
  HostName github.com
  IdentityFile ~/.ssh/github_deploy_key
  IdentitiesOnly yes
  User git
EOF
chmod 600 ~/.ssh/config
cat ~/.ssh/github_deploy_key.pub
```

[private リポジトリを作って](https://github.com/new)、`Settings` → `Deploy keys` に、表示された公開鍵を登録します。**Allow write access** のチェックを忘れずに！

名前、メールアドレス、リポジトリを自分のものに置き換えて、実行します。
```shell [サーバー]
cd ~/webapp
git init
git config user.name "YOUR_NAME"
git config user.email "YOUR_EMAIL"
git add .gitignore go sql
git commit -m ":tada: Initial commit"
git branch -M main
git remote add origin git@github.com:YOUR_ACCOUNT/YOUR_REPOSITORY.git
git push -u origin main
```

## 5. pprof と、計測用のスクリプト

- [`go/main.go`に pprof を入れる](/text/chapter-3/3-pprof#導入方法)
- [`~/before.sh`と`~/after.sh`を作る](/text/chapter-3/4-performance#scripts)

ここまで終われば、あとは計測と改善を繰り返すだけです！

## 困ったとき

| やりたいこと | コマンド |
| --- | --- |
| CPU を使っているプロセスを見る | `htop` |
| アプリのログを見る | `sudo journalctl -u isucondition.go.service -n 30 --no-pager` |
| アプリのエラーだけを見る | `sudo journalctl -u isucondition.go.service --no-pager \| grep ERROR \| tail` |
| nginx のエラーを見る | `sudo tail -n 30 /var/log/nginx/error.log` |
| アプリが動いているか見る | `systemctl status isucondition.go.service --no-pager` |
| データベースに入る | `mysql -u isucon -pisucon isucondition` |
| テーブルの大きさを見る | データベースの中で`SHOW TABLE STATUS\G` |
| Index を見る | データベースの中で`SHOW CREATE TABLE テーブル名\G` |
| 直前の変更を取り消す | `git revert --no-edit HEAD` |

直し方に迷ったら[課題のページ](/text/chapter-3/5-Challenge)、終わりが近づいたら[終了前にやること](/text/chapter-3/5-Finish)を見ましょう。

## 別の問題で使うとき {#find}

問題が変わると、サービスの名前や設定ファイルの場所も変わります。まずはマニュアルを読んで、書いていなければ次のコマンドで調べましょう。

| 調べたいもの | コマンド |
| --- | --- |
| アプリのサービス名 | `systemctl list-units --type=service \| grep isu` |
| アプリの起動のしかた | `systemctl cat サービス名` |
| nginx の設定ファイル | `sudo nginx -T \| grep "# configuration file"` |
| データベースの設定ファイル | `sudo grep -rlE '^\[(mysqld\|mariadb)\]' /etc/mysql` |
| データベースのユーザーとパスワード | `cat ~/env.sh`（`systemctl cat`の`EnvironmentFile`に書いてあることが多い） |

Go 以外の実装が動いているときは、サービスを切り替えます。
```shell [サーバー]
sudo systemctl disable --now 今動いているサービス名
sudo systemctl enable --now Goのサービス名
```
