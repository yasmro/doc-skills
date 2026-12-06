#!/usr/bin/env node
// このファイルは shared/scripts/code-colors.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// HTML の中のコード（<pre> の中の <code class="language-…">）に、言語の文法どおりの色を付ける。
//
// 使い方（スキルのフォルダで）:
//   node scripts/code-colors.mjs <HTML>          … 色を付ける。コードを直したら、もう一度実行する（前の色は外して付け直す）
//   node scripts/code-colors.mjs <HTML> --check  … 書き換えずに、付け直しが要るかだけを調べる（要れば終了コード 1）
//
// HTML の中の書き方（コードは、これまでどおり &lt; &gt; &amp; で書く）:
//   report-html: <pre><code class="language-js">…</code></pre>
//   slide-html:  <pre class="code" data-hl="2"><code class="language-js">…</code></pre>
//   - language- のあとは言語の名前（html・css・js・ts・json・yaml・bash・python・sql など。Shiki の名前）
//   - ログやコマンドの出力のように、色の要らないコードには class を付けない。このスクリプトは触らない
//   - コードの中のタグ（<mark> など）は、色を付けるときに外れる。外したものは知らせる
//
// 色は、語の種類ごとの class（下の TOKEN_CLASSES の t-key など）で付ける。色の値は、各スキルの template.html の CSS が決める。
// コードの書き方（文字参照など）は元のまま残し、色の span を差し込むだけにする。
// 色を付けたコードには data-colored="<言語> <中身の要約>" が付く。check.mjs と check-slides.mjs は、言語を書いたのに
// data-colored がないコードと、言語や中身が data-colored と合わないコード（付け直し忘れ）を問題として出す。
// 色付けはここ（Node.js）で済ませ、HTML にスクリプトは足さない。
// 動かすには、スキルのフォルダで `npm install`（shiki と entities が入る）が要る。入っていなければ、何をすればよいかを出して終了コード 3 で終わる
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

