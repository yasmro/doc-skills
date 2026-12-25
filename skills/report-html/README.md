# report-html

調査レポートや報告資料を、決まったデザインの HTML 1 ファイルに起こす Claude Code のスキル。デザインは、デジタル庁デザインシステムの読みやすさのルール（文字の大きさ、色のコントラスト、8 の倍数の余白など）に沿っている。

- 本文は Markdown で書き、writing スキル（natural-japanese・yomiyasu を使う）で整えてから HTML にする
- 図は Mermaid か、手描きの SVG で描く。どちらも、図の下の拡大のボタンで大きくできる
- AWS の構成図は、AWS 公式のアイコン（AWS Architecture Icons）で描く（`scripts/aws.mjs`）。ノードとまとまり（アカウント・VPC など）の配置を JSON で書くと、線の道筋と枠の大きさを決めて SVG にする。新しく作るもの・変えるものは、色の背景とバッジで目立たせる
- システムの構成図は、LikeC4 のモデル（`.c4`）からも描ける（`scripts/likec4.mjs`）。システムを 1回書けば、全体の図・中の図・流れの図を同じモデルから出せる。箱の位置と線は LikeC4 が決め、色と形はこのスキルの決まりで描き直す。読む人は、箱を押して説明とつながりを見たり、全体の図から中の図へ切り替えたりできる（動きはページの最後のスクリプトが付ける）。Mermaid・aws.mjs と LikeC4 のどちらで描くかは、資料ごとに選ぶ
- 判断の流れの図（`scripts/flow.mjs`）と時間の流れの図（`scripts/timeline.mjs`）も、JSON から描ける。判断の流れは、問いを縦に並べ、行き着く先を下の行にまとめる。時間の流れは、行ごとに期間の帯と時点の印を並べる（軸は時刻・日付・数）
- LaTeX の数式は、`class="math"` の要素に書き、`scripts/math.mjs` で SVG にする（書体のファイルは要らない）。見本は `examples/math-sample.html`
- 業務の図 3 種も、JSON から描ける。クラス図（`scripts/classes.mjs`）は、業務で扱うものの関係を、まとまりの枠・多重度・継承・集約・未決の印つきで描く。スイムレーン（`scripts/swimlane.mjs`）は、担い手ごとの行に、作業・分岐・始点・終点・差し戻しの点線を並べ、人は青・AI は紫・システムは灰色で分ける。状態遷移図（`scripts/states.mjs`）は、状態の箱の中に「操作 / 結果」の行を持つ。3 つとも、線が重ならない道を選び、重なるときは知らせる。見本は `examples/business-sample.html`
- グラフ（縦棒・横棒・折れ線・積み上げ・ウォーターフォール・散布図）も、JSON から描ける（`scripts/graph.mjs`）。描くのは slide-html と同じ `chart.mjs` で、強調する項目だけをキーカラーにし、凡例を使わず名前と値を直接書く。色はトークンで付くので、ダークモードでも色が替わる
- 開閉（`<details class="details">`）は、デジタル庁デザインシステムのアコーディオンの形に枠を付けたもの。中身が長いときは、最後に「〜の先頭に戻る」のリンクを置ける
- コードには、言語の文法どおりの色を付ける（`scripts/code-colors.mjs`）。色付けは作るときに済ませ、ページにスクリプトは足さない
- コードの右上には、コピーのボタンが付く。押すと、コードをクリップボードに入れる。ほかの画面に埋め込まれて、クリップボードの API が許されていないときは、別のやり方（`document.execCommand('copy')`）でコピーする
- 要点・補足・注意などのラベルの頭には、アイコン（Material Symbols）を置ける（`scripts/icons.mjs`）。名前を書いた空の要素に SVG を入れ、色は隣の文字と同じになる。使えるアイコンは `examples/icons.html` で見られる
- ページを操作するボタン（本文の幅・配色・言語の切り替え、図の拡大、拡大の枠、コードのコピー）は、アイコンだけのボタンにする。アイコンは自分で描いた形で（`shared/css/ui-icons.css`）、Material Symbols ではない。意味は、読み上げの名前と、マウスを乗せたときの説明で伝える
- 節の題名・h2・h3 には「#」のリンクが付く。Web に置いたページでは、押すとその見出しへの URL をコピーできる
- 1つの資料の中で、日本語と英語を切り替えて読める形も選べる。本文は日本語と英語を並べて書き（`data-i18n` と `lang`）、目次の上の言語の切り替えのボタン（地球のアイコン）で切り替える。図は `mermaid.mjs` と `seq.mjs` の `--lang en` で英語の図も作れる
- 読み手の画面が暗い配色なら、ダークモードで表示する。目次の上の配色の切り替えのボタン（月のアイコン）でも切り替えられる。図も同じ配色で暗くなり、印刷はいつも明るい配色になる
- 節を 1つずつページとして切り替えて見せる形も選べる（`<main class="main" data-pages>`）。ファイルは 1つのままで、URL の # で開くページが決まる。PR ごとの QA 資料のように、読む人によって読む所が違う資料に使う
- 最後に、ページを画像にして崩れがないかを確かめる（`scripts/check.mjs`）
- 頼まれたら、Claude の Artifact で公開できる形に作り替え、リンクで共有する（`scripts/to-artifact.mjs`）

