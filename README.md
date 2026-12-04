# doc-skills

資料を作るための Claude Code のスキル集。文章の書きっぷりと、HTML の資料（レポート・スライド）の見た目をそろえる。

## スキル

| スキル | 中身 | 状態 |
|---|---|---|
| [report-html](skills/report-html/README.md) | 調査レポートや報告資料を、決まったデザインの HTML 1 ファイルに起こす。PR ごとの QA 資料のように、節をページに分けて切り替える形と、1 つの資料の中で日本語と英語を切り替える形も選べる。AWS の構成図（AWS 公式のアイコン）・判断の流れの図・時間の流れの図・グラフも、JSON から描ける。システムの構成図は、Mermaid のほかに LikeC4 のモデルからも描ける | 使える |
| [writing](skills/writing/SKILL.md) | 文章の書きっぷり（HTML・GitHub の Markdown・スライドに依らない）。natural-japanese・yomiyasu を道具として使い、その上に自分の決まりを足す。技術文書と設計の説明も、このスキルで書く | 使える |
| [slide-html](skills/slide-html/README.md) | 発表用のスライドを、決まったデザインの HTML 1 ファイルに起こす。色と書体は report-html と共通。配る資料の大きさ、ピラミッドで組む構成、ワイヤーフレームの 83 型の索引、グラフ、想定質問と補足資料も扱う | 使える |
| [design-doc](skills/design-doc/SKILL.md) | 要求仕様書と設計書で、何をどの順で決めて書くか（章構成、ユースケース、検討した案、データモデル、インタフェース、挙動）を決める。本文は writing で書く。いまはソフトウェアの文書だけを扱う | 使える |
| [school-official-document](skills/school-official-document/SKILL.md) | 学校の公用文（学校だより、保護者への通知、教育委員会への報告など）を、文化審議会建議『公用文作成の考え方』に基づいて作成・見直し・校正する。文書を読み手で告示・通知等、記録・公開資料等、解説・広報等に分け、分類に合う表記・用語・文体・構成で書く | 使える |

形は、場面に合わせて3つから選ぶ。形の決まっていない依頼（「まとめて」「資料にして」）では、writing が最初に形を選び、HTML なら report-html か slide-html に引き継ぐ。

| 形 | 合う場面 | 使うスキル |
|---|---|---|
| Markdown | エディタ・GitHub・チャット・Wiki で読む（PR の説明、README、手順書、議事録） | writing |
| HTML のページ | 1人で読む資料。図や表が多い、ほかのチームや社外に渡す。読む人によって読む所が違う資料（PR ごとの QA など）は、ページに分ける | writing → report-html |
| スライド | 話しながら見せる。会議や発表で映す。スライドの形で配り、各自が読む資料（経営会議に先に配る資料など）も | writing → slide-html |

## 日本語の文書を書く・推敲する流れ

日本語の文書は writing の手順で書く。本文は natural-japanese で書き、yomiyasu で1回だけ推敲する。推敲のあとは、yomiyasu の検査の結果を読み、意味が変わっていないかを確かめる。

### 場面ごとのスキル

書くものによって、使うスキルを次の表で選ぶ。スキルの名前を指定されたときは、そのスキルだけを使う。

| 書くもの | 使うスキル |
|---|---|
| チャットの返事、コミットメッセージ、コードのコメント、README を数行だけ直すとき | スキルは使わない。`~/.claude/CLAUDE.md` の決まりで書く |
| Markdown の文書（PR の説明文、README、ADR、障害報告、手順書） | writing |
| 要求仕様書・設計書を書く、レビューする | design-doc で章構成と書く順を決め、本文は writing で書く |
| 学校の公用文（学校だより、保護者への通知、教育委員会への報告など） | school-official-document。writing や nihongo より優先する。受け取った学校の文書を直すだけのときも、本人名義の学級通信も、このスキルを使う |
| 1人で読む資料 | writing で形を選び、report-html で HTML にする |
| 発表のスライド | writing で形を選び、slide-html で HTML にする。文はスライド用に短くする |
| 受け取った文書を直すだけ（学校の文書は除く） | writing。手順 3 を飛ばし、受け取った文書をそのまま yomiyasu で推敲する |
| 本人名義のメール・チャット・ES・お知らせ（学校の文書は除く）、nihongo を名前で指したとき | nihongo（入れている場合） |
| AI らしさの判定だけ（書き換えない） | natural-japanese（名前を出して頼む） |

