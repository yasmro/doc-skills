// このファイルは shared/scripts/grain.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// グレイングラデーション。背景に、ぼかした光の玉（オーブ）を重ね、粒子の質感（グレイン）を乗せた背景を作る。
// slide-html の表紙と章の区切り、report-html の題名の帯（.title-band）に使う。apply-grain.mjs が資料に入れる。
//
// グレイングラデーションの形: { about, colors: [ハイライト, 明るい色, 中間の色, 暗い色, 背景の色] }
//   - 色は OKLCH（oklch(L% C H)）で書く。5 つは明るい順で、最後の 1 つが暗い背景の色（とても暗い色）
//   - 背景の明るさは 2 つ（tone）。light（標準）は、白に近い淡い背景に、中間の色を芯にした玉を置き、文字は黒。
//     dark は、暗い背景の色に、ハイライトを芯にした玉を置き、文字は白
//   - どちらも、色の濃い玉は右に寄せ、文字の後ろに来ないようにする（文字は左の 6 割ほどに収める）
//   - 資料には <style id="grain"> を 1 つ入れる。値（:root）だけでなく、文字の幅や題名の帯の形の決まりも、この中に入れる。
//     <html> や <body> の属性で切り替えないのは、Claude の Artifact にすると、それらの属性が外れるため
//
// 用意した 10 組は、利用者が見本として見せた「Grain Orbs」の 10 組の色（16 進数で読み取り、OKLCH に書き直したもの）。
// 標準（key）は、資料のキーカラーから同じ形の 5 色を作る（fromKey）
import { WHITE, inSrgb, oklch, rgbToOklch, toOklch, toRgb } from './theme-lib.mjs';

export const ROLES = ['ハイライト', '明るい色', '中間の色', '暗い色', '背景の色'];

export const PRESETS = {
  ruby: { about: 'Ruby。赤みのピンク', colors: ['oklch(84.3% 0.0907 4.49)', 'oklch(66.92% 0.2303 6.08)', 'oklch(59.48% 0.2306 20.39)', 'oklch(41.87% 0.1607 8.99)', 'oklch(10.06% 0.0173 3.45)'] },
  ember: { about: 'Ember。黄みのオレンジから赤', colors: ['oklch(92.25% 0.0624 73.96)', 'oklch(81.37% 0.1604 73.81)', 'oklch(68.24% 0.2108 37.7)', 'oklch(52.44% 0.1972 30.89)', 'oklch(11.02% 0.0071 53.3)'] },
  citrine: { about: 'Citrine。黄色からオレンジ', colors: ['oklch(95.81% 0.06 92.81)', 'oklch(89.14% 0.1588 93.22)', 'oklch(79.8% 0.1707 72.23)', 'oklch(64.5% 0.1657 52.05)', 'oklch(10.94% 0.0106 74.9)'] },
  forest: { about: 'Forest。黄緑から青みの緑', colors: ['oklch(97.51% 0.0473 137.59)', 'oklch(92.2% 0.2052 129.65)', 'oklch(76.71% 0.2119 148.55)', 'oklch(56.55% 0.1072 171.39)', 'oklch(11.79% 0.0061 165.2)'] },
  glacier: { about: 'Glacier。水色から青', colors: ['oklch(97.39% 0.0226 210.4)', 'oklch(83.41% 0.1114 224.88)', 'oklch(78.66% 0.1301 204.31)', 'oklch(51.79% 0.184 262.79)', 'oklch(11.75% 0.0156 238.36)'] },
  ocean: { about: 'Ocean。青緑・紫・青を混ぜる', colors: ['oklch(93.63% 0.0458 218.99)', 'oklch(75.02% 0.1335 179.27)', 'oklch(59.74% 0.2301 285.53)', 'oklch(57.67% 0.232 261.94)', 'oklch(11.8% 0.0099 230.67)'] },
  lilac: { about: 'Lilac。赤紫から青紫', colors: ['oklch(91.56% 0.049 302.32)', 'oklch(72.12% 0.1822 316.42)', 'oklch(63.8% 0.2103 290.37)', 'oklch(56.75% 0.1981 275.2)', 'oklch(11.28% 0.0152 294.97)'] },
  grain: { about: 'Grain。オレンジ・ピンク・紫を混ぜる', colors: ['oklch(89.25% 0.0748 64.66)', 'oklch(70.39% 0.1915 37.13)', 'oklch(67.37% 0.2344 0.54)', 'oklch(54.3% 0.2646 284.09)', 'oklch(11.56% 0.0032 285.88)'] },
  neon: { about: 'Neon。黄緑・水色・赤紫・青を混ぜる', colors: ['oklch(88.99% 0.2621 136.56)', 'oklch(77.62% 0.1493 226.59)', 'oklch(67.52% 0.2763 344.12)', 'oklch(48.01% 0.2953 272.05)', 'oklch(10.24% 0.0118 301.77)'] },
  mono: { about: 'Mono。白から黒の灰色だけ', colors: ['oklch(100% 0 0)', 'oklch(85.76% 0 0)', 'oklch(63.34% 0 0)', 'oklch(40.91% 0 0)', 'oklch(11.49% 0 0)'] },
};

