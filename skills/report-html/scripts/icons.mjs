#!/usr/bin/env node
// このファイルは shared/scripts/icons.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// HTML の中のアイコンの置き場所（名前だけを書いた空の要素）に、Material Symbols の <svg> を入れる。
// slide-html と report-html に写す。chart.mjs も、図のノードにアイコンを置くときに、このファイルを使う。
//
// 使い方（スキルのフォルダで）:
//   node scripts/icons.mjs <HTML>             … アイコンを入れる。名前を直したら、もう一度実行する（前の SVG は消して入れ直す）
//   node scripts/icons.mjs <HTML> --check     … 書き換えずに、入れ直しが要るかだけを調べる（要れば終了コード 1）
//   node scripts/icons.mjs --list             … 使える名前を、分けた見出しごとに出す
//   node scripts/icons.mjs --catalog <出力.html> … 使えるアイコンを名前付きで並べた一覧のページを作る
//
// HTML の中の書き方:
//   <span class="icon" data-icon="database"></span>
//   - data-icon は Material Symbols の名前（--list で出るもの）。中に <svg class="icon-svg"> が入る。手で書き換えない
//   - SVG には aria-hidden="true" を付ける（アイコンは必ず文字と組にするので、読み上げは文字だけでよい）
//   - 色は隣の文字と同じ（fill="currentColor"）。大きさは各スキルの CSS（.icon）が決める
//   - アイコンが 1 つでもあれば、Material Symbols のライセンス（Apache License 2.0）の全文を、</body> の前にコメントで 1 回だけ入れる。
//     アイコンがなくなれば消す
//
// 使う場所の決まり（文字と組にする・見出しの中に置かない・決めた場所の外に置かない）は、
// check.mjs と check-slides.mjs が、findIconPlacement で確かめる
import { readFileSync, realpathSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { ICONS, ICONS_LICENSE, ICONS_SOURCE, ICONS_VIEWBOX } from './icons-data.mjs';

export const isIcon = name => typeof name === 'string' && Object.hasOwn(ICONS, name);

// <span class="icon"> の中に入れる SVG。大きさは CSS で決める
export const iconSvg = name =>
  `<svg class="icon-svg" viewBox="${ICONS_VIEWBOX}" aria-hidden="true" focusable="false" fill="currentColor"><path d="${ICONS[name].d}"/></svg>`;

// 図（SVG）の中に置くアイコン。(x, y) は左上、size は一辺の長さ。color は塗りの色（テーマの変数など）。
// 入れ子の <svg> にせず <g> で描く（chart.mjs は、描き直すときに前の図を最初の </svg> までで消すため）。
// アイコンの座標は viewBox（0 -960 960 960）のとおり y が -960〜0 なので、size 分下げてから縮める
export const iconInSvg = (name, x, y, size, color) => {
  const r = n => Math.round(n * 1000) / 1000;
  return `<g class="icon-svg" transform="translate(${r(x)} ${r(y + size)}) scale(${r(size / 960)})" aria-hidden="true"><path d="${ICONS[name].d}" style="fill: ${color}"/></g>`;
};

// アイコンの置き場所。data-icon のある <span>（中身は前に入れた SVG か、空）
const SPAN_RE = /<span\b([^>]*?)\bdata-icon\s*=\s*(["'])([^"']*)\2([^>]*)>([\s\S]*?)<\/span>/g;
// 入れたアイコン。置き場所の <svg> と、図の中の <g>
const HAS_ICON_RE = /<(?:svg|g)\b[^>]*\bclass="icon-svg"/;
const BEGIN = '<!-- @icons-license begin';
const END = '@icons-license end -->';
const LICENSE_RE = /\n?<!-- @icons-license begin[\s\S]*?@icons-license end -->\n?/g;
// コメントの中に「--」は書けないので、ライセンスの文の「--」は「- -」にする
const LICENSE_BLOCK = `${BEGIN}
この資料のアイコンは Material Symbols（Copyright Google LLC。${ICONS_SOURCE}）で、Apache License 2.0 のもとで使っている。全文:

${ICONS_LICENSE.replace(/--/g, '- -')}
${END}`;

// アイコンがあればライセンスの全文を 1 回だけ入れ、なければ消す。</body> がなければ最後に足す
export function withIconLicense(html) {
  const bare = html.replace(LICENSE_RE, '\n');
  if (!HAS_ICON_RE.test(bare)) return bare;
  const at = bare.lastIndexOf('</body>');
  return at < 0 ? `${bare.trimEnd()}\n${LICENSE_BLOCK}\n` : `${bare.slice(0, at).trimEnd()}\n${LICENSE_BLOCK}\n${bare.slice(at)}`;
}

// 置き場所にアイコンを入れる。一覧にない名前があれば errors に入れ、その場所は変えない
export function fillIcons(html) {
  const errors = [];
  let count = 0;
  const filled = html.replace(SPAN_RE, (all, pre, q, name, post, inner) => {
    if (!isIcon(name)) {
      errors.push(`一覧にない名前「${name}」（node scripts/icons.mjs --list で名前を見る）`);
      return all;
    }
    if (!/(?:^|\s)icon(?:\s|$)/.test(`${pre}${post}`.match(/\bclass\s*=\s*(["'])(.*?)\1/)?.[2] ?? '')) {
      errors.push(`「${name}」の置き場所に class="icon" がない（<span class="icon" data-icon="${name}"></span> と書く）`);
      return all;
    }
    count++;
    return `<span${pre}data-icon=${q}${name}${q}${post}>${iconSvg(name)}</span>`;
  });
  return { html: withIconLicense(filled), count, errors };
}

// 書き換えずに確かめる。入れ忘れ・一覧にない名前・名前を直したあとの入れ直し忘れ・ライセンスの全文の入れ忘れ
export function iconProblems(html) {
  const out = [];
  for (const [, , , name, , inner] of html.matchAll(SPAN_RE)) {
    if (!isIcon(name)) out.push(`一覧にない名前「${name}」（node scripts/icons.mjs --list で名前を見る）`);
    else if (!inner.trim()) out.push(`「${name}」の置き場所に、アイコンが入っていない`);
    else if (inner !== iconSvg(name)) out.push(`「${name}」の置き場所のアイコンが、名前と合っていない（名前を直したあと、入れ直していない）`);
  }
  const bare = html.replace(LICENSE_RE, '\n');
  const blocks = html.match(LICENSE_RE) ?? [];
  if (HAS_ICON_RE.test(bare)) {
    if (!blocks.length) out.push('アイコンがあるのに、ライセンスの全文（Apache License 2.0）のコメントがない');
    else if (blocks.length > 1 || blocks[0].trim() !== LICENSE_BLOCK) out.push('ライセンスの全文のコメントが、2 つ以上あるか、いまのものと違う');
  }
  return out;
}

// ブラウザの中で動かす（page.evaluate に渡す）。allowed は、アイコンを置いてよい場所の CSS セレクター。
// 文字と組になっていないもの・見出しの中にあるもの・決めた場所の外にあるものを、名前と近くの文字で返す
export function findIconPlacement(allowed) {
  const r = { unpaired: [], inHeading: [], outside: [] };
  for (const el of document.querySelectorAll('[data-icon]')) {
    const box = el.parentElement;
    const text = (box?.textContent ?? '').replace(el.textContent ?? '', '').replace(/\s+/g, ' ').trim();
    const what = `「${el.getAttribute('data-icon')}」${text ? `（${text.slice(0, 20)}）` : ''}`;
    if (!text) r.unpaired.push(what);
    if (el.closest('h1, h2, h3, h4, h5, h6')) r.inHeading.push(what);
    if (!allowed.some(s => el.matches(s))) r.outside.push(what);
  }
  return r;
}

// 一覧のページ。分けた見出しごとに、アイコンと名前を並べる。明るい配色と暗い配色の両方で読める
function catalog() {
  const groups = {};
  for (const [name, { group }] of Object.entries(ICONS)) (groups[group] ??= []).push(name);
  const sections = Object.entries(groups).map(([group, names]) => `<section>
<h2>${group}（${names.length}）</h2>
<ul>
${names.map(n => `<li><span class="icon" data-icon="${n}">${iconSvg(n)}</span><code>${n.replace(/_/g, '_<wbr>')}</code></li>`).join('\n')}
</ul>
</section>`).join('\n');
  return withIconLicense(`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>アイコンの一覧</title>
<style>
:root { color-scheme: light dark; --ink: #1a1a1a; --sub: #4d4d4d; --rule: #cccccc; --paper: #ffffff; --bg: #f8f8fb; }
@media (prefers-color-scheme: dark) { :root { --ink: #f2f2f2; --sub: #cccccc; --rule: #4d4d4d; --paper: #1a1a1a; --bg: #0d0d0d; } }
body { margin: 0; padding: 32px 16px 64px; background: var(--bg); color: var(--ink); font-family: "Noto Sans JP", "Hiragino Sans", sans-serif; line-height: 1.7; }
main { max-width: 1080px; margin: 0 auto; }
h1 { font-size: 28px; margin: 0 0 8px; }
h2 { font-size: 20px; margin: 40px 0 12px; }
p { margin: 0 0 8px; color: var(--sub); }
p code, li code { font-family: ui-monospace, Menlo, monospace; font-size: 14px; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px solid var(--rule); border-radius: 8px; background: var(--paper); }
li code { min-width: 0; }
.icon { display: inline-flex; flex: none; width: 32px; height: 32px; }
.icon svg { width: 100%; height: 100%; }
</style>
</head>
<body>
<main>
<h1>アイコンの一覧</h1>
<p>Material Symbols（Outlined・太さ 300）から取り出した ${Object.keys(ICONS).length} 個。取り出し元: ${ICONS_SOURCE}。</p>
<p>HTML には <code>&lt;span class="icon" data-icon="名前"&gt;&lt;/span&gt;</code> と書き、<code>node scripts/icons.mjs &lt;HTML&gt;</code> で SVG を入れる。足りないときは、リポジトリの <code>scripts/import-icons.mjs</code> に足して取り出し直す。</p>
${sections}
</main>
</body>
</html>
`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    const groups = {};
    for (const [name, { group }] of Object.entries(ICONS)) (groups[group] ??= []).push(name);
    for (const [group, names] of Object.entries(groups)) console.log(`${group}: ${names.join(' ')}`);
    console.log(`（${Object.keys(ICONS).length} 個。${ICONS_SOURCE}）`);
    return;
  }
  const ci = args.indexOf('--catalog');
  if (ci >= 0) {
    const out = args[ci + 1];
    if (!out) {
      console.error('使い方: node scripts/icons.mjs --catalog <出力.html>');
      process.exit(2);
    }
    writeFileSync(out, catalog());
    console.log(`アイコンの一覧のページを作った（${Object.keys(ICONS).length} 個）: ${out}`);
    return;
  }
  const check = args.includes('--check');
  const file = args.find(a => !a.startsWith('--'));
  if (!file) {
    console.error('使い方: node scripts/icons.mjs <HTML> [--check] ／ --list ／ --catalog <出力.html>');
    process.exit(2);
  }
  const html = readFileSync(file, 'utf8');
  if (check) {
    const p = iconProblems(html);
    for (const x of p) console.log(`- ${x}`);
    console.log(p.length ? `入れ直しが要る（${p.length} 件）。node scripts/icons.mjs ${file} を実行する` : 'アイコンはどれも入れ済み');
    process.exit(p.length ? 1 : 0);
  }
  const { html: next, count, errors } = fillIcons(html);
  if (errors.length) {
    console.error(`入れられなかったアイコンがある（${errors.length} 件）。HTML は書き換えていない:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  if (next !== html) writeFileSync(file, next);
  console.log(`アイコンを ${count} 個入れた${count ? '（ライセンスの全文をコメントで入れた）' : ''}: ${file}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
