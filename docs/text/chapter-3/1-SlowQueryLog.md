# スロークエリログ (pt-query-digest)
スロークエリログを解析することで、実行に時間がかかっているクエリを見つけ出します。

## スロークエリログの設定

MySQLには実行時間が長いSQLクエリを記録するスロークエリログ機能があり、これはボトルネックの特定に役立ちます。  
しかし、デフォルトではこの機能はOFFです。ONにするために、サーバー上の設定ファイル`/etc/mysql/mariadb.conf.d/50-server.cnf`を編集しましょう。
```:line-numbers=64{2,3,13}
# Enable the slow query log to see queries with especially long duration
#slow_query_log_file    = /var/log/mysql/mariadb-slow.log
#long_query_time        = 10
#log_slow_rate_limit    = 1000
#log_slow_verbosity     = query_plan
#log-queries-not-using-indexes

(省略)

# This group is only read by MariaDB servers, not by MySQL.
# If you use the same .cnf file for MySQL and MariaDB,
# you can put MariaDB-only options here
[mariadb]

# This group is only read by MariaDB-10.3 servers.
```
とても長いファイルですが、65 行目の近くにスロークエリログの設定があります。  
`slow_query_log_file`と`long_query_time`の先頭にある`#`を削除し、`long_query_time`を`0`に変更します。  
また、`[mariadb]`の下に`slow_query_log`を追加します。  
念のため、編集前の設定をコピーしておきましょう。
```shell
sudo cp /etc/mysql/mariadb.conf.d/50-server.cnf /etc/mysql/mariadb.conf.d/50-server.cnf.bak
```
`sudo nano /etc/mysql/mariadb.conf.d/50-server.cnf`で書き換えましょう。(`vim`でも大丈夫です。)
```:line-numbers=64{2,3,13,14}
# Enable the slow query log to see queries with especially long duration
slow_query_log_file    = /var/log/mysql/mariadb-slow.log
long_query_time        = 0
#log_slow_rate_limit    = 1000
#log_slow_verbosity     = query_plan
#log-queries-not-using-indexes

(省略)

# This group is only read by MariaDB servers, not by MySQL.
# If you use the same .cnf file for MySQL and MariaDB,
# you can put MariaDB-only options here
[mariadb]
slow_query_log

# This group is only read by MariaDB-10.3 servers.
```
`slow_query_log`は、スロークエリログを有効にするかどうかの設定です。  
`slow_query_log_file`は、スロークエリログの出力先のファイル名です。  
`long_query_time`以上に実行に時間がかかったクエリが、スロークエリログとして出力されます。  
これを0にすることで、全てのクエリをスロークエリとして記録します。
:::tip 設定ファイルの探し方(MySQLの場合)
MySQLの設定ファイルは、`/etc/mysql/my.cnf ~/.my.cnf /usr/etc/my.cnf`の順番に読み込まれます。  
スロークエリログで探せばよいのは、ファイル名が`mysqld.cnf`で、その中の`[mysqld]`というセクションです。  
基本的には`/etc/mysql/my.cnf`の中身を見て、探していくと良いでしょう。  
今回はMariaDBなので、少しだけ場所が違います。
:::

## スロークエリログの確認

では、スロークエリログが有効になったかを確かめましょう。  
まず、先ほどの設定ファイルを反映するために、以下のコマンドで`MySQL`を再起動します。 
```shell
sudo systemctl restart mysql
```
`MySQL`を再起動したら、以下のコマンドを実行して`MySQL`に入りましょう。
```shell
mysql -u isucon -pisucon
```
`MySQL`の中で`show variables like 'slow%';`を実行し、`MySQL`のスロークエリログの設定を確認します。
```
MariaDB [(none)]> show variables like 'slow%';
+---------------------+---------------------------------+
| Variable_name       | Value                           |
+---------------------+---------------------------------+
| slow_launch_time    | 2                               |
| slow_query_log      | ON                              |
| slow_query_log_file | /var/log/mysql/mariadb-slow.log |
+---------------------+---------------------------------+
3 rows in set (0.001 sec)
```
上の6行目を見ると、`slow_query_log`が`ON`になっています。  
これでスロークエリログが有効になりました！(`exit`で抜けられます。)  