使い方の手順とデザインの決まりは [SKILL.md](SKILL.md) にある。Claude はそちらを読んで動く。この README は、人がセットアップと保守をするためのもの。

## セットアップ

### 必ず要るもの

| もの | 確認の方法 | 用途 |
|---|---|---|
| Node.js 20.6 以上 | `node --version` | スクリプト（図を描く・画像で確かめる）を動かす。図を描く `mermaid.mjs` が、20.6 で入った `module.register` を使う |
| スクリプトの依存パッケージ | スキルのフォルダで `npm install` | 下の表のものが入る |
| Google Chrome（なければ Edge） | ふつうに入っていればよい | 画像で確かめるときに、画面なしで動かす |

`npm install` で入るもの（バージョンは `package.json` にある）:

| パッケージ | 用途 |
|---|---|
| beautiful-mermaid | Mermaid の図を SVG にする（`scripts/mermaid.mjs`） |
| playwright-core | Chrome を動かしてページを画像にする（`scripts/check.mjs`）。ブラウザ本体は入らない |
| shiki | コードに色を付ける（`scripts/code-colors.mjs`）。Node.js 20 以上が要る |
| mathjax-full | LaTeX の数式を SVG にする（`scripts/math.mjs`）。Node.js が要る。資料の HTML には入らない |
| entities | コードの中の文字参照（`&lt;`・`&hellip;` など）を、ブラウザと同じに読む（`scripts/code-colors.mjs`） |
| @dagrejs/dagre | LikeC4 の関係の図とつながりの詳細の枠の並べ方を、組み立てるときに計算する（`scripts/likec4.mjs`）。LikeC4 と同じバージョン。資料の HTML には入らない |

Chrome も Edge もないときは、`npx playwright-core install chromium` で Playwright 用の Chromium（約 150MB）を入れる。`check.mjs` は Chrome → Edge → Chromium の順に探す。

### あれば使うもの

| もの | ないとき |
|---|---|
| 書体 Zoho Puvi・Graphik・LINE Seed JP（手元に入れる。Graphik は macOS のフォントブックからダウンロードする。ファイルはリポジトリにも Artifact にも入れない） | Puvi がなければ Graphik、Graphik もなければ Web から Inter を読む。LINE Seed JP がなければ Web から読む。ネットにつながっていなければヒラギノなどで表示される |
| LikeC4 1.61.1（`npm exec --yes --package=likec4@1.61.1 -- likec4 --version` で npm のキャッシュに入る。約 190MB。Node.js 22.23.3 以上を求めるが、22.22.2 でも動いた） | 構成図は、Mermaid か aws.mjs で描く |
| スキル writing | natural-japanese で書き、yomiyasu で推敲する |
| スキル natural-japanese・yomiyasu | 本文は Claude がそのまま書き、推敲も Claude が自分で行う |
| スキル adhd | 構成の案は Claude が 2〜3個出す |
| Orca（チャットに HTML を表示する） | ファイルのパスだけを伝える |
| Claude の Artifact（claude.ai のアカウントでログインした Claude Code か、Artifact を公開できる MCP のツール） | 公開せず、ファイルのパスだけを伝える |

どれかが足りないときに Claude がどう進めるかは、SKILL.md の「道具がそろっていないとき」に書いてある。足りなかったものは、資料を作ったあとの報告に出る。

## Claude Code で使う

