# doc-skills

資料を作るための Claude Code のスキル集。文章の書き方と、HTML の資料（レポート・スライド）の見た目をそろえる。

## スキル

| スキル | 中身 | 状態 |
|---|---|---|
| [report-html](skills/report-html/README.md) | 調査レポートや報告資料を、決まったデザインの HTML 1ファイルに起こす。PR ごとの QA 資料のように、節をページに分けて切り替える形と、1つの資料の中で日本語と英語を切り替える形も選べる。AWS の構成図（AWS 公式のアイコン）・判断の流れの図・時間の流れの図・グラフも、JSON から描ける。システムの構成図は、Mermaid のほかに LikeC4 のモデルからも描ける | 使える |
| [writing](skills/writing/SKILL.md) | 文章の書き方（HTML・GitHub の Markdown・スライドに依らない）。natural-japanese・yomiyasu を道具として使い、その上に自分の決まりを足す。技術文書と設計の説明も、このスキルで書く。決まりの一部は、日本語のスキル nihongo（技術文書の型）、公用文作成の考え方（文化審議会建議。文の書き方と用語。例の一覧は `skills/writing/koyobun.md`）、freee Developers Hub の記事（製品マニュアルの書き方）、日本語のスキル humanizer-ja（飾りの言い回し）、英語のスキル documentation-guidelines（会話の跡を残さない決まり）から取り入れている（出典は `skills/writing/SOURCES.md`） | 使える |
| [slide-html](skills/slide-html/README.md) | 発表用のスライドを、決まったデザインの HTML 1ファイルに起こす。色と書体は report-html と共通。配る資料の大きさ、ピラミッドで組む構成、ワイヤーフレームの 83型の索引、グラフ、想定質問と補足資料も扱う | 使える |
| [design-doc](skills/design-doc/SKILL.md) | 要求仕様書と設計書で、何をどの順で決めて書くか（章構成、ユースケース、検討した案、データモデル、インタフェース、挙動）を決める。本文は writing で書く。現時点ではソフトウェアの文書だけを扱う | 使える |
| [term-feedback](skills/term-feedback/SKILL.md) | 用語の使い方を指摘されたときに、writing の用語の表と `.yomiyasu-words/` の一覧に語を足し、指摘された文を直して、推敲の PR を作る。ほかの箇所は、全体的に直すよう言われたときだけ直す | 使える |
| [issue-plan](skills/issue-plan/SKILL.md) | 複数の PR や Issue にまたがる作業を始める前に、Goal・進め方・Issue の分解を決める。親 Issue 1件と子 Issue 複数の案を作り、子 Issue ごとに前提と完了の状態を書く。前提と完了の状態のつながりを点検し、依存の図と一覧の表で見せる。承認のあとに、GitHub に Issue を作る | 使える |

形は場面に合わせて3つから選ぶ。形の決まっていない依頼（「まとめて」「資料にして」）では、writing が最初に形を選び、HTML なら report-html か slide-html に引き継ぐ。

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
| チャットの返事、コミットメッセージ、コードのコメント、README を数行だけ直すとき | スキルは使わない |
| Markdown の文書（PR の説明文、README、ADR、障害報告、手順書） | writing |
| 要求仕様書・設計書を書く、レビューする | design-doc で章構成と書く順を決め、本文は writing で書く |
| 複数の PR や Issue にまたがる作業の、Goal・進め方・Issue の分解 | issue-plan。Issue の本文は writing の決まりで書く |
| 1人で読む資料 | writing で形を選び、report-html で HTML にする |
| 発表のスライド | writing で形を選び、slide-html で HTML にする。文はスライド用に短くする |
| 受け取った文書を直すだけ | writing。手順 3 を飛ばし、受け取った文書をそのまま yomiyasu で推敲する。「誤字だけ」「校正して」なら、表記・記号・誤字だけを直し、yomiyasu はかけない。どちらも直した所の一覧（直す前・直したあと・理由）を付ける |
| 本人名義のメール・チャット・ES・お知らせ、nihongo を名前で指したとき | nihongo（入れている場合） |
| AI らしさの判定だけ（書き換えない） | natural-japanese（名前を出して頼む） |

### writing の手順

writing では次の順に進める。

| 順 | ステップ | 使うスキル | すること |
|---|---|---|---|
| 0 | 形を選ぶ | writing | Markdown・HTML のページ・スライドのどれにするかを決める |
| 1 | 書く前に決める | writing | 読み手・目的・伝えたいこと・制約を決める |
| 2 | 構成を作る | writing | 見出しだけを先に並べ、組み立てと見出しの決まりに合うかを確かめる |
| 3 | 本文を書く | natural-japanese | ふだんはクイック。社外向け・経営向けのときだけフルにする |
| 4 | 推敲する | yomiyasu | 1回だけ推敲する。yomiyasu はサブエージェントで動かし、元の会話には報告と検査の結果だけを戻す（yomiyasu の本文を会話に残さないため）。検査の結果を、否定・条件、数値、義務の強さ、主体、確かさ、識別子の6つの観点で読む |
| 5 | 見直す | writing | 構成・用語・例の誤りと、本文を見直して見つけた所だけを直す。直したら、yomiyasu の検査と照合をやり直す |

