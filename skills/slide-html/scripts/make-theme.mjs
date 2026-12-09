#!/usr/bin/env node
// 決めた色と書体から、テーマのファイル（themes/<名前>.css）を作る。
// How to Design Presentation の「黒と、よく使う2色。2色はライト・決めた色・ダークを決める」に沿って、
// 2色それぞれの明るい色・暗い色・文字に使う濃さを計算し、コントラスト比を確かめる。
//
// 使い方:
//   node scripts/make-theme.mjs --name <名前> --primary <色> --secondary <色> --font-ja "<日本語の書体>" [オプション]
//   色は oklch(L% C H) か #rrggbb で書く。テーマのファイルには、どの色も OKLCH で書く。
//   sRGB の色域の外の oklch() は、色相と明るさを保って彩度を下げて使う（そのことを知らせる）
//
// オプション:
//   --font-latin "<英数字の書体>"     英数字だけ別の書体にする（例: "Inter"）。省くと日本語の書体の英数字を使う
//   --font-heading "<見出しの書体>"   見出しだけ別の書体にする（例: "Zen Old Mincho"）。本文はゴシック体のままにする
//   --font-mono "<コードの書体>"      既定は "Fira Code"
//   --weights "400;700"              Google Fonts から読む太さ。既定は 400;700（書体が持っていない太さを書くと読み込めない）
//   --heading-weight 700             見出しの太さ。既定は 700
//   --ink "oklch(32.11% 0 0)"        文字の黒。既定は oklch(32.11% 0 0)（#333333）
//   --paper "oklch(100% 0 0)"        スライドの背景。既定は白
//   --cover dark|primary|light       表紙の塗り方。dark: 2色のうち暗いほうの色相のとても暗い色、primary: キーカラー、light: 白に左の帯。既定は primary
//   --section primary|dark|light     章の区切りの塗り方。既定は primary
//   --radius 24                      角の丸み（px）。既定は 24
//   --about "<説明>"                  テーマの説明（ファイルの頭に書く）
//   --out <ファイル>                  既定は themes/<名前>.css。既にあれば上書きしない（--force で上書き）
//
// コントラスト比が 4.5:1 に届かない組み合わせがあれば、一覧にして終了コード 1 で終わる（ファイルは書かない）
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { CONTRAST_PAIRS, WHITE, contrast, hueDiff, hueOf, inSrgb, isColor, isPrimaryLike, mix, rgbToOklch, toGamut, toHex, toOklch, toRgb, tone, untilContrast } from './theme-lib.mjs';

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const force = args.includes('--force');

const name = opt('name');
const primaryIn = opt('primary');
const secondaryIn = opt('secondary');
const fontJa = opt('font-ja');
if (!name || !primaryIn || !secondaryIn || !fontJa) {
  console.error('使い方: node scripts/make-theme.mjs --name <名前> --primary <色> --secondary <色> --font-ja "<日本語の書体>" [オプション]');
  console.error('オプションはこのファイルの頭の説明を見ること。');
  process.exit(2);
}
if (!/^[a-z0-9-]+$/.test(name)) { console.error('名前は、英小文字・数字・ハイフンだけにする（例: navy-gold）'); process.exit(2); }
const colorArgs = [['primary', primaryIn], ['secondary', secondaryIn], ['ink', opt('ink', 'oklch(32.11% 0 0)')], ['paper', opt('paper', 'oklch(100% 0 0)')]];
for (const [k, v] of colorArgs) {
  if (!isColor(v)) { console.error(`--${k} は oklch(L% C H) か #rrggbb の形で書く（${v}）`); process.exit(2); }
}

const fontLatin = opt('font-latin');
const fontHeading = opt('font-heading');
const fontMono = opt('font-mono', 'Fira Code');
const weights = opt('weights', '400;700');
const headingWeight = opt('heading-weight', '700');
const ink = toGamut(opt('ink', 'oklch(32.11% 0 0)'));
const paper = toGamut(opt('paper', 'oklch(100% 0 0)'));
const coverMode = opt('cover', 'primary');
const sectionMode = opt('section', 'primary');
const radius = Number(opt('radius', '24'));
const about = opt('about', '');
const out = resolve(opt('out', join(skillRoot, 'themes', `${name}.css`)));

const warnings = [];
const notes = [];
for (const [k, v] of colorArgs) if (!inSrgb(v)) notes.push(`--${k} の ${v} は sRGB の色域の外なので、彩度を下げた ${toGamut(v)} を使う`);

// ---- 背景と黒 ----
const paperL = rgbToOklch(toRgb(paper))[0];
const paperSub = toHex(paper) === '#ffffff' ? toOklch('#fafafa') : tone(paper, paperL - 0.02);
const rule = mix(ink, paper, 0.25);
const ruleStrong = mix(ink, paper, 0.53);
const inkSub = mix(ink, paper, 0.87);
const inkMuted = untilContrast(mix(ink, paper, 0.75), paperSub, 4.6);

