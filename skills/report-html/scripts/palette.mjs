// このファイルは shared/scripts/palette.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// カラーパレット。1 つのカラーパレットから、report-html の --key-*（明るい配色と暗い配色）と、slide-html の --primary-* を作る。
// apply-colors.mjs（資料に入れる）と make-palette.mjs（好きな 1 色から作る）が使う。
//
// カラーパレットの形: { about, light: { 50, 100, 200, 800, 900, 1000 }, dark: { 同じ番号 } }
//   - 色は OKLCH（oklch(L% C H)）で書く。make-palette.mjs で前に作ったファイルの 16 進数（#rrggbb）も読み、資料には OKLCH で入れる
//   - 番号の役目は tokens.css の --key-* と同じ。900 は文字と濃い線、50〜200 は薄い背景と薄い線、800 と 1000 は 900 の前後の濃さ
//   - dark は暗い配色の値。900 を明るく、50 を暗くする（tokens-dark.css と同じ考え方）
//
// 用意したカラーパレットは、デジタル庁の「ダッシュボードデザインの実践ガイドブック」の 7 系統と、マゼンタ（magenta）・ゴールド（gold）・紫（purple）の 10 個。
// 明るい配色の値は、デザイントークン（reference/dads-tokens-2.1.0.css）の同じ系統の色を、同じ色になる OKLCH に書き直したもの。
// 900 には、ガイドブックの背景の Highlight（強調したい指標の背景）の色を当てた。灰色だけは 700（oklch(42.02% 0 0)。#4d4d4d）で、本文の黒と見分けられる
// 暗い配色の 800・900・1000 は、トークンの 400・300・200。暗い配色の背景（50・100・200）は、fromKey と同じ式で作った
// magenta・gold・purple はガイドブックの 7 系統の外。magenta は、利用者が見本に選んだ写真の背景の色（#dc218a）から fromKey で作った。
// #dc218a は文字には薄いので、900 は色相を保って 4.5:1 に届くまで暗くした #ce007e（oklch(55.75% 0.2299 353.49)）になる。
// トークンの magenta（#aa00aa など）は紫に近い（色相 328°）。見本はそれより赤に寄ったピンクのマゼンタ（色相 353°）のため、トークンは使わない
// gold は、金属の金（#d4af37。色相 91°）から fromKey で作った。#d4af37 は文字には薄いので、900 は色相を保って 4.5:1 に届くまで暗くした #806813（oklch(52.62% 0.101 91.6)）になる。
// 明るい配色ではオリーブ寄りの茶色に見え、暗い配色では明るい金のまま使える。トークンの yellow は、900（#927200）がページの背景の上で 4.35:1 しかないため使わない
// purple は、利用者が3案から選んだ #8e44ad（色相 315°）から fromKey で作った。900 は #8e44ad のまま。
// report-html の図の B とコードの属性に使う --purple-800（色相 293°）と 22° しか違わず、apply-colors.mjs が知らせる。トークンの purple は --purple-800 そのものなので使わない
import { NEUTRAL_CHROMA, WHITE, contrast, inSrgb, isColor, isPrimaryLike, oklch, rgbToOklch, toGamut, toOklch, toRgb, untilContrast } from './theme-lib.mjs';

export const STEPS = ['50', '100', '200', '800', '900', '1000'];

