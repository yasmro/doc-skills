#!/usr/bin/env node
// このファイルは shared/scripts/mermaid.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// Mermaid の .mmd を、デジタル庁の色で SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/mermaid.mjs <入力.mmd> "<代替テキスト>" [拡大率]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 同じフォルダに <入力>.svg も書き出す（確認用。HTML には埋め込むので後で消してよい）
//   - 拡大率の既定は 1.3。そのままだと文字が 11px 前後で、本文（16px）より小さすぎるため
//   - 本文の幅（800px）より広い図は縮めず、横に送って見る（.figure-scroll）
//
// SVG を HTML に直接貼るために、次のように直す:
//   - 図の中の CSS（text {} や svg {}）を、この図の中だけに効くようにする
//   - id（矢印の部品など）に図ごとの名前を付け、図が2つ以上あっても取り違えないようにする
//   - 書体の指定と外部フォントの読み込みを消し、ページ本文の書体と字形の機能（palt など）を受け継ぐようにする
//
// 図を描くのは npm の beautiful-mermaid（MIT）。このスキルのフォルダで `npm install` しておく（README.md の「セットアップ」）
import { readFileSync, writeFileSync } from 'fs';
import { basename, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
let renderMermaidSVG;
try {
  ({ renderMermaidSVG } = await import('beautiful-mermaid'));
} catch {
  console.error(`図を描く部品（beautiful-mermaid）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
  console.error('入れられないとき（ネットにつながらないなど）は、Mermaid をやめて手描きの SVG で描く（svg-guidelines.md）。');
  process.exit(3);
}

const [, , input, alt, scaleArg] = process.argv;
if (!input || !alt) {
  console.error('使い方: node scripts/mermaid.mjs <入力.mmd> "<代替テキスト>" [拡大率]');
  process.exit(2);
}
const scale = Number(scaleArg ?? 1.3);
const svgPath = input.replace(/\.mmd$/i, '') + '.svg';
const prefix = 'mmd-' + basename(input).replace(/\.mmd$/i, '').replace(/[^A-Za-z0-9_-]/g, '-');

let svg;
try {
  svg = renderMermaidSVG(readFileSync(input, 'utf8'), {
    // デジタル庁の色（svg-guidelines.md の「通常」と文字・線の色）
    bg: '#ffffff', fg: '#1a1a1a',
    line: '#666666', accent: '#333333', muted: '#4d4d4d',
    surface: '#e8f1fe', border: '#0017c1',
    font: 'Inter', // 箱の大きさを決めるときの目安。書体の指定はあとで消し、ページの書体を受け継ぐ
    padding: 24,
    nodeSpacing: 24,
    layerSpacing: 40,
    componentSpacing: 24,
    // 背景を透明にする。横に送れることを示す影（.figure-scroll の背景）を見せるため
    transparent: true,
  });
} catch (e) {
  console.error(`Mermaid の書き方の誤り: ${e.message}`);
  process.exit(1);
}
writeFileSync(svgPath, svg);

const expect = (cond, what) => {
  if (!cond) {
    console.error(`${what}（beautiful-mermaid の出力の形が変わった可能性がある）`);
    process.exit(1);
  }
};

// 外部フォントの読み込みと書体の指定を消す（ページの書体を受け継ぐ）
svg = svg.replace(/^\s*@import url\([^)]*\);?\s*$/m, '');
svg = svg.replace(/^\s*text\s*\{\s*font-family:[^}]*\}\s*$/m, '');
expect(!/font-family/.test(svg.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? ''), '書体の指定を消せなかった');

// CSS を、この図の中だけに効くようにする
svg = svg.replace(/(<style>[\s\S]*?)(^\s*)svg(\s*\{)/m, `$1$2#${prefix}$3`);
expect(!/^\s*(svg|text)\s*\{/m.test(svg), '図の中の CSS を閉じ込められなかった');

// id に図ごとの名前を付ける
const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
for (const id of ids) {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  svg = svg
    .replace(new RegExp(`(\\sid=")${esc}(")`, 'g'), `$1${prefix}-${id}$2`)
    .replace(new RegExp(`url\\(#${esc}\\)`, 'g'), `url(#${prefix}-${id})`)
    .replace(new RegExp(`(href=")#${esc}(")`, 'g'), `$1#${prefix}-${id}$2`);
}

// ルートの <svg> に id・大きさ・読み上げ用の名前を付ける
const root = svg.match(/<svg\b[^>]*>/)[0];
const vb = root.match(/viewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)"/);
expect(vb, 'viewBox を読めなかった');
const w = Math.round(Number(vb[1]) * scale);
const h = Math.round(Number(vb[2]) * scale);
const escAttr = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const newRoot = root
  .replace(/\swidth="[^"]*"/, '')
  .replace(/\sheight="[^"]*"/, '')
  .replace('<svg', `<svg id="${prefix}" class="mermaid" width="${w}" height="${h}" role="img" aria-label="${escAttr(alt)}"`);
svg = svg.replace(root, newRoot);

// 図の面（.figure）の内側の幅。本文の幅 800px から、左右の余白 24px と枠線 1px を引いたもの
const FIGURE_INNER_WIDTH = 750;
if (w > FIGURE_INNER_WIDTH) {
  console.error(`この図は幅 ${w}px で、図の面の内側の幅（${FIGURE_INNER_WIDTH}px）より広い。縮めずに横に送って見る図になる。`);
  console.error('縦向き（flowchart TB）にする・問いを菱形でなく角の丸い箱にする・倍率を下げる（3つ目の引数）で収まらないかを先に試すこと。');
  console.error('figcaption に「（横に送って見られます）」と書くこと。');
}

process.stdout.write(
  `<div class="figure-scroll" tabindex="0" role="region" aria-label="${escAttr(alt)}（横に送って見られます）">\n${svg.trim()}\n</div>\n`,
);
