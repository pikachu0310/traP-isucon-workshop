# ベンチマーカーを動かして、計測しよう

## ベンチマーカーが動くように、設定をする。
初期状態の nginx は HTTPS でしか通信を受け付けないので、ベンチマーカーが接続できません。HTTP で受け付けるように、サーバー内の`/etc/nginx/sites-available/isucondition.conf`ファイルを書き換えます。([PISCONドキュメントページ](https://piscon.trap.jp/docs)より)  
ファイル編集コマンド`nano`や`vim`を使っても良いのですが、あまりここで躓いて欲しくないので、以下のコマンドを用意しました。サーバーに入って、以下のコマンドを実行してください。
```shell [サーバー]
sudo cp /etc/nginx/sites-available/isucondition.conf /etc/nginx/sites-available/isucondition.conf.bak
sudo bash -c 'cat <<EOL > /etc/nginx/sites-available/isucondition.conf
server {
    # listen 443 ssl http2;

    # ssl_certificate /etc/nginx/certificates/tls-cert.pem;
    # ssl_certificate_key /etc/nginx/certificates/tls-key.pem;

    location / {
        proxy_set_header Host \$http_host;
        proxy_pass http://127.0.0.1:3000;
    }
}
EOL
'
```
上記のコマンドで設定ファイルを書き換えたら、nginxを再起動して設定を反映させます。
```shell [サーバー]
sudo nginx -t # 先ほど変更したファイルが、正しく読み込めるかチェック
sudo systemctl reload nginx # Nginxの設定を再読み込み
```

また、今回はもう1つ変更しなければならないファイルがあるため、以下のコマンドもサーバー内で実行してください。
:::warning 2台目以降のサーバーを使っている人へ
`isucondition-1.t.isucon.dev`の数字を、サーバーのN台目の数字に合わせてから実行してください！(3台目であれば`isucondition-3.t.isucon.dev`)
:::
```shell [サーバー]
cp /home/isucon/env.sh /home/isucon/env.sh.bak
sudo bash -c 'cat <<EOL > /home/isucon/env.sh 
MYSQL_HOST="127.0.0.1"
MYSQL_PORT=3306
MYSQL_USER=isucon
MYSQL_DBNAME=isucondition
MYSQL_PASS=isucon
POST_ISUCONDITION_TARGET_BASE_URL="http://isucondition-1.t.isucon.dev"
EOL
'
```

上記のコマンドで環境変数を書き換えたら、以下のコマンドでアプリを再起動して反映させます。
```shell [サーバー]
sudo systemctl restart isucondition.go.service # アプリ(isucondition)の再起動
sudo systemctl --no-pager status isucondition.go.service # 正常に起動したか確認
```

`Active: active (running)`と表示されれば成功です。これで、ベンチマークが正常に実行できます。

## 初めての計測
改めて、ポータルからベンチマークを回しましょう！  
ベンチマークを回してる間に、サーバー上で`htop`と入力し実行しましょう。  
`htop`とは、CPUやメモリをどのプロセスが使っているかを見る`process viewer`です。環境に入っていない場合は`top`でも確認できます。  
![](../chapter-3/4-img/img_3.png)
左上に書いてあるのが、CPU使用率です。このサーバーは2コアで、どちらもフルに動いていますね。  
ベンチマークが走っている証です。  
CPUの所をクリックすると、CPU使用率の高い順にプロセスがソートされます。  
画像では、1番上のmysqlプロセスが145%ものCPUを使っていますね。2番目がアプリケーションで50%です。  
データベースがボトルネックの候補になっていそうだと分かります。ただし、CPU使用率だけでは断定できないので、後の章でログも見て確かめていきます。  
`htop`は、`q`キーで終了できます。

## 初めてのスコア
ベンチマークが終わると、スコアが出てきます。
```
15:14:03.477555 ===> PREPARE 
15:14:09.083600 ===> LOAD 
15:14:09.083740 score: 0(0 - 0) : Score 
15:14:09.083748 deduction: 0 / timeout: 0 
15:14:12.084564 score: 1159(1160 - 1) : pass 
15:14:12.084581 deduction: 0 / timeout: 13 
15:14:14.084398 ユーザーは増えませんでした 
15:14:15.084653 score: 1426(1428 - 2) : pass 
15:14:15.084670 deduction: 0 / timeout: 21 
15:14:18.085024 score: 1928(1930 - 2) : pass 
15:14:18.085041 deduction: 0 / timeout: 21 
15:14:19.084970 ユーザーは増えませんでした 

(省略)

ReadCriticalCondition: 187 
15:15:09.087314 score: 9372(9376 - 4) : pass 
15:15:09.087325 deduction: 0 / timeout: 49
```
初期状態でのスコアは9372点でした！ようやくISUCONが始まりましたね！

途中のスコアも何度も出ますが、見るのは**最後の 2 行**だけです。

- `score: 9372(9376 - 4)`: 9376 点取って、4 点引かれて、9372 点
- `pass`: 成功。`fail`なら 0 点です
- `deduction`: 間違ったレスポンスなどで、減点された回数
- `timeout: 49`: 時間内に返せなかった回数。10 回で 1 点引かれます

**このスコアをメモしておきましょう。** ここからどれだけ伸ばせるかの、スタート地点です！  
スコアはサーバーの性能で変わるので、この教材と同じ点数にならなくても大丈夫です。

:::tip 点数が1000点前後から上がらないとき
`~/env.sh`の`isucondition-1.t.isucon.dev`の数字が、使っているサーバーの番号と違うかもしれません。`nano ~/env.sh`で直したら、次のコマンドで反映させてください。
```shell [サーバー]
sudo systemctl restart isucondition.go.service
```
:::