## スロークエリを解析するツールを導入する

今回は`pt-query-digest`というツールを使います。  
以下のコマンドを実行して、`pt-query-digest`をインストールしましょう。
```shell
mkdir -p ~/tools
cd ~/tools
wget https://github.com/percona/percona-toolkit/archive/refs/tags/v3.6.0.tar.gz
tar zxvf v3.6.0.tar.gz
sudo install ./percona-toolkit-3.6.0/bin/pt-query-digest /usr/local/bin
pt-query-digest --version
```
最後の`pt-query-digest --version`でバージョンが表示されれば成功です！  
`pt-query-digest`は、スロークエリログを解析して、どのクエリが遅いのかをいい感じに表示して教えてくれるツールです。

## 実際に計測し、スロークエリログを解析する

まずは、再度ベンチマークを回してスロークエリログを取得しましょう。  
```
17:17:47.960023 score: 8139(8142 - 3) : pass
17:17:47.960034 deduction: 0 / timeout: 38
```

ログを取っている分少しだけスコアが下がりましたね。  
:::tip 計測はログを出力する分、パフォーマンスが落ちる
計測は非常に有用で必須ですが、ログを取る分余分に処理が走るので、パフォーマンスが落ち、スコアが少し下がります。  
なので、競技の終わりが近づいてきてガチで点数を狙いに行くときに、全てのログをオフにするなどをするのが一般的です。
:::
では、以下のコマンドを実行して、`pt-query-digest`でスロークエリログを解析してみましょう。  
(Reading from STDIN ... で硬直していたら失敗しているので、`Ctrl + C`で終了してコマンドを確認してください。)  
```shell
sudo pt-query-digest /var/log/mysql/mariadb-slow.log
```
長い結果が出てきますが、全部読まなくて大丈夫です！見る所は、このあと説明します。

:::tip とても長い`INSERT`が出てきて読みにくいとき
初期データを入れるクエリが混ざっています。次のようにすると、2000文字以下のクエリだけを集計できます。
```shell
sudo pt-query-digest --filter 'length($event->{arg}) <= 2000' /var/log/mysql/mariadb-slow.log
```
:::

## スロークエリログの解析結果のまとめを見る
`pt-query-digest`の出力の最初の方に、以下のような結果が表示されています。
```
# Profile
# Rank Query ID                            Response time  Calls  R/Call V/
# ==== =================================== ============== ====== ====== ==
#    1 0x931A992E852C61FC6D46141A39DEF4FE  186.9350 40.7%   5490 0.0341  0.05 SELECT isu_condition
#    2 0x9C6C682008AE0D08F3E2A0049B030C70  102.3632 22.3%   1349 0.0759  0.03 SELECT isu_condition
#    3 0x8155B89FFD74A9D523D19AC409FD97AF   73.2049 15.9%   1623 0.0451  0.05 SELECT isu_condition
#    4 0xFFFCA4D67EA0A788813031B8BBC3B329   37.6837  8.2%   8151 0.0046  0.00 COMMIT
#    5 0x5F580A12ADA1633C9634298BE5BD9422   26.1556  5.7%    387 0.0676  0.03 SELECT isu_condition
#    6 0xDA556F9115773A1A99AA0165670CE848   14.1709  3.1% 101977 0.0001  0.00 ADMIN PREPARE
# MISC 0xMISC                               18.8304  4.1% 203664 0.0001   0.0 <90 ITEMS>
```
これは、スロークエリログの中で実行時間が長い順にクエリを並べ、簡潔にまとめたものです。  
主に重要な情報は3つで、`Response time`, `Calls`, `SELECT isu_condition`です。1番上のクエリを例に見てみましょう。  
`Response time`の`186.9350`が実行時間で、全体の実行時間の`40.7%`を占めています。  
`Calls`の`5490`がこのクエリが実行された回数です。  
最後の`SELECT isu_condition`が、実際に実行されたクエリの概要で、このクエリは`isu_condition`テーブルからデータを取得するクエリだと分かります。  
このクエリだけで全体の`40.7%`を占めているので、このクエリを改善することで、全体のパフォーマンスも向上しそうですね。  
また、`Calls`は`5490`とそこまで多くないのに、時間がかかっていることから、1回のクエリの実行時間が長いことが分かりますね。    