### writing の手順

writing では次の順に進める。

| 順 | 段 | 使うスキル | すること |
|---|---|---|---|
| 0 | 形を選ぶ | writing | Markdown・HTML のページ・スライドのどれにするかを決める |
| 1 | 書く前に決める | writing | 読み手・目的・伝えたいこと・制約を決める |
| 2 | 構成を作る | writing | 見出しだけを先に並べ、組み立てと見出しの決まりに合うかを確かめる |
| 3 | 本文を書く | natural-japanese | ふだんはクイック。社外向け・経営向けのときだけフルにする |
| 4 | 推敲する | yomiyasu | 1回だけ推敲する。検査の結果を、否定・条件、数値、義務の強さ、主体、確かさ、識別子の6つの観点で読む |
| 5 | 見直す | writing | 構成・用語・例の誤りと、本文を見直して見つけた所だけを直す。直したら、yomiyasu の検査と照合をやり直す |

0 で HTML のページかスライドを選んだときは、5 のあとで report-html か slide-html に渡し、HTML にする。HTML にするときも、文は変えない。

### 手順の決まり

- natural-japanese と yomiyasu を、交互に何度もかけない。片方が直した所を、もう片方が打ち消すことがあるため
- yomiyasu で整えた文は、好みで言い換えない
- 受け取った文書を直すだけのときに手順 3 を飛ばすのは、yomiyasu の検査が受け取った文書と最終稿を比べるようにするため
- 道具のスキルがスキルの一覧にないときは、その段を自分で行い、そのことを報告に書く
- 詳しい決まりは [skills/writing/SKILL.md](skills/writing/SKILL.md) にある

### スキルごとの点検の仕方

文章にかかわるスキルは doc-skills の 5 つと、別に入れる外部のスキル 5 つがある。外部のスキルは名前を出して頼んだときと、writing の手順が名前で呼んだときだけ使う。ただし nihongo だけは本人名義のメール・チャット・お知らせ・ES でも、名前なしで使う。

| スキル | 入手元 | 名前なしで使う場面 | 役割 | 機械の点検（スクリプト） | 止めるか |
|---|---|---|---|---|---|
| writing | doc-skills | 文書を書く・直す | 形を選び、書き、見直す。手順の中で natural-japanese と yomiyasu を呼ぶ | なし。natural-japanese と yomiyasu のものを使う | — |
| design-doc | doc-skills | 要求仕様書・設計書を書く・レビューする | 章立てと書く順を決める。本文は writing で書く | なし | — |
| school-official-document | doc-skills | 学校の公用文を書く・見直す・校正する | 文書を建議の3分類に分け、分類に合う表記・用語・文体・構成で書く。natural-japanese と yomiyasu は呼ばない | なし | — |
| report-html・slide-html | doc-skills | 資料・スライドを作る | HTML にする。本文は writing で書く | `check.mjs`・`check-slides.mjs`。見た目（はみ出し・コントラスト・文字の大きさ）と、スライドでは AI が作りがちな形を調べる | 問題があれば終了コード 1 |
| natural-japanese | coji/natural-japanese | なし。writing の手順 3 が呼ぶ | 本文を書く・直す・採点する | `lint.py`（禁止語・翻訳調・文の長さなど）・`calques.py`（たとえの動詞）・`newfacts.py`（直したあとに増えた数値と固有名詞） | 止めない。指摘を出すだけ |
| yomiyasu | nanaism/yomiyasu | なし。writing の手順 4 が呼ぶ | 推敲する | `yomiyasu_check.py run`（33 の規則と、意味が変わる恐れ）と `verify`（最終稿と検査の記録の照合） | 照合が合わないときだけ止める |
| nihongo | AnIT012/nihongo | 本人名義のメール・チャット・お知らせ・ES | 書く・推敲する・本人の書き方を覚える | MCP の `check_meaning_diff`（数値・否定・確度・必須度・程度など） | 止めない。指摘を出すだけ |
| japanese-tech-writing | gist（k16shikano） | なし | 技術書・技術文書の規範 | なし | — |
| cognitive-rhythm-writing | gist（k16shikano） | なし | 説明文の緩急をつける | なし | — |

