#!/usr/bin/env node
// このファイルは shared/scripts/apply-colors.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 資料の HTML のキーカラーを、カラーパレット（palette.mjs の PRESETS か、palettes/<名前>.json）に替える。<style id="colors"> の中身だけを差し替える。
// 何も入れなければ（標準）、template.html の色（デジタル庁デザインシステムの青）で出る。
// report-html と slide-html の両方で使う。<style id="theme"> がある HTML はスライドとみなし、--primary-* を替える。ほかは --key-* を替える
//
// 使い方: node scripts/apply-colors.mjs <資料の HTML> <カラーパレットの名前 か カラーパレットのファイル（.json） か default>
//   例: node scripts/apply-colors.mjs ~/work/review.html green
//   カラーパレットの一覧: node scripts/apply-colors.mjs --list
//   好きな 1 色からカラーパレットを作る: node scripts/make-palette.mjs（そのファイルの頭の説明）
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { PRESETS, contrastPairs, reportCss, shapeProblems, slideCss, slideText, toOklchPalette } from './palette.mjs';
import { refreshGrain } from './grain.mjs';
import { NEUTRAL_CHROMA, hueDiff, hueOf } from './theme-lib.mjs';

const palettesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'palettes');
const [, , target, nameArg] = process.argv;

const custom = () => (existsSync(palettesDir) ? readdirSync(palettesDir).filter(f => f.endsWith('.json')).sort() : []);
if (target === '--list') {
  console.log(`${'default'.padEnd(12)} 標準。template.html の色（Blue と同じ値）`);
  for (const [name, p] of Object.entries(PRESETS)) console.log(`${name.padEnd(12)} ${p.light[900]}  ${p.about}`);
  for (const f of custom()) {
    try {
      const p = JSON.parse(readFileSync(join(palettesDir, f), 'utf8'));
      console.log(`${f.replace(/\.json$/, '').padEnd(12)} ${p.light?.[900] ?? '?'}  ${p.about ?? ''}（make-palette.mjs で作った）`);
    } catch {
      console.log(`${f.replace(/\.json$/, '').padEnd(12)} 読めない（JSON の形が崩れている）`);
    }
  }
  process.exit(0);
}
if (!target || !nameArg) {
  console.error('使い方: node scripts/apply-colors.mjs <資料の HTML> <カラーパレットの名前 か カラーパレットのファイル（.json） か default>');
  console.error('カラーパレットの一覧: node scripts/apply-colors.mjs --list');
  process.exit(2);
}

// カラーパレットを探す。用意したカラーパレット → palettes/<名前>.json → ファイルのパスの順
let name = nameArg, palette = null;
if (nameArg !== 'default') {
  if (PRESETS[nameArg]) palette = PRESETS[nameArg];
  else {
    const file = existsSync(join(palettesDir, `${nameArg}.json`)) ? join(palettesDir, `${nameArg}.json`) : existsSync(nameArg) ? resolve(nameArg) : null;
    if (!file) {
      console.error(`カラーパレット「${nameArg}」がない。node scripts/apply-colors.mjs --list で一覧を見るか、make-palette.mjs で作る。`);
      process.exit(1);
    }
    try {
      palette = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      console.error(`${file} を JSON として読めない: ${e.message}`);
      process.exit(1);
    }
    name = palette.name ?? basename(file).replace(/\.json$/, '');
  }
  const shape = shapeProblems(palette);
  if (shape.length) {
    console.error(`カラーパレット「${name}」の形が崩れている。make-palette.mjs で作り直すこと:\n${shape.map(s => `  - ${s}`).join('\n')}`);
    process.exit(1);
  }
  // 前に作ったファイルの 16 進数の色も、OKLCH にそろえて入れる
  palette = toOklchPalette(palette);
  const failed = contrastPairs(palette).filter(c => c.ratio < 4.5);
  if (failed.length) {
    console.error(`カラーパレット「${name}」は、コントラスト比が足りないので入れなかった。make-palette.mjs で作り直すこと:`);
    for (const c of failed) console.error(`  × ${c.label}: ${c.fg} / ${c.bg} = ${c.ratio.toFixed(2)}:1`);
    process.exit(1);
  }
}