// その明るさと色相で、sRGB の色域に収まる最も大きい彩度
function maxChroma(L, H) {
  let lo = 0, hi = 0.4;
  for (let i = 0; i < 20; i++) {
    const c = (lo + hi) / 2;
    if (inSrgb(`oklch(${L * 100}% ${c} ${H})`)) lo = c; else hi = c;
  }
  return lo;
}

// キーカラーから 5 色を作る。明るさは見本の 1 系統の組（ruby・lilac など）に近い段にそろえ、色相はキーカラーのまま（中間の色だけ少しずらす）。
// 彩度は、その明るさで出せる最も大きい彩度に対する割合で決め、キーカラーの彩度が低いほど下げる（灰色のキーカラーなら mono と同じ灰色になる）
const STEPS = [
  { L: 0.88, share: 0.32, dh: 0 },
  { L: 0.72, share: 0.92, dh: 0 },
  { L: 0.62, share: 0.92, dh: 12 },
  { L: 0.44, share: 0.82, dh: -6 },
  { L: 0.11, share: 0.5, dh: 0, cap: 0.02 },
];
export function fromKey(key) {
  const [, C, H] = rgbToOklch(toRgb(key));
  // 標準の青（C 0.24）や赤（C 0.22）は鮮やかなまま、緑（C 0.09）のような落ち着いた色は少し抑える
  const vivid = Math.min(1, C / 0.12);
  return STEPS.map(({ L, share, dh, cap = 1 }) => {
    const h = (H + dh + 360) % 360;
    return oklch(L, Math.min(cap, maxChroma(L, h) * share * vivid), h);
  });
}

// 色相の幅（すべての色相を含む、色相の輪の上の最も短い弧の角度）。灰色に近い色は数えない。色みがなければ null
export function hueSpan(colors) {
  const hues = colors.map(c => rgbToOklch(toRgb(c))).filter(([, C]) => C >= 0.03).map(([, , H]) => H).sort((a, b) => a - b);
  if (!hues.length) return null;
  const gaps = hues.map((h, i) => (i ? h - hues[i - 1] : h + 360 - hues.at(-1)));
  return hues.length === 1 ? 0 : 360 - Math.max(...gaps);
}
// 色相がいくつの系統に分かれるか。色相の幅 60° までを 1 系統とし、60° ごとに 1 つ増やす（灰色だけなら 0）。
// 見本の 10 組では、ocean が 2、grain が 3、neon が 4 で、ほかは 1（mono は 0）
export function hueFamilies(colors) {
  const span = hueSpan(colors);
  return span === null ? 0 : Math.max(1, Math.ceil(span / 60));
}

// ---- 背景の CSS ----
const alpha = (c, a) => c.replace(/\)$/, ` / ${a})`);
// ぼかした玉。中心から外へ、ガウス分布に近い減り方で透明にする。x・y は中心、rx・ry は横と縦の半径（どれも箱に対する %）
const orb = (c, x, y, rx, ry, peak = 1) =>
  `radial-gradient(in oklab ${rx}% ${ry}% at ${x}% ${y}%, ${[[1, 0], [0.86, 16], [0.56, 36], [0.26, 58], [0.07, 80], [0, 100]]
    .map(([a, at]) => `${alpha(c, +(a * peak).toFixed(3))} ${at}%`).join(', ')})`;