- どの点検も、手順どおりにモデルが呼んだときだけ動く。yomiyasu と nihongo にはフックで止める仕組みがあるが、登録していない
- 推敲の前後で意味を比べる道具は 3 つある（yomiyasu の差分・nihongo の `check_meaning_diff`・natural-japanese の `newfacts.py`）。writing が使うのは yomiyasu の差分だけで、6 つの観点で読む
- 外部のスキルの説明文は名前を出したときだけ使う形に手元で書き換えて入れている。変えたところは各スキルのフォルダの `SOURCE.md` に書いてある。`npx skills update` で更新すると元に戻るので、更新したら入れ直す
- japanese-tech-writing と cognitive-rhythm-writing は、どのスキルの手順からも呼ばない。結論を後に置く決まりがあり、結論から書く writing の決まりと合わないため

## Claude の Artifact で共有する

report-html と slide-html で作った HTML は、Claude の Artifact（claude.ai の上に置く Web ページ）にして、リンクで共有できる。Artifact には、外から読み込めるものなどに決まりがあるので、`scripts/to-artifact.mjs` で作り替えてから公開する。手順は、各スキルの SKILL.md の「Claude の Artifact にして共有するとき」にある。

- 公開先は、Claude Code にログインしているアカウントの組織になる。公開のたびには選べないので、公開の前に `claude auth status` で組織を確かめる
- 公開した直後は、自分だけが見られる。見せる範囲（組織の中・リンク）は、公開したページの共有（Share）メニューで決める

## 書体

標準の書体は、日本語が LINE Seed JP、英数字が Zoho Puvi（なければ Graphik、それもなければ Inter。Graphik は macOS のフォントブックからダウンロードする書体）。太字の英数字は Semibold の字形で出す。書体を Gen Interface JP（Inter と Noto Sans JP を合わせたもの。Noto Sans JP はデジタル庁デザインシステムの書体）にした版と、英数字は Zoho Puvi のまま日本語だけ Gen Interface JP にした版も選べる。

| スキル | Gen Interface JP | Zoho Puvi + Gen Interface JP |
|---|---|---|
| report-html | `node scripts/apply-fonts.mjs <HTML> gen` | `node scripts/apply-fonts.mjs <HTML> gen-puvi` |
| slide-html | テーマ `dads-gen`（dads と同じ色） | テーマ `dads-gen-puvi`（dads と同じ色） |

Artifact にするときは、Gen Interface JP のうち、資料で使う字を含むファイルだけを埋め込む。

## キーカラー

標準のキーカラーは、デジタル庁デザインシステムの青（`oklch(38% 0.2449 264.21)`。デザイントークンの #0017c1）。テーマ・カラーパレット・トークンの色は、どれも OKLCH で書く。両方のスキルで、同じコマンドでキーカラーを替えられる。用意したカラーパレットは、デジタル庁の「ダッシュボードデザインの実践ガイドブック」の 7 系統（`solid-gray`・`blue`・`light-blue`・`cyan`・`green`・`orange`・`red`）。

```bash
node scripts/apply-colors.mjs <HTML> green          # 用意したカラーパレットを入れる（default で標準に戻す）
node scripts/make-palette.mjs --name brand --key "oklch(48.35% 0.0669 177.29)"   # 好きな 1 色からカラーパレットを作る（#2e6b5e のような 16 進数でもよい）
```

- report-html では、明るい配色と暗い配色の両方のキーカラー（`--key-*`）が替わる。slide-html では、テーマの書体とセカンダリカラーはそのままで、キーカラー・表紙・章の区切りが替わる
- 図とグラフは色をトークンで書いているので、描き直さなくてもキーカラーに替わる
- リンクの色は、キーカラーを替えても青のまま
- カラーパレットの値と計算は `shared/scripts/palette.mjs` にある

## グレイングラデーション

両方のスキルで、背景に、ぼかした色の玉を重ね、粒子の質感を乗せた背景（グレイングラデーション）を入れられる。slide-html では表紙と章の区切り、report-html では題名の帯（`<header class="title-band">`）が替わる。標準は淡い背景（report-html の暗い配色では暗い背景）で、`--dark` で暗い背景にできる。止めた絵で、画面・PDF・印刷で同じ見た目になる（report-html の印刷では、帯を刷らない）。