export const PRESETS = {
  'solid-gray': {
    about: 'Solid Gray（灰色）。色みを使わず、灰色の濃さだけで強調する項目を見せる',
    light: { 50: 'oklch(96.12% 0 0)', 100: 'oklch(92.49% 0 0)', 200: 'oklch(84.52% 0 0)', 800: 'oklch(51.03% 0 0)', 900: 'oklch(42.02% 0 0)', 1000: 'oklch(32.11% 0 0)' },
    dark: { 50: 'oklch(27.68% 0 0)', 100: 'oklch(32.5% 0 0)', 200: 'oklch(41.65% 0 0)', 800: 'oklch(68.3% 0 0)', 900: 'oklch(76.68% 0 0)', 1000: 'oklch(84.52% 0 0)' },
  },
  blue: {
    about: 'Blue（青色）。標準の色と同じ',
    light: { 50: 'oklch(95.52% 0.02 257.47)', 100: 'oklch(92.29% 0.0369 263.62)', 200: 'oklch(87.73% 0.0536 264.25)', 800: 'oklch(43.7% 0.2507 263.95)', 900: 'oklch(38% 0.2449 264.21)', 1000: 'oklch(30.73% 0.1944 264.21)' },
    dark: { 50: 'oklch(27.57% 0.0808 268.1)', 100: 'oklch(32.46% 0.0991 267.66)', 200: 'oklch(41.8% 0.1331 267.59)', 800: 'oklch(68.93% 0.1507 266.51)', 900: 'oklch(78.46% 0.0989 267.55)', 1000: 'oklch(87.73% 0.0536 264.25)' },
  },
  'light-blue': {
    about: 'Light Blue（薄い青色）',
    light: { 50: 'oklch(97.71% 0.0125 236.62)', 100: 'oklch(94.49% 0.0294 240.18)', 200: 'oklch(90.17% 0.053 240.61)', 800: 'oklch(51.17% 0.1591 253.27)', 900: 'oklch(46.06% 0.1573 256)', 1000: 'oklch(39.08% 0.1366 256.61)' },
    dark: { 50: 'oklch(27.5% 0.0807 255.8)', 100: 'oklch(32.48% 0.0988 255.91)', 200: 'oklch(41.92% 0.1329 255.89)', 800: 'oklch(75.42% 0.1372 243.27)', 900: 'oklch(84.17% 0.0872 240.87)', 1000: 'oklch(90.17% 0.053 240.61)' },
  },
  cyan: {
    about: 'Cyan（シアン色）',
    light: { 50: 'oklch(96.63% 0.015 207.11)', 100: 'oklch(94.81% 0.0498 207.26)', 200: 'oklch(90.95% 0.0871 207.53)', 800: 'oklch(55.88% 0.0992 215.93)', 900: 'oklch(49.9% 0.0886 215.96)', 1000: 'oklch(45.39% 0.0807 216.22)' },
    dark: { 50: 'oklch(27.48% 0.0477 217.76)', 100: 'oklch(32.62% 0.0522 214.92)', 200: 'oklch(41.8% 0.0716 215.35)', 800: 'oklch(76.82% 0.1269 213.38)', 900: 'oklch(85.55% 0.0998 208.37)', 1000: 'oklch(90.95% 0.0871 207.53)' },
  },
  green: {
    about: 'Green（緑色）',
    light: { 50: 'oklch(95.65% 0.0198 159.75)', 100: 'oklch(89.11% 0.0457 160.29)', 200: 'oklch(82.21% 0.0732 160.46)', 800: 'oklch(51.37% 0.1142 156.47)', 900: 'oklch(41.47% 0.0918 156.27)', 1000: 'oklch(35.32% 0.0774 156.49)' },
    dark: { 50: 'oklch(27.59% 0.0653 156.51)', 100: 'oklch(32.53% 0.0737 156.57)', 200: 'oklch(41.82% 0.0919 156.39)', 800: 'oklch(70.74% 0.1246 158.33)', 900: 'oklch(75.76% 0.1056 159.07)', 1000: 'oklch(82.21% 0.0732 160.46)' },
  },
  orange: {
    about: 'Orange（オレンジ色）',
    light: { 50: 'oklch(95.94% 0.0245 57.68)', 100: 'oklch(92.47% 0.0453 55.33)', 200: 'oklch(85.78% 0.089 54.03)', 800: 'oklch(56.86% 0.175 40.96)', 900: 'oklch(51.24% 0.1556 41.68)', 1000: 'oklch(44.03% 0.1318 42.44)' },
    dark: { 50: 'oklch(27.61% 0.081 41.22)', 100: 'oklch(32.45% 0.0984 41.76)', 200: 'oklch(41.9% 0.1201 41.81)', 800: 'oklch(75.53% 0.1622 50.43)', 900: 'oklch(80.2% 0.1282 52.59)', 1000: 'oklch(85.78% 0.089 54.03)' },
  },
  red: {
    about: 'Red（赤色）',
    light: { 50: 'oklch(96.09% 0.0163 17.44)', 100: 'oklch(91.93% 0.0413 17.93)', 200: 'oklch(85.46% 0.079 18.83)', 800: 'oklch(59.22% 0.243 29.23)', 900: 'oklch(53.47% 0.2194 29.23)', 1000: 'oklch(46.14% 0.1893 29.23)' },
    dark: { 50: 'oklch(27.66% 0.0808 29.68)', 100: 'oklch(32.61% 0.0991 29.42)', 200: 'oklch(41.72% 0.1334 29.24)', 800: 'oklch(72.06% 0.1739 22.44)', 900: 'oklch(78.29% 0.1265 20.33)', 1000: 'oklch(85.46% 0.079 18.83)' },
  },
  magenta: {
    about: 'Magenta（マゼンタ色）。ガイドブックの 7 系統の外。#dc218a から作った、赤に寄ったピンクのマゼンタ',
    light: { 50: 'oklch(95.52% 0.02 353.99)', 100: 'oklch(92.32% 0.037 354.41)', 200: 'oklch(87.75% 0.0527 353.91)', 800: 'oklch(59.02% 0.2297 353.79)', 900: 'oklch(55.75% 0.2299 353.49)', 1000: 'oklch(48.52% 0.1843 353.5)' },
    dark: { 50: 'oklch(27.6% 0.0806 353.35)', 100: 'oklch(32.56% 0.0986 353.61)', 200: 'oklch(41.72% 0.1328 353.36)', 800: 'oklch(68.96% 0.1499 353.12)', 900: 'oklch(78.56% 0.1297 353.21)', 1000: 'oklch(87.84% 0.0537 354.44)' },
  },
  gold: {
    about: 'Gold（金色）。ガイドブックの 7 系統の外。#d4af37 から作った金。明るい配色では、文字に使える濃さまで暗くした #806813 になる',
    light: { 50: 'oklch(95.5% 0.0206 91.58)', 100: 'oklch(92.28% 0.0373 90.07)', 200: 'oklch(87.76% 0.0537 90.63)', 800: 'oklch(56.01% 0.1011 91.79)', 900: 'oklch(52.62% 0.101 91.6)', 1000: 'oklch(45.32% 0.0811 91.01)' },
    dark: { 50: 'oklch(27.77% 0.0534 91.31)', 100: 'oklch(32.36% 0.0645 91.09)', 200: 'oklch(41.65% 0.078 91)', 800: 'oklch(68.78% 0.1386 90.75)', 900: 'oklch(78.43% 0.1295 90.72)', 1000: 'oklch(87.65% 0.0547 92.17)' },
  },
  purple: {
    about: 'Purple（紫色）。ガイドブックの 7 系統の外。#8e44ad から作った紫。図の B（--purple-800）と色相が近い',
    light: { 50: 'oklch(95.42% 0.0209 313.83)', 100: 'oklch(92.36% 0.0363 314.64)', 200: 'oklch(87.62% 0.0551 314.52)', 800: 'oklch(57.78% 0.1705 314.57)', 900: 'oklch(52.61% 0.1705 314.65)', 1000: 'oklch(45.16% 0.1365 314.6)' },
    dark: { 50: 'oklch(27.58% 0.0811 314.21)', 100: 'oklch(32.46% 0.0981 314.51)', 200: 'oklch(41.78% 0.1333 315.16)', 800: 'oklch(68.9% 0.1504 314.45)', 900: 'oklch(78.5% 0.1293 314.84)', 1000: 'oklch(87.62% 0.0551 314.52)' },
  },
};