0 で HTML のページかスライドを選んだときは、5 のあとで report-html か slide-html に渡し、HTML にする。HTML にするときも、文は変えない。

### 手順の決まり

- natural-japanese と yomiyasu を交互に何度もかけない。片方が直した所を、もう片方が打ち消すことがあるため
- 手順 3 は、natural-japanese を必ず呼ぶ。writing の手順が呼ぶときは、名前を出して頼んだものとして扱う。natural-japanese の決まりとぶつかるとき（見出し・箇条書き・結び）は、writing の決まりに従う
- 送り先が Claude Docs や `gh` でも、本文はまずファイルに保存し、lint と yomiyasu の検査をそのファイルにかける
- yomiyasu で整えた文は、好みで言い換えない
- 受け取った文書を直すだけのときに手順 3 を飛ばすのは、yomiyasu の検査が受け取った文書と最終稿を比べるようにするため
- 道具のスキルがスキルの一覧にないときは、そのステップを自分で行い、そのことを報告に書く
- 詳しい決まりは [skills/writing/SKILL.md](skills/writing/SKILL.md) にある。文の細かい決まり（紛らわしい言葉・表記・文の組み立て）と見直しの手順は、手順 4 からしか使わないので `review.md` に分けてある（読み込むたびに載る量を減らすため）。決まった場面でだけ読む決まりは、同じフォルダの `forms.md`（形を選ぶ）・`non-developer.md`（開発者でない読み手）・`revising.md`（利用者の文書を直す）に分けてある

### スキルごとの点検の仕方

文章にかかわるスキルには doc-skills の 4つと、別に入れる外部のスキル 5つがある。外部のスキルは名前を出して頼んだときと、writing の手順が名前で呼んだときだけ使う。ただし nihongo だけは本人名義のメール・チャット・お知らせ・ES でも、名前なしで使う。

| スキル | 入手元 | 名前なしで使う場面 | 役割 | 機械の点検（スクリプト） | 止めるか |
|---|---|---|---|---|---|
| writing | doc-skills | 文書を書く・直す | 形を選び、書き、見直す。手順の中で natural-japanese と yomiyasu を呼ぶ | `scripts/lint.mjs`（表記。全角の英数字・数のコンマ・「ヶ」・「することができる」・文語の名残など）。ほかは natural-japanese と yomiyasu のものを使う | 止めない。指摘を出すだけ（`--fix` で直し方が一つに決まるものを直す） |
| design-doc | doc-skills | 要求仕様書・設計書を書く・レビューする | 章立てと書く順を決める。本文は writing で書く | なし | — |
| report-html・slide-html | doc-skills | 資料・スライドを作る | HTML にする。本文は writing で書く | `check.mjs`・`check-slides.mjs`。見た目（はみ出し・コントラスト・文字の大きさ）と、スライドでは AI が作りがちな形を調べる | 問題があれば終了コード 1 |
| natural-japanese | coji/natural-japanese | なし。writing の手順 3 が呼ぶ | 本文を書く・直す・採点する | `lint.py`（禁止語・翻訳調・文の長さなど）・`calques.py`（たとえの動詞）・`newfacts.py`（直したあとに増えた数値と固有名詞） | 止めない。指摘を出すだけ |
| yomiyasu | nanaism/yomiyasu | なし。writing の手順 4 が呼ぶ | 推敲する | `yomiyasu_check.py run`（33 の規則と、意味が変わる恐れ）と `verify`（最終稿と検査の記録の照合） | 照合が合わないときだけ止める |
| nihongo | AnIT012/nihongo | 本人名義のメール・チャット・お知らせ・ES | 書く・推敲する・本人の書き方を覚える | MCP の `check_meaning_diff`（数値・否定・確度・必須度・程度など） | 止めない。指摘を出すだけ |
| japanese-tech-writing | gist（k16shikano） | なし | 技術書・技術文書の規範 | なし | — |
| cognitive-rhythm-writing | gist（k16shikano） | なし | 説明文の緩急をつける | なし | — |

- どの点検も、手順どおりにモデルが呼んだときだけ動く。yomiyasu と nihongo にはフックで止める仕組みがあるが、登録していない
- 推敲の前後で意味を比べる道具は 3つある（yomiyasu の差分・nihongo の `check_meaning_diff`・natural-japanese の `newfacts.py`）。writing が使うのは yomiyasu の差分だけで、6つの観点で読む
- 外部のスキルの説明文は名前を出したときだけ使う形に手元で書き換えて入れている。変えたところは各スキルのフォルダの `SOURCE.md` に書いてある。新しいバージョンにするときは、clone したリポジトリで `git stash`・`git pull`・`git stash pop` の順に実行し、書き換えを残す
- japanese-tech-writing と cognitive-rhythm-writing は、どのスキルの手順からも呼ばない。結論を後に置く決まりがあり、結論から書く writing の決まりと合わないため