// 粒子の質感。SVG のノイズ（feTurbulence）を灰色にして並べ、下の色に重ねる。stitchTiles で、並べた継ぎ目が見えない。
// 重ね方は、暗い背景では overlay、淡い背景では soft-light（overlay は白に近い所で粒子が見えず、multiply は全体が灰色にくすむため）
const NOISE_SIZE = 240;
const noise = strength => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${NOISE_SIZE}' height='${NOISE_SIZE}'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1'/></filter><rect width='${NOISE_SIZE}' height='${NOISE_SIZE}' filter='url(#n)' opacity='${strength}'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}") 0 0 / ${NOISE_SIZE}px ${NOISE_SIZE}px`;
};

// 玉の置き方。[色の番号（0〜3）, x, y, rx, ry, 濃さ]。後ろに書いた玉ほど下に重なる
const LAYOUTS = {
  // 16:9 のスライド（表紙と章の区切り）。文字は左の 6 割（--grain-measure）に収める
  slide: [[0, 82, 42, 20, 34, 0.9], [1, 80, 48, 30, 52], [2, 95, 14, 26, 40], [3, 80, 50, 40, 76, 0.9]],
  // report-html の題名の帯（横長）。文字は左の 6 割に収める
  band: [[0, 84, 38, 16, 70, 0.9], [1, 82, 46, 26, 110], [2, 97, 0, 22, 90], [3, 76, 70, 46, 160]],
  // 狭い画面の題名の帯。文字が帯の幅いっぱいに広がるので、右上の角に、暗い色と中間の色だけを薄く置く
  narrow: [[2, 100, 0, 40, 70, 0.5], [3, 92, 10, 70, 120, 0.8]],
  // 淡い背景（light）。中間の色を芯にし、明るい色・ハイライトの順に外へ広げる（暗い色は使わない）
  'slide-light': [[2, 82, 46, 20, 34, 0.85], [1, 80, 50, 32, 56, 0.9], [0, 76, 50, 50, 90]],
  'band-light': [[2, 86, 40, 16, 80, 0.85], [1, 84, 46, 28, 130, 0.9], [0, 78, 50, 46, 200]],
  // 淡い背景の、狭い画面の題名の帯。右上の角に、明るい色とハイライトだけを薄く置く
  'narrow-light': [[1, 100, 0, 40, 70, 0.5], [0, 92, 10, 70, 120, 0.8]],
};
// 淡い背景の色。ハイライトの色相で、白に近い明るさ（L 0.985）のごく淡い色にする
const lightBase = colors => {
  const [, C, H] = rgbToOklch(toRgb(colors[0]));
  return oklch(0.985, Math.min(C * 0.3, 0.012), H);
};
// 背景の重なり（bg）と、重ね方（blend。background-blend-mode）を作る。tone は light か dark。見本の一覧（build-examples.mjs）も使う
export function grainLayers(colors, layout, tone = 'light') {
  const light = tone === 'light';
  const orbs = LAYOUTS[light ? `${layout}-light` : layout].map(([i, x, y, rx, ry, peak]) => orb(colors[i], x, y, rx, ry, peak));
  return {
    bg: [noise(light ? 0.7 : 0.5), ...orbs, light ? lightBase(colors) : colors[4]].join(',\n    '),
    blend: [light ? 'soft-light' : 'overlay', ...orbs.map(() => 'normal'), 'normal'].join(', '),
  };
}

export const TONES = ['light', 'dark'];
const head = (name, tone, p, what) => `/* @grain ${name} ${tone}
   ${p.about ?? ''}${tone === 'light' ? '（淡い背景）' : '（暗い背景）'}
   ${what}。手で書き換えず、scripts/apply-grain.mjs で入れる */`;
const vars = colors => colors.map((c, i) => `  --grain-${i + 1}: ${c}; /* ${ROLES[i]} */`).join('\n');
const block = (sel, decls, indent = '  ') => `${sel} {\n${decls.map(d => `${indent}${d}`).join('\n')}\n${indent.slice(2)}}`;
// 背景の変数。name は --title-band-bg のような名前、layers は grainLayers の戻り値
const bgDecls = (name, blendName, layers) => [`${name}:\n    ${layers.bg};`, `${blendName}: ${layers.blend};`];

