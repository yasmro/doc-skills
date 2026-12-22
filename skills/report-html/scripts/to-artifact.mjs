#!/usr/bin/env node
// このファイルは shared/scripts/to-artifact.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 作った HTML を、Claude の Artifact で公開できる形に作り替える。そのあと、Artifact の中と同じ決まりで開いて確かめる。
//
// 使い方: node scripts/to-artifact.mjs <file.html> [--full] [--out <出力.html>] [--shots <フォルダ>]
//   - もとの HTML と同じフォルダに <名前>.artifact.html を作る（前に作ったものは上書きする）。公開するのはこのファイル
//   - --full は、Artifact を公開できる MCP のツール（publish_files など）で公開するときに付ける。<!doctype html> から始まる完全な HTML にする。
//     Artifact ツールは公開するときに骨組みで包むが、MCP のツールは完全な HTML を求めるため
//   - 作り替えること（Artifact の決まりに合わせる）:
//       * <!doctype>・<html>・<head>・<body> を外す。公開するときに Artifact の側で包むため（--full では外さない）。<title> は先頭に置く（Artifact は先頭の 8KB しか見ない）
//       * 目印の <meta name="doc-skills:host" content="artifact"> を入れる。テンプレートはこれを見て、枠の中でも Orca 用の表示にしない
//       * <html lang> は外れるので、同じ値をスクリプトで付け直す（日本語の字形の選び方に効く。--full では <html lang> のまま残す）
//       * Google Fonts 以外から読む書体のファイル（Inter など）を取り寄せ、data URI で埋め込む。Artifact は Google Fonts の書体しか読ませない
//       * 書体の CSS ごと jsDelivr から読む Gen Interface JP は、CSS を取り寄せ、文書で使う字を含むファイルだけを埋め込んだ @font-face に置き換える
//       * 同じフォルダに置いた画像（<img src="相対パス">）を data URI で埋め込む
//       * スライドのメモ（<aside class="notes">）を外す。Artifact では発表者の画面を使わず、残すと見た人がファイルから読めるため
//       * 古い template.html で作った HTML なら、先頭の埋め込みの判定と、狭い画面で横にはみ出す所を今のものに差し替える
//   - 次のものを見つけたら一覧にして出す（見つかったら終了コード 1）
//       * Artifact が読ませないもの: Google Fonts 以外の CSS、決まった CDN 以外のスクリプト、外の画像やページの埋め込み、埋め込めなかった書体と画像
//       * 16MB を超える大きさ
//   - そのあと、Artifact の中と同じ形（Artifact の骨組みで包み、読み込みの制限をかけ、別の画面の枠に入れる）で開き、確かめる
//       * Orca 用の表示（.is-embedded）になっていないか
//       * 読み込めなかった書体と画像・止められた読み込み・ファイルに入っていないものの読み込み・スクリプトのエラー・背景色のない body
//       * Gen Interface JP の、埋め込みから漏れた字がページに出ていないか
//       * スマートフォンの幅（390px）で横にはみ出していないか
//       * パソコン（ライト）とスマートフォン（ダーク）の最初の画面を artifact-desktop.png・artifact-phone.png に写す
//       * 出力先フォルダの既定は /tmp/artifact-shots/<名前>/
//   - 題名が「名前: 説明」の形なら、確かめることとして出す（終了コードは変えない）
//
// 書体を取り寄せるので、ネットにつながっている必要がある（公開にもネットが要る）。
// 画像で確かめるには、このスキルのフォルダで `npm install` と、Chrome か Edge が要る。足りないときは、Artifact 用のファイルを作ったうえで、
// 何をすればよいかを出して終了コード 3 で終わる（画像での確認はできていない）
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { basename, dirname, extname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser } from './browser.mjs';

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const outArg = opt('--out');
const shotsArg = opt('--shots');
const full = args.includes('--full');
const input = args.find(a => !a.startsWith('--'));
if (!input) {
  console.error('使い方: node scripts/to-artifact.mjs <file.html> [--full] [--out <出力.html>] [--shots <フォルダ>]');
  process.exit(2);
}

