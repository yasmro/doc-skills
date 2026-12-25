# slide-html

発表用のスライドを、HTML 1 ファイルに起こす Claude Code のスキル。見た目は2つの層に分けている。

- **テーマ**（`themes/`）: 色（黒と2色）・書体・角の丸み。スライドごとに選ぶか、`make-theme.mjs` で作る。標準は report-html と同じデジタル庁デザインシステムの色と書体。キーカラーだけは、テーマとは別にカラーパレット（`apply-colors.mjs`。report-html と同じもの）で替えられる
- **グランドルール**（`ground-rules.md`）: 文字の大きさ・色の数・揃え・ステップの使い方など。利用者のガイド『How to Design Presentation』から。どのテーマでも変えない

- 1枚は 1920×1080px（16:9）。開いた画面に合わせて全体を縮めるので、どの画面でも同じ見た目になる
- キーで送る・1枚の中で順に出す（ステップ）・並んだ要素を1つずつ強調する・コードの行を順に強調する・一覧・全画面・発表者の画面（メモと次のスライド）
- コードには、言語の文法どおりの色をテーマの2色と黒で付ける（`scripts/code-colors.mjs`）。色付けは作るときに済ませ、スライドにスクリプトは足さない
- コードの右上には、コピーのボタン（アイコンだけ。形は `shared/css/ui-icons.css` の写しで、自分で描いたもの）が付く。映しているスライドに出し続けないよう、マウスを乗せたときとキーボードで選んだときだけ出る
- 印刷すると 1枚 1 ページの PDF になる
- 配る資料（事前に配る・オンラインで各自が読む）は、文字を小さくした「配る資料の大きさ」で作れる。それでも、どの文字も 28px（14pt）より小さくしない
- 構成はピラミッドで組み、ストーリーボード（1枚ずつの見出し・型・数値の表）にして見せてから作る（`structure.md`）。判断してもらう資料には、想定質問への答えを補足資料として付ける（`appendix.md`）
- 1枚の中身の組み立て方（型）を、ワイヤーフレームの 83 型から目的で選べる（`types.md`）。見本は `examples/types-handout.html`（数字とメーターは `examples/types-dashboard.html`、カードは `examples/types-cards.html`）。数式（LaTeX）は `scripts/math.mjs` で SVG にする（見本は `examples/types-math.html`）
- グラフ（縦棒・横棒・折れ線・積み上げ・ウォーターフォール・散布図）と、関係や流れの図（関係図・循環・ベン図・同心円・スイムレーン・ガント・ビジネスモデル）は、スライドに書いたデータから、テーマの色の SVG で描く（`scripts/chart.mjs`）。強調する項目だけをキーカラーにし、凡例を使わず名前を直接書く
- 段組みの段・流れの手順の見出しの上と、関係図・循環・ビジネスモデルのノードには、アイコン（Material Symbols）を置ける（`scripts/icons.mjs`）。色は隣の文字と同じになる。使えるアイコンは `examples/icons.html` で見られる
- 最後に、全部のスライドを画像にして、崩れとグランドルールに反する所（小さい文字・テーマにない色・足りないコントラスト比・AI が作りがちな形など）を確かめる（`scripts/check-slides.mjs`）
- 頼まれたら、Claude の Artifact で公開できる形に作り替え、リンクで共有する（`scripts/to-artifact.mjs`）。Artifact の中では、発表者の画面と印刷は使えない

使い方の手順とデザインの決まりは [SKILL.md](SKILL.md) にある。Claude はそちらを読んで動く。この README は、人がセットアップと保守をするためのもの。

## セットアップ