// ---- 2色の段階 ----
function family(base, label) {
  base = toGamut(base);
  const [L, C] = rgbToOklch(toRgb(base));
  if (isPrimaryLike(base)) warnings.push(`${label}の色 ${base} は原色に近い（How to Design Presentation「原色は控える」）。彩度か明度を少し下げた色にすること`);
  const light = tone(base, 0.955, Math.min(C * 0.3, 0.035));
  // 文字に使う濃さ。白い背景と、キーカラーの薄い背景（推奨の段組みなど）の両方で 4.5:1 に届くようにする
  const text = [paperSub, light].reduce((c, bg) => untilContrast(c, bg, 4.6), base);
  if (text !== base) notes.push(`${label}の色 ${base} は白い背景の上の文字には薄いので、文字には ${text} を使う`);
  // 塗り（ラベル・番号の丸・章の区切り）の上の文字。白か黒のうち、4.5:1 に届く方。どちらも届かなければ、塗りを暗くする
  let fill = base, on;
  if (contrast(WHITE, base) >= 4.5) on = WHITE;
  else if (contrast(ink, base) >= 4.5) on = ink;
  else {
    fill = untilContrast(base, WHITE, 4.6);
    on = WHITE;
    notes.push(`${label}の色 ${base} は、白い文字も黒い文字も 4.5:1 に届かない。塗りには少し暗くした ${fill} を使う`);
  }
  const dark = untilContrast(tone(base, Math.min(L, 0.45)), paper, 9);
  return { base, light, fill, dark, text, on, lightBg: tone(base, 0.9, Math.min(C * 0.5, 0.07)) };
}
const p = family(primaryIn, '主');
const s = family(secondaryIn, '2つ目');
const hp = hueOf(p.base), hs = hueOf(s.base);
if (hp[1] > 0.03 && hs[1] > 0.03 && hueDiff(hp[2], hs[2]) < 30) warnings.push(`キーカラーとセカンダリカラーの色相が近い（差 ${Math.round(hueDiff(hp[2], hs[2]))}°）。A 案と B 案のように描き分けるとき、見分けにくい`);

// ---- 表紙と章の区切り ----
// 暗い塗り（表紙・章の区切りの dark）は、2色のうち暗いほうの色相で作る（金色と紺なら紺）
const darkBase = rgbToOklch(toRgb(s.base))[0] < rgbToOklch(toRgb(p.base))[0] ? s.base : p.base;
const deep = tone(darkBase, 0.2, Math.min(rgbToOklch(toRgb(darkBase))[1], 0.06));
const deep2 = tone(darkBase, 0.28, Math.min(rgbToOklch(toRgb(darkBase))[1], 0.08));
let cover;
if (coverMode === 'dark') cover = { bg: `linear-gradient(135deg, ${deep}, ${deep2})`, ink: WHITE, kicker: contrast(p.base, deep2) >= 4.5 ? p.base : p.light, band: 'transparent', colors: [deep, deep2] };
else if (coverMode === 'light') cover = { bg: paper, ink, kicker: p.text, band: p.fill, colors: [paper] };
else cover = { bg: `linear-gradient(135deg, ${p.dark}, ${p.fill})`, ink: p.on, kicker: p.on, band: 'transparent', colors: [p.dark, p.fill] };
let section;
if (sectionMode === 'dark') section = { bg: deep, ink: WHITE };
else if (sectionMode === 'light') section = { bg: p.light, ink };
else section = { bg: p.fill, ink: p.on };
// 章の現在地（.section-tabs）のほかの章の題名。文字と背景を 82:18 で混ぜ、4.5:1 に届かなければ文字と同じ色にする（太さと下の線で今の章を示す）
section.inkSub = contrast(mix(section.ink, section.bg, 0.82), section.bg) >= 4.5 ? mix(section.ink, section.bg, 0.82) : section.ink;

// ---- コントラスト比を確かめる ----
// check-slides.mjs と同じ組み合わせ（theme-lib.mjs の CONTRAST_PAIRS）で確かめる
const vars = {
  '--ink': ink, '--ink-sub': inkSub, '--ink-muted': inkMuted, '--paper': paper, '--paper-sub': paperSub,
  '--primary-light': p.light, '--primary': p.fill, '--primary-text': p.text, '--on-primary': p.on,
  '--secondary-light': s.light, '--secondary': s.fill, '--secondary-text': s.text, '--on-secondary': s.on,
  '--section-bg': section.bg, '--section-ink': section.ink,
};
const pairs = [
  ...CONTRAST_PAIRS.map(([label, fg, bg]) => [label, vars[fg], vars[bg]]),
  ...cover.colors.flatMap(c => [['表紙の文字', cover.ink, c], ['表紙の上のラベル', cover.kicker, c]]),
];
const failed = [];
console.log('コントラスト比（4.5:1 以上が必要）:');
for (const [label, fg, bg] of pairs) {
  const r = contrast(fg, bg);
  console.log(`  ${r >= 4.5 ? '○' : '×'} ${label}: ${fg} / ${bg} = ${r.toFixed(2)}:1`);
  if (r < 4.5) failed.push(`${label}: ${fg} / ${bg} = ${r.toFixed(2)}:1`);
}

