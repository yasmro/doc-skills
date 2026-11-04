# doc-skills

資料を作るための Claude Code のスキル集。文章の書きっぷりと、HTML の資料（レポート・スライド）の見た目をそろえる。

## スキル

| スキル | 中身 | 状態 |
|---|---|---|
| [report-html](skills/report-html/README.md) | 調査レポートや報告資料を、決まったデザインの HTML 1 ファイルに起こす | 使える |
| writing | 文章の書きっぷり（HTML・GitHub の Markdown・スライドに依らない）。natural-japanese・yomiyasu を道具として使い、その上に自分の決まりを足す | これから作る |
| slide-html | スライド用の HTML。土台は report-html と共通 | これから作る |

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
│   └── report-html/     … 1 フォルダで完結したスキル（shared/ の写しを含む）
└── scripts/build.mjs    … shared/ を各スキルに写す
```

スキルは 1 つのフォルダで完結している必要がある（Claude Code はスキルのフォルダを 1 つずつ読み、claude.ai には ZIP で 1 フォルダずつ入れる）。そこで、共通のものは `shared/` だけを直し、`npm run build` で各スキルに写す。スキルの中の写しを直しても、次に build したときに上書きされる。

## Claude Code で使う

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/report-html ~/.claude/skills/report-html
cd ~/src/doc-skills/skills/report-html && npm install
```

スキルごとに `~/.claude/skills/<スキル名>` からリンクを張る。必要なもの（Node.js・Chrome など）と、足りないときの扱いは、各スキルの README を見る。

## 直すとき

1. 共通のもの（`shared/`）か、スキルだけのもの（`skills/<スキル名>/`）かを決めて直す
2. リポジトリの直下で `npm run build`（写しと見本を作り直す）
3. 各スキルの README の手順で見た目を確かめる（report-html なら `check.mjs` で画像を見る）
4. `npm run build:check` で、写しの食い違いがないことを確かめてからコミットする

## 依存の部品とセキュリティ

- **Dependabot**: 依存の部品に脆弱性が見つかると通知が来て、直す PR が自動で出る。版上げの PR も、毎週月曜に出る（`.github/dependabot.yml`）。スキルを足して `package.json` が増えたら、この設定の `directories` に足す
- **PR を取り込む前に**: 部品の版が変わると、図の描かれ方や画像での確認の結果が変わることがある。PR のブランチで、そのスキルのフォルダで `npm install` してから `check.mjs` で template と見本の画像を見て、崩れていなければ取り込む
- **main の保護**: 非公開リポジトリのブランチ保護は GitHub Free では使えないため、設定していない

## 秘密の値の検査（gitleaks）

API キー・トークン・パスワードなどが紛れ込まないよう、gitleaks で2か所で調べる。

| どこで | いつ | 見つかったら |
|---|---|---|
| 手元（`.githooks/pre-commit`） | コミットの前に、git add した分を調べる | コミットを止める |
| GitHub Actions（`.github/workflows/gitleaks.yml`） | push と PR のたびに、全履歴を調べる | 失敗として通知が来る |

clone したら、最初に1回だけ次を実行して、手元の検査を有効にする（gitleaks がなければ `brew install gitleaks`）。

```bash
npm run setup
```

- **誤検知のとき**: その行に `gitleaks:allow` とコメントを書く
- **本物が見つかったとき**: 値を消すだけでなく、その値自体を無効にして作り直す。一度でもコミットや push をした値は、漏れたものとして扱う
- **gitleaks の版**: 手元と Actions で版をそろえる。Actions 側の版（`GITLEAKS_VERSION`）は Dependabot が追わないので、手で上げる