// カラーパレットを確かめるときの背景と文字。tokens.css・tokens-dark.css と、slide-html の標準のテーマ（dads）の値
const LIGHT = { page: 'oklch(98.51% 0 0)', surface: 'oklch(100% 0 0)', ink: 'oklch(32.11% 0 0)', onFill: 'oklch(100% 0 0)' };
// report-html の本文の黒（--gray-900）
const INK_REPORT = 'oklch(21.78% 0 0)';
const DARK = { page: 'oklch(19.13% 0 0)', surface: 'oklch(23.93% 0 0)', ink: 'oklch(96.12% 0 0)', onFill: 'oklch(19.13% 0 0)' };

// 好きな 1 色（key）からカラーパレットを作る。明るさの段階は、標準の青（blue）の各番号の明るさ（OKLCH の L）にそろえ、色相は key のまま、
// 彩度は key の彩度と、青のその番号の彩度の小さいほうにする（灰色に近い色は、背景も灰色に近くなる）。
// 900 は key をそのまま使い、文字に薄すぎるときだけ、4.5:1 に届くまで暗くする（暗い配色では明るくする）
// key は #rrggbb か oklch(L% C H)。sRGB の色域の外の oklch() は、色相と明るさを保って彩度を下げた色にする
export function fromKey(input) {
  const notes = [];
  const warnings = [];
  const key = toGamut(input);
  if (!inSrgb(input)) notes.push(`${input} は sRGB の色域の外なので、彩度を下げた ${key} をキーカラーにする`);
  const [, C, H] = rgbToOklch(toRgb(key));
  const at = (l, c) => oklch(l, Math.min(C, c), H);
  if (isPrimaryLike(key)) warnings.push(`${key} は原色に近い。彩度か明るさを少し下げた色にすると、目が疲れにくい`);

  const l50 = at(0.955, 0.020), l100 = at(0.923, 0.037), l200 = at(0.877, 0.054);
  const l900 = [LIGHT.page, l50].reduce((c, bg) => untilContrast(c, bg, 4.6), key);
  if (l900 !== key) notes.push(`${key} は文字には薄いので、明るい配色の 900（文字と濃い線）には、暗くした ${l900} を使う`);
  const [L9, C9] = rgbToOklch(toRgb(l900));
  // 灰色に近いキーカラーは、明るさでしか本文の黒（report-html の --gray-900）と見分けられない。
  // 灰色のカラーパレット（solid-gray）の 900 と黒の比は 2.1:1 なので、それより小さい 1.5:1 を境にする
  if (C9 < NEUTRAL_CHROMA && contrast(l900, INK_REPORT) < 1.5) warnings.push(`${l900} は本文の黒（${INK_REPORT}）に近く、キーカラーで強調した所（目次の現在地・推奨のラベルなど）が本文と見分けにくい`);
  // 800 は slide-html の表紙のグラデーションの端にも使う。白い文字が 4.5:1 に届くまで暗くする
  const l800 = untilContrast(oklch(Math.min(L9 + 0.057, 0.95), C9, H), WHITE, 4.6);
  const l1000 = oklch(Math.max(L9 - 0.073, 0.05), C9 * 0.8, H);

  const d50 = at(0.276, 0.081), d100 = at(0.325, 0.099), d200 = at(0.418, 0.133);
  const d900 = [DARK.page, d50].reduce((c, bg) => untilContrast(c, bg, 4.6), at(0.785, 0.13));
  const Ld9 = rgbToOklch(toRgb(d900))[0];
  const d800 = at(Ld9 - 0.096, 0.15);
  const d1000 = at(Math.min(Ld9 + 0.092, 0.95), 0.054);

  return {
    palette: {
      light: { 50: l50, 100: l100, 200: l200, 800: l800, 900: l900, 1000: l1000 },
      dark: { 50: d50, 100: d100, 200: d200, 800: d800, 900: d900, 1000: d1000 },
    },
    notes, warnings,
  };
}