:::tip `COMMIT`が 1 位になったら
サーバーのディスクが遅いと、`COMMIT`が 1 位になることがあります。`COMMIT`はあとの章で改善するので、まずは`SELECT`の中で一番上のクエリを見ましょう。
:::

## 1クエリの詳細を見る
先ほどの`pt-query-digest`の出力結果の後半部分は、以下のような一つのクエリの分析結果が、繰り返される形で構成されています。以下は`Query 1`の分析結果です。
```
# Query 1: 88.55 QPS, 3.02x concurrency, ID 0x931A992E852C61FC6D46141A39DEF4FE at byte 107969301
# Scores: V/M = 0.05
# Time range: 2024-11-15 17:16:47 to 17:17:49
# Attribute    pct   total     min     max     avg     95%  stddev  median
# ============ === ======= ======= ======= ======= ======= ======= =======
# Count          1    5490
# Exec time     40    187s     6us   372ms    34ms   122ms    41ms    16ms
# Lock time     10   269ms       0    14ms    49us    47us   434us     8us
# Rows sent     64   1.32M       0   1.61k  251.90   1.20k  374.68   69.19
# Rows examine  49  93.54M       0  74.42k  17.45k  62.55k  19.18k   8.06k
# Rows affecte   0       0       0       0       0       0       0       0
# Bytes sent    36 208.95M     589 256.38k  38.97k 182.98k  57.78k  10.80k
# Query size     2 616.55k     115     115     115     115       0     115
# Boolean:
# QC hit         5% yes,  94% no
# String:
# Databases    isucondition
# Hosts        localhost
# Users        isucon
# Query_time distribution
#   1us  #
#  10us  #####
# 100us  #########
#   1ms  ##################################
#  10ms  ################################################################
# 100ms  ############
#    1s
#  10s+
# Tables
#    SHOW TABLE STATUS FROM `isucondition` LIKE 'isu_condition'\G
#    SHOW CREATE TABLE `isucondition`.`isu_condition`\G
# EXPLAIN /*!50100 PARTITIONS*/
SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = '9bf796ff-623a-4f24-8f67-464870ad60f8' ORDER BY timestamp DESC\G
```
長々と書いてありますが、7, 8 行目の`total`の部分に先ほど見たまとめと同じ情報(`187s`)があります。  

ここで重要なのは、`Rows examine`です。これは、クエリに対してレスポンスを返すまでに**走査した行数のことです。**  
データベース君は、求められた条件にマッチする値を返すために、テーブルの行を見ていきます。この**走査した行数**とは、クエリを実行する際に、どれだけの行を見たかということです。  
`Rows examine`が多いということは、データベース君がたくさんの行を見ているということです。たくさんの行を見るということは、それだけ時間がかかります。  

対して`Rows sent`は、クエリに対してレスポンスとして返した実際の行数です。今回のような単純なクエリでは、`Rows examine`が`Rows sent`に近いほど、無駄なく探せています。  
今回の例を見てみると、9354万行も走査しているのに、132万行しか返していないことが分かります。探索の効率がかなり悪いですね。  

データベースには、この`Rows examine`を極力少なくするために、**Index**というテーブルへの処理を高速化するためのデータ構造が用意されています。これを活用することで改善できそうです。  

