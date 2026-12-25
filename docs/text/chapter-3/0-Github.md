<script setup>
import FlowDiagram from '../../.vitepress/components/FlowDiagram.vue'

const steps = [
  { name: '自分の PC', role: 'コードを書き換える', note: '送る', value: 'git push' },
  { name: 'GitHub', role: 'コードと変更の記録を置く' },
  { name: 'サーバー', role: 'アプリケーションを動かす', note: '取り込む', value: 'git pull' },
]
</script>

# GitHubを活用する

いよいよ改善に入ります！その前に、コードを GitHub で管理できるようにしましょう。  
このページが終わると、次の流れでコードを直せるようになります。

<FlowDiagram label="コードを直すときの流れ" :steps="steps" />

サーバーの中のファイルを直接書き換えると、間違えたときに元に戻せず、数時間の努力が水の泡になることもあります。GitHub に置いておけば、いつでも前の状態に戻せますし、いつものエディタで編集できます。

:::tip Git の言葉
- `commit`: 今の状態を、メモを付けて記録する。記録した所には、あとで戻れます
- `push`: 記録を GitHub に送る
- `pull`: GitHub から新しい記録を取り込む
:::

## 1. サーバー用の鍵を作る
サーバーから GitHub に接続するための鍵を作ります。サーバーに入って、以下のコマンドを実行してください。
```shell [サーバー]
install -d -m 700 ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy_key -N ""
cat >> ~/.ssh/config <<'EOL'
Host github.com
  HostName github.com
  IdentityFile ~/.ssh/github_deploy_key
  IdentitiesOnly yes
  User git
EOL
chmod 600 ~/.ssh/config
cat ~/.ssh/github_deploy_key.pub
```
最後に表示された、`ssh-ed25519`から始まる 1 行が**公開鍵**です。次の手順で使うので、丸ごとコピーしておきましょう。

## 2. GitHub にリポジトリを作って、鍵を登録する
https://github.com/new を開いて、新しいリポジトリを作ります。`Repository name`は、`isucon-practice`のように好きな名前を付けてください。

- **Private を選ぶ**（忘れずに！）
- `Add README`や`.gitignore`は、何も追加しない

:::danger 本番は必ず Private にする
競技中に、問題のソースコードを誰でも見られる場所に置くと、失格になる可能性があります。練習でも、Private で作る癖を付けておきましょう。（[ISUCON11 予選レギュレーション](https://isucon.net/archives/55854734.html)の禁止事項）
:::

リポジトリを作ったら、`Settings`から`Deploy keys`を選択し、`Add deploy key`を押します。
![](0-img/img.png)
Key の欄に、先ほどコピーした公開鍵を貼り付けます。Title は何でも良いです。  
**Allow write access** にチェックを入れて(忘れずに！)`Add key`を押します。
![](0-img/img-1.png)

サーバーから接続できるか確認しましょう。`Are you sure ...?`と聞かれたら、`yes`と入力します。
```shell [サーバー]
ssh -T git@github.com
```
`Hi （自分のリポジトリ名）! You've successfully authenticated, but GitHub does not provide shell access.`と返ってきたら成功です。

## 3. サーバーのコードを GitHub に上げる
アプリケーションは、`~/webapp`に入っています。
```
/home/isucon/webapp/
├── go        # Go のソースコード
├── sql       # データベースのテーブルの定義と、初期データ
├── public    # js や css、画像などのファイル
└── (省略)    # Python や Rust など、ほかの言語のソースコード
```
改善に使うのは`go`と`sql`なので、この 2 つを上げます。

まず、自分の名前とメールアドレスを設定します。**自分のものに置き換えて**から実行してください。
```shell [サーバー]
cd ~/webapp
git init
git config user.name "YOUR_NAME"
git config user.email "YOUR_EMAIL"
```
次に、ファイルを選んで、上げるものを確認します。
```shell [サーバー]
git add .gitignore go sql
git status
```
`Changes to be committed`に、`go/main.go`や`sql/0_Schema.sql`があれば大丈夫です。`Untracked files`に、ほかのフォルダが並んでいても問題ありません。

:::tip 大きいファイルは上げない
`go/isucondition`（コンパイルしたアプリ）と`sql/1_InitData.sql`（初期データ）は大きいので、GitHub には上げません。今回は最初から`.gitignore`に書いてあるので、`git status`にも出てきません。  
ほかの問題では書いていないこともあります。`du -sh ~/webapp/*/*`で、大きいファイルを探しましょう。
:::

問題なければ、GitHub に上げます。`YOUR_ACCOUNT/YOUR_REPOSITORY`は、自分のリポジトリに置き換えてください。
```shell [サーバー]
git commit -m ":tada: Initial commit"
git branch -M main
git remote add origin git@github.com:YOUR_ACCOUNT/YOUR_REPOSITORY.git
git push -u origin main
```
自分のリポジトリをブラウザで開いて、`go`と`sql`が表示されれば成功です！

:::warning `~`（ホームディレクトリ）で`git init`しない
`~`には、秘密鍵の入った`.ssh`があります。必ず`~/webapp`で`git init`しましょう。
:::

## 4. 自分の PC に持ってくる
ここからは、**自分の PC** です。リポジトリを持ってきて、エディタで開きましょう。
```shell [自分の PC]
git clone git@github.com:YOUR_ACCOUNT/YOUR_REPOSITORY.git
cd YOUR_REPOSITORY
code .
```
VS Code が開いて、`go/main.go`が見えれば成功です。これからは、このファイルを書き換えていきます。

## 5. 書き換えて、サーバーに反映させてみる
最後に、一周試してみましょう。エディタで`README.md`を作って、好きなことを書いて保存します。

書けたら、GitHub に送ります。
```shell [自分の PC]
git add README.md
git commit -m ":memo: README.mdを追加"
git push
```
サーバーで取り込みます。
```shell [サーバー]
cd ~/webapp
git pull --ff-only
cat README.md
```
自分で書いた内容が表示されれば、成功です！これで、サーバーの中のファイルを直接編集しなくてよくなりました！

:::details README には、よく使う情報を書いておくと便利
```markdown
# ISUCON11予選
## リンク
- [当日マニュアル](https://github.com/isucon/isucon11-qualify/blob/main/docs/manual.md)
- [アプリケーションマニュアル](https://github.com/isucon/isucon11-qualify/blob/main/docs/isucondition.md)
- [PISCON Portal](https://piscon.trap.jp/)

## よく使うファイルの場所
- /home/isucon/env.sh: 環境変数の設定ファイル
- /etc/nginx/nginx.conf: nginx の設定ファイル
- /etc/mysql/mariadb.conf.d/50-server.cnf: データベースの設定ファイル
- /etc/systemd/system/isucondition.go.service: アプリケーションのサービスの設定ファイル
```
:::
