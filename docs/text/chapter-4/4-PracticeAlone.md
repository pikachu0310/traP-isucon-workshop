# 1 人で練習する環境を作る

PISCON の開催期間でなくても、同じ問題（ISUCON11 予選）のサーバーを自分で用意すれば、この教材を最後まで進められます。  
ポータルの代わりに、**コマンドでベンチマークを回す**ところだけが違います。

:::info 確かめたところ
設定とベンチマークのコマンドは、同じ構成のサーバーで動くことを確かめました。Multipass と AWS でサーバーを作る手順は、配布元の説明をもとに書いていて、まだ試せていません。うまくいかないときは、リンク先の説明を見てください。
:::

## 1. サーバーを用意する

どちらか 1 つを選びましょう。

| 方法 | お金 | 向いている人 |
| --- | --- | --- |
| [Multipass](https://multipass.run/)（自分の PC の中に、仮のサーバーを作る） | かからない | まず試したい人。メモリ 4 GB とディスク 16 GB が空いている PC が必要 |
| [aws-isucon](https://github.com/matsuu/aws-isucon)（AWS にサーバーを作る） | **かかる** | AWS を使ったことがある人 |

:::warning AWS を使うとき
サーバーは、動かしている間ずっとお金がかかります。使い終わったら必ず停止か削除をしましょう。
:::

### Multipass の場合

[Multipass](https://multipass.run/) を入れてから、次のコマンドを実行します。[cloud-init-isucon](https://github.com/matsuu/cloud-init-isucon/tree/main/isucon11q) の設定ファイルを使って、必要なものを全部入れてくれます。

```shell [自分の PC]
curl -LO https://raw.githubusercontent.com/matsuu/cloud-init-isucon/main/isucon11q/isucon11q.cfg
multipass launch --name isucon11q --cpus 2 --disk 16G --memory 4G --cloud-init isucon11q.cfg 20.04
```

時間がかかるので、途中で`timed out`と出ることがありますが、裏で作業は続いています。サーバーに入って、進み具合を見ましょう。

```shell [自分の PC]
multipass shell isucon11q
```
```shell [サーバー]
sudo tail -f /var/log/cloud-init-output.log
```

`Cloud-init ... finished`と出たら完成です。`Ctrl + C`で抜けて、`isucon`ユーザーに切り替えます。

```shell [サーバー]
sudo -i -u isucon
```

### AWS の場合

[aws-isucon の ISUCON11 予選](https://github.com/matsuu/aws-isucon/tree/main/isucon11-qualify)の説明のとおりにサーバーを作り、`ubuntu`ユーザーで入ってから、`isucon`ユーザーに切り替えます。

```shell [自分の PC]
ssh ubuntu@パブリックIPアドレス
```
```shell [サーバー]
sudo -i -u isucon
```

## 2. ベンチマークが動くように設定する

[ベンチマーカーを動かして、計測しよう](/text/chapter-2/3-StartISUCON)の「ベンチマーカーが動くように、設定をする。」を、そのままやってください。

## 3. ベンチマークを回す

教材に「ベンチマークを回しましょう」と書いてあったら、次のコマンドを実行します。1 分半ほどかかります。

```shell [サーバー]
cd ~/bench
./bench -all-addresses 127.0.0.11 -target 127.0.0.11:80 -jia-service-url http://127.0.0.1:4999
```

最後の`score:`の行が、あなたのスコアです！

`htop`や pprof は、ベンチマークを回している間に使います。**ターミナルをもう 1 つ開いて**、サーバーに入っておきましょう。

:::tip 教材より点数が低くても大丈夫
ベンチマーカーとアプリが、1 台のサーバーの力を分け合うので、点数は低めに出ます。教材の点数ではなく、**直す前の自分の点数**と比べましょう。
:::

## 4. 教材と違うところ

| 教材に書いてあること | 1 人で練習するとき |
| --- | --- |
| ポータル、GitHub ID の登録、`ssh isucon@...`（第 2 章の最初の 2 ページ） | 飛ばして、上の方法でサーバーに入る |
| ブラウザで`http://パブリックIPアドレス/`を開く | Multipass の IP アドレスは、自分の PC で`multipass info isucon11q`を実行すると分かる |
| `ssh -L 6070:localhost:6070 isucon@...`（pprof） | AWS は`ubuntu@...`で同じようにつないで、`isucon`ユーザーに切り替える。Multipass はつながなくてよいので、pprof のコマンドの`-http=localhost:6070`を`-http=0.0.0.0:6070`にして、`http://IPアドレス:6070`を開く |
| データベースを 2 台目に移す（課題 10） | 2 台目のサーバーも必要なので、飛ばしてよい |

準備ができたら、[ベンチマーカーを動かして、計測しよう](/text/chapter-2/3-StartISUCON)に進みましょう！