## 紹介資料

doc-skills の紹介資料（日英）は `docs/intro/index.html` にある。report-html で作った HTML で、このファイルが元のファイルである。Markdown の原稿は置いていない。

- 直すときは、`docs/intro/index.html` を直接直す。日本語と英語は同じ HTML の中に並べて書いてあるので、両方を直す
- 直したら、`skills/report-html/` で `node scripts/check.mjs ../../docs/intro/index.html --max-chars 0` を実行し、画像を見て確かめる（紹介資料は使い方を調べるための資料なので、本文の字数の目安を当てない）
- Artifact で共有するときは、同じフォルダで `node scripts/to-artifact.mjs ../../docs/intro/index.html` を実行し、できた `docs/intro/index.artifact.html` を公開する（MCP のツールで公開するときは、`--full` を付けて実行する）。このファイルはコミットしない（`.gitignore` に入れてある）

## Claude の Artifact で共有する

report-html と slide-html で作った HTML は、Claude の Artifact（claude.ai の上に置く Web ページ）にして、リンクで共有できる。Artifact には外から読み込めるものなどに決まりがあるので、`scripts/to-artifact.mjs` で作り替えてから公開する。手順は各スキルの `artifact.md` にある。

- 公開先は Claude Code にログインしているアカウントの組織になる。公開のたびには選べないので、公開の前に `claude auth status` で組織を確かめる
- Artifact ツールがないときは、Artifact を公開できる MCP のツール（`publish_files` など）で公開する。公開先は、MCP のサーバーにつないだアカウントの組織になる
- 公開した直後は、自分だけが見られる。見せる範囲（組織の中・リンク）は、公開したページの共有（Share）メニューで決める

## 書体

標準の書体は、日本語が LINE Seed JP、英数字が Zoho Puvi（なければ Graphik、それもなければ Inter。Graphik は macOS のフォントブックからダウンロードする書体）。太字の英数字は Semibold の字形で出す。書体を Gen Interface JP（Inter と Noto Sans JP を合わせたもの。Noto Sans JP はデジタル庁デザインシステムの書体）にした版と、英数字は Zoho Puvi のまま日本語だけ Gen Interface JP にした版も選べる。

| スキル | Gen Interface JP | Zoho Puvi + Gen Interface JP |
|---|---|---|
| report-html | `node scripts/apply-fonts.mjs <HTML> gen` | `node scripts/apply-fonts.mjs <HTML> gen-puvi` |
| slide-html | テーマ `dads-gen`（dads と同じ色） | テーマ `dads-gen-puvi`（dads と同じ色） |

Artifact にするときは、Gen Interface JP のうち、資料で使う字を含むファイルだけを埋め込む。

## キーカラー

標準のキーカラーはデジタル庁デザインシステムの青（`oklch(38% 0.2449 264.21)`。デザイントークンの #0017c1）。テーマ・カラーパレット・トークンの色は、どれも OKLCH で書く。両方のスキルで、同じコマンドでキーカラーを替えられる。用意したカラーパレットは、デジタル庁の「ダッシュボードデザインの実践ガイドブック」の 7系統と、マゼンタ・ゴールド・紫の 10個（`solid-gray`・`blue`・`light-blue`・`cyan`・`green`・`orange`・`red`・`magenta`・`gold`・`purple`）。

```bash
node scripts/apply-colors.mjs <HTML> green          # 用意したカラーパレットを入れる（default で標準に戻す）
node scripts/make-palette.mjs --name brand --key "oklch(48.35% 0.0669 177.29)"   # 好きな 1 色からカラーパレットを作る（#2e6b5e のような 16 進数でもよい）
```

- report-html では、明るい配色と暗い配色の両方のキーカラー（`--key-*`）が替わる。slide-html では、テーマの書体とセカンダリカラーはそのままで、キーカラー・表紙・章の区切りが替わる
- 図とグラフは色をトークンで書いているので、描き直さなくてもキーカラーに替わる
- リンクの色はキーカラーを替えても青のまま
- カラーパレットの値と計算は `shared/scripts/palette.mjs` にある

## グレイングラデーション

両方のスキルで、背景に、ぼかした色の玉を重ね、粒子の質感を乗せた背景（グレイングラデーション）を入れられる。slide-html では表紙と章の区切り、report-html では題名の帯（`<header class="title-band">`）が替わる。標準は淡い背景（report-html の暗い配色では暗い背景）で、`--dark` で暗い背景にできる。止めた絵で、画面・PDF・印刷で同じ見た目になる（report-html の印刷では、帯を刷らない）。

```bash
node scripts/apply-grain.mjs <HTML> key           # キーカラーから作る（標準。淡い背景）
node scripts/apply-grain.mjs <HTML> ruby --dark   # 用意した 10 組から選ぶ（--list で一覧）。--dark で暗い背景
```

