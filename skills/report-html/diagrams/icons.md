# 図の描き方: アイコン

report-html の `svg-guidelines.md` から分けた、アイコンの決まり。`svg-guidelines.md` の「どれで描くか」でこの図を選んだときに読む。色は `svg-guidelines.md` の「色の意味」の表のトークンで書き、描いたあとは `svg-guidelines.md` の「描いたあとに確かめる」で確かめる。

## アイコン（icons.mjs）

要点・補足・注意・エラー・成功・情報のラベルの頭に置くアイコン。ラベルの文字を読む前に、どの囲みかを見分けやすくする。アイコンは Material Symbols（Google のアイコン。Outlined・太さ 300）から取り出した 172個で、使える名前は `node scripts/icons.mjs --list` で出る。名前とアイコンを並べた一覧のページは `examples/icons.html`。

HTML には、名前だけを書いた空の要素を置く。

```html
<div class="summary">
  <span class="summary-label"><span class="icon" data-icon="flag"></span>要点</span>
  <p>…</p>
</div>
<div class="note">
  <span class="note-label"><span class="icon" data-icon="info"></span>補足</span>
  <p>…</p>
</div>
<div class="note note-warning">
  <span class="note-label"><span class="icon" data-icon="warning"></span>注意</span>
  <p>…</p>
</div>
<div class="note note-error">
  <span class="note-label"><span class="icon" data-icon="error"></span>エラー</span>
  <p>…</p>
</div>
<div class="note note-success">
  <span class="note-label"><span class="icon" data-icon="check_circle"></span>成功</span>
  <p>…</p>
</div>
<div class="note note-info">
  <span class="note-label"><span class="icon" data-icon="info"></span>情報</span>
  <p>…</p>
</div>
```

書いたら `node scripts/icons.mjs <HTML>` を実行する。空の要素の中に `<svg>` が入る。名前を直したら、もう一度実行する（前の `<svg>` は消して入れ直す）。

決まり:

- 置くのは、要点のラベル（`.summary-label`）と、補足・注意・エラー・成功・情報のラベル（`.note-label`）の頭だけ。要点には `flag`、補足と情報には `info`、注意には `warning`、エラーには `error`、成功には `check_circle` を使う。優先度のバッジ（P0〜P2）・状態の表示・表・見出し・本文には置かない。
- ラベルに付けるなら、資料の中のすべての要点と `.note-label` に付ける。一部だけに付けない。
- アイコンは必ず文字と組にする。アイコンだけで意味を伝えない。ラベルの「要点」「補足」「注意」「エラー」「成功」「情報」の文字は消さない。
- ページを操作するボタン（本文の幅・配色・言語の切り替え、図の拡大、拡大の枠、コードのコピー）のアイコンは、ここの決まりの外にある。スクリプトが作るアイコンだけのボタンで、形は自分で描いたもの（`shared/css/ui-icons.css`）。本文に置くアイコンには使わない。
- 見出しの飾りにしない。状態（完了・問題・注意）は、いままでどおり文字で書く。`diagrams/hand.md` の「読み上げへの配慮」の、記号や絵文字を使わない決まりは、アイコンを使っても変わらない。
- 色は、隣の文字と同じになる（`fill="currentColor"`）。アイコンだけの色は付けない。大きさは 24px（template.html の `.icon`）。
- `<svg>` には `aria-hidden="true"` が付き、読み上げソフトは読まない。意味は、組にした文字で伝える。
- アイコンが 1つでもあると、icons.mjs が Material Symbols のライセンス（Apache License 2.0）の全文を、`</body>` の前にコメントで 1回だけ入れる。ファイルは約 11KB 大きくなる。このコメントは消さない。アイコンをすべて消して icons.mjs を実行すると、コメントも消える。
- check.mjs は、次のものを問題として出す: 入れ忘れ・一覧にない名前・名前を直したあとの入れ直し忘れ・ライセンスの全文の入れ忘れ・文字と組になっていないアイコン・見出しの中のアイコン。ラベルの外にあるアイコンは「注意」として出す（終了コードは変えない）。注意に出たら、要る場面かを見直す。
- 足りないアイコンは、リポジトリの `scripts/import-icons.mjs` に足して取り出し直す（README.md の「直すとき」）。