| もの | 確認の方法 | 用途 |
|---|---|---|
| Node.js 20.6 以上 | `node --version` | スクリプト（図を描く・画像で確かめる）を動かす。図を描く `mermaid.mjs` が、20.6 で入った `module.register` を使う |
| スクリプトの依存パッケージ | スキルのフォルダで `npm install` | beautiful-mermaid（図を描く）・playwright-core（Chrome を動かす）・shiki（コードに色を付ける・追加機能 magic-move を組み立てる）・@shikijs/magic-move（magic-move を組み立てる）・entities（コードの中の文字参照を、ブラウザと同じに読む）・mathjax-full（LaTeX の数式を SVG にする）。shiki は Node.js 20 以上が要る。バージョンは `package.json` にある |
| Google Chrome（なければ Edge） | ふつうに入っていればよい | 画像で確かめるときに、画面なしで動かす |

Chrome も Edge もないときは、`npx playwright-core install chromium` で Playwright 用の Chromium（約 150MB）を入れる。

文節での折り返し（`word-break: auto-phrase`）は Chrome と Edge だけが対応している（2026年11月時点）。Safari と Firefox では、ふつうに折り返す。発表は Chrome で開くとよい。

## Claude Code で使う

```bash
git clone git@github.com:yasmro/doc-skills.git ~/src/doc-skills
ln -s ~/src/doc-skills/skills/slide-html ~/.claude/skills/slide-html
cd ~/src/doc-skills/skills/slide-html && npm install
```

Claude Code に「このメモを slide-html でスライドにして」のように頼むと使われる。

## 直すとき

1. 直す場所を決める。
   - 色・背景・余白（`shared/css/tokens.css`。色は OKLCH で書く）、書体と字形の機能（`shared/css/fonts-ja.css`）、ページを操作するボタンのアイコン（`shared/css/ui-icons.css`）、`mermaid.mjs`・`likec4.mjs`・`diagram.mjs`・`chart.mjs`・`icons.mjs`・`icons-data.mjs`・`code-colors.mjs`・`math.mjs`・`browser.mjs`・`to-artifact.mjs`・`reference/` と、カラーパレットと色の計算（`palette.mjs`・`apply-colors.mjs`・`make-palette.mjs`・`theme-lib.mjs`）と、グレイングラデーション（`grain.mjs`・`apply-grain.mjs`・`bg-contrast.mjs`）は、リポジトリの `shared/` を直す。template.html の「@shared-begin 〜 @shared-end」の範囲は写しで、ここを直しても次の組み立てで上書きされる。
   - スライドだけの値・型・コンポーネント・スクリプトは、`template.html` を直す。色はテーマの変数だけで書く。
   - テーマは `themes/<名前>.css`。make-theme.mjs で作ったものは、手で直さずに `--force` を付けて作り直す。
2. リポジトリの直下で `npm run build` を実行し、shared/ の写しを作り直す。template.html に標準のテーマが入り、`examples/` にテーマごとの見本ができる
3. `examples/` の見本と手本を `node scripts/check-slides.mjs examples/<名前>.html --steps` で確かめ、出てきた画像（まず `sheet.png`）を見る
4. 新しい型やコンポーネントを足したら、template.html の見本に使う例を足し、SKILL.md（型）か `components.md`（コンポーネント）にも書く
5. 追加機能を足すときは、`addons/<名前>/` に、組み立てのスクリプト（`build.mjs`）・見本のスライド（`example-slide.html`）を置く。スライドの HTML には `<!-- @addon <名前> begin -->` 〜 `end -->` の間に入れ、ステップを使うならコンポーネントに `data-steps` を書き、`slide-html:change` の合図を受けて動かす。npm run build で `examples/addon-<名前>.html` ができる。この SKILL.md の「追加機能」の表に、増える大きさと一緒に書く。
6. 手本を足すときは、`exemplars/<名前>.html` にスライドだけを書く。1行目に `<!-- title: 題名 -->` を書く。`npm run build` で `examples/exemplar-<名前>.html` ができるので、ほかの見本と同じく check-slides.mjs で確かめる。
7. 型の見本を足すときは、`types/<名前>.html` にスライドだけを書く。頭の注釈に `<!-- title: 題名 -->` と `<!-- theme: テーマ -->` を書き、配る資料の大きさなら `<!-- handout -->` も書く。`npm run build` で、テーマを入れてグラフを描いた `examples/types-<名前>.html` ができる。型を足したら、`types.md` の「見本」の列も直す。