```bash
node scripts/apply-grain.mjs <HTML> key           # キーカラーから作る（標準。淡い背景）
node scripts/apply-grain.mjs <HTML> ruby --dark   # 用意した 10 組から選ぶ（--list で一覧）。--dark で暗い背景
```

- 用意した 10 組は、利用者が見本として見せた Grain Orbs の色を OKLCH で書いたもの。値と計算は `shared/scripts/grain.mjs` にある
- 文字の後ろのコントラスト比は、check.mjs と check-slides.mjs が、文字を消して写した画像の明るさで確かめる（`shared/scripts/bg-contrast.mjs`）

## すりガラスの見た目（glass）

両方のスキルで、淡い青灰の背景に、すりガラスのカードを浮かせる見た目（glass）を選べる。利用者が見本に見せたダッシュボードの画像 5 枚から、共通する見た目を取り出したもの。現在地と強める数字は黒に近い紺で塗り、推奨の所には細い斜線の模様（ハッチング）を端だけに置く。標準の見た目は変わらない。

| スキル | 入れ方 | 替わる所 |
|---|---|---|
| slide-html | テーマ `glass`（`node scripts/apply-theme.mjs <HTML> glass`） | 背景・段組み・流れ・コード・表・数字のカード。章の区切りは、淡い背景に今の章の題名だけを出す |
| report-html | 見た目 `glass`（`node scripts/apply-look.mjs <HTML> glass`） | ページの背景、目次のカード（上の端にキーカラーのにじみ）、目次の現在地、図・コード・補足の角と影、数字のカード。暗い配色もある。印刷では標準の見た目に戻す |

- どちらのスキルにも、数字（`.kpis`）の増減のバッジ（`.kpi-delta`）と、目盛りのメーター（`.meters`。1つの値を上限・目標と比べる）を足した。どの見た目・テーマでも使える
- slide-html の章の現在地（`.section-tabs`。全部の章の題名を並べ、今の章だけを濃く太く出す）は、頼まれたときだけ、章の区切りに空の `ol.section-tabs` を置いて出す。どのテーマも、標準では出さない
- キーカラー（apply-colors.mjs）を替えると、glass の光のにじみも新しいキーカラーになる。slide-html の glass では、表紙と章の区切りは淡い背景のまま塗る（ほかのテーマでは、キーカラーで塗る）
- 画像にあった円グラフ・ドーナツ・円のゲージ・鮮やかな 3 色のグラフは、グランドルール（黒と2色・円グラフを使わない）に合わないので取り入れていない
- 見本は、slide-html の `examples/types-dashboard.html`（風力発電所の運転報告の 12 枚）と `examples/glass.html`、report-html の `examples/<見本>-glass.html`

## 言語

資料は日本語で書く。report-html は、1 つの資料の中で日本語と英語を並べて書き、読み手が切り替えて読む形に対応している（report-html の SKILL.md の「日英を切り替えるとき」）。英語の文の書き方は、いまはその節の短い決まりだけで、writing は日本語の文書だけを扱う。英語だけの資料に向けた書体（`shared/css/fonts-en.css`）と、writing の英語の決まりは、まだない。

## フォルダの形

```
doc-skills/
├── shared/              … スキルどうしで共通のもの。直すのはここ
│   ├── css/
│   │   ├── tokens.css   … 色・背景・余白（言語に依らない）
│   │   ├── tokens-dark.css … ダークモードの色（tokens.css の色を暗い配色の値で置き換える。いまは report-html だけ）
│   │   └── fonts-ja.css … 日本語の資料の書体と字形の機能
│   ├── scripts/         … mermaid.mjs（図を描く）・seq.mjs（やり取りを 1 手ずつ見せる図）・aws.mjs と aws-icons.mjs（AWS の構成図）・flow.mjs（判断の流れの図）・timeline.mjs（時間の流れの図）・graph.mjs（report-html のグラフ）・chart.mjs（グラフを描く本体。slide-html と report-html で使う）・icons.mjs と icons-data.mjs（補足のラベル・段組み・図のノードに置くアイコン）・diagram.mjs（JSON から描く図の共通の部品）・code-colors.mjs（コードに色を付ける）・check.mjs（画像にして確かめる）・to-artifact.mjs（Artifact 用に作り替える）・palette.mjs と apply-colors.mjs と make-palette.mjs（カラーパレット）・grain.mjs と apply-grain.mjs（グレイングラデーション）・bg-contrast.mjs（画像の上の文字のコントラスト比）・theme-lib.mjs（色の計算）
│   └── reference/       … デジタル庁のデザイントークンの全体とライセンス
├── skills/
│   ├── report-html/     … 1 フォルダで完結したスキル（shared/ の写しを含む）
│   ├── slide-html/      … 同じく 1 フォルダで完結したスキル
│   ├── design-doc/      … 文章だけのスキル（shared/ は使わない）
│   ├── school-official-document/ … 文章だけのスキル（shared/ は使わない）
│   └── writing/
└── scripts/
    ├── build.mjs        … shared/ を各スキルに写す
    ├── import-aws-icons.mjs … AWS 公式のアイコンのパッケージから、使うものを shared/scripts/aws-icons.mjs に取り出す
    └── import-icons.mjs … Material Symbols のパッケージ（@material-symbols/svg-300）から、使うものを shared/scripts/icons-data.mjs に取り出す
```

