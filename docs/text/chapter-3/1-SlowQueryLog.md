<script setup>
import IndexDiagram from '../../.vitepress/components/IndexDiagram.vue'
</script>

# スロークエリログ (pt-query-digest)

最初の計測です！**どの SQL に時間がかかっているのか**を調べて、データベースの一番遅いところを直しましょう。

このページだけで、**計測する → 原因を見つける → 直す → 点が上がる**を 2 周します。1 周目で、スコアが 2 倍になります！

## スロークエリログを有効にする

スロークエリログは、実行に時間がかかった SQL を記録する機能です。初期状態ではオフなので、オンにしましょう。

サーバー上で、設定ファイルをコピーしてから開きます。
```shell [サーバー]
sudo cp /etc/mysql/mariadb.conf.d/50-server.cnf /etc/mysql/mariadb.conf.d/50-server.cnf.bak
sudo nano /etc/mysql/mariadb.conf.d/50-server.cnf
```

`Ctrl + W`で`slow_query`を探すと、65 行目の近くに次の 2 行があります。先頭の`#`を消して、`long_query_time`を`0`に変えます。
```txt
#slow_query_log_file    = /var/log/mysql/mariadb-slow.log // [!code --]
#long_query_time        = 10 // [!code --]
slow_query_log_file    = /var/log/mysql/mariadb-slow.log // [!code ++]
long_query_time        = 0 // [!code ++]
```

次に、130 行目の近くにある`[mariadb]`を探して、その下に 1 行追加します。
```txt
[mariadb]
slow_query_log // [!code ++]
```

- `slow_query_log`: スロークエリログを有効にします。
- `slow_query_log_file`: ログを書き込むファイルです。
- `long_query_time`: 何秒以上かかった SQL を記録するかです。`0`にすると、**すべての SQL** を記録します。