- 用意した 10組は、作者が見本に選んだ Grain Orbs の色を OKLCH で書いたもの。値と計算は `shared/scripts/grain.mjs` にある
- 文字の後ろのコントラスト比は、check.mjs と check-slides.mjs が、文字を消して写した画像の明るさで確かめる（`shared/scripts/bg-contrast.mjs`）

## リキッドグラデーション

slide-html では、表紙と章の区切りに、暗い背景に色の光が霧のようににじんで広がる背景（リキッドグラデーション）も入れられる。グレイングラデーションと並ぶ 2つ目の背景で、スライドに入れられるのはどちらか 1つ。形は、下から色が立ちのぼる `rise`（光は右寄りの弧の縁で終わる）と、右上が明るく左下へ暗く沈む `fall` の 2つで、文字は白。スライドを開くと光が一度だけ流れて止まり、動きを減らす設定・PDF・印刷では、止まったあとの形になる。report-html には入れない。

```bash
node scripts/apply-liquid.mjs <HTML> key          # キーカラーから作る（形は rise。--fall で fall）
node scripts/apply-liquid.mjs <HTML> aurora       # 用意した 14 組から選ぶ（--list で一覧）
```

- 用意した 14組は、作者が見本に選んだ 2つの連作（Dark Horizon の 10組・35mm Cinema の 4組）の色を OKLCH で書いたもの。値と計算は `shared/scripts/liquid.mjs` にある
- 文字の後ろのコントラスト比は、check-slides.mjs が、光が止まったあとの画像で確かめる

## すりガラスの見た目（glass）

両方のスキルで、淡い青灰の背景に、すりガラスのカードを浮かせる見た目（glass）を選べる。作者が見本に選んだダッシュボードの画像 5枚から、共通する見た目を取り出したもの。現在地と強める数字は黒に近い紺で塗り、推奨の所には細い斜線の模様（ハッチング）を端だけに置く。標準の見た目は変わらない。

| スキル | 入れ方 | 替わる所 |
|---|---|---|
| slide-html | テーマ `glass`（`node scripts/apply-theme.mjs <HTML> glass`） | 背景・段組み・流れ・コード・表・数字のカード。章の区切りは、淡い背景に今の章の題名だけを出す |
| report-html | 見た目 `glass`（`node scripts/apply-look.mjs <HTML> glass`） | ページの背景、目次のカード（上の端にキーカラーのにじみ）、目次の現在地、図・コード・補足の角と影、数字のカード。暗い配色もある。印刷では標準の見た目に戻す |

- どちらのスキルにも数字（`.kpis`）の増減のバッジ（`.kpi-delta`）と、目盛りのメーター（`.meters`。1つの値を上限・目標と比べる）を足した。どの見た目・テーマでも使える
- slide-html の章の現在地（`.section-tabs`。全部の章の題名を並べ、今の章だけを濃く太く出す）は、頼まれたときだけ、章の区切りに空の `ol.section-tabs` を置いて出す。どのテーマも標準では出さない
- キーカラー（apply-colors.mjs）を替えると、glass の光のにじみも新しいキーカラーになる。slide-html の glass では、表紙と章の区切りは淡い背景のまま塗る（ほかのテーマでは、キーカラーで塗る）
- 画像にあった円グラフ・ドーナツ・円のゲージ・鮮やかな 3 色のグラフは、グランドルール（黒と2色・円グラフを使わない）に合わないので取り入れていない
- 背景は淡い青灰（明るさ 94〜96.5%）で、左上から白い光が差す。カードは半透明の白にして背景を透かし、下の内側に淡い影を入れて厚みを出す。メーターの帯はくぼませる。report-html の図のカードは単色の白のままにした（図の中の SVG が、面の色で線を隠すため）
- 補足・注意・エラー・成功・情報の囲みと要点（slide-html では `.takeaway`）は、左上から右下へ、その色から淡い色に近づくグラデーションにした。report-html では `::before` に描き、背景には左上の色を単色で置いて、検査が効くようにした
- 見本は slide-html の `examples/types-dashboard.html`（風力発電所の運転報告の 12枚）と `examples/glass.html`、report-html の `examples/<見本>-glass.html`

### 光る縁の見た目（rim）

glass と並べて、カードとボタンの縁を光る縁にした見た目（rim）も選べる。作者が見本に選んだガラスの音楽プレーヤーの画像の縁取りを取り入れたもの。縁は、左上が白く光り、右下へ明るさ 90% の青灰に沈む。面の上の内側には白い線を引く。色・背景・現在地・斜線は glass と同じ。

| スキル | 入れ方 | 替わる所 |
|---|---|---|
| slide-html | テーマ `rim`（`node scripts/apply-theme.mjs <HTML> rim`） | 段組み・流れ・コード・表・数字・補足のカードの縁（色の枠のある囲みと強める箱は glass のまま） |
| report-html | 見た目 `rim`（`node scripts/apply-look.mjs <HTML> rim`） | 目次のカード・図・コード・補足・開閉・数字・ページ送りの縁と、アイコンのボタン |