スキルは 1 つのフォルダで完結している必要がある（Claude Code はスキルのフォルダを 1 つずつ読み、claude.ai には ZIP で 1 フォルダずつ入れる）。そこで、共通のものは `shared/` だけを直し、`npm run build` で各スキルに写す。スキルの中の写しを直しても、次に build したときに上書きされる。

## Claude Code で使う

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/report-html ~/.claude/skills/report-html
ln -s ~/src/doc-skills/skills/slide-html ~/.claude/skills/slide-html
ln -s ~/src/doc-skills/skills/writing ~/.claude/skills/writing
ln -s ~/src/doc-skills/skills/design-doc ~/.claude/skills/design-doc
ln -s ~/src/doc-skills/skills/school-official-document ~/.claude/skills/school-official-document
cd ~/src/doc-skills/skills/report-html && npm install
cd ~/src/doc-skills/skills/slide-html && npm install
```

スキルごとに `~/.claude/skills/<スキル名>` からリンクを張る。必要なもの（Node.js・Chrome など）と、足りないときの扱いは、各スキルの README を見る。

## 直すとき

1. 共通のもの（`shared/`）か、スキルだけのもの（`skills/<スキル名>/`）かを決めて直す
2. リポジトリの直下で `npm run build`（写しと見本を作り直す）
3. 各スキルの README の手順で見た目を確かめる（report-html なら `check.mjs`、slide-html なら `check-slides.mjs` で画像を見る）
4. `npm run build:check` で、写しの食い違いがないことを確かめてからコミットする

## 依存の部品とセキュリティ

- **Dependabot**: 依存の部品に脆弱性が見つかると通知が来て、直す PR が自動で出る。版上げの PR も、毎週月曜に出る（`.github/dependabot.yml`）。スキルを足して `package.json` が増えたら、この設定の `directories` に足す
- **PR を取り込む前に**: 部品の版が変わると、図の描かれ方や画像での確認の結果が変わることがある。PR のブランチで、そのスキルのフォルダで `npm install` してから、template と見本の画像を見て（report-html は `check.mjs`、slide-html は `check-slides.mjs`）、崩れていなければ取り込む
- **main の保護**: 非公開リポジトリのブランチ保護は GitHub Free では使えないため、設定していない

## 秘密の値の検査（gitleaks）

API キー・トークン・パスワードなどが紛れ込まないよう、コミットの前に gitleaks で調べる（`.githooks/pre-commit`）。git add した分に秘密の値らしいものがあれば、コミットを止める。

clone したら、最初に1回だけ次を実行して、手元の検査を有効にする（gitleaks がなければ `brew install gitleaks`）。

```bash
npm run setup
```

- **誤検知のとき**: その行に `gitleaks:allow` とコメントを書く
- **本物が見つかったとき**: 値を消すだけでなく、その値自体を無効にして作り直す。一度でもコミットや push をした値は、漏れたものとして扱う
- **フックを飛ばさない**: `git commit --no-verify` でフックを飛ばせるが、GitHub 側では調べていないので、飛ばした分は誰も調べない
- **履歴をまとめて調べる**: リポジトリの直下で `gitleaks git --redact -v .` を実行すると、これまでの全コミットを調べられる