// カラーパレットの形を確かめる。足りない番号や、色として読めない値、sRGB の色域の外の値があれば、その一覧を返す
export function shapeProblems(p) {
  const out = [];
  for (const mode of ['light', 'dark']) {
    for (const s of STEPS) {
      const v = p?.[mode]?.[s];
      if (!isColor(v)) out.push(`${mode}.${s} が oklch(L% C H) か #rrggbb の色でない（${v ?? 'ない'}）`);
      else if (!inSrgb(v)) out.push(`${mode}.${s} が sRGB の色域の外（${v}）。コントラスト比が決まらない`);
    }
  }
  return out;
}

// カラーパレットの色を、すべて toOklch の書き方にそろえる（16 進数で書いた、前に作ったファイルも OKLCH で入れるため）
export const toOklchPalette = p => ({
  ...p,
  light: Object.fromEntries(STEPS.map(s => [s, toOklch(p.light[s])])),
  dark: Object.fromEntries(STEPS.map(s => [s, toOklch(p.dark[s])])),
});

// コントラスト比が 4.5:1 以上要る、文字と背景の組み合わせ。[名前, 文字, 背景]
export function contrastPairs(p) {
  const l = p.light, d = p.dark;
  return [
    ['キーカラーの文字（ページの背景の上）', l[900], LIGHT.page],
    ['キーカラーの文字（薄い背景の上）', l[900], l[50]],
    ['本文（薄い背景の上）', LIGHT.ink, l[50]],
    ['本文（蛍光ペンの上。slide-html）', LIGHT.ink, l[100]],
    ['キーカラーの塗りの上の文字', LIGHT.onFill, l[900]],
    ['表紙の文字（slide-html。グラデーションの両端）', LIGHT.onFill, l[800]],
    ['表紙の文字（slide-html。グラデーションの両端）', LIGHT.onFill, l[1000]],
    ['暗い配色: キーカラーの文字（ページの背景の上）', d[900], DARK.page],
    ['暗い配色: キーカラーの文字（コンポーネントの背景の上）', d[900], DARK.surface],
    ['暗い配色: キーカラーの文字（薄い背景の上）', d[900], d[50]],
    ['暗い配色: 本文（薄い背景の上）', DARK.ink, d[50]],
    ['暗い配色: キーカラーの塗りの上の文字', DARK.onFill, d[900]],
  ].map(([label, fg, bg]) => ({ label, fg, bg, ratio: contrast(fg, bg) }));
}

