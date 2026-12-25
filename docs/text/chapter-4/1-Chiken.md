# 知見やメモ

素振りするなら、AWSから一瞬で環境構築できる https://github.com/matsuu/aws-isucon がめちゃくちゃ便利。無料でやりたい人は、[1 人で練習する環境を作る](./4-PracticeAlone)を見てください。

## とりあえずやればスコアが上がりそうな改善
どれも、実際のコードの差分です。問題によって効き方が違うので、1つずつ試して、スコアを確認しましょう。

| 改善 | 何が減る？ |
| --- | --- |
| [個人的な秘伝のタレ](https://github.com/pikachu0310/isucon11-final-practice/compare/s2-db...app-max-connection) | nginx・データベース・Go の設定をまとめて変えて、接続のつなぎ直しや、ディスクへの書き込みを減らす |
| [Unix Domain Socket](https://github.com/pikachu0310/isucon11-final-practice/compare/app-max-connection...unix-domain-socket) | 同じサーバーにある nginx と Go の間の通信の手間 |
| [Prepared Statement を適切に使う](https://github.com/pikachu0310/isucon11-final-practice/compare/unix-domain-socket...prepare-statement) | クエリのたびに行う「準備」の通信（`ADMIN PREPARE`） |
| [jsonのエンコードをSonicライブラリで行う](https://github.com/pikachu0310/isucon11-final-practice/compare/prepare-statement...json-sonic) | Go が JSON を作る CPU の時間 |

このうち、接続の数、`ADMIN PREPARE`、ディスクへの書き込みは、[第 3 章の課題](/text/chapter-3/5-Challenge)でも扱っています。