- rim のファイルには glass との違いだけを書いた。頭のコメントの `@extends glass` を見て、apply-theme.mjs と apply-look.mjs が glass を先に入れる。glass を直すと、rim にも反映される
- カードの面には画像を置かない。面に明暗を付けると、文字の後ろが画像になり、report-html のコントラスト比の検査が効かなくなるため
- 見本は slide-html の `examples/rim.html`、report-html の `examples/<見本>-rim.html`

### 影だけで凸凹を表す見た目（neu）

glass・rim と並べて、灰色の一色の背景から、カードを影だけで凸に、メーターの帯をくぼみにする見た目（neu）も選べる。作者が見本に選んだウェブページ（Lentic のランディングページ）の、ボタンとカードのグラデーション・影を取り入れたもの。波紋の動きは取り入れていない。

| スキル | 入れ方 | 替わる所 |
|---|---|---|
| slide-html | テーマ `neu`（`node scripts/apply-theme.mjs <HTML> neu`） | 背景・段組み・流れ・コード・表・数字・補足のカードと、メーターの帯・コードの文字・キー |
| report-html | 見た目 `neu`（`node scripts/apply-look.mjs <HTML> neu`） | 背景・目次・図・コード・補足・開閉・数字のカードと、メーターの帯 |

- 背景は灰色の一色（明るさ 94.4%）。カードは、左上から右下へ淡くなるグラデーション（150°）に、左上の白い影と右下の灰色の影を付ける。現在地は黒に近い色
- 補足・注意・エラー・成功・情報の囲みと要点は、色の枠線をやめる。色は、左上のグラデーションとラベルの色で示す。slide-html の吹き出しも、青い枠線をやめて凸のカードにする。推奨の段組みと強める箱の青い枠は残す
- neu のファイルには glass との違いだけを書いた。頭のコメントの `@extends glass` を見て、apply-theme.mjs と apply-look.mjs が glass を先に入れる
- report-html の暗い配色は、glass のまま（凸の影は明るい配色のためのもの）。report-html のカードのグラデーションは `background-image` に重ね、`background-color` には、いちばん暗い色を単色で置く（check.mjs が検査できるように）
- 見本は slide-html の `examples/neu.html`、report-html の `examples/<見本>-neu.html`

### 線と色を減らしたカードの見た目（minimal）

glass・rim・neu と並べて、温かみのある灰色の一色の背景に、角を大きく丸めた明るいカードを並べる見た目（minimal）も選べる。作者が見本に選んだ X の投稿の動画（Sean Galt さんの「minimalistic cards」）のカードの見た目を取り入れたもの。動画の時計・地図・スイッチ・ボタンは、操作の画面のものなので取り入れていない。

| スキル | 入れ方 | 替わる所 |
|---|---|---|
| slide-html | テーマ `minimal`（`node scripts/apply-theme.mjs <HTML> minimal`） | 背景・段組み・流れ・コード・表・数字・補足・カードの面と影、角の丸み、現在地の色、表紙の絵 |
| report-html | 見た目 `minimal`（`node scripts/apply-look.mjs <HTML> minimal`） | 背景・目次・図・コード・補足・開閉・数字・カードの面と影、角の丸み、現在地の色。暗い配色もある |

- 背景は一色（明るさ 93.8%）、カードは背景より明るい一色（明るさ 97.4%）。縁の線とグラデーションは置かず、下へ落ちる淡い影だけで浮かせる。色は黒とキーカラーの 1色だけで、現在地と強める数字は黒に近い色
- 補足・注意・エラー・成功・情報の囲みと要点は、その色の淡い一色にする。数字は細い字で大きく出し、名前の頭にキーカラーの点を置く
- minimal のファイルには glass との違いだけを書いた。頭のコメントの `@extends glass` を見て、apply-theme.mjs と apply-look.mjs が glass を先に入れる
- どちらのスキルにも、動画のカードにあった 4つのコンポーネントを足した。カードの見出し（`.card-head`。左に点と名前、右に等幅の短い補足）・丸の行列（`table.dots`）・進み具合の線（`ol.progress`）・内訳の横棒と凡例（`ul.breakdown`）で、カード（`.cards` ＞ `.card`）の中に置く。どの見た目・テーマでも使える
- 動画の動き（数字が 0 から数え上がる・線が描かれる）は、slide-html の追加機能 `count-up` にした（`node addons/count-up/build.mjs <HTML>`。約 8KB）。スライドを開くたびに 1回だけ動いて止まり、動きを減らす設定・一覧・印刷では動かない。report-html には入れていない
- 見本は slide-html の `examples/types-cards.html`（社内ポータルの直しの週報の 6枚）・`examples/minimal.html`・`examples/addon-count-up.html`、report-html の `examples/cards-sample-minimal.html` と `examples/<見本>-minimal.html`

## 言語

