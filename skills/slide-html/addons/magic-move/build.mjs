#!/usr/bin/env node
// 追加機能 Magic Move を、スライドの HTML に入れる（入れ直す）・外す。
// コードの書き換わりを、同じ語はすっと動かし、消える語は薄くして消し、増える語は薄い状態から出す動きで見せる。
//
// 使い方（スキルのフォルダで）:
//   node addons/magic-move/build.mjs <スライドの HTML>           … 入れる。コードを直したら、もう一度実行する
//   node addons/magic-move/build.mjs <スライドの HTML> --remove  … 外す
//
// スライドの中の書き方（コードは、ほかの pre.code と同じく &lt; &gt; &amp; で書く）:
//   <div class="magic-move" data-lang="html">        … class にほかの名前を足してもよい。中に div を置いてもよい
//     <pre class="magic-move-step"><code>ステップ 0 のコード</code></pre>
//     <pre class="magic-move-step"><code>ステップ 1 のコード</code></pre>
//   </div>
//   - data-lang: 言語（html・css・js・ts・vue・json・bash など、Shiki の名前）
//   - data-from: 何回目のステップから動き始めるか（省くと 0。同じスライドのほかのステップのあとに動かすとき）
//   - data-duration: 1回の動きの長さ（ミリ秒。省くと 600）
//
// 重い処理（コードの色付けと、前後のコードの語の対応）は、ここ（Node.js）で済ませる。
// HTML に埋め込むのは、@shikijs/magic-move の描く部分（約 12KB）と、計算の結果だけ。
// 動かすには、スキルのフォルダで `npm install`（shiki と @shikijs/magic-move が入る）が要る
import { readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, '..', '..');
const [, , target, flag] = process.argv;
if (!target) {
  console.error('使い方: node addons/magic-move/build.mjs <スライドの HTML> [--remove]');
  process.exit(2);
}

const BEGIN = '<!-- @addon magic-move begin -->';
const END = '<!-- @addon magic-move end -->';
let html = readFileSync(target, 'utf8');
const before = Buffer.byteLength(html);
const assetsRe = new RegExp(`\\n?${BEGIN}[\\s\\S]*?${END}\\n?`, 'g');
const dataRe = /\s*<script type="application\/json" class="magic-move-data">[\s\S]*?<\/script>/g;

