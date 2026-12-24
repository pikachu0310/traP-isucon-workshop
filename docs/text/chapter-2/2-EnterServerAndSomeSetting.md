# サーバーに入る設定をしよう

## サーバーに入る
[インスタンス画面](https://piscon.trap.jp/instances)に行くと、サーバー情報があると思います。
<img src="./2-img/img.png" width="50%">
ターミナルを開いて、`ssh`コマンドを使ってサーバーに入ってみましょう。`パブリックIPアドレス`は、自分のサーバーのものに置き換えてください。
```shell [自分の PC]
ssh isucon@パブリックIPアドレス
```
例えば、サーバー情報に`パブリックIPアドレス: 203.0.113.10`と書いてあったら、`ssh isucon@203.0.113.10`です。

初めてのときは`Are you sure you want to continue connecting`と聞かれるので、`yes`と入力しましょう。  
ターミナルの左側が次のように変わったら、サーバーに入れています！
```
isucon@ip-192-168-0-11:~$
```
サーバーから抜けるには、`exit`コマンドを使います。

:::tip `isucon`って何？
ユーザー名です。ISUCON では、`isucon`というユーザーが用意されていることが多いです。当日はマニュアルを読んで確認しましょう。
:::

:::details サーバーに入れないとき
- `Permission denied (publickey)`と出た
  - インスタンスを作ったあとに「GitHub ID 管理」に登録した人は、インスタンスを作り直しましょう。
  - `https://github.com/自分のGitHub ID.keys`を開いて、`cat ~/.ssh/id_ed25519.pub`と同じ鍵が表示されるか確認しましょう。
  - 秘密鍵を別の場所に置いている人は、`ssh -i 秘密鍵の場所 isucon@パブリックIPアドレス`で接続します。
- `Connection timed out`と出た
  - サーバーが起動しているか、IP アドレスが合っているかを確認しましょう。サーバーを停止して起動し直すと、IP アドレスが変わることがあります。
:::

:::details パスワードなしで入れるのはなぜ？（発展）
**公開鍵認証**という仕組みを使っているからです。サーバーの`~/.ssh/authorized_keys`に公開鍵を置いておくと、それと対になる秘密鍵を持っている人だけが入れます。

PISCON では、ポータルが GitHub から公開鍵を取ってきて、自動で置いてくれています。自分で追加するときは、次のように 1 行足します。
```shell [サーバー]
install -d -m 700 ~/.ssh
echo "ssh-ed25519 AAAA...ここに追加したい公開鍵" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```
:::

## `ssh isucon1`で入れるようにする {#ssh-config}

毎回 IP アドレスを入力するのは、めんどくさいですよね。名前を付けて、`ssh isucon1`だけで入れるようにしましょう。  
1 行目の`パブリックIPアドレス`を、自分のサーバーのものに書き換えてから実行してください。
```shell [自分の PC]
IP=パブリックIPアドレス
install -d -m 700 ~/.ssh
cat >> ~/.ssh/config <<EOL

Host isucon1
  HostName $IP
  IdentityFile ~/.ssh/id_ed25519
  User isucon
EOL
chmod 600 ~/.ssh/config
```
```shell [自分の PC]
ssh isucon1
```
これで入れれば成功です！2 台目を作ったら、同じように`isucon2`を追加しましょう。

IP アドレスが変わったときや、秘密鍵を別の場所に置いているときは、`nano ~/.ssh/config`で書き換えます。
