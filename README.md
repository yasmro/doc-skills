# doc-skills

資料を作るための Claude Code のスキル集。文章の書きっぷりと、HTML の資料（レポート・スライド）の見た目をそろえる。

## スキル

| スキル | 中身 | 状態 |
|---|---|---|
| [report-html](skills/report-html/README.md) | 調査レポートや報告資料を、決まったデザインの HTML 1 ファイルに起こす | 使える |
| [writing](skills/writing/SKILL.md) | 文章の書きっぷり（HTML・GitHub の Markdown・スライドに依らない）。natural-japanese・yomiyasu・nihongo-check を道具として使い、その上に自分の決まりを足す。技術文書と設計の説明も、このスキルで書く | 使える |
| [slide-html](skills/slide-html/README.md) | 発表用のスライドを、決まったデザインの HTML 1 ファイルに起こす。色と書体は report-html と共通 | 使える |

形は、場面に合わせて3つから選ぶ。形の決まっていない依頼（「まとめて」「資料にして」）では、writing が最初に形を選び、HTML なら report-html か slide-html に引き継ぐ。

| 形 | 合う場面 | 使うスキル |
|---|---|---|
| Markdown | エディタ・GitHub・チャット・Wiki で読む（PR の説明、README、手順書、議事録） | writing |
| HTML のページ | 1人で読む資料。図や表が多い、ほかのチームや社外に渡す | writing → report-html |
| スライド | 話しながら見せる。会議や発表で映す | writing → slide-html |

## Claude の Artifact で共有する

report-html と slide-html で作った HTML は、Claude の Artifact（claude.ai の上に置く Web ページ）にして、リンクで共有できる。Artifact には、外から読み込めるものなどに決まりがあるので、`scripts/to-artifact.mjs` で作り替えてから公開する。手順は、各スキルの SKILL.md の「Claude の Artifact にして共有するとき」にある。

- 公開先は、Claude Code にログインしているアカウントの組織になる。公開のたびには選べないので、公開の前に `claude auth status` で組織を確かめる
- 公開した直後は、自分だけが見られる。見せる範囲（組織の中・リンク）は、公開したページの共有（Share）メニューで決める

## 言語

言語は、いまは日本語だけ。英語は、書体（`shared/css/fonts-en.css`）と書き方の決まり（writing の中の言語ごとのファイル）を足して対応する予定。

## フォルダの形

```
doc-skills/
├── shared/              … スキルどうしで共通のもの。直すのはここ
│   ├── css/
│   │   ├── tokens.css   … 色・面・余白（言語に依らない）
│   │   └── fonts-ja.css … 日本語の資料の書体と字形の機能
│   ├── scripts/         … mermaid.mjs（図を描く）・seq.mjs（やり取りを 1 手ずつ見せる図）・code-colors.mjs（コードに色を付ける）・check.mjs（画像にして確かめる）・to-artifact.mjs（Artifact 用に作り替える）
│   └── reference/       … デジタル庁のデザイントークンの全体とライセンス
├── skills/
│   ├── report-html/     … 1 フォルダで完結したスキル（shared/ の写しを含む）
│   ├── slide-html/      … 同じく 1 フォルダで完結したスキル
│   └── writing/
└── scripts/build.mjs    … shared/ を各スキルに写す
```

スキルは 1 つのフォルダで完結している必要がある（Claude Code はスキルのフォルダを 1 つずつ読み、claude.ai には ZIP で 1 フォルダずつ入れる）。そこで、共通のものは `shared/` だけを直し、`npm run build` で各スキルに写す。スキルの中の写しを直しても、次に build したときに上書きされる。

## Claude Code で使う

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/report-html ~/.claude/skills/report-html
ln -s ~/src/doc-skills/skills/slide-html ~/.claude/skills/slide-html
ln -s ~/src/doc-skills/skills/writing ~/.claude/skills/writing
cd ~/src/doc-skills/skills/report-html && npm install
cd ~/src/doc-skills/skills/slide-html && npm install
```

スキルごとに `~/.claude/skills/<スキル名>` からリンクを張る。必要なもの（Node.js・Chrome など）と、足りないときの扱いは、各スキルの README を見る。

writing は、推敲の前と後で意味が変わっていないかを、コマンド `nihongo-check` で確かめる。このコマンドは日本語のスキル nihongo（[AnIT012/nihongo](https://github.com/AnIT012/nihongo)）に付いていて、Python 3.10 以上で動く。次のコマンドで入れる。

```bash
pip install "git+https://github.com/AnIT012/nihongo.git@v3.1.1"
```

手元の Python が 3.10 より古いときは、uv で Python ごと入れる。

```bash
uv tool install --python 3.13 "git+https://github.com/AnIT012/nihongo.git@v3.1.1"
```

コマンドがないときは、writing はその確かめを手で行う。

## 直すとき

1. 共通のもの（`shared/`）か、スキルだけのもの（`skills/<スキル名>/`）かを決めて直す
2. リポジトリの直下で `npm run build`（写しと見本を作り直す）
3. 各スキルの README の手順で見た目を確かめる（report-html なら `check.mjs`、slide-html なら `check-slides.mjs` で画像を見る）
4. `npm run build:check` で、写しの食い違いがないことを確かめてからコミットする
