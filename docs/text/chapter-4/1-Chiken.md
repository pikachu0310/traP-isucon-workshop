# 知見やメモ

素振りするなら、AWSから一瞬で環境構築できる https://github.com/matsuu/aws-isucon がめちゃくちゃ便利。

## とりあえずやればスコアが上がりそうな改善
ここにあるものも、問題や実行環境によって効き方が変わります。「とりあえず全部入れる」のではなく、現在のボトルネックに関係がありそうなものを1つずつ試し、ベンチマークの成功とスコアを確認しましょう。古い問題の差分なので、使うライブラリやミドルウェアのバージョンにも注意してください。

[個人的な秘伝のタレ](https://github.com/pikachu0310/isucon11-final-practice/compare/s2-db...app-max-connection)  
[Unix Domain Socket](https://github.com/pikachu0310/isucon11-final-practice/compare/app-max-connection...unix-domain-socket)  
[Prepared Statement を適切に使う](https://github.com/pikachu0310/isucon11-final-practice/compare/unix-domain-socket...prepare-statement)  
[jsonのエンコードをSonicライブラリで行う](https://github.com/pikachu0310/isucon11-final-practice/compare/prepare-statement...json-sonic)  