資料は日本語で書く。report-html は 1つの資料の中で日本語と英語を並べて書き、読み手が切り替えて読む形に対応している（report-html の `bilingual.md`）。英語の文の書き方は、現時点ではそのファイルの短い決まりだけで、writing は日本語の文書だけを扱う。英語だけの資料に向けた書体（`shared/css/fonts-en.css`）と、writing の英語の決まりは、まだない。

## フォルダの形

```
doc-skills/
├── shared/              … スキルどうしで共通のもの。直すのはここ
│   ├── css/
│   │   ├── tokens.css   … 色・背景・余白（言語に依らない）
│   │   ├── tokens-dark.css … ダークモードの色（tokens.css の色を暗い配色の値で置き換える。現時点では report-html だけ）
│   │   └── fonts-ja.css … 日本語の資料の書体と字形の機能
│   ├── scripts/         … mermaid.mjs（図を描く）・seq.mjs（やり取りを 1 手ずつ見せる図）・aws.mjs と aws-icons.mjs（AWS の構成図）・flow.mjs（判断の流れの図）・timeline.mjs（時間の流れの図）・classes.mjs・swimlane.mjs・states.mjs（業務の図 3 種。クラス図・スイムレーン・状態遷移図）・graph.mjs（report-html のグラフ）・chart.mjs（グラフを描く本体。slide-html と report-html で使う）・icons.mjs と icons-data.mjs（補足のラベル・段組み・図のノードに置くアイコン）・diagram.mjs（JSON から描く図の共通のモジュール）・code-colors.mjs（コードに色を付ける）・check.mjs（画像にして確かめる）・to-artifact.mjs（Artifact 用に作り替える）・palette.mjs と apply-colors.mjs と make-palette.mjs（カラーパレット）・grain.mjs と apply-grain.mjs（グレイングラデーション）・bg-contrast.mjs（画像の上の文字のコントラスト比）・theme-lib.mjs（色の計算）
│   └── reference/       … デジタル庁のデザイントークンの全体とライセンス
├── skills/
│   ├── report-html/     … 1 フォルダで完結したスキル（shared/ の写しを含む）
│   ├── slide-html/      … 同じく 1 フォルダで完結したスキル
│   ├── design-doc/      … 文章だけのスキル（shared/ は使わない）
│   ├── issue-plan/      … Goal・進め方・Issue の分解を決める。案の点検と Issue の作成は scripts/plan.mjs（Node.js だけで動く。Issue を作るときは gh が要る）
│   ├── term-feedback/   … 用語の指摘を、writing の決まりに反映する PR を作る。語の置き換えは scripts/replace.mjs（Node.js だけで動く）
│   └── writing/         … 文章だけのスキル。表記は scripts/lint.mjs（Node.js だけで動く）で調べ、hooks/lint-on-write.mjs でフックからも動かせる
├── evals/
│   └── trigger/         … description の発火の検査に使う依頼文（queries.json）と、依頼文が指す仮のファイル（fixtures/）
└── scripts/
    ├── build.mjs        … shared/ を各スキルに写す
    ├── trigger-check.py … description の発火の検査（下の「description の発火の検査」）
    ├── skill-tokens.py  … スキルの本文を持ち続けたトークンの集計（下の「スキルのトークンの集計」）
    ├── import-aws-icons.mjs … AWS 公式のアイコンのパッケージから、使うものを shared/scripts/aws-icons.mjs に取り出す
    └── import-icons.mjs … Material Symbols のパッケージ（@material-symbols/svg-300）から、使うものを shared/scripts/icons-data.mjs に取り出す
```

スキルは 1つのフォルダで完結している必要がある（Claude Code はスキルのフォルダを 1つずつ読み、claude.ai には ZIP で 1フォルダずつ入れる）。そこで、共通のものは `shared/` だけを直し、`npm run build` で各スキルに写す。スキルの中の写しを直しても、次に build したときに上書きされる。

## Claude Code で使う

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/report-html ~/.claude/skills/report-html
ln -s ~/src/doc-skills/skills/slide-html ~/.claude/skills/slide-html
ln -s ~/src/doc-skills/skills/writing ~/.claude/skills/writing
ln -s ~/src/doc-skills/skills/design-doc ~/.claude/skills/design-doc
ln -s ~/src/doc-skills/skills/term-feedback ~/.claude/skills/term-feedback
ln -s ~/src/doc-skills/skills/issue-plan ~/.claude/skills/issue-plan
cd ~/src/doc-skills/skills/report-html && npm install
cd ~/src/doc-skills/skills/slide-html && npm install
```

スキルごとに `~/.claude/skills/<スキル名>` からリンクを張る。必要なもの（Node.js・Chrome など）と、足りないときの扱いは、各スキルの README を見る。

## 直すとき

1. 共通のもの（`shared/`）か、スキルだけのもの（`skills/<スキル名>/`）かを決めて直す
2. リポジトリの直下で `npm run build`（写しと見本を作り直す）
3. 各スキルの README の手順で見た目を確かめる（report-html なら `check.mjs`、slide-html なら `check-slides.mjs` で画像を見る）
4. `npm run build:check` で、写しの食い違いがないことを確かめてからコミットする

## 表記の点検をフックで必ず動かす

writing の表記の点検（`skills/writing/scripts/lint.mjs`）は、Claude Code の PostToolUse フックに登録すると、writing のスキルが呼ばれなくても動く。Claude が Markdown を書くたびに、書いた部分の指摘が Claude に伝わる。

`~/.claude/settings.json` の `hooks` に、次を足す。

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [{ "type": "command", "command": "node ~/.claude/skills/writing/hooks/lint-on-write.mjs" }]
      }
    ]
  }
}
```

