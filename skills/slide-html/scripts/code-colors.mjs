#!/usr/bin/env node
// このファイルは shared/scripts/code-colors.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// HTML の中のコード（<pre> の中の <code class="language-…">）に、言語の文法どおりの色を付ける。
//
// 使い方（スキルのフォルダで）: node scripts/code-colors.mjs <HTML>
//   - コードを直したら、もう一度実行する。前に付けた色は外して付け直す
//
// HTML の中の書き方（コードは、これまでどおり &lt; &gt; &amp; で書く）:
//   report-html: <pre><code class="language-js">…</code></pre>
//   slide-html:  <pre class="code" data-hl="2"><code class="language-js">…</code></pre>
//   - language- のあとは言語の名前（html・css・js・ts・json・yaml・bash・python・sql など。Shiki の名前）
//   - ログやコマンドの出力のように、色の要らないコードには class を付けない。このスクリプトは触らない
//
// 色は、語の種類ごとの class（下の TOKEN_CLASSES の t-key など）で付ける。色の値は、各スキルの template.html の CSS が決める。
// 色を付けたコードには data-colored="<言語>" が付く。check.mjs と check-slides.mjs は、言語を書いたのに
// data-colored のないコードを問題として出す。
// 色付けはここ（Node.js）で済ませ、HTML にスクリプトは足さない。
// 動かすには、スキルのフォルダで `npm install`（shiki が入る）が要る。入っていなければ、何をすればよいかを出して終了コード 3 で終わる
import { readFileSync, realpathSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// 語の種類（class）と、それに当たる TextMate のスコープ。
// スコープは、いちばん内側で当てはまったものが使われ、同じ語には長く書いたもの（より細かいもの）が勝つ。
// class が null の行は、広いスコープの中の、色の要らない語（演算子・コマンドの引数・キーの後ろの「:」・文字列の中の式）を黒に戻す。
// slide-html の追加機能 magic-move も、この表で色を分ける（動かないコードと動くコードの色をそろえる）
export const TOKEN_CLASSES = [
  ['t-com', ['comment']],
  ['t-str', ['string']],
  ['t-tag', ['entity.name.tag', 'punctuation.definition.tag']],
  ['t-key', ['keyword', 'storage', 'entity.name.function', 'entity.name.type', 'entity.other.inherited-class', 'support.function', 'support.type', 'support.type.property-name.css', 'keyword.operator.new', 'keyword.operator.expression', 'keyword.operator.logical.python']],
  ['t-attr', ['entity.other.attribute-name', 'constant.other.option']],
  ['t-prop', ['support.type.property-name', 'variable.other.property', 'variable.other.object.property', 'variable.object.property', 'meta.object-literal.key']],
  ['t-num', ['constant.numeric', 'constant.language', 'support.constant', 'keyword.other.unit']],
  [null, ['keyword.operator', 'string.unquoted.argument', 'punctuation.separator.key-value', 'meta.template.expression']],
];

// 語の種類ごとに仮の色（#000001 …）を割り当てた Shiki のテーマと、仮の色から class を引く表
export function placeholderTheme(name) {
  const classOf = new Map();
  const settings = [{ settings: { foreground: '#000000' } }];
  TOKEN_CLASSES.forEach(([cls, scope], i) => {
    const color = cls ? `#0000${(i + 1).toString(16).padStart(2, '0')}` : '#000000';
    if (cls) classOf.set(color, cls);
    settings.push({ scope, settings: { foreground: color } });
  });
  return { theme: { name, type: 'light', fg: '#000000', bg: '#ffffff', settings }, classOf };
}

const PLAIN = new Set(['text', 'txt', 'plain', 'plaintext']);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unescape = s => s.replace(/<[^>]+>/g, '')
  .replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

// 1 行ずつ span にする。slide-html は、ページを開いたときにコードを行（.line）に分けるので、span は行をまたがせない
function toHtml(lines, classOf) {
  return lines.map(line => {
    let out = '', cur = null, buf = '';
    const flush = () => {
      if (buf) out += cur ? `<span class="${cur}">${esc(buf)}</span>` : esc(buf);
      buf = '';
    };
    for (const t of line) {
      const cls = classOf.get(t.color?.toLowerCase()) ?? null;
      // 空白だけの語は、前の語と同じ span に入れる（span の数を減らす）
      if (cls !== cur && t.content.trim()) { flush(); cur = cls; }
      buf += t.content;
    }
    flush();
    return out;
  }).join('\n');
}

async function main() {
  const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const target = process.argv[2];
  if (!target) {
    console.error('使い方: node scripts/code-colors.mjs <HTML>');
    process.exit(2);
  }
  let html = readFileSync(target, 'utf8');

  // <pre …><code …>…</code></pre>。コードの中の < は &lt; で書くので、</code> はコードの終わりにしかない
  const BLOCK_RE = /(<pre\b[^>]*>\s*<code\b)([^>]*)(>)([\s\S]*?)(<\/code>\s*<\/pre>)/g;
  const blocks = [...html.matchAll(BLOCK_RE)].map(m => ({
    start: m.index,
    end: m.index + m[0].length,
    head: m[1], attrs: m[2], body: m[4], tail: m[5],
    lang: m[2].match(/\bclass="(?:[^"]*\s)?language-([\w+#.-]+)/)?.[1].toLowerCase(),
    line: html.slice(0, m.index).split('\n').length,
  }));
  const withLang = blocks.filter(b => b.lang);

  let shiki;
  try {
    shiki = await import('shiki');
  } catch {
    console.error(`コードの色を付ける部品（shiki）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
    process.exit(3);
  }
  const unknown = withLang.filter(b => !PLAIN.has(b.lang) && !(b.lang in shiki.bundledLanguages));
  if (unknown.length) {
    for (const b of unknown) console.error(`${b.line} 行目のコード: language-${b.lang} は Shiki の知らない言語（名前は https://shiki.style/languages ）`);
    console.error('何も書き換えなかった。言語の名前を直して、もう一度実行すること。');
    process.exit(1);
  }

  const { theme, classOf } = placeholderTheme('code-colors');
  const langs = [...new Set(withLang.map(b => b.lang).filter(l => !PLAIN.has(l)))];
  const hl = await shiki.createHighlighter({ themes: [theme], langs });

  const setColored = (attrs, lang) => attrs.replace(/\s+data-colored="[^"]*"/, '') + (lang ? ` data-colored="${lang}"` : '');
  const next = blocks.map(b => {
    // 言語を外したコードは、前に付けた色も外す
    if (!b.lang) return /data-colored=/.test(b.attrs) ? `${b.head}${setColored(b.attrs, null)}>${esc(unescape(b.body))}${b.tail}` : null;
    const code = unescape(b.body).replace(/\r\n?/g, '\n');
    const body = PLAIN.has(b.lang) ? esc(code) : toHtml(hl.codeToTokensBase(code, { lang: b.lang, theme: 'code-colors' }), classOf);
    if (unescape(body) !== code) throw new Error(`${b.line} 行目のコード: 色を付けたら中身が変わった（このスクリプトの誤り）`);
    return `${b.head}${setColored(b.attrs, b.lang)}>${body}${b.tail}`;
  });
  // 後ろから順に差し替える（位置で差し込むので、コードの中の $ などを特別に扱わない）
  html = blocks.reduceRight((acc, b, i) => (next[i] === null ? acc : acc.slice(0, b.start) + next[i] + acc.slice(b.end)), html);
  writeFileSync(target, html);

  const count = new Map();
  for (const b of withLang) count.set(b.lang, (count.get(b.lang) ?? 0) + 1);
  console.log(`コードに色を付けた: ${target}`);
  console.log(`  言語を書いたコード ${withLang.length} 個${withLang.length ? `（${[...count].map(([l, n]) => `${l} ${n}`).join('・')}）` : ''}`);
  const plain = blocks.length - withLang.length;
  if (plain) console.log(`  言語のないコード ${plain} 個（色を付けていない。付けるときは <code class="language-…"> と書く）`);
}

// ほかのスクリプトに読み込まれたとき（magic-move が TOKEN_CLASSES を使う）は、動かさない
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main();
