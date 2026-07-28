# 最後の10分で、速い構成を「提出できる構成」にする

大きな変更を重ねたあとは、今たまたま動いているだけでは困ります。競技終了時に再起動されても戻ること、初期化で3台が同じ開始状態になること、Gitに再現手順があることまで確認します。

## 3台それぞれの再起動後チェック

確認する項目は、意外と素朴です。

- nginxが`active`
- MariaDBが`active`
- Goアプリが`active`
- coordinatorからworkerのportへ到達できる
- workerのpprofは外部公開されず、`127.0.0.1`だけで待つ
- 3つのFQDNでTLS接続できる
- coordinatorの環境変数に2台のprivate IPが残っている
- worker A/Bのshard番号が重複していない
- workerのcondition専用serverがport 3000、一般APIがport 3002で待っている
- workerからcoordinatorへの最新状態push先がprivate IPのまま残っている

systemdは、Linuxでアプリを起動・監視する仕組みです。手作業で起動したプロセスは、再起動すると消えます。変更したbinaryだけでなく、unit fileと環境変数もGitからdeployできる状態にします。

## 初期化の順番

`POST /initialize`はcoordinatorが受け、2台のworkerにも初期化を依頼します。3台すべてがメモリを作り終えてから200を返します。

初期化中に次のベンチリクエストが来ると、古いメモリと新しいメモリが混ざります。そのため、初期化を1つの区切りとして扱い、失敗したworkerが1台でもあれば成功を返しません。

## 正しさの確認

最後のベンチでは、score以外に次を確認します。

| 確認        | 合格条件            |
| ----------- | ------------------- |
| benchmark   | `pass`              |
| deduction   | 0                   |
| HTTP 5xx    | 0件                 |
| workerの401 | 0件                 |
| nginx error | 新しい重大errorなし |
| service     | 3台すべてactive     |
| initialize  | timeoutせず成功     |

timeoutは0が理想ですが、ベンチは一定数を許します。件数だけでなく、利用者増加が止まった時刻と同時に増えていないかを見ます。

今回の最終確認では3台を同時にrebootし、すべてのnginx、MySQL、Goアプリが`active`へ戻りました。mainは443・3000・6060、workerは443・raw 3000・Echo 3002・6060で待ち受けていました。pprofの6060は`127.0.0.1`だけです。

最初の外部ベンチは、serviceがactiveでもinitializeへ到達できず0点でした。外部接続ができるところまで待ち、コードや設定を変えずに再試行した結果がこちらです。

```text
score: 3072854(3072906 - 52) : pass
deduction: 0 / timeout: 525
```

timeout 525は少なくありません。それでも内容不一致によるdeductionは0で、提示された1位`1,464,232`の約2.10倍です。再起動直後の失敗も残し、外部接続のready確認を提出手順へ足します。

## Gitに入れるもの、入れないもの

今回は、次のものをGitで管理しました。

- Go実装とtest
- 初期化SQL
- coordinator・workerの環境変数
- Nginx、MariaDB、systemd設定
- deploy・benchmark script
- score履歴と、判断に使った小さな要約
- 講習で見せるpprof画像

次のものはGitに入れませんでした。

- 数十MBのaccess log
- 生のpprof profile
- benchmarkの全出力
- build済みbinary
- 秘密鍵やAWS credential

生ログを全部捨てるわけではありません。手元には残し、Gitにはroute集計、pprof上位、vmstat要約、失敗を判断した数行だけを置きます。

## 最終確認プロンプト

```text
改善を止め、提出前の再現性と正しさを確認してください。

- Git差分から、必要な設定・source・scriptが揃っているか確認する
- credential、秘密鍵、巨大ログ、binaryがGit対象でないことを確認する
- 3台を順にrebootする
- 各台でnginx、MariaDB、Goアプリが自動復帰したことを確認する
- coordinatorからworkerのinternal portへ到達できることを確認する
- POST /initializeを実行し、3台のmemoryが作り直されたことを確認する
- 最終benchmarkを1回実行する
- pass、deduction、timeout、HTTP status、nginx errorを確認する
- go test、go vet、nginx -t、shell scriptのsyntax checkを行う
- deploy手順をREADMEだけから再現できるか読み直す
- 最終scoreと測定条件を履歴へ記録する

新しい高速化は入れず、失敗したら原因を直して同じ確認を最初から行ってください。
```

## 応用編で分かったこと

初期`1,284`点から始まり、1台の同居ベンチで`57,208`点、最初の3台版で`74,550`点まで来ました。その後、condition専用入口、最新状態の非同期push、activate前の仮登録へ進み、最終コードを3台再起動した後に`3,072,854`点まで来ました。deduction 0です。

最初は、slow query logで1億行の走査を見つけ、access logで静的ファイルと転送量を減らしました。pprofでは、ログ、JSON、GC、syscallへ重い処理が移っていく様子を追っています。メモリ化まで進んだあとも、仕様とテストで正しさを確認しました。

3台化した直後は同期漏れで0点でした。それを直し、リクエストのたびに最新状態を集める構成から、workerが非同期でpushする構成へ変えると、`232,407`から`575,312`へ伸びました。公式JIAの50ms待ちを読んだことで、登録直後の最初のconditionも拾えるようになりました。

286万点が出たあとには、trendを固定していないか再計測しました。途中8.8万点まで出ても、最後に回線断でfailしたベンチは成功扱いにしていません。最後は3台を再起動し、307万点とdeduction 0を再現できるところまで確認しました。

AI Agentは、数時間でかなり大きな変更まで進めました。その一方で、メモリの取りすぎや同期漏れも起こしています。そこで止められたのは、ベンチ、アクセスログ、pprof、HTTP statusを毎回確認していたからです。

AI Agentを使っても、「推測するな、計測せよ」は変わりません。むしろ実装が速いぶん、計測を根拠に大きな改善を試しやすくなりました。今回の記録を見ながら、ぜひ自分の環境でも試してみてください！

次のページでは、今回どの時点で何を頼んだのか、次の本番で使う`/goal` prompt、subagentとreasoning設定の考え方まで残します。