- 調べるのは、Write・Edit・MultiEdit で書いた `.md` の、今回書いた部分だけ（Write は全文、Edit は書き換えたあとの文）。もとからある文には指摘しない
- ファイルは書き換えない。指摘を伝えるだけで、作業は止めない。直すかどうかは Claude が決める（「そのまま書いて」と頼まれたときは直さない）
- 日本語を含まない部分、スキルの定義（`SKILL.md` と `skills/` の下）、`.claude/` と `node_modules/` の下は調べない。ほかにも調べないフォルダがあれば、環境変数 `WRITING_LINT_SKIP` に、パスに含まれる文字列をコンマで区切って書く
- 指摘が20件を超えたら、先頭の20件だけを伝える
- Node.js が要る。点検はスクリプトだけで済むが、指摘は Claude への入力に加わるので、その分のトークンを使う。指摘がなければ何も渡さない
- Bash で書いた `.md` は調べない

## description の発火の検査

スキルの description を直したら、依頼文を `claude -p` に流して、呼ばれるべきスキルが呼ばれるかを測る。description は、Claude がスキルを呼ぶかどうかを決める唯一の手がかりなので、言い回しを少し変えただけで、ほかのスキル（nihongo・Claude Docs・pptx など）に依頼を取られることがある。

### 検査の流し方

次のコマンドで流す。Python 3 と Claude Code の CLI（`claude`）が要る。

```bash
python3 scripts/trigger-check.py --model claude-opus-5-5
```

- 依頼文は `evals/trigger/queries.json` にある。1件ごとに、呼ばれるべきスキル（`expect`）を書く。どのスキルも呼ばれるべきでない依頼文は `none` にする。`none` の依頼文は、このリポジトリの6つのスキルが呼ばれなければ当たりとする
- 既定では、53件を3回ずつ、6つ同時に流す（合わせて159回。37件だったときは10分ほど）。1回ごとに `claude -p` を1回実行するので、その分だけプランの使用量が減る
- 外れた依頼文だけを流し直すときは `--only w3,s5`、回数を変えるときは `--runs 5` を付ける
- このマシンに入っているスキルと `~/.claude/CLAUDE.md` のまま流す。入っているスキルが違うと、結果も変わる

依頼文が指すファイル（README と docker compose の設定・負荷試験のメモ・売上の CSV）は `evals/trigger/fixtures/` に置き、一時フォルダに写してから流す。ファイルがないと、Claude はスキルを呼ぶ前に、ファイルの場所を聞き返して終わるためである。依頼文を足すときも、指すファイルがあれば、ここに足す。

書き込みとシェルの道具（Bash・Edit・Write など）は使えなくして流すので、ファイルは変わらない。読むだけの道具（Glob・Grep・Read）は続けさせ、スキルかほかの道具を呼んだ時点で止める。

### 基準の数

2026-12-14 に、校正の依頼文（w7〜w9）と、校正で呼ばれるように直した writing の description を入れて、Opus 5.5 で流した結果は、次のとおり。description を直したあとは、この数と比べる。

| 期待するスキル | 呼ばれた回数 |
|---|---|
| writing | 27回中26回 |
| report-html | 18回中18回 |
| slide-html | 18回中16回 |
| design-doc | 18回中18回 |
| どれも呼ばれないはず | 30回中30回 |

校正の依頼文 w7〜w9 は、description を直す前は9回中5回だった（w7 の「校正して」は3回とも、スキルを呼ばずに自分で直した）。直したあとは9回中9回になった。

外れた依頼文は次の2件だった。どちらも description では直せないので、そのままにしている。

- w3（README の書き直し）: 1回だけ、ファイルを読み続けて、スキルを呼ぶ前に終わった。以前は、仮の README に docker compose の話がなく、どこを直すかを聞き返していた。fixtures に `compose.yaml` と `Dockerfile` を足してからは、外れは3回中1回以下になっている
- s5（グラフ入りの配る資料）: 3回中2回、Claude の Artifact の道具（`list_artifacts`）に流れた。Artifact の道具はスライドを頼まれると先に自分の型を案内するためである

issue-plan を足したとき（2026-12-25）は、issue-plan の依頼文（i1〜i6）と、近い依頼文（d1〜d6・w10・n13・n14）の 15件だけを、Fable 5.2 で3回ずつ流した。結果は次のとおりで、外れた依頼文はなかった。ほかの依頼文は流していない。