// class の値から、language- のあとの言語の名前を取り出す（check.mjs と check-slides.mjs も使う）
export const langOf = cls => cls?.match(/(?:^|\s)language-([\w+#.-]+)/)?.[1].toLowerCase();

// コードの中身を、色付けに使う文字（text）と、元の書き方の切れ目（units）に分ける。
//   - タグと HTML のコメントは外し、removed に入れる
//   - 文字参照（&lt; &hellip; &#38; など）は、ブラウザと同じに戻す（decode は entities の decodeHTML）。
//     1 つの文字参照を 1 つの切れ目にし、色の span で途中を切らない
//   - タグや文字参照にならない素の < や & は、ブラウザと同じく 1 文字として扱う
const PART_RE = /<!--[\s\S]*?-->|<\/?[A-Za-z][^>]*>|&(?:#[xX][\da-fA-F]+;?|#\d+;?|[A-Za-z][A-Za-z\d]*;?)|[\s\S]/g;
export function parseCode(body, decode) {
  const units = [], removed = [];
  let text = '';
  for (const [part] of body.matchAll(PART_RE)) {
    if (part.length > 1 && part[0] === '<') { removed.push(part); continue; }
    const t = part.length > 1 ? decode(part) : part;
    units.push({ src: part, text: t });
    text += t;
  }
  return { units, text, removed };
}

// コードの中身の要約（FNV-1a）。空白は数えない（slide-html は、ページを開いたときにコードを行に分け、空の行に空白を入れるため）
export function codeHash(text) {
  const s = text.replace(/\s+/g, '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

// 色の付け直しが要るかを調べる（check.mjs と check-slides.mjs が使う）。要らなければ null。
// colored は data-colored の値、text はブラウザで読んだコードの文字（textContent）
export function colorProblem({ lang, colored, text }) {
  if (!colored) return 'コードに色が付いていない';
  const [doneLang, doneHash] = colored.split(' ');
  if (doneLang !== lang) return `言語を language-${lang} に変えたあと、色を付け直していない`;
  if (doneHash !== codeHash(text)) return 'コードを直したあと、色を付け直していない';
  return null;
}

// 1 行の語を、同じ class の続きごとにまとめる。空白だけの語は、前のまとまりに入れる（span の数を減らす）
function segmentsOf(line, classOf) {
  const out = [];
  for (const t of line) {
    const cls = classOf.get(t.color?.toLowerCase()) ?? null;
    const last = out[out.length - 1];
    if (last && (last.cls === cls || !t.content.trim())) last.len += t.content.length;
    else out.push({ cls, len: t.content.length });
  }
  return out;
}

// 元の書き方（units）を、まとまりの長さの順に切り出して span で包む。
// 文字参照が 2 つのまとまりにまたがるときは、始まった側のまとまりに丸ごと入れる。
// slide-html は、ページを開いたときにコードを行（.line）に分けるので、span は行をまたがせない
function paint(code, lines, classOf) {
  let i = 0, ahead = 0; // ahead: 前のまとまりに、文字参照ごと先に入れた文字の数
  const take = n => {
    if (ahead >= n) { ahead -= n; return ''; }
    let need = n - ahead, src = '';
    while (need > 0 && i < code.units.length) {
      const u = code.units[i++];
      src += u.src;
      need -= u.text.length;
    }
    if (need > 0) throw new Error('語の長さが、コードの長さと合わない');
    ahead = -need;
    return src;
  };
  let pos = 0, out = '';
  lines.forEach((line, k) => {
    for (const s of segmentsOf(line, classOf)) {
      const src = take(s.len);
      out += s.cls && src ? `<span class="${s.cls}">${src}</span>` : src;
      pos += s.len;
    }
    if (k < lines.length - 1) {
      const br = code.text.startsWith('\r\n', pos) ? 2 : 1; // 行の区切り（\n か \r\n）
      out += take(br);
      pos += br;
    }
  });
  if (i < code.units.length || ahead) throw new Error('コードの終わりまで切り出せなかった');
  return out;
}

const PLAIN = new Set(['text', 'txt', 'plain', 'plaintext']);
const attrValue = (attrs, name) => {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i'));
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
};
const withColored = (attrs, value) =>
  attrs.replace(/\s+data-colored\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/i, '') + (value ? ` data-colored="${value}"` : '');

async function load(name, skillRoot) {
  try {
    return await import(name);
  } catch {
    console.error(`コードの色を付けるパッケージ（${name}）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
    process.exit(3);
  }
}

async function main() {
  const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const target = args.find(a => !a.startsWith('--'));
  if (!target) {
    console.error('使い方: node scripts/code-colors.mjs <HTML> [--check]');
    process.exit(2);
  }
  const html = readFileSync(target, 'utf8');

  // <pre …><code …>…</code>。中身は </code> をまたがない（</code> の後ろに </pre> 以外のものがあっても、次のコードまで読まない）
  const BLOCK_RE = /(<pre\b([^>]*)>\s*<code\b)([^>]*)>((?:(?!<\/code>)[\s\S])*)(<\/code>)/gi;
  const blocks = [];
  let line = 1, last = 0;
  for (const m of html.matchAll(BLOCK_RE)) {
    for (let k = html.indexOf('\n', last); k !== -1 && k < m.index; k = html.indexOf('\n', k + 1)) line++;
    last = m.index;
    // magic-move の材料（.magic-move-step）は、addons/magic-move/build.mjs が色を付ける
    if (/(?:^|\s)magic-move-step(?:\s|$)/.test(attrValue(m[2], 'class') ?? '')) continue;
    blocks.push({
      start: m.index, end: m.index + m[0].length, head: m[1], attrs: m[3], body: m[4], tail: m[5], line,
      lang: langOf(attrValue(m[3], 'class')), colored: attrValue(m[3], 'data-colored'),
    });
  }
  const withLang = blocks.filter(b => b.lang);
  const plain = blocks.length - withLang.length;
  const summary = () => {
    const count = new Map();
    for (const b of withLang) count.set(b.lang, (count.get(b.lang) ?? 0) + 1);
    console.log(`  言語を書いたコード ${withLang.length} 個${withLang.length ? `（${[...count].map(([l, n]) => `${l} ${n}`).join('・')}）` : ''}`);
    if (plain) console.log(`  言語のないコード ${plain} 個（色を付けていない。付けるときは <code class="language-…"> と書く）`);
  };

  // 色を付けるコードも、色を外すコード（言語を消したもの）もなければ、パッケージを読み込まずに終わる
  if (!blocks.some(b => b.lang || b.colored !== undefined)) {
    console.log(`色を付けるコードはなかった: ${target}`);
    summary();
    return;
  }

  const { decodeHTML } = await load('entities', skillRoot);
  const toColor = [...new Set(withLang.map(b => b.lang).filter(l => !PLAIN.has(l)))];
  let hl, classOf;
  if (toColor.length) {
    const shiki = await load('shiki', skillRoot);
    // in では Object の持ち物（constructor など）も言語に見えるので、hasOwn で調べる
    const unknown = withLang.filter(b => !PLAIN.has(b.lang) && !Object.hasOwn(shiki.bundledLanguages, b.lang));
    if (unknown.length) {
      for (const b of unknown) console.error(`${b.line} 行目のコード: language-${b.lang} は Shiki の知らない言語（名前は https://shiki.style/languages ）`);
      console.error('何も書き換えなかった。言語の名前を直して、もう一度実行すること。');
      process.exit(1);
    }
    const t = placeholderTheme('code-colors');
    classOf = t.classOf;
    hl = await shiki.createHighlighter({ themes: [t.theme], langs: toColor });
  }

  const notes = [];
  const next = blocks.map(b => {
    if (!b.lang && b.colored === undefined) return null;
    const code = parseCode(b.body, decodeHTML);
    const foreign = code.removed.filter(t => !t.startsWith('</') && !/^<span class="t-[a-z]+">$/.test(t));
    if (foreign.length) notes.push(`${b.line} 行目のコード: 中のタグを外した（${[...new Set(foreign)].join('・')}）。コードの中のタグは、色を付けるときに外れる`);
    const src = code.units.map(u => u.src).join('');
    // 言語を外したコードは、前に付けた色も外す
    if (!b.lang) return `${b.head}${withColored(b.attrs, null)}>${src}${b.tail}`;
    let body = src;
    if (!PLAIN.has(b.lang)) {
      body = paint(code, hl.codeToTokensBase(code.text, { lang: b.lang, theme: 'code-colors' }), classOf);
      if (parseCode(body, decodeHTML).text !== code.text) throw new Error(`${b.line} 行目のコード: 色を付けたら中身が変わった（このスクリプトの誤り）`);
    }
    return `${b.head}${withColored(b.attrs, `${b.lang} ${codeHash(code.text)}`)}>${body}${b.tail}`;
  });
  // 後ろから順に差し替える（位置で差し込むので、コードの中の $ などを特別に扱わない）
  const out = blocks.reduceRight((acc, b, i) => (next[i] === null ? acc : acc.slice(0, b.start) + next[i] + acc.slice(b.end)), html);

  if (checkOnly) {
    if (out !== html) {
      console.error(`コードの色の付け直しが要る: ${target}（node scripts/code-colors.mjs <HTML> を実行する）`);
      process.exit(1);
    }
    console.log(`コードの色は最新だった: ${target}`);
    return;
  }
  writeFileSync(target, out);
  console.log(`コードに色を付けた: ${target}`);
  summary();
  for (const n of notes) console.log(`  知らせ: ${n}`);
}

// ほかのスクリプトに読み込まれたとき（check.mjs・magic-move が関数を使う）は、動かさない
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main();