const block = (vars, indent) => Object.entries(vars).map(([k, v]) => `${indent}${k}: ${v};`).join('\n');
const keyVars = m => Object.fromEntries(STEPS.map(s => [`--key-${s}`, m[s]]));

// report-html の <style id="colors"> の中身。暗い配色の 2 つの塊は、tokens-dark.css と同じ書き方（どちらも同じ値）
export function reportCss(name, p) {
  const dark = block(keyVars(p.dark), '    ');
  return `/* @colors ${name}
   ${p.about ?? ''}
   キーカラー（--key-*）だけを替える。手で書き換えず、scripts/apply-colors.mjs で入れる */
:root {
${block(keyVars(p.light), '  ')}
}
@media screen and (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${dark}
  }
}
@media screen {
  :root[data-theme="dark"] {
${dark}
  }
}`;
}

// slide-html でキーカラーの文字に使う濃さ（--primary-text）。カラーパレットの 900 はページの背景（LIGHT.page）で確かめてあるが、テーマの少し暗い背景
// （--paper-sub。soft-shadow は oklch(94.22% 0.0075 260.73)）の上では足りないことがある。そのときだけ、4.5:1 に届くまで暗くする（make-theme.mjs と同じ）
export function slideText(p, paperSub) {
  const bgs = [paperSub, p.light[50]].filter(isColor);
  return bgs.reduce((c, bg) => untilContrast(c, bg, 4.6), p.light[900]);
}

// slide-html の <style id="colors"> の中身。テーマ（<style id="theme">）のあとに置き、キーカラー・蛍光ペン・表紙・章の区切りを替える。
// 表紙と章の区切りは、キーカラーで塗る（テーマが表紙を暗い色や白にしていても、キーカラーに替わる）。text は slideText で決めた文字の濃さ。
// keepCover は、テーマが --palette-cover: keep を決めているとき（glass）。表紙と章の区切りはテーマのまま塗り、キーカラーと蛍光ペンだけを替える
export function slideCss(name, p, text = p.light[900], { keepCover = false } = {}) {
  const l = p.light;
  const cover = keepCover ? {} : {
    '--cover-bg': `radial-gradient(circle at 85% 20%, oklch(100% 0 0 / 0.12), transparent 40%), linear-gradient(135deg, ${l[1000]}, ${l[900]} 70%, ${l[800]})`,
    '--cover-ink': LIGHT.onFill,
    '--cover-kicker': LIGHT.onFill,
    '--cover-band': 'transparent',
    '--section-bg': l[900],
    '--section-ink': LIGHT.onFill,
  };
  return `/* @colors ${name}
   ${p.about ?? ''}
   ${keepCover ? 'キーカラーと蛍光ペンだけを替える。表紙と章の区切りは、テーマ（--palette-cover: keep）のまま塗る' : 'キーカラー・蛍光ペン・表紙・章の区切りだけを替える'}。書体・セカンダリカラー・角の丸みはテーマのまま。手で書き換えず、scripts/apply-colors.mjs で入れる */
:root {
${block({
    '--primary-light': l[50],
    '--primary': l[900],
    '--primary-dark': l[1000],
    '--primary-text': text,
    '--on-primary': LIGHT.onFill,
    '--mark': l[100],
    ...cover,
  }, '  ')}
}`;
}