// ---- 書体 ----
const serifLike = n => /mincho|明朝|serif|antique|old/i.test(n);
if (serifLike(fontJa) || (fontLatin && serifLike(fontLatin))) warnings.push(`本文の書体（${[fontLatin, fontJa].filter(Boolean).join('・')}）が明朝体・セリフ体のように見える。本文はゴシック体・サンセリフにする（How to Design Presentation）。明朝体は --font-heading で見出しだけに使う`);
const families = [...new Set([fontLatin, fontJa, fontHeading, fontMono].filter(Boolean))];
const famParam = f => `family=${f.trim().replace(/ /g, '+')}:wght@${f === fontHeading ? [...new Set([...weights.split(';'), headingWeight])].sort().join(';') : weights}`;
const fontsUrl = `https://fonts.googleapis.com/css2?${families.map(famParam).join('&')}&display=swap`;
try {
  for (const f of families) {
    const res = await fetch(`https://fonts.googleapis.com/css2?${famParam(f)}&display=swap`);
    if (!res.ok) warnings.push(`Google Fonts で「${f}」（太さ ${f === fontHeading ? headingWeight : weights}）を読めない（HTTP ${res.status}）。名前の綴りと、その書体が持っている太さを確かめること`);
  }
} catch {
  warnings.push('ネットにつながらず、Google Fonts に書体があるかを確かめられなかった');
}
const q = f => `'${f}'`;
const sansFallback = `'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif`;
const body = [fontLatin && q(fontLatin), q(fontJa), sansFallback].filter(Boolean).join(', ');
const heading = fontHeading
  ? [q(fontHeading), serifLike(fontHeading) ? `'Hiragino Mincho ProN', serif` : sansFallback].join(', ')
  : 'var(--font-body)';

if (warnings.length) {
  console.log('\n気をつけること:');
  for (const w of warnings) console.log(`  - ${w}`);
}
if (notes.length) {
  console.log('\n自動で決めたこと:');
  for (const n of notes) console.log(`  - ${n}`);
}
if (failed.length) {
  console.error('\nコントラスト比が足りない組み合わせがあるので、テーマのファイルは書かなかった。--ink・--paper・2色のどれかを変えること。');
  process.exit(1);
}
if (existsSync(out) && !force) {
  console.error(`\n${out} は既にある。上書きするときは --force を付ける。`);
  process.exit(1);
}

const css = `/* @theme ${name}
   ${about || `${p.base} と ${s.base} のテーマ`}
   make-theme.mjs で作った（${process.argv.slice(2).map(a => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}）。
   色を直すときは、このファイルを手で書き換えず、make-theme.mjs をもう一度実行する */
@import url('${fontsUrl}');
:root {
  /* 黒（文字） */
  --ink: ${ink};
  --ink-sub: ${inkSub};
  --ink-muted: ${inkMuted};
  /* 背景と線 */
  --paper: ${paper};
  --paper-sub: ${paperSub};
  --rule: ${rule};
  --rule-strong: ${ruleStrong};
  /* キーカラー（ライト・決めた色・ダーク）。決めた色は ${p.base} */
  --primary-light: ${p.light};
  --primary: ${p.fill};
  --primary-dark: ${p.dark};
  --primary-text: ${p.text};
  --on-primary: ${p.on};
  /* セカンダリカラー。決めた色は ${s.base} */
  --secondary-light: ${s.light};
  --secondary: ${s.fill};
  --secondary-dark: ${s.dark};
  --secondary-text: ${s.text};
  --on-secondary: ${s.on};
  /* 蛍光ペン（mark） */
  --mark: ${p.lightBg};
  /* 表紙（${coverMode}）と章の区切り（${sectionMode}） */
  --cover-bg: ${cover.bg};
  --cover-ink: ${cover.ink};
  --cover-kicker: ${cover.kicker};
  --cover-band: ${cover.band};
  --section-bg: ${section.bg};
  --section-ink: ${section.ink};
  --section-ink-sub: ${section.inkSub};
  /* 書体 */
  --font-body: ${body};
  --font-heading: ${heading};
  --font-mono: ${q(fontMono)}, ui-monospace, Menlo, Consolas, monospace;
  --heading-weight: ${headingWeight};
  --heading-tracking: ${fontHeading && serifLike(fontHeading) ? '0' : '-0.01em'};
  /* 角の丸み */
  --radius: ${radius}px;
}
`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, css);
console.log(`\nテーマを書いた: ${out}`);
console.log(`スライドに入れる: node scripts/apply-theme.mjs <スライドの HTML> ${name}`);
