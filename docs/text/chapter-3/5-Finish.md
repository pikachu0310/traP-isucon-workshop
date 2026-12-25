# 終了前にやること

ISUCON11 予選の最終スコアは、競技が終わったあとに、**運営が全部のサーバーを再起動して実行したベンチマーク**の点数でした。再起動して動かなくなったら、それまで何点出していても 0 点です。

終了の 30 分前になったら改善をやめて、次の 3 つを順番にやりましょう。

## 1. 計測用のログを止める

スロークエリログとアクセスログは、書き込むだけでもサーバーの力を使います。スロークエリログは、1 回のベンチマークで 200 MB を超えることもあります。もう計測しないので、止めてしまいましょう。

スロークエリログを止めます。
```shell [サーバー]
sudo sed -i 's/^slow_query_log$/#slow_query_log/' /etc/mysql/mariadb.conf.d/50-server.cnf
sudo systemctl restart mysql
```

`sudo nano /etc/nginx/nginx.conf`で、アクセスログを止めます。（[チートシート](/text/chapter-4/3-Fastest)で設定した人は、`/etc/nginx/conf.d/ltsv.conf`です。）
```nginx
access_log /var/log/nginx/access.log ltsv; // [!code --]
access_log off; // [!code ++]
```
```shell [サーバー]
sudo nginx -t
sudo systemctl reload nginx
```

ここで一度ベンチマークを回して、`pass`することを確認しましょう。スコアがあまり変わらなくても大丈夫です。練習用の環境でも、止める前と後でほとんど変わりませんでした。

## 2. 再起動しても動くか確かめる

まず、サーバーが起動したときに、自動で起動する設定になっているかを確認します。

```shell [サーバー]
systemctl is-enabled nginx mysql isucondition.go.service
```

`enabled`が 3 つ並べば成功です。`disabled`があれば、`sudo systemctl enable サービス名`を実行してください。

次に、アプリをブラウザで開いて、**椅子の画面を 1 つ表示しておきます**。そのまま、サーバーを再起動しましょう。

```shell [サーバー]
sudo reboot
```

1 分ほど待ってから、もう一度サーバーに入って確認します。

```shell [サーバー]
systemctl is-active nginx mysql isucondition.go.service
```

`active`が 3 つ並んだら、ブラウザを再読み込みします。**再起動する前と同じ内容**が表示されれば成功です！

:::warning ベンチマークより先に確認しよう
ベンチマークを実行すると、最初にデータが初期化されます。データが消えていないかは、ベンチマークの**前**に確認してください。
:::

:::details データベースを 2 台目に移した人
両方のサーバーを再起動しましょう。1 台目のデータベースは使っていないので、1 台目の`mysql`は`disabled`や`inactive`でも大丈夫です。その代わりに、2 台目の`mysql`が`enabled`と`active`になっていることを確認してください。
:::

## 3. 最後のベンチマークを回す

再起動したあとの状態で、ベンチマークを回します。`pass`していて、減点が増えていなければ完成です。  
最後の変更が GitHub に push されているかも確認しておきましょう。

:::tip 点数が下がってしまったら
残り時間が少ないときは、原因を探すよりも、**動いていた状態に戻す**ほうが安全です。戻し方は、[動かなくなったとき](./4-performance#troubleshooting)で説明しています。
:::