const htmlPath = resolve(input);
const outPath = outArg ? resolve(outArg) : join(dirname(htmlPath), `${basename(htmlPath, '.html')}.artifact.html`);
if (outPath === htmlPath) {
  console.error('出力先が、もとの HTML と同じになっている。--out で別の名前にすること');
  process.exit(2);
}
// 前の出力は先に消す。途中で終わったときに、古いファイルを公開してしまわないように
rmSync(outPath, { force: true });
const shotsDir = shotsArg ? resolve(shotsArg) : join('/tmp/artifact-shots', basename(outPath, '.html'));

// Artifact が読ませる配信元（Artifact の決まり。CSP で強制され、ほかは何も言わずに止められる）
const SCRIPT_HOSTS = ['https://cdnjs.cloudflare.com/', 'https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/', 'https://cdn.tailwindcss.com/', 'https://code.jquery.com/'];
const STYLE_HOST = 'https://fonts.googleapis.com/';
const FONT_HOST = 'https://fonts.gstatic.com/';
const MAX_BYTES = 16 * 1024 * 1024;

// 取り寄せる書体のファイルの sha256。ここにある URL は、値が合わなければ埋め込まない（配信元で中身が変わっていないかを確かめる）。
// 先に試す。template.html の Inter は rsms.me → jsDelivr の順に書いてあるが、版を固定した jsDelivr の方を使う
const KNOWN_FONTS = {
  'https://cdn.jsdelivr.net/npm/inter-ui@4.1.1/variable/InterVariable.woff2': '693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3',
};
// 字を細かく分けたファイルを書体の CSS ごと配る書体（Gen Interface JP）。Artifact は Google Fonts 以外の CSS を読ませないので、
// CSS を取り寄せ、文書で使う字を含むファイルだけを data URI にした @font-face に置き換える（3.）
const SUBSET_STYLE = /https:\/\/cdn\.jsdelivr\.net\/npm\/gen-interface-jp@[^/'"\s)]+\/cdn\/[^/'"\s)]+\.css/;
// その CSS の sha256。ここにある URL は、値が合わなければ埋め込まない。CSS の中の書体のファイルは、版を固定した npm のもの（中身は変わらない）
const KNOWN_STYLES = {
  'https://cdn.jsdelivr.net/npm/gen-interface-jp@0.8.0/cdn/400.css': '59817c05ca62a06f2842fe1513817798e48043f07f1ba3ac354b8f43a220b3da',
  'https://cdn.jsdelivr.net/npm/gen-interface-jp@0.8.0/cdn/700.css': '98b534f3f622d4f23b5d063821ec13554c69b8feb7fd018ac03209492dd5f8e5',
  'https://cdn.jsdelivr.net/npm/gen-interface-jp@0.8.0/cdn/display-700.css': 'b919f1600014b41ef0b041aabe89e73c69028c2f0c3ba975339854f8745e15a1',
};
// 文書に書いていなくても、スクリプトが出す文字（数字・記号・かななど）のために、いつも埋め込む字の範囲
const ALWAYS_CHARS = [[0x20, 0x7e], [0xa0, 0xff], [0x2010, 0x2027], [0x3000, 0x30ff], [0xff01, 0xff5e]];
const FONT_TYPES = { '.woff2': ['font/woff2', 'woff2'], '.woff': ['font/woff', 'woff'], '.ttf': ['font/ttf', 'truetype'], '.otf': ['font/otf', 'opentype'] };
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif' };

const problems = [];
const notes = [];
const done = [];
const src = readFileSync(htmlPath, 'utf8');
if (/<meta name="doc-skills:host"/.test(src)) {
  console.error('このファイルは、すでに Artifact 用に作り替えてある。もとの HTML を渡すこと');
  process.exit(2);
}

// ---- 1. 骨組みを外す ----
const htmlAttrs = src.match(/<html\b([^>]*)>/i)?.[1] ?? '';
const lang = htmlAttrs.match(/\blang="([^"]+)"/i)?.[1];
const headMatch = src.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
const bodyMatch = src.match(/<body\b([^>]*)>([\s\S]*)<\/body>/i);
if (!headMatch || !bodyMatch) {
  console.error('<head> か <body> が見つからない。report-html・slide-html の template.html から作った HTML を渡すこと');
  process.exit(2);
}
const otherHtmlAttrs = htmlAttrs.replace(/\blang="[^"]*"/i, '').trim();
if (otherHtmlAttrs) problems.push(`<html> の属性（${otherHtmlAttrs}）は、Artifact では外れる。中の要素に移す`);
if (bodyMatch[1].trim()) problems.push(`<body> の属性（${bodyMatch[1].trim()}）は、Artifact では外れる。中の要素に移す`);
let head = headMatch[1]
  .replace(/<meta\s+charset=[^>]*>\s*/i, '')
  .replace(/<meta\s+name="viewport"[^>]*>\s*/i, '');