// slide-html の <style id="grain"> の中身。カラーパレット（<style id="colors">）のあとに置き、表紙と章の区切りだけを替える。
// 淡い背景（light）の文字はテーマの黒（--ink）で、上のラベルはキーカラーの文字（--primary-text）。暗い背景（dark）の文字は白
export function slideCss(name, p, tone = 'light') {
  const s = grainLayers(p.colors, 'slide', tone);
  const light = tone === 'light';
  const ink = light ? 'var(--ink)' : WHITE;
  return `${head(name, tone, p, `表紙と章の区切りの背景だけを替える。文字は${light ? '黒' : '白'}にし、左の 6 割（--grain-measure）に収める`)}
:root {
${vars(p.colors)}
  --cover-bg:
    ${s.bg};
  --cover-blend: ${s.blend};
  --cover-ink: ${ink};
  --cover-kicker: ${light ? 'var(--primary-text)' : WHITE};
  --cover-band: transparent;
  --section-bg: ${s.bg.match(/[^,\n]*$/)[0].trim()};
  --section-image:
    ${s.bg.replace(/,\n\s*[^,\n]*$/, '')};
  --section-blend: ${s.blend.replace(/, normal$/, '')};
  --section-ink: ${ink};
  /* soft-shadow の章の区切りの大きな番号（影で浮かせる）も、ほかのテーマと同じ薄い文字の色にする */
  --numeral-color: color-mix(in srgb, var(--section-ink) 7%, transparent);
  --numeral-shadow: none;
  --grain-measure: 1040px;
}
/* 色の濃い玉は右に寄せてあるので、文字は左の幅に収め、玉の上に文字が来ないようにする。
   文字の後ろのコントラスト比は、check-slides.mjs が画像の明るさで確かめる */
.slide-cover :is(.kicker, h1, .cover-sub, .cover-meta),
.slide-section :is(.section-no, h2) { max-width: var(--grain-measure); }`;
}

// report-html の <style id="grain"> の中身。題名の帯（.title-band）の背景と、帯の形（余白・角の丸み・狭い画面と印刷のとき）を決める。
//   - light（標準）: 明るい配色では淡い背景、暗い配色では暗い背景の帯。文字の色は、どちらの配色でもトークンのまま
//     （明るい配色の文字は黒、暗い配色の文字は白に近い色なので、そのまま読める）
//   - dark: どちらの配色でも暗い背景の帯。文字は白にする
// 暗い配色の 2 つの塊は、tokens-dark.css と同じ書き方（どちらも同じ値）
export function reportCss(name, p, tone = 'light') {
  const light = tone === 'light';
  const decls = t => [
    ...bgDecls('--title-band-bg', '--title-band-blend', grainLayers(p.colors, 'band', t)),
    ...bgDecls('--title-band-bg-narrow', '--title-band-blend-narrow', grainLayers(p.colors, 'narrow', t)),
  ];
  const darkDecls = decls('dark');
  const rootVars = block(':root', [...vars(p.colors).split('\n').map(l => l.trim()), ...(light ? decls('light') : darkDecls)]);
  const darkBlocks = light
    ? `
@media screen and (prefers-color-scheme: dark) {
${block('  :root:not([data-theme="light"])', darkDecls, '    ')}
}
@media screen {
${block('  :root[data-theme="dark"]', darkDecls, '    ')}
}`
    : '';
  // 暗い背景の帯を、明るい配色でも使うとき（dark）だけ、文字を白にする
  const whiteText = light ? '' : `
.title-band, .title-band :is(.page-title, .meta, .status), .title-band .heading-anchor:any-link { color: ${WHITE}; }
/* コード（版の番号など）は、白い背景の代わりに、帯の上で少し明るく透けた背景にする */
.title-band code { border-color: ${WHITE.replace(/\)$/, ' / 0.32)')}; background: ${WHITE.replace(/\)$/, ' / 0.12)')}; color: ${WHITE}; }`;
  return `${head(name, tone, p, light ? '題名の帯（.title-band）の背景を決める。明るい配色では淡い背景、暗い配色では暗い背景' : '題名の帯（.title-band）の背景を決める。明るい配色でも暗い配色でも、暗い背景と白い文字')}
${rootVars}${darkBlocks}
/* 題名の帯。文字は左の 6 割に収め、右に寄せた色の濃い玉の上に来ないようにする。
   文字の後ろのコントラスト比は、check.mjs が画像の明るさで確かめる */
.title-band {
  margin: 0 0 var(--sp-4);
  padding: var(--sp-6) var(--sp-5) var(--sp-5);
  border-radius: 16px;
  background: var(--title-band-bg);
  background-blend-mode: var(--title-band-blend);
}
.title-band :is(.page-title, .meta) { max-width: 60%; }${whiteText}
/* 狭い画面では、文字が帯の幅いっぱいに広がる。右上の角に、玉を薄く置いた背景に替える */
@media (max-width: 720px) {
  .title-band {
    padding: var(--sp-4) var(--sp-3) var(--sp-3);
    background: var(--title-band-bg-narrow);
    background-blend-mode: var(--title-band-blend-narrow);
  }
  .title-band :is(.page-title, .meta) { max-width: none; }
}
/* 紙には帯を刷らない（インクを多く使い、細かい粒子は刷るとにじむ）。ほかの節の題名と同じ文字に戻す */
@media print {
  .title-band { margin: 0; padding: 0; border-radius: 0; background: none; }
  .title-band :is(.page-title, .meta) { max-width: none; }${light ? '' : `
  .title-band, .title-band .page-title { color: inherit; }
  .title-band .meta { color: var(--gray-700); }
  .title-band .status { color: var(--gray-700); }
  .title-band code { border-color: var(--gray-200); background: var(--surface); color: inherit; }`}
}`;
}