| 期待するスキル | 呼ばれた回数 |
|---|---|
| issue-plan | 18回中18回 |
| design-doc | 18回中18回 |
| writing | 3回中3回 |
| どれも呼ばれないはず | 6回中6回 |

### 結果の読み方

1回ごとに、最初に呼ばれたスキルの名前が出る。スキルを呼ばなかったときは `none(...)` と出て、かっこの中に、代わりに呼んだ道具が入る（`none(text)` は文で答えた）。`(after Glob+Read)` はスキルを呼ぶ前に使った、読むだけの道具の並びである。

## スキルのトークンの集計

SKILL.md は一度読み込むと、そのセッションのあとの API の呼び出しのたびに読み直される。スキルの本文を短くしたり、場面ごとのファイルに分けたりしたら、次のコマンドで、本文を持ち続けた量が減ったかを確かめる。Python 3 だけが要り、`claude` は実行しないので、プランの使用量は減らない。

```bash
python3 scripts/skill-tokens.py
```

- `~/.claude/projects` の下のセッションの記録（サブエージェントの記録も含む）を読む。既定では直近7日の分で、`--days 14` で変えられる
- 既定で数えるのは、このリポジトリのスキルと、writing が呼ぶ natural-japanese・yomiyasu。ほかのスキルを数えるときは `--skills writing,nihongo` のように渡す
- 出る数は次の3つ
  - 大きさ: 読み込む前と後の呼び出しで、入力のトークンがどれだけ増えたか
  - 読み込んだあとの呼び出し: 読み込んだあとに続いた API の呼び出しの数
  - 持ち続けた量: 読み込んだ回ごとの、大きさ × 読み込んだあとの呼び出しの数の合計。ほとんどはキャッシュからの読み込みで、料金は通常の入力の1割
- スラッシュコマンド（`/writing` など）で読み込んだときの大きさには、同じメッセージに貼った文も入る

### 基準の数

2026-12-08 に、PR #89〜#93 を入れる前の直近7日を数えた結果は、次のとおり。

| スキル | 読み込み | 大きさ（中央値） | 読み込んだあとの呼び出し（中央値） | 持ち続けた量 | キャッシュから読んだ量に占める割合 |
|---|---|---|---|---|---|
| yomiyasu | 25回 | 36,181 | 97回 | 1.74億 | 3.6% |
| writing | 42回 | 15,683 | 73回 | 1.06億 | 2.2% |
| report-html | 10回 | 30,041 | 156回 | 0.69億 | 1.4% |
| natural-japanese | 14回 | 6,323 | 116回 | 0.15億 | 0.3% |
| design-doc | 2回 | 6,379 | 27回 | 0.003億 | 0.0% |
| 合計 | | | | 3.65億 | 7.5% |

#89 で、writing の推敲の yomiyasu はサブエージェントで動かすようにした。そのため、yomiyasu の持ち続けた量は大きく減るはずである（見込みは、合計で1.4億〜1.7億の減）。読み込んだあとの呼び出しが多いのは、資料を作り終えたあとも同じセッションで続けるためで、新しいセッションに切り替えると、どのスキルの分も減る。

原因・対応・見込みの詳しい説明は、報告 `docs/reports/2026-12-skill-tokens.md` にある。

## 依存パッケージとセキュリティ

- Dependabot: 依存パッケージに脆弱性が見つかると通知が来て、直す PR が自動で出る。バージョンを上げる PR も毎週月曜に出る（`.github/dependabot.yml`）。スキルを足して `package.json` が増えたら、この設定の `directories` に足す
- 依存パッケージのバージョンが変わると、図の描かれ方や画像での確認の結果が変わることがある。PR を取り込む前に、PR のブランチで、そのスキルのフォルダで `npm install` してから、template と見本の画像を見て（report-html は `check.mjs`、slide-html は `check-slides.mjs`）、崩れていなければ取り込む
- main の保護: 非公開リポジトリのブランチ保護は GitHub Free では使えないため、設定していない

## 秘密の値の検査（gitleaks）

API キー・トークン・パスワードなどが紛れ込まないよう、コミットの前に gitleaks で調べる（`.githooks/pre-commit`）。git add した分に秘密の値らしいものがあれば、コミットを止める。

clone したら、最初に1回だけ次を実行して、手元の検査を有効にする（gitleaks がなければ `brew install gitleaks`）。

```bash
npm run setup
```

- 誤検知のときは、その行に `gitleaks:allow` とコメントを書く
- 本物が見つかったときは、値を消すだけでなくその値自体を無効にして作り直す。一度でもコミットや push をした値は、漏れたものとして扱う
- `git commit --no-verify` でフックを飛ばせるが、飛ばさない。GitHub 側では調べていないので、飛ばした分は誰も調べない
- リポジトリの直下で `gitleaks git --redact -v .` を実行すると、これまでの全コミットをまとめて調べられる