const title = head.match(/<title>[\s\S]*?<\/title>/i)?.[0];
if (title) head = head.replace(title, '');
else problems.push('<title> がない。Artifact の一覧に出る名前になるので、付ける');

// 目印を見ない古い template.html の判定は、Artifact の中でも Orca 用の表示にしてしまう。目印を先に見る今の判定に差し替える
const OLD_DETECTS = [
  "if (window.self !== window.top) document.documentElement.classList.add('is-embedded');",
  "if (window.self !== window.top && !/[?&]embed\\b/.test(location.search)) document.documentElement.classList.add('is-embedded');",
];
for (const old of OLD_DETECTS) {
  if (!head.includes(`<script>${old}</script>`)) continue;
  head = head.replace(`<script>${old}</script>`, () => `<script>if (document.querySelector('meta[name="doc-skills:host"][content="artifact"]')) document.documentElement.classList.add('is-artifact'); else ${old}</script>`);
  done.push('古い template.html の埋め込みの判定を、今のものに差し替えた（スライドなら、操作の説明に P が残るが、Artifact の中では使えない）');
}
// 古い report-html の template.html は、画面が狭いと列が中の広い要素に合わせて広がり、横にはみ出す。Artifact はスマートフォンでも開かれるので直す
const OLD_NARROW = '  .layout { grid-template-columns: 1fr; }\n';
if (head.includes(OLD_NARROW)) {
  head = head.replace(OLD_NARROW, '  .layout { grid-template-columns: minmax(0, 1fr); }\n');
  done.push('古い template.html の、狭い画面で横にはみ出す所を直した');
}

// スライドのメモは発表者の画面でしか使わない。Artifact では発表者の画面を使わないので、見た人がファイルから読めないよう外す
let body = bodyMatch[2];
const notesCount = body.match(/<aside class="notes">[\s\S]*?<\/aside>/g)?.length ?? 0;
if (notesCount) {
  body = body.replace(/[ \t]*<aside class="notes">[\s\S]*?<\/aside>\n?/g, '');
  done.push(`スライドのメモ（.notes）を ${notesCount} 個外した`);
}

