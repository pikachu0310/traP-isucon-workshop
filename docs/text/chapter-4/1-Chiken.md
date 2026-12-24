# 知見やメモ

素振りするなら、AWSから一瞬で環境構築できる https://github.com/matsuu/aws-isucon がめちゃくちゃ便利。

## とりあえずやればスコアが上がりそうな改善
どれも、実際のコードの差分です。問題によって効き方が違うので、1つずつ試して、スコアを確認しましょう。

[個人的な秘伝のタレ](https://github.com/pikachu0310/isucon11-final-practice/compare/s2-db...app-max-connection)  
[Unix Domain Socket](https://github.com/pikachu0310/isucon11-final-practice/compare/app-max-connection...unix-domain-socket)  
[Prepared Statement を適切に使う](https://github.com/pikachu0310/isucon11-final-practice/compare/unix-domain-socket...prepare-statement)  
[jsonのエンコードをSonicライブラリで行う](https://github.com/pikachu0310/isucon11-final-practice/compare/prepare-statement...json-sonic)  
