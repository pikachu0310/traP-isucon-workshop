# 実習の前に用意するもの

ここからは、実際にサーバーを触っていきます！  
サーバーには、自分の PC から入って作業します。途中で止まらないように、次の 4 つを用意しましょう。

[Web エンジニアになろう講習会](https://traptitech.github.io/naro-text/)を受けた人は、だいたい揃っているはずです。[確認](#check)まで飛ばして大丈夫です。

## 用意するもの

### 1. ターミナル

コマンドを打つための画面です。

- Windows: WSL を入れて、`Ubuntu`を開きます。（[WSL の入れ方](https://pg-basic.trap.show/text/chapter-0/enviroment/windows.html)）
- Mac: 最初から入っている`ターミナル`を開きます。

この教材の「自分の PC」で実行するコマンドは、全部ここで打ちます。

### 2. エディタ

コードを書き換えるときに使います。何でも良いですが、迷ったら [VS Code](https://code.visualstudio.com/download) を入れましょう。  
Go の[拡張機能](https://marketplace.visualstudio.com/items?itemName=golang.Go)も入れておくと、書き間違えた所に赤い線が出るので便利です。

### 3. Git

変更を記録するツールです。初めて使う人は、自分の名前とメールアドレスを設定しておきましょう。
```shell [自分の PC]
git config --global user.name "YOUR_NAME"
git config --global user.email "YOUR_EMAIL"
```

### 4. GitHub のアカウントと SSH 鍵

**一番大事です！** この実習では、GitHub に登録した鍵を使ってサーバーに入ります。鍵がないと、サーバーに入れません。

まだ登録していない人は、[SSH 鍵の登録](https://traptitech.github.io/naro-text/chapter1/dicts/ssh/0_index.html)を見ながら登録しましょう。

## 確認しよう {#check}

自分の PC のターミナルで、次のコマンドを実行します。
```shell [自分の PC]
git --version
git config user.name
git config user.email
ssh -T git@github.com
```
```
git version 2.43.0
（自分の名前）
（自分のメールアドレス）
Hi （自分の GitHub ID）! You've successfully authenticated, but GitHub does not provide shell access.
```
最後に`Hi`と出れば、準備完了です！`Are you sure you want to continue connecting`と聞かれたら、`yes`と入力してください。

:::details うまくいかないとき
- `git: command not found`: Git が入っていません。Windows（WSL）は`sudo apt update && sudo apt install -y git`、Mac は`xcode-select --install`で入ります。
- 名前やメールアドレスが表示されない: 上の「3. Git」の設定をしましょう。
- `Permission denied (publickey)`: 鍵が登録されていません。上の「4. GitHub のアカウントと SSH 鍵」に戻りましょう。
:::

## コマンドを実行する場所

実習では、**自分の PC** で打つコマンドと、**サーバーの中**で打つコマンドの両方が出てきます。  
コードの上に、どちらで実行するのかを書いてあるので、打つ前に確認しましょう。

```shell [自分の PC]
hostname
```
```shell [サーバー]
hostname
```

今どちらにいるのかは、ターミナルの左側を見れば分かります。`isucon@ip-...`と表示されていたら、サーバーの中です。`exit`で自分の PC に戻れます。

:::tip ターミナルを 2 つ開いておくと楽
1 つは自分の PC、もう 1 つはサーバーに入れておくと、何度も入り直さなくて済みます。
:::
