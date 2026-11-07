# doc-skills

資料を作るための Claude Code のスキル集。文章の書きっぷりと、HTML の資料（レポート・スライド）の見た目をそろえる。

## スキル

| スキル | 中身 | 状態 |
|---|---|---|
| [report-html](skills/report-html/README.md) | 調査レポートや報告資料を、決まったデザインの HTML 1 ファイルに起こす | 使える |
| [writing](skills/writing/SKILL.md) | 文章の書きっぷり（HTML・GitHub の Markdown・スライドに依らない）。natural-japanese・yomiyasu を道具として使い、その上に自分の決まりを足す | 使える |
| [slide-html](skills/slide-html/README.md) | 発表用のスライドを、決まったデザインの HTML 1 ファイルに起こす。色と書体は report-html と共通 | 使える |
| [github](skills/github/SKILL.md) | GitHub に載せる文の決まり（PR のタイトルと説明文、リンク、親子 PR、squash merge のコミットメッセージ）。文そのものは writing の決まりで書く | 使える |

形は、場面に合わせて3つから選ぶ。形の決まっていない依頼（「まとめて」「資料にして」）では、writing が最初に形を選び、HTML なら report-html か slide-html に引き継ぐ。

| 形 | 合う場面 | 使うスキル |
|---|---|---|
| Markdown | エディタ・GitHub・チャット・Wiki で読む（PR の説明、README、手順書、議事録） | writing |
| HTML のページ | 1人で読む資料。図や表が多い、ほかのチームや社外に渡す | writing → report-html |
| スライド | 話しながら見せる。会議や発表で映す | writing → slide-html |

言語は、いまは日本語だけ。英語は、書体（`shared/css/fonts-en.css`）と書き方の決まり（writing の中の言語ごとのファイル）を足して対応する予定。

## フォルダの形

```
doc-skills/
├── shared/              … スキルどうしで共通のもの。直すのはここ
│   ├── css/
│   │   ├── tokens.css   … 色・面・余白（言語に依らない）
│   │   └── fonts-ja.css … 日本語の資料の書体と字形の機能
│   ├── scripts/         … mermaid.mjs（図を描く）・check.mjs（画像にして確かめる）
│   └── reference/       … デジタル庁のデザイントークンの全体とライセンス
├── skills/
│   ├── report-html/     … 1 フォルダで完結したスキル（shared/ の写しを含む）
│   ├── slide-html/      … 同じく 1 フォルダで完結したスキル
│   ├── writing/
│   └── github/
└── scripts/build.mjs    … shared/ を各スキルに写す
```

スキルは 1 つのフォルダで完結している必要がある（Claude Code はスキルのフォルダを 1 つずつ読み、claude.ai には ZIP で 1 フォルダずつ入れる）。そこで、共通のものは `shared/` だけを直し、`npm run build` で各スキルに写す。スキルの中の写しを直しても、次に build したときに上書きされる。

## Claude Code で使う

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/report-html ~/.claude/skills/report-html
ln -s ~/src/doc-skills/skills/slide-html ~/.claude/skills/slide-html
ln -s ~/src/doc-skills/skills/writing ~/.claude/skills/writing
ln -s ~/src/doc-skills/skills/github ~/.claude/skills/github
cd ~/src/doc-skills/skills/report-html && npm install
cd ~/src/doc-skills/skills/slide-html && npm install
```

スキルごとに `~/.claude/skills/<スキル名>` からリンクを張る。必要なもの（Node.js・Chrome など）と、足りないときの扱いは、各スキルの README を見る。

## 取り入れた決まりの出典

writing と github の決まりの一部は、shokai/agent-skills の kuden（https://github.com/shokai/agent-skills ）の考え方を、文と例を書き直して取り入れた。ライセンスは MIT で、全文を各スキルの `reference/LICENSE-kuden` に置いている。

## 直すとき

1. 共通のもの（`shared/`）か、スキルだけのもの（`skills/<スキル名>/`）かを決めて直す
2. リポジトリの直下で `npm run build`（写しと見本を作り直す）
3. 各スキルの README の手順で見た目を確かめる（report-html なら `check.mjs`、slide-html なら `check-slides.mjs` で画像を見る）
4. `npm run build:check` で、写しの食い違いがないことを確かめてからコミットする