また、最後らへんの行には、実際に実行されたクエリの例や、クエリに関する情報を集めるのに役立つコマンドが書かれています。`MySQL`の基本的なコマンドも少し書いておきます。
```shell
mysql -u isucon -pisucon
SHOW databases; # データベース一覧を表示(基本コマンド)
USE isucondition; # データベースを選択(基本コマンド)
SHOW tables; # テーブル一覧を表示(基本コマンド)
SHOW CREATE TABLE `isu_condition`\G # テーブルの構造を表示
EXPLAIN SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = '9bf796ff-623a-4f24-8f67-464870ad60f8' ORDER BY timestamp DESC\G # 自分の結果に出たクエリで試してみよう
```
:::details SHOW CREATE TABLE `isucondition`.`isu_condition`\G 出力結果
```
MariaDB [isucondition]> SHOW CREATE TABLE `isucondition`.`isu_condition`\G
*************************** 1. row ***************************
       Table: isu_condition
Create Table: CREATE TABLE `isu_condition` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `jia_isu_uuid` char(36) NOT NULL,
  `timestamp` datetime NOT NULL,
  `is_sitting` tinyint(1) NOT NULL,
  `condition` varchar(255) NOT NULL,
  `message` varchar(255) NOT NULL,
  `created_at` datetime(6) DEFAULT current_timestamp(6),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=74562 DEFAULT CHARSET=utf8mb4
1 row in set (0.000 sec)
```
:::
上記の出力で、注目するべきは、`KEY`の行です。`KEY`の行には、テーブルに貼られているIndexの情報が書かれています。  
今回は、`KEY`という行が存在しなくて、`PRIMARY KEY`のみが存在しています。`PRIMARY KEY`は、テーブルの行を一意に識別するためのIndexです。  
`KEY`という行が存在しないという事は、他にIndexは貼られていないので、`Rows examine`が多いのは、Indexがないことが原因かもしれません。  
:::details `EXPLAIN SELECT ...` 出力結果
```
MariaDB [isucondition]> EXPLAIN SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = '9bf796ff-623a-4f24-8f67-464870ad60f8' ORDER BY timestamp DESC\G
*************************** 1. row ***************************
           id: 1
  select_type: SIMPLE
        table: isu_condition
         type: ALL
possible_keys: NULL
          key: NULL
      key_len: NULL
          ref: NULL
         rows: 73961
        Extra: Using where; Using filesort
1 row in set (0.000 sec)
```
:::
上記の出力で注目するべきは、またもや`key`の行です。`key`の行には、クエリを実行する際に、どのIndexを使っているかが書かれています。  
また、同じように重要なのは、`Extra`の行です。`Extra`の行には、クエリを実行する際に、どのような処理をしているかが書かれています。  
ここでは、`Using where; Using filesort`と書いてありますね。これは、`where`句を使っていることと、`filesort`を使っていることを示しています。  
また、`type`の行には、`ALL`と書いてあります。`ALL`とは、全行を走査していることを示しています。これこそが遅い原因ですね！  
`where`句に対して`Index`を貼ることで、毎回全行を走査することなく、条件に合致する行を高速に取得できるようになり、改善することができそうです！  
このように、計測をしてボトルネックを見つけ、なぜ遅いのかを理解し、改善するための方針を立てることが重要です！