このスキルは、リポジトリ [doc-skills](../../README.md) の `skills/report-html/` にある。リポジトリを好きな場所に置き、`~/.claude/skills/report-html` からこのフォルダへリンクを張る。リポジトリで直せば、そのまま Claude Code に反映される。

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/report-html ~/.claude/skills/report-html
cd ~/src/doc-skills/skills/report-html && npm install
```

Claude Code に「この調査メモを report-html で資料にして」のように頼むと使われる。

## 直すとき

ほかのスキル（スライドなど）と共通のものは、リポジトリの `shared/` にまとめてある。

1. 直す場所を決める。
   - 色・背景・余白（`shared/css/tokens.css`）、ダークモードの色（`shared/css/tokens-dark.css`。2つの塊に同じ値を書く。色はどちらも OKLCH で書く）、書体と字形の機能（`shared/css/fonts-ja.css`）、ページを操作するボタンのアイコン（`shared/css/ui-icons.css`）、`mermaid.mjs`・`seq.mjs`・`aws.mjs`・`aws-icons.mjs`・`flow.mjs`・`timeline.mjs`・`classes.mjs`・`swimlane.mjs`・`states.mjs`・`likec4.mjs`・`graph.mjs`・`chart.mjs`・`diagram.mjs`・`icons.mjs`・`icons-data.mjs`・`code-colors.mjs`・`math.mjs`・`check.mjs`・`browser.mjs`・`to-artifact.mjs`・`reference/` と、カラーパレット（`palette.mjs`・`apply-colors.mjs`・`make-palette.mjs`・`theme-lib.mjs`）と、グレイングラデーション（`grain.mjs`・`apply-grain.mjs`・`bg-contrast.mjs`）は、リポジトリの `shared/` を直す。用意した 10個のカラーパレットの値は、`shared/scripts/palette.mjs` の `PRESETS` にある。template.html の中の「@shared-begin 〜 @shared-end」の範囲と、このスキルの中の `scripts/` の同じ名前のファイルと `reference/` は shared/ の写しで、ここを直しても次の組み立てで上書きされる。AWS のアイコンを足すときは、リポジトリの `scripts/import-aws-icons.mjs` で取り出し直す。補足と注意のラベルなどに使うアイコン（Material Symbols）を足すときは、`scripts/import-icons.mjs` で取り出し直す（どちらもこの下に手順がある）。
   - レポートだけのコンポーネント（目次・要点・一覧の表など）は、`template.html` を直す。
   - 標準と違う見た目は、`looks/<名前>.css` を直す。明るい配色の値と、暗い配色の値の 2つの塊（画面の設定で効くものと、`data-theme="dark"` で効くもの）に、同じ値を書く。
   - 標準と違う書体は、`fonts/<名前>.css` を直す。書体の CSS を読む URL を足したりバージョンを上げたりしたら、`shared/scripts/to-artifact.mjs` の `KNOWN_STYLES` にも sha256 を足す。
2. リポジトリの直下で `npm run build` を実行し、shared/ の写しと見本（`examples/*.html`）を作り直す。`fonts/` の書体ごとに `examples/elements-<書体>.html`、`looks/` の見た目ごとに `examples/elements-<見た目>.html`、`blue` を除くカラーパレットごとに `examples/elements-colors-<カラーパレット>.html` もできる
3. `node scripts/check.mjs template.html` と `node scripts/check.mjs examples/elements.html` を実行し、出てきた画像を見る。日英の切り替えにかかわる所を直したら `examples/bilingual.html` も見る。`aws.mjs`・`flow.mjs`・`timeline.mjs`・`graph.mjs`・`chart.mjs`・`diagram.mjs`・`likec4.mjs` を直したら、見本の図（`examples/*.json` と `examples/likec4-reserve/`）を描き直して本文に貼り直す。`classes.mjs`・`swimlane.mjs`・`states.mjs` を直したら、`node scripts/build-examples.mjs` で `examples/business-sample.html` を作り直し、`node scripts/check.mjs examples/business-sample.html` を実行して、ライトとダークの画像を全部見る（本文の中のコメントに、描いたコマンドを書いてある）。書体にかかわる所を直したら `examples/elements-gen.html` も、目次とページの切り替えにかかわる所を直したら `examples/pages.html` も見る
4. 新しいコンポーネントを足したら、`examples/elements.body.html` に使う例を足し、`components.md` の「コンポーネントの使い分け」にも書く。要素の見本は、本文の字数の目安（2,500字）の近くまで書いてあるので、例を足すと目安を超えるときは、別の見本に書く（カードと、その中に置くコンポーネントは `examples/cards-sample.body.html`）
5. コミットする。区切りのよいところでタグを付ける

補足と注意のラベルなどに使うアイコン（Material Symbols）を足すとき・新しいバージョンに替えるとき:

1. 空のフォルダで `npm pack @material-symbols/svg-300` を実行し、できた `.tgz` を展開する（`package/` ができる）。このパッケージは Google ではなく有志が作っている（Google は npm での配布をやめている）
2. 足すアイコンを、リポジトリの `scripts/import-icons.mjs` の `ICONS` に、Material Symbols の名前で書く。名前は https://fonts.google.com/icons で探せる
3. リポジトリの直下で `node scripts/import-icons.mjs <展開した package フォルダ>` を実行する。`shared/scripts/icons-data.mjs` が作り直される（手では直さない）
4. `npm run build` で各スキルに写す。見本と一覧のページ（`examples/icons.html`）も作り直される

AWS のアイコンを足すとき・新しいバージョンのアイコンに替えるとき:

1. https://aws.amazon.com/architecture/icons/ から、アイコンのパッケージ（zip）を取り寄せ、空のフォルダに展開する
2. 足すアイコンを、リポジトリの `scripts/import-aws-icons.mjs` の `ICONS` に「短い名前: パッケージの中の場所」で書く
3. リポジトリの直下で `node scripts/import-aws-icons.mjs <展開したフォルダ> <パッケージの日付（例: 01302026）>` を実行する。`shared/scripts/aws-icons.mjs` が作り直される（手では直さない）
4. `npm run build` で各スキルに写す

`examples/elements.html` は h1〜h6・表・図・やり取りの図・開閉・チェックリスト・未決論点など全部の要素を使った見本。直したところ以外が崩れていないかを、ここで見る。

## ファイル

| ファイル | 中身 |
|---|---|
| `SKILL.md` | Claude が読む手順・デザインの決まり。場面ごとの決まりは、下の `styling.md` などに分けてある |
| `components.md` | Claude が HTML に流し込むときに読む、コンポーネントの使い分けと目次の決まり |
| `template.html` | 見本のページ。CSS とコンポーネントとスクリプトが入っている。資料はこれをコピーして作る |
| `fonts/` | 標準と違う書体（`gen.css`: Gen Interface JP、`gen-puvi.css`: Zoho Puvi・Graphik と Gen Interface JP） |
| `scripts/apply-fonts.mjs` | 資料の書体を、`fonts/` の書体に差し替える |
| `looks/` | 標準と違う見た目（`glass.css`: 淡い青灰の背景に、すりガラスのカード。`rim.css`: glass に光る縁を重ねる。`neu.css`: 灰色の一色の背景に、影だけで凸凹を表す。`minimal.css`: 温かみのある灰色の一色の背景に、角を大きく丸めた明るいカード） |
| `scripts/apply-look.mjs` | 資料の見た目を、`looks/` の見た目に差し替える |
| `scripts/apply-colors.mjs` | 資料のキーカラーを、カラーパレット（デジタル庁のダッシュボードのガイドブックの 7 系統・マゼンタ・ゴールド・紫と、make-palette.mjs で作ったもの）に差し替える（`shared/` の写し） |
| `scripts/make-palette.mjs` | 好きな 1色からカラーパレットを作り、コントラスト比を確かめる（`shared/` の写し） |
| `scripts/palette.mjs` | 用意したカラーパレットと、カラーパレットの計算（`shared/` の写し） |
| `scripts/theme-lib.mjs` | 色の計算（`shared/` の写し） |
| `scripts/apply-grain.mjs` | 題名の帯（`<header class="title-band">`）の背景を、グレイングラデーションにする（`<style id="grain">` の中身を入れ替える）。`styling.md` の「題名の帯とグレイングラデーション」（リポジトリの `shared/` の写し） |
| `scripts/grain.mjs` | 用意した 10組のグレイングラデーションと、キーカラーから作る計算。apply-grain.mjs が使う。直接は実行しない（リポジトリの `shared/` の写し） |
| `scripts/bg-contrast.mjs` | 背景が画像やグラデーションの所で、文字を消して写した画像から、文字の後ろの明るさを測る。check.mjs が使う（リポジトリの `shared/` の写し） |
| `palettes/` | make-palette.mjs で作ったカラーパレット。作るまではない |
| `svg-guidelines.md` | 図の描き方の共通の決まり（どれで描くか・色の意味・確認の方法） |
| `diagrams/*.md` | 図ごとの書き方（Mermaid・LikeC4・AWS・判断の流れ・時間の流れ・業務の図・グラフ・手描きの SVG・アイコン） |
| `styling.md` | 見た目（`looks/`）・書体（`fonts/`）・キーカラー・題名の帯のグレイングラデーションの選び方と入れ方。標準から変えるときに Claude が読む |
| `zukai.md` | 図解多め（本文を短くして図を主役にする形）の決まり。頼まれたときに Claude が読む |
| `scripts/apply-zukai.mjs` | 図解多めのツールチップと、実画面に番号を重ねる見た目を、資料の HTML に入れる |
| `dev-docs.md` | 開発の文書（ADR・設計の説明・PR の土台）の、元のファイルの置き場所と決まり。開発の文書のときに Claude が読む |
| `pages.md` | 節を 1つずつページに分けて見せる形の使い分け・書き方・確認の方法。ページに分けるときに Claude が読む |
| `bilingual.md` | 日本語と英語を切り替える形の書き方・確認の方法。日英を切り替えるときに Claude が読む |
| `artifact.md` | Claude の Artifact にして共有する手順と決まり。頼まれたときに Claude が読む |
| `scripts/mermaid.mjs` | Mermaid の図を、デジタル庁の色の SVG にして HTML に貼れる形で出す（`shared/` の写し） |
| `scripts/seq.mjs` | Mermaid の sequenceDiagram を、やり取りを 1手ずつ送って見られる図にする（`shared/` の写し） |
| `scripts/aws.mjs` | JSON で書いた配置から、AWS 公式のアイコンを使った構成図の SVG を作る。`--list` で使えるアイコンの名前を出す（`shared/` の写し） |
| `scripts/flow.mjs` | JSON で書いたノードと線から、判断の流れの図の SVG を作る（`shared/` の写し） |
| `scripts/timeline.mjs` | JSON で書いた行と出来事から、時間の流れの図の SVG を作る（`shared/` の写し） |
| `scripts/classes.mjs` | JSON で書いたクラスと関係から、クラス図の SVG を作る（まとまりの枠・多重度・継承・集約・未決の印）（`shared/` の写し） |
| `scripts/swimlane.mjs` | JSON で書いた担い手・ノード・線から、スイムレーン図の SVG を作る（`shared/` の写し） |
| `scripts/states.mjs` | JSON で書いた状態と遷移から、状態遷移図の SVG を作る。状態の箱の中に「操作 / 結果」の行を書ける（`shared/` の写し） |
| `scripts/likec4.mjs` | LikeC4 のモデル（`.c4`）のビューを、デジタル庁の色の構成図の SVG にする。`--list` でビューの id を出す。配置は LikeC4（`likec4 export json`）が決める（`shared/` の写し） |
| `scripts/graph.mjs` | JSON で書いたデータから、グラフの SVG を作る。描くのは chart.mjs（`shared/` の写し） |
| `scripts/chart.mjs` | グラフを描く本体。slide-html と同じもの（`shared/` の写し） |
| `scripts/diagram.mjs` | aws.mjs・flow.mjs・timeline.mjs・classes.mjs・swimlane.mjs・states.mjs・graph.mjs・likec4.mjs が共通に使うモジュール（文字の幅の見積もりと折り返し・色の組・段への並べ方・線の道筋と重なりの検査・線の名前の置き場所・出力の形）（`shared/` の写し） |
| `scripts/aws-icons.mjs` | aws.mjs が使う AWS 公式のアイコン（構成図でよく使う 109個と、まとまりの 8個）。リポジトリの `scripts/import-aws-icons.mjs` が作る（`shared/` の写し） |
| `scripts/code-colors.mjs` | HTML の中のコード（`<code class="language-…">`）に、言語の文法どおりの色を付ける（`shared/` の写し） |
| `scripts/math.mjs` | HTML の中の LaTeX の数式（`class="math"`）を、SVG にして埋め込む（`shared/` の写し） |
| `scripts/icons.mjs` | アイコンの置き場所（`<span class="icon" data-icon="名前">`）に、Material Symbols の SVG を入れる。アイコンがあれば、ライセンスの全文をコメントで入れる。`--list` で名前を出し、`--catalog` で一覧のページを作る。slide-html の chart.mjs も使う（`shared/` の写し） |
| `scripts/icons-data.mjs` | icons.mjs が使うアイコン（Material Symbols の Outlined・太さ 300 から 172個）と、ライセンスの全文。リポジトリの `scripts/import-icons.mjs` が作る（`shared/` の写し） |
| `scripts/check.mjs` | ページを画像にし、はみ出し・図の文字どうしの重なり・書体・拡大表示・コードのコピーのボタン・見出しの id・コードの色の付け忘れと付け直し忘れ・目次の決まりと、読んでいる見出しの強調・決まった値で色を書いた図・文字と背景のコントラスト・日英の書き方・アイコンの入れ忘れと置き場所・埋め込んだときの表示・本文の字数（目安は 2,500字）を調べ、ダークモードでも写す。ページに分けた資料では、ページの切り替えも試し、ページごとに写す（`shared/` の写し） |
| `scripts/to-artifact.mjs` | Claude の Artifact で公開できる形に作り替え、Artifact の中と同じ決まりで開いて確かめる（`shared/` の写し） |
| `scripts/build-examples.mjs` | `examples/*.body.html` を template.html の CSS とスクリプトで包み、見本を作る。`fonts/` の書体ごとの見本（`elements-gen.html` など）と、`looks/` の見た目ごとの見本（`elements-glass.html` など）と、カラーパレットごとの見本（`elements-colors-green.html` など。`blue` は標準と同じなので作らない）も作る |
| `examples/` | 見本のページ（本文と、組み立てたもの）。`elements` は全部の要素、`pages` はページに分けた資料、`bilingual` は日英を切り替える資料、`structure` は構成図の 2つの描き方（Mermaid と LikeC4）。`cards-sample` はカード・丸の行列・進み具合の線・内訳の横棒と凡例（見た目ごとの組だけを作る）。`icons.html` は使えるアイコンの一覧。図の元（`.mmd`、AWS の構成図の `.json`、LikeC4 のモデル `likec4-reserve/`）もある |
| `reference/` | デジタル庁のデザイントークンの全体と、そのライセンス（`shared/` の写し） |

## 使っているもの

| もの | ライセンス | 使い方 |
|---|---|---|
| デジタル庁デザインシステム design-tokens 2.1.0 | MIT | 色や文字の値を写して使っている（`reference/` に全体とライセンス） |
| Material Symbols（npm の `@material-symbols/svg-300` 0.49.0） | Apache-2.0（Google LLC） | 資料でよく使うものだけを `scripts/icons-data.mjs` に入れ、使ったアイコンの SVG だけを HTML に埋め込む。アイコンを入れた HTML には、ライセンスの全文をコメントで入れる |
| AWS Architecture Icons（2026年 1月 30日のパッケージ） | AWS の利用条件（AWS のお客様とパートナーが、アーキテクチャ図を作るために使ってよい。アイコンの色と形は変えない） | 構成図でよく使うものだけを `scripts/aws-icons.mjs` に入れ、図の中に色と形を変えずに埋め込む |
| beautiful-mermaid | MIT | npm で入れる |
| LikeC4（npm の `likec4` 1.61.1） | MIT | likec4.mjs が `npm exec` で動かし、配置（`likec4 export json`）だけを受け取る。作るときだけ使い、ページには入れない |
| playwright-core | Apache-2.0 | npm で入れる |
| shiki | MIT | npm で入れる。作るときだけ使い、ページには入れない |
| entities | BSD-2-Clause | npm で入れる。作るときだけ使い、ページには入れない |
| mathjax-full | Apache-2.0 | npm で入れる。作るときだけ使い、ページには入れない（数式の字の形は SVG の線にして埋め込む） |
| Inter・LINE Seed JP・Fira Code・Gen Interface JP | SIL Open Font License | ページを開いたときに Web から読み込むだけで、リポジトリには入れていない。Artifact 用のファイル（`.artifact.html`）にだけ、Inter と、書体を gen・gen-puvi にしたときは Gen Interface JP（使う字を含むファイルだけ）を埋め込む（SIL Open Font License は、文書への埋め込みを認めている） |