## ファイル

| ファイル | 中身 |
|---|---|
| `SKILL.md` | Claude が読む手順・デザインの決まり・型。場面ごとの決まりは、下の `themes.md` などに分けてある |
| `components.md` | Claude が HTML に流し込むときに読む、コンポーネントの使い分け |
| `template.html` | 見本のスライド（14枚）。CSS と型とコンポーネントとスクリプトが入っている。スライドはこれをコピーして作る |
| `ground-rules.md` | グランドルール（ガイドのページと、確認の方法） |
| `structure.md` | 構成の決め方（ピラミッド・ストーリーボード・構成を確かめる表・既にある資料の組み直し） |
| `types.md` | 型の索引（ワイヤーフレームの 83 型を、目的から選ぶ表と、コンポーネントでの組み方） |
| `numbers.md` | 数値とグラフの決まり（素材にない数値を作らない・〈…〉で空ける・グラフの選び方と見た目・chart.mjs の書き方） |
| `diagrams.md` | 図のコンポーネント（chart.mjs で描く関係や流れの図、ヒートマップ、CSS で組む図）の書き方 |
| `appendix.md` | 想定質問と補足資料（Appendix）の作り方 |
| `themes.md` | テーマの作り方・キーカラーだけを替える・グレイングラデーションを入れる・テーマの変数。テーマを作るときなどに Claude が読む |
| `addons.md` | 追加機能 `magic-move`・`controls`・`count-up` の書き方と入れ方。追加機能を入れると決めたときに Claude が読む |
| `icons.md` | アイコンの置き方・使える名前・決まり。アイコンを置くときに Claude が読む |
| `presenting.md` | 発表のときの操作（キーの一覧・URL の `#`・印刷）。利用者に伝えるときに Claude が読む |
| `artifact.md` | Claude の Artifact にして共有する手順と決まり。頼まれたときに Claude が読む |
| `themes/` | テーマ（`dads`・`dads-gen`・`dads-gen-puvi`・`navy-gold`・`soft-shadow`・`glass`・`rim`・`neu`・`minimal`） |
| `examples/` | テーマごとの見本（テーマを選ぶときに、利用者に見せる）、カラーパレットごとの見本（`colors-` で始まるもの。テーマは dads）、手本（`exemplar-` で始まるもの）。`icons.html` は、使えるアイコンを名前付きで並べた一覧。`npm run build` で作り直す |
| `exemplars/` | 手本のスライド（スライドだけを書いたもの）。`npm run build` が template.html で包み、`examples/exemplar-<名前>.html` を作る |
| `types/` | 型の見本のスライド（スライドだけを書いたもの）。`npm run build` が template.html で包み、テーマを入れ、グラフを描いて `examples/types-<名前>.html` を作る |
| `scripts/chart.mjs` | スライドに書いたグラフと図のデータ（JSON）から、テーマの色の SVG を描いて入れる。ヒートマップの表に濃さを付ける。report-html の graph.mjs もグラフを描くのに使う（`shared/` の写し） |
| `scripts/icons.mjs` | アイコンの置き場所（`<span class="icon" data-icon="名前">`）に、Material Symbols の SVG を入れる。アイコンがあれば、ライセンスの全文をコメントで入れる。`--list` で名前を出し、`--catalog` で一覧のページを作る（`shared/` の写し） |
| `scripts/icons-data.mjs` | icons.mjs と chart.mjs が使うアイコン（Material Symbols の Outlined・太さ 300 から 172個）と、ライセンスの全文。リポジトリの `scripts/import-icons.mjs` が作る（`shared/` の写し） |
| `scripts/apply-theme.mjs` | スライドにテーマを入れる |
| `scripts/make-theme.mjs` | 決めた2色と書体からテーマを作り、コントラスト比を確かめる |
| `scripts/apply-colors.mjs` | テーマはそのままで、キーカラーだけをカラーパレット（デジタル庁のダッシュボードのガイドブックの 7 系統・マゼンタ・ゴールド・紫と、make-palette.mjs で作ったもの）に替える（`shared/` の写し） |
| `scripts/make-palette.mjs` | 好きな 1色からカラーパレットを作り、コントラスト比を確かめる（`shared/` の写し） |
| `scripts/palette.mjs` | 用意したカラーパレットと、カラーパレットの計算（`shared/` の写し） |
| `scripts/theme-lib.mjs` | 色の計算（`shared/` の写し） |
| `scripts/apply-grain.mjs` | 表紙と章の区切りの背景を、グレイングラデーションにする（`<style id="grain">` の中身を差し替える）。`themes.md` の「グレイングラデーションを入れる」（リポジトリの `shared/` の写し） |
| `scripts/grain.mjs` | 用意した 10組のグレイングラデーションと、キーカラーから作る計算。apply-grain.mjs が使う。直接は実行しない（リポジトリの `shared/` の写し） |
| `scripts/apply-liquid.mjs` | 表紙と章の区切りの背景を、リキッドグラデーションにする（グレイングラデーションと同じ `<style id="grain">` の中身を差し替える）。`themes.md` の「リキッドグラデーションを入れる」（リポジトリの `shared/` の写し） |
| `scripts/liquid.mjs` | 用意した 14組のリキッドグラデーションと、キーカラーから作る計算。apply-liquid.mjs が使う。直接は実行しない（リポジトリの `shared/` の写し） |
| `scripts/bg-contrast.mjs` | 背景が画像やグラデーションの所で、文字を消して写した画像から、文字の後ろの明るさを測る。check-slides.mjs が使う（リポジトリの `shared/` の写し） |
| `palettes/` | make-palette.mjs で作ったカラーパレット。作るまではない |
| `addons/` | 追加機能（入れたいときだけ足す）。`magic-move/`（コードの書き換わりを動かして見せる）・`controls/`（画面の下に操作パネルを出す）・`count-up/`（数字を数え上げ、線と棒を左から描く）に、それぞれ組み立てのスクリプト・スライドの中で動く部分・見本のスライド |
| `scripts/check-slides.mjs` | スライドを 1枚ずつ画像にし、はみ出し・文字の大きさ・AI が作りがちな形・グラフの描き直し忘れ・〈…〉・コードのコピーのボタン・操作・PDF を調べる |
| `scripts/to-artifact.mjs` | Claude の Artifact で公開できる形に作り替え、Artifact の中と同じ決まりで開いて確かめる（`shared/` の写し） |
| `scripts/code-colors.mjs` | スライドの中のコード（`<code class="language-…">`）に、言語の文法どおりの色を付ける（`shared/` の写し） |
| `scripts/math.mjs` | スライドの中の LaTeX の数式（`class="math"`）を、SVG にして埋め込む（`shared/` の写し） |
| `scripts/mermaid.mjs` | Mermaid の図を、デジタル庁の色の SVG にする（`shared/` の写し） |
| `scripts/likec4.mjs` | LikeC4 のモデル（`.c4`）のビューを、構成図の SVG にする。使うときだけ LikeC4 1.61.1 を `npm exec` で入れる（約 190MB）（`shared/` の写し） |
| `scripts/diagram.mjs` | likec4.mjs が使うモジュール（`shared/` の写し） |
| `reference/` | デジタル庁のデザイントークンの全体と、そのライセンス（`shared/` の写し） |