const headHtml = [
  title,
  '<meta name="doc-skills:host" content="artifact">',
  !full && lang && `<script>document.documentElement.lang = ${JSON.stringify(lang)};</script>`,
  head.trim(),
].filter(Boolean).join('\n');
let out = full
  ? `<!doctype html>
<html${lang ? ` lang="${lang}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${headHtml}
</head>
<body>
${body.trim()}
</body>
</html>
`
  : `${headHtml}\n${body.trim()}\n`;

// ---- 2. Google Fonts 以外の書体のファイルを埋め込む ----
const fetched = new Map();
// 取り寄せた中身を { buf } で返す。取り寄せられなければ { error }
function fetchFont(url) {
  if (!fetched.has(url)) fetched.set(url, (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) return { error: `${res.status} が返った` };
      const buf = Buffer.from(await res.arrayBuffer());
      if (KNOWN_FONTS[url] && createHash('sha256').update(buf).digest('hex') !== KNOWN_FONTS[url]) return { error: '中身が、控えた sha256 と違う。配信元で書き換わっていないか確かめる' };
      return buf.length ? { buf } : { error: '中身が空' };
    } catch (e) {
      return { error: `取り寄せられない（${e.cause?.code ?? e.name}）。ネットにつながっているか確かめる` };
    }
  })());
  return fetched.get(url);
}

// 書体は <style> の中だけを見る（本文の <pre> に書いた CSS の見本は変えない）
const STYLE_BLOCK = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi;
const faces = [...out.matchAll(STYLE_BLOCK)].flatMap(m => [...m[2].matchAll(/@font-face\s*\{[^}]*\}/g)].map(f => f[0]));
const localOnlyFamilies = new Set();
const replacedFaces = new Map();
for (const face of faces) {
  const family = face.match(/font-family:\s*['"]?([^'";]+)/)?.[1];
  const srcValue = face.match(/src:\s*([^;]+);/)?.[1] ?? '';
  const remote = [...srcValue.matchAll(/url\(\s*(['"]?)(https?:[^'")]+)\1\s*\)(\s*format\([^)]*\))?/g)].map(m => m[2]);
  if (!/url\(/.test(srcValue)) { if (family) localOnlyFamilies.add(family); continue; }
  if (!remote.length || remote.every(u => u.startsWith(FONT_HOST))) continue;
  // sha256 を控えた URL があれば、それだけを使う。合わないときに、控えていない配信元へ黙って切り替えないため
  const pinned = remote.filter(u => KNOWN_FONTS[u]);
  let embedded = null;
  const errors = [];
  for (const url of pinned.length ? pinned : remote) {
    const type = FONT_TYPES[extname(new URL(url).pathname).toLowerCase()];
    if (!type) { errors.push(`${url}: 書体のファイル（woff2・woff・ttf・otf）ではない`); continue; }
    const r = await fetchFont(url);
    if (r.buf) { embedded = `url(data:${type[0]};base64,${r.buf.toString('base64')}) format('${type[1]}')`; break; }
    errors.push(`${url}: ${r.error}`);
  }
  if (!embedded) {
    problems.push(`書体「${family}」を埋め込めなかった。${errors.join(' / ')}`);
    continue;
  }
  const locals = srcValue.match(/local\([^)]*\)/g) ?? [];
  replacedFaces.set(face, face.replace(srcValue, () => [...locals, embedded].join(', ')));
  done.push(`書体「${family}」を埋め込んだ`);
}
// split と join で置き換える（base64 などに $ が入っても特別な意味にならないように）
if (replacedFaces.size) out = out.replace(STYLE_BLOCK, (all, open, css, close) => {
  for (const [from, to] of replacedFaces) css = css.split(from).join(to);
  return open + css + close;
});

// ---- 3. 字を分けたファイルで配る書体（Gen Interface JP）を、使う字の分だけ埋め込む ----
// コードの中の文字列（'…'・"…"・`…`）だけを返す。注釈（CSS は /* */、スクリプトは // も）は飛ばす。\uXXXX は字に戻す
function literals(code, js) {
  const found = [];
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2); i = e < 0 ? code.length : e + 1; continue; }
    if (js && c === '/' && code[i + 1] === '/') { const e = code.indexOf('\n', i); i = e < 0 ? code.length : e; continue; }
    if (c !== '"' && c !== "'" && !(js && c === '`')) continue;
    let s = '';
    let j = i + 1;
    // ` 以外の文字列は行をまたがない。対にならない引用符（正規表現の中など）で、先まで読みすぎないように
    for (; j < code.length && code[j] !== c && (c === '`' || code[j] !== '\n'); j++) {
      if (code[j] !== '\\') { s += code[j]; continue; }
      const hex = code.slice(j + 2, j + 6);
      if (code[j + 1] === 'u' && /^[0-9a-f]{4}$/i.test(hex)) { s += String.fromCharCode(parseInt(hex, 16)); j += 5; } else s += code[++j] ?? '';
    }
    found.push(s);
    i = j;
  }
  return found;
}
// 文書が表示しうる字（コードポイントの Set）。本文と属性の字、CSS とスクリプトの中の文字列。注釈は除く
function usedCodePoints(html) {
  const parts = [];
  const rest = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|script)\b[^>]*>([\s\S]*?)<\/\1>/gi, (all, tag, code) => {
    parts.push(...literals(code, tag.toLowerCase() === 'script'));
    return ' ';
  });
  const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rarr: '→', larr: '←', times: '×', middot: '·', copy: '©' };
  parts.push(rest.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : NAMED[e] ?? all)));
  const cps = new Set();
  for (const p of parts) for (const ch of p) cps.add(ch.codePointAt(0));
  for (const [a, b] of ALWAYS_CHARS) for (let c = a; c <= b; c++) cps.add(c);
  return cps;
}
const parseRanges = value => value.split(',').map(r => r.trim().replace(/^U\+/i, '').split('-').map(h => parseInt(h, 16))).map(([a, b]) => [a, b ?? a]);
const hitsRange = (cps, ranges) => ranges.some(([a, b]) => {
  if (b - a < 512) { for (let c = a; c <= b; c++) if (cps.has(c)) return true; return false; }
  for (const c of cps) if (c >= a && c <= b) return true;
  return false;
});