書けたら、`Ctrl + X` → `Y` → `Enter`で保存して終わります。（[nano の使い方](/text/chapter-1/2-LinuxCommand#ファイルの編集に慣れよう)）

再起動して、設定を反映させます。
```shell [サーバー]
sudo systemctl restart mysql
mysql -u isucon -pisucon -e "show variables like 'slow_query_log%'"
```
```
+---------------------+---------------------------------+
| Variable_name       | Value                           |
+---------------------+---------------------------------+
| slow_query_log      | ON                              |
| slow_query_log_file | /var/log/mysql/mariadb-slow.log |
+---------------------+---------------------------------+
```
`slow_query_log`が`ON`になっていれば成功です。

:::tip 設定ファイルの場所は、問題によって違う
今回のデータベースは MariaDB です。MySQL の場合は、`/etc/mysql/mysql.conf.d/mysqld.cnf`の`[mysqld]`の下に書くことが多いです。見つからないときは、`/etc/mysql/my.cnf`から読み込まれているファイルを探しましょう。
:::

## 解析ツールを入れる

ログをそのまま読むのは大変なので、`pt-query-digest`で集計します。
```shell [サーバー]
mkdir -p ~/tools
cd ~/tools
wget https://github.com/percona/percona-toolkit/archive/refs/tags/v3.6.0.tar.gz
tar zxvf v3.6.0.tar.gz
sudo install ./percona-toolkit-3.6.0/bin/pt-query-digest /usr/local/bin
pt-query-digest --version
```
バージョンが表示されれば成功です。

## 計測する

ベンチマークを回しましょう。
```
17:17:47.960023 score: 8139(8142 - 3) : pass
17:17:47.960034 deduction: 0 / timeout: 38
```
ログを書き込む分だけ、少しスコアが下がりましたね。計測のログは、[競技が終わる前に止めます](./5-Finish)。

終わったら、ログを集計します。1 分くらいかかることがあるので、画面が変わらなくても待ちましょう。
```shell [サーバー]
sudo pt-query-digest /var/log/mysql/mariadb-slow.log | less
```
とても長い結果が出てきますが、全部読まなくて大丈夫です！矢印キーで動かして、`q`キーで終了します。

:::tip とても長い`INSERT`が出てきて読みにくいとき
初期データを入れる SQL が混ざっています。次のようにすると、2000 文字以下の SQL だけを集計できます。
```shell [サーバー]
sudo pt-query-digest --filter 'length($event->{arg}) <= 2000' /var/log/mysql/mariadb-slow.log | less
```
:::

## まず、一番時間のかかっている SQL を見つける

最初の方に、合計時間の長い順に並んだ表があります。（`Query ID`は、途中までにしています。）
```
# Profile
# Rank Query ID      Response time  Calls  R/Call V/M
# ==== ============= ============== ====== ====== ===
#    1 0x931A992E...  186.9350 40.7%   5490 0.0341  0.05 SELECT isu_condition
#    2 0x9C6C6820...  102.3632 22.3%   1349 0.0759  0.03 SELECT isu_condition
#    3 0x8155B89F...   73.2049 15.9%   1623 0.0451  0.05 SELECT isu_condition
#    4 0xFFFCA4D6...   37.6837  8.2%   8151 0.0046  0.00 COMMIT
#    5 0x5F580A12...   26.1556  5.7%    387 0.0676  0.03 SELECT isu_condition
#    6 0xDA556F91...   14.1709  3.1% 101977 0.0001  0.00 ADMIN PREPARE
```

見るのは、次の 3 つです。1 位の SQL を例にすると、こうなります。

| 列 | 1 位の値 | 意味 |
| --- | --- | --- |
| `Response time` | 186.9350 秒（40.7%） | 合計でかかった時間と、全体の中での割合 |
| `Calls` | 5490 回 | 実行された回数 |
| `R/Call` | 0.0341 秒 | 1 回あたりの時間 |

この SQL だけで、全体の 40.7% の時間を使っています。**ここがボトルネック**です！  
回数は 6 位の`ADMIN PREPARE`よりずっと少ないので、1 回が遅そうですね。

:::tip `COMMIT`が 1 位になったら
`COMMIT`は、書き込んだデータを確定する SQL です。サーバーのディスクが遅いと、1 位になることがあります。あとのページで改善するので、まずは`SELECT`の中で一番上の SQL を見ましょう。
:::

## なぜ遅いのかを調べる

表の下に、SQL ごとの詳しい結果が続いています。1 位の`Query 1`を見てみましょう。（大事な行だけ残しています。）
```
# Query 1: 88.55 QPS, 3.02x concurrency, ID 0x931A992E852C61FC6D46141A39DEF4FE at byte 107969301
# Attribute    pct   total     min     max     avg     95%  stddev  median
# ============ === ======= ======= ======= ======= ======= ======= =======
# Count          1    5490
# Exec time     40    187s     6us   372ms    34ms   122ms    41ms    16ms
# Rows sent     64   1.32M       0   1.61k  251.90   1.20k  374.68   69.19
# Rows examine  49  93.54M       0  74.42k  17.45k  62.55k  19.18k   8.06k
SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = '9bf796ff-623a-4f24-8f67-464870ad60f8' ORDER BY timestamp DESC\G
```

- `Rows examine`: 答えを見つけるために、**調べた行の数**
- `Rows sent`: 実際に**返した行の数**

合計で 9354 万行も調べたのに、返したのは 132 万行だけです。ほとんどの行は、見るだけ無駄だったということですね。

### EXPLAIN で、探し方を確かめる

1 位の SQL は、「ある椅子の状態を、時刻（`timestamp`）の新しい順に全部取り出す」というものです。

`EXPLAIN`を SQL の前に付けると、データベースがどうやって行を探すのかを教えてくれます。データベースに入って、自分の結果に出てきた SQL で試してみましょう。
```shell [サーバー]
mysql -u isucon -pisucon isucondition
```
```sql [データベース]
EXPLAIN SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = '9bf796ff-623a-4f24-8f67-464870ad60f8' ORDER BY timestamp DESC\G
```
```
        table: isu_condition
         type: ALL
possible_keys: NULL
          key: NULL
         rows: 73961
        Extra: Using where; Using filesort
```

- `type: ALL`: テーブルの**全部の行**を調べている
- `key: NULL`: Index を使っていない
- `rows: 73961`: 約 7 万行を調べる見込み

これが遅い原因です！[遅くなる原因](/text/chapter-1/3-WhySlow)で出てきた、「データベース君が最初から最後まで全部見ている」状態ですね。  
データベースからは、`exit`で抜けられます。

:::tip テーブルにどんな Index があるか見る
``SHOW CREATE TABLE `isu_condition`\G``を実行すると、テーブルの構造が表示されます。`KEY`で始まる行が Index です。今は`PRIMARY KEY`（`id`の Index）しかありません。
:::

## Index を貼る

この SQL は、`WHERE`で`jia_isu_uuid`を指定しています。`jia_isu_uuid`に Index を貼れば、必要な行だけを見られるようになります。

**自分の PC 上**で、`sql/0_Schema.sql`の末尾に 1 行追加しましょう。このファイルは、ベンチマークのたびに最初に実行されます。
```sql
ALTER TABLE isu_condition ADD INDEX jia_isu_uuid_index (jia_isu_uuid);
```
GitHub に push します。
```shell [自分の PC]
git add sql/0_Schema.sql
git commit -m ":zap: isu_condition の jia_isu_uuid に INDEX を追加"
git push origin main
```

**サーバー上**で pull して、前回のログを空にします。空にしないと、前のベンチマークの結果が混ざってしまいます。
```shell [サーバー]
cd ~/webapp
git pull --ff-only
sudo truncate -s 0 /var/log/mysql/mariadb-slow.log
```

それでは、ベンチマークを回しましょう！すると...
```
17:53:04.796112 score: 18868(18870 - 2) : pass
17:53:04.796122 deduction: 0 / timeout: 22
```
スコアが2倍に伸びました！！！うおおおおおおおおおおおおおおおおおおおおおおおおおお！！！！！  
ボトルネックを改善すると、リクエストを沢山さばけるようになるので、スコアが一気に上がります。  
スコアが伸びると、嬉しい！！！楽しい！！！！！この調子で、どんどん改善していきましょう！！！

## もう一度計測する

直したら、また計測です。今度は、あとで比べられるように結果を`~/log`に保存しておきます。
```shell [サーバー]
mkdir -p ~/log
sudo pt-query-digest /var/log/mysql/mariadb-slow.log > ~/log/$(date +mysql-slow.log-%m-%d-%H-%M -d "+9 hours")
less $(ls -t ~/log/mysql-slow.log-* | head -n 1)
```
同じ SQL がまだ 1 位でしたが、中身は大きく変わりました。

| | Index なし | Index あり |
| --- | ---: | ---: |
| 1 回の時間（平均） | 34 ms | 5 ms |
| 調べた行（合計） | 9354 万行 | 747 万行 |
| 返した行（合計） | 132 万行 | 389 万行 |

実行された回数は 2 倍以上に増えたのに、調べた行は 10 分の 1 以下です。Index が効いていますね！

### 並べ替えも Index に任せる

まだ 1 位なので、もう一度`EXPLAIN`してみます。
```
         type: ref
          key: jia_isu_uuid_index
         rows: 1542
        Extra: Using index condition; Using where; Using filesort
```
`key`に、さっき貼った Index が出てきました。残っているのは`Using filesort`です。これは、見つけた行を`ORDER BY`の順番に**並べ替えている**という意味です。

ここで使えるのが、**複合 Index** です。`jia_isu_uuid`と`timestamp`をセットで Index にすると、最初から時刻の順番に並んでいるので、並べ替えがいらなくなります。

<IndexDiagram />

`sql/0_Schema.sql`に追加した行を書き換えます。
```sql
ALTER TABLE isu_condition ADD INDEX jia_isu_uuid_index (jia_isu_uuid); // [!code --]
ALTER TABLE isu_condition ADD INDEX jia_isu_uuid_timestamp_index (jia_isu_uuid, timestamp); // [!code ++]
```
さっきと同じように、commit と push をして、サーバー上で pull します。ログを空にしたら、ベンチマークを回しましょう。
```
18:50:20.618884 score: 20824(20826 - 2) : pass
18:50:20.618895 deduction: 0 / timeout: 21
```
スコアが少し伸びました！`EXPLAIN`から`Using filesort`も消えています。
```
         type: ref
          key: jia_isu_uuid_timestamp_index
         rows: 1304
        Extra: Using where
```

:::tip 複合 Index は、書く順番も大事
`(jia_isu_uuid, timestamp)`は、「椅子ごとにまとめて、その中を時刻の順に並べた」索引です。逆の`(timestamp, jia_isu_uuid)`だと、1 つの椅子の行があちこちに散らばってしまいます。まずは、`WHERE`の`=`で絞り込むカラムを先に書きましょう。
:::

## 次のボトルネックはどこ？ {#next-bottleneck}

もう一度、結果を見てみます。
```
# Profile
# Rank Query ID      Response time Calls  R/Call V/M
# ==== ============= ============= ====== ====== ===
#    1 0x931A992E...  43.5059 33.7%  16431 0.0026  0.01 SELECT isu_condition
#    2 0xFFFCA4D6...  36.4300 28.2%   9298 0.0039  0.00 COMMIT
#    3 0xB8B32624...  14.3355 11.1%  74590 0.0002  0.00 INSERT isu_condition
#    4 0x9C6C6820...  13.1944 10.2%   3246 0.0041  0.00 SELECT isu_condition
#    5 0xDA556F91...  12.3725  9.6% 140228 0.0001  0.00 ADMIN PREPARE
```
1 位はまた同じ SQL ですが、調べた行と返した行は、どちらも約 510 万行になりました。探し方の無駄はもうありません。

それでも時間がかかっているのは、**何度も実行されていて、たくさんの行を返している**からです。こうなると、SQL を呼び出しているアプリケーション側を直す必要があります。

ベンチマーク中に`htop`を見ても、今度はデータベースよりアプリケーションの方が CPU を使っています。次のページで、アクセスログを解析してみましょう！

:::tip `ADMIN PREPARE`って何？（発展）
Go からクエリを実行するたびに、先に「準備」の通信をしている回数です。`140228`回も呼ばれています。

データベースに接続するときの文字列に`&interpolateParams=true`を追加すると、この通信をなくせます。[課題 4](./5-Challenge)で実際にやってみます。  
[go-sql-driver の説明](https://github.com/go-sql-driver/mysql#interpolateparams)
:::