const html = readFileSync(target, 'utf8');
const isSlide = /<style id="theme">/.test(html);
// HTML の CSS に書いた色（oklch(L% C H) か #rrggbb）を読む。スライドの背景の色やテーマのセカンダリカラー、レポートの状態の色を、ここから取る
const cssText = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n');
const valueOf = v => cssText.match(new RegExp(`${v}:\\s*(oklch\\([^)]*\\)|#[0-9a-fA-F]{6})`))?.[1]?.toLowerCase();
const notes = [];
let css = '';
if (palette && isSlide) {
  const text = slideText(palette, valueOf('--paper-sub'));
  if (text !== palette.light[900]) notes.push(`テーマの少し暗い背景（--paper-sub ${valueOf('--paper-sub')}）の上では ${palette.light[900]} が文字に薄いので、キーカラーの文字（--primary-text）には ${text} を使う`);
  // テーマが表紙と章の区切りを自分で塗ると決めていれば（glass の --palette-cover: keep）、そこは替えない
  const themeCss = html.match(/<style id="theme">([\s\S]*?)<\/style>/)?.[1] ?? '';
  const keepCover = /--palette-cover:\s*keep\b/.test(themeCss);
  if (keepCover) notes.push('テーマが表紙と章の区切りを自分で塗る（--palette-cover: keep）ので、キーカラーと蛍光ペンだけを替えた。表紙と章の区切りの光のにじみは、テーマがキーカラーから作る');
  css = `\n${slideCss(name, palette, text, { keepCover })}\n`;
} else if (palette) css = `\n${reportCss(name, palette)}\n`;
const re = /(<style id="colors">)[\s\S]*?(<\/style>)/;
let next;
if (re.test(html)) next = html.replace(re, (_, a, b) => `${a}${css}${b}`);
// 差し替える場所のない古い HTML には足す。色の値を上書きできるよう、template.html の CSS（スライドではテーマ）より後ろに置く
else if (isSlide) next = html.replace(/(<style id="theme">[\s\S]*?<\/style>(?:\n<!-- @theme-end -->)?)/, (m) => `${m}\n<style id="colors">${css}</style>`);
else if (/<style id="fonts">/.test(html)) next = html.replace(/<style id="fonts">/, () => `<style id="colors">${css}</style>\n<style id="fonts">`);
else next = html.replace(/<\/head>/i, () => `<style id="colors">${css}</style>\n</head>`);
if (next === html && !re.test(html)) {
  console.error(`${target} に色を入れる場所が見つからない（</head> がない）。template.html から作り直したものか確かめること。`);
  process.exit(1);
}
// キーカラーから作ったグレイングラデーション（apply-grain.mjs の key）が入っていれば、新しいキーカラーで作り直す
const grain = refreshGrain(next);
next = grain.html;
if (grain.changed) notes.push(`グレイングラデーション（key）を、新しいキーカラー ${grain.key} で作り直した`);
// リキッドグラデーション（apply-liquid.mjs の key）も同じ。liquid.mjs は slide-html にだけあるので、あるときだけ読み込む
const { refreshLiquid = h => ({ html: h, changed: false }) } = await import('./liquid.mjs').catch(() => ({}));
const liquid = refreshLiquid(next);
next = liquid.html;
if (liquid.changed) notes.push(`リキッドグラデーション（key）を、新しいキーカラー ${liquid.key} で作り直した`);
if (next !== html) writeFileSync(target, next);
console.log(`カラーパレット ${palette ? name : 'default（標準）'} を入れた: ${target}`);
if (notes.length) {
  console.log('\n自動で決めたこと:');
  for (const n of notes) console.log(`  - ${n}`);
}

// キーカラーと、ほかの意味を持つ色の色相が近いと、見分けにくい。入れたうえで知らせる
if (palette) {
  const others = isSlide
    ? [['セカンダリカラー（テーマ）', '--secondary']]
    : [['P0・問題', '--red-1000'], ['P1', '--orange-900'], ['注意', '--yellow-1100'], ['完了', '--green-900'], ['2つ目の主体（図の B）', '--purple-800']];
  const [, kc, kh] = hueOf(palette.light[900]);
  const near = others.map(([label, v]) => ({ label, v, hex: valueOf(v) })).filter(o => o.hex).map(o => ({ ...o, hsl: hueOf(o.hex) }))
    .filter(o => kc >= NEUTRAL_CHROMA && o.hsl[1] >= NEUTRAL_CHROMA && hueDiff(kh, o.hsl[2]) <= 25);
  if (near.length) {
    console.log('\n気をつけること:');
    for (const o of near) console.log(`  - キーカラー ${palette.light[900]} は、「${o.label}」の色（${o.v} ${o.hex}）と色相が近い（差 ${Math.round(hueDiff(kh, o.hsl[2]))}°）`);
    console.log(isSlide
      ? '  キーカラーとセカンダリカラーで A 案と B 案を描き分けると、見分けにくい。セカンダリカラーの違うテーマにするか、カラーパレットを替えること'
      : '  状態の表示（P0・P1・完了など）には必ず文字が付くので、読み分けられる。色だけで見分けさせる書き方をしないこと');
  }
}