const IMPORT_RE = new RegExp(String.raw`@import\s+(?:url\(\s*)?(['"]?)(${SUBSET_STYLE.source})\1\s*\)?\s*;`, 'g');
const LINK_RE = new RegExp(String.raw`<link\b[^>]*\shref="(${SUBSET_STYLE.source})"[^>]*>`, 'gi');
const subsetUrls = new Set([
  ...[...out.matchAll(STYLE_BLOCK)].flatMap(m => [...m[2].matchAll(IMPORT_RE)].map(i => i[2])),
  ...[...out.matchAll(LINK_RE)].map(m => m[1]),
]);
// 埋め込んだ字の範囲（ブラウザでの確認で、埋め込みから漏れた字を探すのに使う）
const subsetCheck = { family: new Set(), all: [], embedded: [] };
const subsetFaces = new Map(); // CSS の URL → 置き換える @font-face（埋め込めなければ null）
if (subsetUrls.size) {
  const cps = usedCodePoints(out);
  for (const url of subsetUrls) {
    let css;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`${res.status} が返った`);
      css = await res.text();
    } catch (e) {
      problems.push(`書体の CSS を取り寄せられなかった: ${url}（${e.cause?.code ?? e.message}）。ネットにつながっているか確かめる`);
      subsetFaces.set(url, null);
      continue;
    }
    if (KNOWN_STYLES[url] && createHash('sha256').update(css).digest('hex') !== KNOWN_STYLES[url]) {
      problems.push(`書体の CSS の中身が、控えた sha256 と違う: ${url}。配信元で書き換わっていないか確かめる`);
      subsetFaces.set(url, null);
      continue;
    }
    const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => ({
      body: m[1],
      family: m[1].match(/font-family:\s*['"]?([^'";]+)/)?.[1],
      file: m[1].match(/url\(\s*['"]?([^'")]+)/)?.[1],
      ranges: parseRanges(m[1].match(/unicode-range:\s*([^;]+)/)?.[1] ?? 'U+0-10FFFF'),
    }));
    const picked = faces.filter(f => f.file && hitsRange(cps, f.ranges));
    const errors = [];
    const embedded = [];
    // 一度に取り寄せる数を絞る（配信元に一度に何百も頼まない）
    for (let i = 0; i < picked.length; i += 16) {
      for (const [k, r] of (await Promise.all(picked.slice(i, i + 16).map(f => fetchFont(f.file)))).entries()) {
        const f = picked[i + k];
        if (!r.buf) { errors.push(`${f.file}: ${r.error}`); continue; }
        embedded.push(`@font-face {${f.body.replace(/src:\s*[^;]+/, () => `src: url(data:font/woff2;base64,${r.buf.toString('base64')}) format('woff2')`)}}`);
      }
    }
    if (errors.length) {
      problems.push(`書体の CSS（${url}）のファイルを、${errors.length} 個埋め込めなかった。${errors.slice(0, 3).join(' / ')}`);
      subsetFaces.set(url, null);
      continue;
    }
    for (const f of faces) {
      subsetCheck.family.add(f.family);
      subsetCheck.all.push(...f.ranges);
    }
    for (const f of picked) subsetCheck.embedded.push(...f.ranges);
    subsetFaces.set(url, embedded.join('\n'));
    const kb = embedded.reduce((s, e) => s + e.length, 0) / 1024;
    done.push(`書体の CSS（${url.split('/npm/')[1]}）のうち、使う字を含むファイルを ${picked.length} / ${faces.length} 個埋め込んだ（${kb.toFixed(0)}KB）`);
  }
  // @import は消し、@font-face を同じ <style> の最後に置く（@font-face の後ろの @import は効かなくなるため）。
  // 埋め込めなかったものは残す（5. で、Artifact では読み込めない CSS として出る）
  out = out.replace(STYLE_BLOCK, (all, open, css, close) => {
    const add = [];
    const next = css.replace(IMPORT_RE, (imp, q, url) => {
      if (subsetFaces.get(url) == null) return imp;
      add.push(subsetFaces.get(url));
      return '';
    });
    return add.length ? `${open}${next.trimEnd()}\n${add.join('\n')}\n${close}` : all;
  });
  out = out.replace(LINK_RE, (tag, url) => (subsetFaces.get(url) == null ? tag : `<style>\n${subsetFaces.get(url)}\n</style>`));
}

// ---- 4. 同じフォルダに置いた画像を埋め込む ----
let imageCount = 0;
const unembedded = new Set(); // 埋め込めなかった画像。ブラウザでの確認で、同じものを重ねて出さない
out = out.replace(/(<img\b[^>]*?\ssrc=)(["'])([^"']+)\2/gi, (all, pre, q, ref) => {
  if (/^(data:|https?:|blob:)/i.test(ref)) return all;
  let file;
  try {
    file = resolve(dirname(htmlPath), decodeURI(ref.split(/[?#]/)[0]));
  } catch {
    problems.push(`画像のパスを読めない（% の書き方が正しくない）: ${ref}`);
    unembedded.add(ref);
    return all;
  }
  const type = IMAGE_TYPES[extname(file).toLowerCase()];
  if (!type || !existsSync(file)) {
    problems.push(`画像を埋め込めなかった: ${ref}`);
    unembedded.add(ref);
    return all;
  }
  imageCount++;
  return `${pre}${q}data:${type};base64,${readFileSync(file).toString('base64')}${q}`;
});
if (imageCount) done.push(`同じフォルダの画像を ${imageCount} 枚埋め込んだ`);

// ---- 5. Artifact が読ませないものを探す（注釈の中は除く） ----
const scanHtml = out.replace(/<!--[\s\S]*?-->/g, '');
const cssText = [...scanHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1].replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
for (const [, tag] of scanHtml.matchAll(/(<link\b[^>]*>)/gi)) {
  const href = tag.match(/\shref="([^"]+)"/i)?.[1] ?? '';
  if (/\srel="[^"]*stylesheet/i.test(tag) && !href.startsWith(STYLE_HOST)) problems.push(`Artifact では読み込めない CSS: ${href}（CSS は Google Fonts のものだけ読める。書体なら Google Fonts にある書体に替え、ほかの CSS は <style> に入れる）`);
}
for (const [, ref] of scanHtml.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/gi)) {
  if (!SCRIPT_HOSTS.some(h => ref.startsWith(h))) problems.push(`Artifact では読み込めないスクリプト: ${ref}（読めるのは cdnjs・jsDelivr の npm・unpkg などだけ。ほかは <script> に入れる）`);
}
for (const [, tag, ref] of scanHtml.matchAll(/<(img|source|video|audio|iframe|embed|object)\b[^>]*\s(?:src|data)="(https?:[^"]+)"/gi)) {
  problems.push(`Artifact では読み込めない <${tag.toLowerCase()}>: ${ref}（画像は data URI で入れる。ほかのページは埋め込めないので、リンクにする）`);
}
for (const [, ref] of cssText.matchAll(/@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g)) {
  if (!ref.startsWith(STYLE_HOST)) problems.push(`Artifact では読み込めない @import: ${ref}`);
}
for (const [, ref] of cssText.replace(/@import[^;]*;/g, '').matchAll(/url\(\s*['"]?(https?:[^'")]+)/g)) {
  if (!ref.startsWith(FONT_HOST)) problems.push(`Artifact では読み込めない url(): ${ref}`);
}
const bytes = Buffer.byteLength(out);
if (bytes > MAX_BYTES) problems.push(`大きさが ${(bytes / 1024 / 1024).toFixed(1)}MB で、Artifact の上限の 16MB を超えている。画像を減らすか小さくする`);
const titleText = title?.replace(/<\/?title>/gi, '').trim();
if (titleText && /[:：]/.test(titleText)) notes.push(`題名「${titleText}」が「名前: 説明」の形になっている。題名は Artifact の一覧に出る名前なので、名前だけに${full ? 'する' : 'し、説明は公開するときの description に書く'}`);

writeFileSync(outPath, out);
console.log(`Artifact 用のファイル: ${outPath}（${(bytes / 1024).toFixed(1)}KB。${full ? 'MCP のツール' : 'Artifact ツール'}で公開する形）`);
if (done.length) {
  console.log('\n作り替えたこと:');
  for (const d of done) console.log(`  - ${d}`);
}

// 終わるときに、確かめることと問題をまとめて出す。ブラウザがなくて途中で終わったとき（終了コード 3）も、作り替えの段階で見つけたものを出す
process.once('exit', code => {
  if (notes.length) {
    console.log(`\n確かめること（${notes.length} 件）:`);
    for (const n of notes) console.log(`  - ${n}`);
  }
  const list = [...new Set(problems)];
  if (list.length) {
    console.log(`\n見つかった問題（${list.length} 件）:`);
    for (const p of list) console.log(`  - ${p}`);
  } else if (code === 0) console.log('\n機械的に見つかった問題はなし。画像を開いて目でも確かめること。');
});

// ---- 6. Artifact の中と同じ形で開いて確かめる ----
// Artifact ツールが公開するときに包む骨組み（Artifact の決まりに書かれた中身を写したもの。実物と細部は違うことがある）。--full では包まない
const SKELETON = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>`;
const CSP = [
  "default-src 'none'",
  `script-src 'unsafe-inline' ${SCRIPT_HOSTS.join(' ')}`,
  `style-src 'unsafe-inline' ${STYLE_HOST}`,
  `font-src ${FONT_HOST} data:`,
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
].join('; ');
const ARTIFACT = 'https://artifact.test/';
const VIEWER = 'https://viewer.test/';
// Artifact を開く画面の枠。印刷・ダイアログ（allow-modals）は許さない
const VIEWER_HTML = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;overflow:hidden"><iframe src="${ARTIFACT}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style="border:0;display:block;width:100vw;height:100vh"></iframe></body>`;

const browser = await launchBrowser(skillRoot);
mkdirSync(shotsDir, { recursive: true });
for (const f of readdirSync(shotsDir)) if (/^artifact-.+\.png$/.test(f)) rmSync(join(shotsDir, f));

const blocked = new Set();
const missing = new Set();
const fontsLoaded = new Set();
const shots = [];
for (const v of [
  { name: 'desktop', label: 'パソコン（ライト）', viewport: { width: 1280, height: 860 }, colorScheme: 'light' },
  { name: 'phone', label: 'スマートフォン（ダーク）', viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true },
]) {
  const { name, label, ...opts } = v;
  const context = await browser.newContext(opts);
  await context.addInitScript(() => {
    window.__artifactIssues = [];
    addEventListener('error', e => window.__artifactIssues.push(`スクリプトのエラー: ${e.message}`));
    addEventListener('unhandledrejection', e => window.__artifactIssues.push(`スクリプトのエラー（Promise）: ${e.reason?.message ?? e.reason}`));
    document.addEventListener('securitypolicyviolation', e => window.__artifactIssues.push(`Artifact の決まりで止められた: ${e.blockedURI || '(インライン)'}（${e.effectiveDirective}）`));
  });
  await context.route(/^https?:\/\//, route => {
    const u = route.request().url();
    if (u === ARTIFACT) return route.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP }, body: full ? out : SKELETON + out + '</body></html>' });
    if (u === VIEWER) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: VIEWER_HTML });
    // 同じ場所のほかのファイル（相対パスの画像など）は、Artifact には載らない。記録して 404 にする
    if (u.startsWith(ARTIFACT) && !u.endsWith('/favicon.ico')) missing.add(u.slice(ARTIFACT.length));
    if (/^https:\/\/[^/]+\.test\//.test(u)) return route.fulfill({ status: 404, body: '' });
    if (u.startsWith(STYLE_HOST) || u.startsWith(FONT_HOST) || SCRIPT_HOSTS.some(h => u.startsWith(h))) return route.continue();
    blocked.add(u);
    return route.abort();
  });
  const page = await context.newPage();
  await page.goto(VIEWER, { waitUntil: 'networkidle' });
  const frame = page.frames().find(f => f.url().startsWith(ARTIFACT));
  await frame.waitForLoadState('networkidle');
  await frame.evaluate(() => document.fonts.ready);
  const r = await frame.evaluate(async localOnly => {
    const root = document.documentElement;
    const name = f => f.family.replace(/^["']|["']$/g, '');
    // 手元に同じ書体が入っていると、Web の書体を読まずに表示できてしまう（Zoho Puvi・LINE Seed JP など）。
    // そこで、手元だけの書体を除いた全部の書体を、英字と日本語の文字で1度ずつ読ませる
    for (const family of new Set([...document.fonts].map(name))) {
      if (localOnly.includes(family)) continue;
      try { await document.fonts.load(`16px "${family}"`, 'Aa あ'); } catch {}
    }
    const faces = [...document.fonts].map(f => ({ family: name(f), status: f.status }));
    // ページに出ている字（隠れたスライドも含む）。字を分けた書体の、埋め込みから漏れた字を探すのに使う
    const chars = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement?.closest('script, style, noscript, template') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    while (walker.nextNode()) for (const ch of walker.currentNode.data) chars.add(ch);
    return {
      chars: [...chars].join(''),
      artifact: root.classList.contains('is-artifact'),
      embedded: root.classList.contains('is-embedded'),
      overflow: root.scrollWidth - root.clientWidth,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      brokenImages: [...document.images].filter(i => i.loading !== 'lazy' && (!i.complete || i.naturalWidth === 0)).map(i => (i.getAttribute('src') ?? '').slice(0, 80)),
      failed: [...new Set(faces.filter(f => f.status === 'error' && !localOnly.includes(f.family)).map(f => f.family))],
      loaded: [...new Set(faces.filter(f => f.status === 'loaded').map(f => f.family))],
      issues: window.__artifactIssues ?? [],
    };
  }, [...localOnlyFamilies]);
  // 画面の幅で変わるもの（横のはみ出し）だけ、どちらの画面かを添える。ほかは両方で同じなので、最後に1つにまとめる
  if (r.embedded) problems.push('Orca 用の表示（.is-embedded）になっている。template.html の先頭の判定が、目印（doc-skills:host）を見ていない');
  else if (!r.artifact && name === 'desktop') notes.push('Artifact の目印を見た印（.is-artifact）が付かない。template.html が古い可能性がある');
  if (r.overflow > 1) problems.push(`${label}: 横に ${r.overflow}px はみ出している`);
  if (/rgba\(0, 0, 0, 0\)|transparent/.test(r.bodyBg)) problems.push('body に背景色がない。開いた人の画面の色が透けて見える');
  for (const f of r.failed) problems.push(`書体「${f}」を読み込めない`);
  // 字を分けた書体が持っている字なのに、その字のファイルを埋め込んでいない（手元の書体で出てしまう）
  const inRanges = (c, ranges) => ranges.some(([a, b]) => c >= a && c <= b);
  const leaked = [...r.chars].filter(ch => /\S/.test(ch) && inRanges(ch.codePointAt(0), subsetCheck.all) && !inRanges(ch.codePointAt(0), subsetCheck.embedded));
  if (leaked.length) problems.push(`書体「${[...subsetCheck.family].join('・')}」の、埋め込んでいない字がページに出ている: ${leaked.slice(0, 40).join('')}（to-artifact.mjs の、使う字の探し方を確かめる）`);
  for (const i of r.brokenImages) if (!unembedded.has(i)) problems.push(`画像を表示できない: ${i}`);
  problems.push(...r.issues);
  for (const f of r.loaded) fontsLoaded.add(f);
  const file = join(shotsDir, `artifact-${name}.png`);
  await page.screenshot({ path: file });
  shots.push(`${file}（${label}）`);
  await context.close();
}
await browser.close();
for (const u of blocked) problems.push(`Artifact では読み込めない（止めた）: ${u}`);
for (const u of missing) if (!unembedded.has(u)) problems.push(`ファイルに入っていないものを読もうとした: ${u}（Artifact には、このファイルしか載らない。画像などは data URI で埋め込む）`);

console.log(`\n読み込めた書体: ${[...fontsLoaded].join('、') || 'なし'}`);
console.log(`\nArtifact の中で開いたときの画像（${shots.length} 枚）:`);
for (const s of shots) console.log(`  ${s}`);
process.exit(problems.length ? 1 : 0);