// 部品（class に magic-move を含む div）を探す。中に div があってもよいように、div の入れ子を数えて閉じタグを決める。
// コードは &lt; で書き、埋め込むデータは < を \u003c にしてあるので、中の「<div」はタグだけ
const OPEN_RE = /<div\b[^>]*\bclass="(?:[^"]*\s)?magic-move(?:\s[^"]*)?"[^>]*>/g;
function findBlocks(src) {
  const out = [];
  for (const m of src.matchAll(OPEN_RE)) {
    if (out.length && m.index < out[out.length - 1].end) continue; // 部品の中の部品は数えない
    const tagRe = /<\/?div\b[^>]*>/g;
    tagRe.lastIndex = m.index + m[0].length;
    let depth = 1, t;
    while ((t = tagRe.exec(src))) {
      depth += t[0][1] === '/' ? -1 : 1;
      if (depth === 0) break;
    }
    if (!t) {
      console.error(`Magic Move の部品が閉じていない（${src.slice(0, m.index).split('\n').length} 行目の ${m[0]}）。`);
      process.exit(1);
    }
    const line = src.slice(0, m.index).split('\n').length;
    out.push({ start: m.index, end: t.index + t[0].length, open: m[0], inner: src.slice(m.index + m[0].length, t.index), line });
  }
  return out;
}
const setAttr = (tag, name, value) => {
  const stripped = tag.replace(new RegExp(`\\s${name}="[^"]*"`), '');
  return value === null ? stripped : stripped.replace(/>$/, ` ${name}="${value}">`);
};
// 見つけた部品を、後ろから順に差し替える（位置で差し込むので、コードの中の $ などを特別に扱わない）
const replaceBlocks = (src, list, make) => list.reduceRight((acc, b) => acc.slice(0, b.start) + make(b) + acc.slice(b.end), src);

if (flag === '--remove') {
  html = html.replace(assetsRe, '\n');
  html = replaceBlocks(html, findBlocks(html), b => `${setAttr(b.open, 'data-steps', null)}${b.inner.replace(dataRe, '')}</div>`);
  writeFileSync(target, html);
  console.log(`Magic Move を外した: ${target}（${(before / 1024).toFixed(1)}KB → ${(Buffer.byteLength(html) / 1024).toFixed(1)}KB）`);
  process.exit(0);
}

let shiki, core;
try {
  shiki = await import('shiki');
  core = await import('@shikijs/magic-move/core');
} catch {
  console.error(`Magic Move を組み立てる部品（shiki・@shikijs/magic-move）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
  process.exit(3);
}

const unescape = s => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const blocks = findBlocks(html).map(b => {
  const attr = n => b.open.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
  const int = (n, def) => {
    const v = attr(n) ?? String(def);
    if (!/^\d+$/.test(v)) {
      console.error(`Magic Move の部品（${b.line} 行目）の ${n}="${v}" は、0 以上の整数で書く。`);
      process.exit(1);
    }
    return Number(v);
  };
  const codes = [...b.inner.matchAll(/<pre\b[^>]*\bclass="(?:[^"]*\s)?magic-move-step(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/pre>/g)]
    .map(x => unescape(x[1]).replace(/^\n/, '').replace(/\n\s*$/, ''));
  return { ...b, lang: attr('data-lang') || 'html', from: int('data-from', 0), duration: int('data-duration', 600), codes };
});

if (!blocks.length) {
  html = html.replace(assetsRe, '\n');
  writeFileSync(target, html);
  console.log('Magic Move の部品（<div class="magic-move">）がないので、追加機能は入れなかった（入っていれば外した）。');
  process.exit(0);
}
for (const b of blocks) {
  if (b.codes.length < 2) {
    console.error(`Magic Move の部品（${b.line} 行目）に、コードの状態（<pre class="magic-move-step">）が2つ以上ない（${b.codes.length} 個）。`);
    process.exit(1);
  }
}

// 語の種類ごとに仮の色を割り当てた Shiki のテーマで色付けし、あとで仮の色をスライドのテーマの変数に置き換える。
// 塗り分けは template.html の pre.code（.t-tag・.t-attr・.t-str・.t-com）とそろえる（色を増やさない）
const PLACEHOLDER = {
  '#000000': 'var(--ink)',            // ふつうの文字・記号
  '#000001': 'var(--primary-text)',   // タグの名前・キーワード
  '#000002': 'var(--secondary-text)', // 属性の名前・プロパティ・数
  '#000003': 'var(--ink-sub)',        // 文字列
  '#000004': 'var(--ink-muted)',      // コメント
};
const theme = {
  name: 'slide-html',
  type: 'light',
  fg: '#000000',
  bg: '#ffffff',
  settings: [
    { settings: { foreground: '#000000' } },
    { scope: ['entity.name.tag', 'keyword', 'storage', 'support.type.property-name.css', 'entity.name.function', 'support.function'], settings: { foreground: '#000001' } },
    { scope: ['entity.other.attribute-name', 'variable.other.property', 'support.type.property-name', 'meta.object-literal.key', 'constant.numeric', 'constant.language', 'support.constant'], settings: { foreground: '#000002' } },
    { scope: ['string', 'string.quoted', 'punctuation.definition.string'], settings: { foreground: '#000003' } },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: '#000004', fontStyle: 'italic' } },
  ],
};
const langs = [...new Set(blocks.map(b => b.lang))];
let hl;
try {
  hl = await shiki.createHighlighter({ themes: [theme], langs });
} catch (e) {
  console.error(`Shiki がこの言語を知らない: ${langs.join('、')}（${e.message}）`);
  process.exit(1);
}
// 計算の結果を小さくして埋め込む。runtime.js の inflate() が元の形に戻す
//   - 語のキー（45 文字ほどの文字列）を、短い番号に置き換える
//   - 色（var(--shiki-token-…)）を、色の一覧の番号に置き換える
//   - 同じ並びの語（「進むときの前」と「その状態」など）は、1回だけ入れて番号で指す
function packer() {
  const keys = new Map(), colors = [], lists = [], seen = new Map();
  const id = (map, v) => { if (!map.has(v)) map.set(v, map.size); return map.get(v); };
  const colorIds = new Map();
  return {
    add(info) {
      const list = info.tokens.map(t => {
        const c = t.color ? id(colorIds, PLACEHOLDER[t.color.toLowerCase()] ?? 'var(--ink)') : -1;
        const row = [t.content, id(keys, t.key), c];
        if (t.htmlStyle) row.push(t.htmlStyle);
        return row;
      });
      const sig = JSON.stringify(list);
      if (!seen.has(sig)) { seen.set(sig, lists.length); lists.push(list); }
      return seen.get(sig);
    },
    done: () => ({ colors: [...colorIds.keys()], lists }),
  };
}
const dataBytes = [];
for (const b of blocks) {
  const toks = code => core.codeToKeyedTokens(hl, code, { lang: b.lang, theme: 'slide-html' });
  const pk = packer();
  // 色付けは、コードの状態ごとに1回だけ。syncTokenKeys は渡した語の並びを書き換えるので、写しを渡す
  const base = b.codes.map(toks);
  const states = base.map(t => pk.add(t));
  const fwd = [], back = [];
  for (let k = 0; k < base.length - 1; k++) {
    const f = core.syncTokenKeys(structuredClone(base[k]), structuredClone(base[k + 1]));
    fwd.push([pk.add(f.from), pk.add(f.to)]);
    const r = core.syncTokenKeys(structuredClone(base[k + 1]), structuredClone(base[k]));
    back.push([pk.add(r.from), pk.add(r.to)]);
  }
  // </script> で切れないように、< を書き換えて埋め込む
  const json = JSON.stringify({ duration: b.duration, ...pk.done(), states, fwd, back }).replace(/</g, '\\u003c');
  dataBytes.push(Buffer.byteLength(json));
  const inner = b.inner.replace(dataRe, '').replace(/\s*$/, '');
  b.next = `${setAttr(b.open, 'data-steps', b.from + b.codes.length - 1)}${inner}\n  <script type="application/json" class="magic-move-data">${json}</script>\n</div>`;
}
html = replaceBlocks(html, blocks, b => b.next);

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve('@shikijs/magic-move/core'));
const renderer = readFileSync(join(dist, 'renderer.mjs'), 'utf8').replace(/^export \{[^}]*\};?\s*$/m, '');
const version = JSON.parse(readFileSync(join(dist, '..', 'package.json'), 'utf8')).version;
const libCss = readFileSync(join(dist, 'style.css'), 'utf8');
// MIT ライセンスは、写しに著作権の表示とライセンスの文を含めることを求める。描く部分を埋め込むので、全文も一緒に入れる
const license = readFileSync(join(dist, '..', 'LICENSE'), 'utf8').trim().replace(/--/g, '- -');
const assets = `${BEGIN}
<!-- 追加機能 Magic Move。addons/magic-move/build.mjs が入れたもの。手で書き換えない（コードを直したら build.mjs をもう一度実行する）
     描く部分は @shikijs/magic-move ${version} の renderer.mjs と style.css。ライセンスは次のとおり

${license}
-->
<style>
${libCss}
${readFileSync(join(here, 'style.css'), 'utf8')}</style>
<script>
${renderer}
${readFileSync(join(here, 'runtime.js'), 'utf8')}</script>
${END}`;
html = html.replace(assetsRe, '\n');
const bodyEnd = html.lastIndexOf('</body>');
html = html.slice(0, bodyEnd) + `${assets}\n` + html.slice(bodyEnd);
writeFileSync(target, html);

const after = Buffer.byteLength(html);
const kb = n => `${(n / 1024).toFixed(1)}KB`;
console.log(`Magic Move を入れた: ${target}`);
console.log(`  部品 ${blocks.length} 個（コードの状態 ${blocks.map(b => b.codes.length).join('・')} 個）`);
console.log(`  増えた大きさ: 描く部分 ${kb(Buffer.byteLength(assets))}、計算の結果 ${dataBytes.map(kb).join('・')}`);
console.log(`  ファイルの大きさ: ${kb(before)} → ${kb(after)}`);
