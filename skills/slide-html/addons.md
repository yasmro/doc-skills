# 追加機能の書き方

追加機能（`magic-move`・`controls`）を入れると決めたときに読む。入れるかどうかの聞き方と、増える大きさの表は、SKILL.md の「追加機能」にある。

## magic-move の書き方

`.code-area` の中で、`pre.code` の代わりに次のように書く。コードは、ほかの `pre.code` と同じく `&lt;` `&gt;` `&amp;` で書く。色は付けなくてよい（組み立てのときに、`pre.code` と同じ塗り分けで、テーマの2色と黒で付く）。

```html
<div class="magic-move" data-lang="html">
<pre class="magic-move-step"><code>ステップ 0 のコード</code></pre>
<pre class="magic-move-step"><code>ステップ 1 のコード</code></pre>
</div>
```

- `data-lang` は言語（`html`・`css`・`js`・`ts`・`vue`・`json`・`bash` など）。`data-from="2"` で、2回目のステップから動き始める。
- 押す回数（ステップ）は、コードの状態の数から自動で決まる。吹き出しは `.callouts.is-static` で上から並べ、`data-step` で合わせて出す。
- 書き終えたら、組み立てる。コードを直したら、もう一度実行する。外すときは `--remove` を付ける。

```bash
cd <スキルのフォルダ>
node addons/magic-move/build.mjs <出力した HTML>
```

- 一覧・印刷・PDF では、最後の状態のコードが出る。動きを減らす設定（prefers-reduced-motion）の画面では、動かさずに切り替える。
- 見本は `examples/addon-magic-move.html`（11枚目）。

## controls の入れ方

スライドの中には何も書かない。スライドを書き終えたら、次のコマンドで入れる。外すときは `--remove` を付ける。

```bash
cd <スキルのフォルダ>
node addons/controls/build.mjs <出力した HTML>
```

- パネルは、ポインターを動かすか画面に触れると出て、3秒そのままにすると消える。開いた直後は出ない。キーでの操作は、入れる前と同じに使える。
- 発表者の画面・印刷・PDF には出ない。check-slides.mjs の1枚ずつの画像にも写らない。パネルの見た目は、check-slides.mjs が作る `controls.png` で確かめる。
- Artifact の中では、発表者の画面と印刷のボタンは出ない（Artifact が別の窓と印刷を止めるため）。全画面のボタンは、全画面が使える画面でだけ出る。
- パネルの色は、どのテーマでも白い背景と黒い文字。今のページ番号だけ、テーマのキーカラー（`--primary-text`）で出る。キーカラーが明るく、暗いスライドの上でコントラスト比が 4.5:1 に届かないテーマ（navy-gold など）では、自動で濃いほうの色（`--primary-dark`）になる。
- スライドを直しても、入れ直さなくてよい。magic-move と一緒に入れてよい（どちらを先に入れてもよい）。
- 見本は `examples/addon-controls.html`（11枚目に、パネルの説明のスライドがある）。