## 参考にしたもの

| もの | 取り入れたこと |
|---|---|
| 利用者が AI の作ったスライドに入れた赤ペンの指摘（2026年11月） | AI が作りがちな形を避ける決まり（見出しの接頭辞・意味のないかぎかっこ・ラベルのくり返し・0 で埋めた番号・飾りの縦線・幅のずれ・長い注釈など）と、その自動の確かめ |
| 『How to Design Presentation』（利用者のガイド） | 1枚 1 メッセージ、文字の大きさ（24pt・最低 18pt）、黒と 2色、要素ごとに動きを付けない、語の途中で改行しない、吹き出しと矢印の使い方 |
| ir-onetone-deck（pptx を作るスキル） | ピラミッドとストーリーボードで構成を決める手順、想定質問と補足資料の手順、素材にない数値を作らない決まりと〈…〉、グラフの作法（強調する項目だけキーカラー・凡例なし・0 から伸ばす棒）、キーカラーの使いどころ |
| デジタル庁の色で作ったスライドのワイヤーフレーム（83 型） | 型の索引（`types.md`）と、目的から型を選ぶ表。コンポーネントの形は、グランドルールに合わせて作り直した |
| バーバラ・ミント『考える技術・書く技術』、山﨑康司『入門 考える技術・書く技術【スライド編】』 | ピラミッドの原則（ir-onetone-deck を通して。本の文は引用していない） |
| Financial Times のグラフの選び方（Visual Vocabulary） | データの関係からグラフの型を選ぶ表（ir-onetone-deck を通して） |
| [池田泰延「JSがこんなに減る！ HTML・CSS最新技術2026」（Vue Fes Japan 2026）](https://ics-ikeda.github.io/261024_vuefes_2026/) | 決まった大きさの画面を縮めて置く作り、1枚の中のステップ、コードの行の強調と吹き出し、ブラウザの枠、章の区切りのスライド、画面の下の操作パネル（追加機能 controls） |

## 使っているもの

| もの | ライセンス | 使い方 |
|---|---|---|
| デジタル庁デザインシステム design-tokens 2.1.0 | MIT | 色や文字の値を写して使っている（`reference/` に全体とライセンス） |
| beautiful-mermaid | MIT | npm で入れる |
| LikeC4（npm の `likec4` 1.61.1） | MIT | likec4.mjs が `npm exec` で動かし、配置だけを受け取る。スライドには入れない |
| playwright-core | Apache-2.0 | npm で入れる |
| shiki | MIT | npm で入れる。組み立てのときだけ使い、スライドには入れない |
| mathjax-full | Apache-2.0 | npm で入れる。組み立てのときだけ使い、スライドには入れない（数式の字の形は SVG の線にして埋め込む） |
| entities | BSD-2-Clause | npm で入れる。組み立てのときだけ使い、スライドには入れない |
| Material Symbols（npm の `@material-symbols/svg-300` 0.49.0） | Apache-2.0（Google LLC） | 資料でよく使うものだけを `scripts/icons-data.mjs` に入れ、使ったアイコンの SVG だけをスライドに埋め込む。アイコンを入れたスライドには、ライセンスの全文をコメントで入れる |
| @shikijs/magic-move（Copyright (c) 2021 Pine Wu、Copyright (c) 2023 Anthony Fu） | MIT | npm で入れる。描く部分（renderer.mjs・style.css）だけを、追加機能を入れたスライドに埋め込む。そのとき、ライセンスの全文も一緒に埋め込む |
| Inter・LINE Seed JP・Fira Code・Noto Sans JP・Zen Old Mincho・Gen Interface JP | SIL Open Font License | ページを開いたときに Web から読み込むだけで、リポジトリには入れていない。Artifact 用のファイル（`.artifact.html`）にだけ、Inter と、テーマが dads-gen・dads-gen-puvi なら Gen Interface JP（使う字を含むファイルだけ）を埋め込む（SIL Open Font License は、文書への埋め込みを認めている） |