// ---- 資料の HTML に入れる ----
// 差し替えるのは、行の頭に書いた <style id="grain"> だけ（CSS のコメントの中に同じ文字列があっても、そこを差し替えないため）
const STYLE_RE = /^(<style id="grain">)[\s\S]*?(<\/style>)/m;
// 資料に入っているグレイングラデーションの名前と背景の明るさ（入っていなければ null）。明るさを書いていない古いものは dark
export function grainOf(html) {
  const m = html.match(/^<style id="grain">\s*\/\* @grain (\S+)(?: (light|dark))?/m);
  return m ? { name: m[1], tone: m[2] ?? 'dark' } : null;
}

// 資料のキーカラー。スライドは --primary、レポートは --key-900。カラーパレット（<style id="colors">）を入れていれば、その値を使う
export function keyColorOf(html) {
  const isSlide = /<style id="theme">/.test(html);
  const name = isSlide ? '--primary' : '--key-900';
  const re = new RegExp(`${name}:\\s*(oklch\\([^)]*\\)|#[0-9a-fA-F]{6})`);
  const styleOf = id => html.match(new RegExp(`^<style id="${id}">([\\s\\S]*?)</style>`, 'm'))?.[1] ?? '';
  const css = [styleOf('colors'), isSlide ? styleOf('theme') : '', ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1])].join('\n');
  const v = css.match(re)?.[1];
  return v ? toOklch(v) : null;
}

// グレイングラデーションを入れる（name が null なら外す）。p は { about, colors }、tone は light か dark
export function putGrain(html, name, p, tone = 'light') {
  const isSlide = /<style id="theme">/.test(html);
  return putStyle(html, name ? `\n${(isSlide ? slideCss : reportCss)(name, p, tone)}\n` : '');
}
// <style id="grain"> の中身を css に差し替える（なければ足す）。リキッドグラデーション（slide-html の liquid.mjs）も、同じ場所に入れる
export function putStyle(html, css) {
  const isSlide = /<style id="theme">/.test(html);
  let next;
  if (STYLE_RE.test(html)) next = html.replace(STYLE_RE, (_, a, b) => `${a}${css}${b}`);
  // 差し替える場所のない HTML には足す。カラーパレットとテーマの値を上書きできるよう、それより後ろに置く
  else if (/^<style id="colors">[\s\S]*?<\/style>/m.test(html)) next = html.replace(/^(<style id="colors">[\s\S]*?<\/style>)/m, m => `${m}\n<style id="grain">${css}</style>`);
  else if (isSlide) next = html.replace(/^(<style id="theme">[\s\S]*?<\/style>)/m, m => `${m}\n<style id="grain">${css}</style>`);
  else next = html.replace(/<\/head>/i, () => `<style id="grain">${css}</style>\n</head>`);
  return next;
}

// キーカラーから作ったグレイングラデーション（key）が入っていれば、今のキーカラーで作り直す（背景の明るさはそのまま）。
// apply-colors.mjs と apply-theme.mjs が、キーカラーを替えたあとに呼ぶ
export function refreshGrain(html) {
  const g = grainOf(html);
  if (g?.name !== 'key') return { html, changed: false };
  const key = keyColorOf(html);
  if (!key) return { html, changed: false };
  const next = putGrain(html, 'key', { about: `キーカラー ${key} から作った`, colors: fromKey(key) }, g.tone);
  return { html: next, changed: next !== html, key };
}