## スロークエリログの解析結果から改善する
ISUCONの一番最初の改善として多いのが、「`Index`を貼る」です。  
先ほどの説明の通り、`Index`とは、テーブルへの処理を高速化するためのデータ構造の事で、`Index`を用いることでデータベーステーブルのすべての行を検索しなくても、検索条件に合致する行を高速に取得できるようになります。  
参考: [Index](https://dev.mysql.com/doc/refman/8.0/en/optimization-indexes.html)  
このクエリを見てみましょう。  
``SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = '9bf796ff-623a-4f24-8f67-464870ad60f8' ORDER BY timestamp DESC\G``  
`WHERE`で`jia_isu_uuid`を指定しているので、`jia_isu_uuid`に対して`Index`を貼ることで、`jia_isu_uuid`が一致する行を高速に取得できるようになります。

今回は、毎回ベンチマークが実行されるたびに`sql/0_Schema.sql`の中のSQL文が実行されるので、ここに`Index`を貼る SQL 文を追加しましょう。(これはアプリケーションのコードを読むとわかります。)  
```sql
ALTER TABLE isu_condition ADD INDEX jia_isu_uuid_index (jia_isu_uuid);
```
自分のPC上のエディタで`sql/0_Schema.sql`の末尾に追加して、`commit`と`push`をします。そのあと、サーバー側で`pull`して反映させましょう。  
```shell
# 自分のPC上で sql/0_Schema.sql を編集した後、自分のPC上で以下のコマンド
git add sql/0_Schema.sql
git commit -m ":zap: isu_condition の jia_isu_uuid に INDEX を追加"
git push origin main

# ISUCONサーバー側で
cd ~/webapp
git pull --ff-only
```
反映できたら、もう一度計測しましょう。ログファイルには前のベンチマークのログが残っているので、**先にログを空にします**。
```shell
sudo truncate -s 0 /var/log/mysql/mariadb-slow.log
```
それでは、ベンチマークを回しましょう！すると...  
```
17:53:04.796112 score: 18868(18870 - 2) : pass
17:53:04.796122 deduction: 0 / timeout: 22
```
スコアが2倍に伸びました！！！うおおおおおおおおおおおおおおおおおおおおおおおおおお！！！！！  
ボトルネックを改善すると、より高速で処理できるようになり、リクエストを沢山さばけるようになるため、スコアが一気に上がりました！  
スコアが伸びると、嬉しい！！！楽しい！！！！！この調子で、どんどんボトルネックを発見し改善していきましょう！！！

## 次のボトルネックを探す
さて、次のボトルネックを探してみましょう！解析結果は、あとで比べられるように`~/log`に保存しておきます。
```shell
mkdir -p ~/log
sudo pt-query-digest /var/log/mysql/mariadb-slow.log > ~/log/$(date +mysql-slow.log-%m-%d-%H-%M -d "+9 hours")
cd ~/log && less $(ls -t mysql-slow.log-* | head -n 1) # 最新の結果を表示。qキーで終了
```
```
# Query 1: 201.20 QPS, 0.99x concurrency, ID 0x931A992E852C61FC6D46141A39DEF4FE at byte 122018329
# Attribute    pct   total     min     max     avg     95%  stddev  median
# ============ === ======= ======= ======= ======= ======= ======= =======
# Count          2   12273
# Exec time     29     60s     6us    96ms     5ms    21ms     8ms     2ms
# Rows sent     66   3.89M       0   1.70k  332.60   1.20k  414.35   97.36
# Rows examine  53   7.47M       0   3.39k  638.34   2.38k  804.14  174.84
SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = 'e9acc7bf-883b-42c6-8f2a-6a33f0c1b55a' ORDER BY timestamp DESC\G
```

おや？先ほどと同じクエリがまだ1位のようです。情報を見ていきましょう。  
9354万行も走査していたのが、747万行の走査に減っています。`Rows examine`が減っているので、`Index`が効いていることが分かります。  
実際、先ほどは1回のクエリ当たり平均 34 msだったのが、今回は 5 msになっています。7倍の高速化に成功していますね！  
しかし、まだボトルネックとなっているので、改善したいですね。先ほどと同じように解析していきます。  

```
MariaDB [isucondition]> explain SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = 'e9acc7bf-883b-42c6-8f2a-6a33f0c1b55a' ORDER BY timestamp DESC\G
*************************** 1. row ***************************
           id: 1
  select_type: SIMPLE
        table: isu_condition
         type: ref
possible_keys: jia_isu_uuid_index
          key: jia_isu_uuid_index
      key_len: 144
          ref: const
         rows: 1542
        Extra: Using index condition; Using where; Using filesort
1 row in set (0.000 sec)
```
`key`の行には、`jia_isu_uuid_index`があり、先ほど追加した`Index`が使われていることが分かります。今回注目したいのは`Using filesort`です。  
`Using filesort`は、Indexの順番をそのまま使うのではなく、`MySQL`が追加のソート処理を行っていることを示しています。  
ここで、**複合インデックス**というものを使うと、`jia_isu_uuid`と`timestamp`の両方に対して`Index`を貼ることができ、`WHERE`句と`ORDER BY`句の両方で高速化できます。  
`sql/0_Schema.sql`に先ほど追加した行を、次の行に書き換えましょう。
```sql
ALTER TABLE isu_condition ADD INDEX jia_isu_uuid_timestamp_index (jia_isu_uuid, timestamp);
```
```shell
# 自分のPC上で sql/0_Schema.sql を編集した後、自分のPC上で以下のコマンド
git add sql/0_Schema.sql
git commit -m ":zap: isu_condition の jia_isu_uuid と timestamp に 複合INDEX を追加"
git push origin main

# ISUCONサーバー側で
cd ~/webapp
git pull --ff-only
sudo truncate -s 0 /var/log/mysql/mariadb-slow.log
```
ベンチマークを回します。
```
18:50:20.618884 score: 20824(20826 - 2) : pass
18:50:20.618895 deduction: 0 / timeout: 21
```

少しスコアが伸びましたが、思っているより伸びませんでした。先ほどと同じように、結果を解析してみましょう。  

```
# Profile
# Rank Query ID                            Response time Calls  R/Call V/M
# ==== =================================== ============= ====== ====== ===
#    1 0x931A992E852C61FC6D46141A39DEF4FE  43.5059 33.7%  16431 0.0026  0.01 SELECT isu_condition
#    2 0xFFFCA4D67EA0A788813031B8BBC3B329  36.4300 28.2%   9298 0.0039  0.00 COMMIT
#    3 0xB8B32624C3268C0925657C305C0ED778  14.3355 11.1%  74590 0.0002  0.00 INSERT isu_condition
#    4 0x9C6C682008AE0D08F3E2A0049B030C70  13.1944 10.2%   3246 0.0041  0.00 SELECT isu_condition
#    5 0xDA556F9115773A1A99AA0165670CE848  12.3725  9.6% 140228 0.0001  0.00 ADMIN PREPARE
#    6 0x5F580A12ADA1633C9634298BE5BD9422   3.1293  2.4%    854 0.0037  0.00 SELECT isu_condition
# MISC 0xMISC                               6.1706  4.8% 195274 0.0000   0.0 <90 ITEMS>

# Query 1: 273.85 QPS, 0.73x concurrency, ID 0x931A992E852C61FC6D46141A39DEF4FE at byte 136761106
# Attribute    pct   total     min     max     avg     95%  stddev  median
# ============ === ======= ======= ======= ======= ======= ======= =======
# Count          3   16431
# Exec time     33     44s     5us    77ms     3ms    11ms     4ms     1ms
# Rows sent     67   5.10M       0   1.74k  325.40   1.20k  400.66   97.36
# Rows examine  67   5.09M       0   1.74k  324.68   1.20k  400.73   97.36
SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = 'f1088bda-bd87-4871-81b6-636fc85d36c9' ORDER BY timestamp DESC\G
```
```
MariaDB [isucondition]> explain SELECT * FROM `isu_condition` WHERE `jia_isu_uuid` = 'f1088bda-bd87-4871-81b6-636fc85d36c9' ORDER BY timestamp DESC\G
*************************** 1. row ***************************
           id: 1
  select_type: SIMPLE
        table: isu_condition
         type: ref
possible_keys: jia_isu_uuid_timestamp_index
          key: jia_isu_uuid_timestamp_index
      key_len: 144
          ref: const
         rows: 1304
        Extra: Using where
1 row in set (0.001 sec)
```
Extraに`Using filesort`がなくなりました。`ORDER BY`句で指定されたカラムに対しても`Index`を貼ることで、`Using filesort`を回避できていることが分かります。  
また、`Rows examine`がさらに減っているので、`Index`が効いていることが分かります。`Rows examine`と`Rows sent`がほとんど同じ値になっていて効率的に探索できていますね。  
探索は効率良く出来ているのにも関わらず、ボトルネックとなっている原因は、`Calls`が多いためですね。`Calls`が多いということは、同じクエリが何度も実行されているということです。  
アプリケーション側で、1回で一気に取れるデータをループ処理で何回も取得しているなど、効率の悪い処理が行われている可能性があります。  
というわけで、ボトルネックがアプリケーション側にある可能性が高いので、次のページでアプリケーション側の計測を行ってみましょう！

:::tip `ADMIN PREPARE`って何？（発展）
Go からクエリを実行するたびに、先に「準備」の通信をしている回数です。`140228`回も呼ばれています。

データベースに接続するときの文字列に`&interpolateParams=true`を追加すると、この通信をなくせます。  
[変更の例](https://github.com/pikachu0310/isucon-workshop-2023/commit/953cfb75069903f9b4e5882337c317eb249bd7cd) / [go-sql-driver の説明](https://github.com/go-sql-driver/mysql#interpolateparams)
:::

## 計測すると...？
ベンチマークの実行中に`htop`を見てみると、データベースよりもアプリケーションの方が圧倒的にボトルネックになっていそうです。なので、データベースの改善は一旦終わりにして、アプリケーションの改善に移りましょう。  
次のページで、アクセスログを解析してみましょう！
