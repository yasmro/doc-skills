// このファイルは shared/scripts/liquid.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// リキッドグラデーション。暗い背景に、色の光が霧のようににじんで広がる背景を作る。
// グレイングラデーション（grain.mjs）と並ぶ 2 つ目の背景で、slide-html の表紙と章の区切りに使う（report-html の題名の帯には使わない。
// 利用者が、レポートには合わないと判断した）。apply-liquid.mjs がスライドに入れる。
// 入れる場所はグレイングラデーションと同じ <style id="grain"> なので、スライドに入るのはどちらか 1 つ。
//
// リキッドグラデーションの形: { about, shape, colors: [ハイライト, 主な色, 深い色, 背景の色] }
//   - 色は OKLCH で書く。ハイライトは白に近い色、背景の色はとても暗い色
//   - 形（shape）は 2 つ
//       rise: 上は暗く、下から色の光が立ちのぼる。光は右寄りの弧の縁で終わり、縁の外は暗い
//       fall: 右上が明るく、左下へ暗く沈む。主な色と深い色が、明るい所と暗い所の間ににじむ（弧の縁はない）
//   - どちらの形も、文字を置く左の 6 割は暗いままにし、文字は白にする（グレイングラデーションの暗い背景と同じ）。
//     淡い背景はない
//   - スライドを開くと、光が一度だけ流れて止まる。rise は、弧の縁を先頭に光が左から右へ満ち、減速して止まる。fall は、右上から光が広がる。
//     見本の動画の動き方に合わせた（往復する動きは、利用者がよくないと言ったので使わない）。
//     動きを減らす設定（prefers-reduced-motion）・PDF・印刷・一覧では、はじめから止まったあとの形になる
//
// 用意した 14 組は、利用者が見本として見せた 2 つの連作の色（色コードを読み取り、OKLCH に書き直したもの）。
//   rise の 10 組は「Dark Horizon」、fall の 4 組は「35mm Cinema」。標準（key）は、資料のキーカラーから同じ形の 4 色を作る（fromKey）
import { keyColorOf, putStyle } from './grain.mjs';
import { WHITE, inSrgb, oklch, rgbToOklch, toOklch, toRgb } from './theme-lib.mjs';

export const ROLES = ['ハイライト', '主な色', '深い色', '背景の色'];
export const SHAPES = ['rise', 'fall'];
const SHAPE_ABOUT = { rise: '下から色が立ちのぼる', fall: '右上が明るく、左下へ暗く沈む' };

const set = (about, shape, ...hex) => ({ about, shape, colors: hex.map(toOklch) });
export const PRESETS = {
  horizon: set('Wonder Horizon。赤紫と灰みの青', 'rise', '#D7B7A6', '#C64A9E', '#4F6A7E', '#0D0614'),
  aurora: set('Aurora Slate。青緑と紺', 'rise', '#BBE9F4', '#2B8B84', '#243D78', '#060B10'),
  solar: set('Keynote Solar。オレンジと紺', 'rise', '#F4D5A6', '#D6652E', '#212D52', '#080808'),
  velvet: set('Velvet Eclipse。えんじと紫', 'rise', '#CFA06A', '#9A2E4B', '#3E254D', '#0A070A'),
  violet: set('Glacier Violet。青紫と紺', 'rise', '#DDE4F4', '#7C6EB8', '#2A436E', '#080912'),
  rose: set('Opera Rose。ばら色と暗い紫', 'rise', '#F0D5D4', '#B55B72', '#493148', '#0D0808'),
  copper: set('Copper Mirage。銅色と焦げ茶', 'rise', '#EDD4BA', '#B5633A', '#472B24', '#0B0807'),
  emerald: set('Emerald Nocturne。緑と暗い青緑', 'rise', '#D4EAE0', '#2E7D6B', '#18364A', '#060D0C'),
  dusk: set('Kyoto Dusk。灰みの青緑と紺', 'rise', '#E8D5B8', '#588A85', '#273852', '#0A0D0E'),
  titanium: set('Titanium Mist。灰色と灰みの青', 'rise', '#E6E4DF', '#8E8B86', '#3A4654', '#07080A'),
  dawn: set('Parisian Dawn。淡いばら色と灰みの青', 'fall', '#F8F2EC', '#D6A4A8', '#5E758E', '#171C24'),
  winter: set('Nordic Winter。灰みの水色と深い緑', 'fall', '#EFF4F6', '#9CB8C6', '#335B5E', '#0D171C'),
  afterglow: set('Seoul Afterglow。ピンクと青', 'fall', '#F2EDF6', '#D47B9E', '#3A589C', '#0C1020'),
  solitude: set('Ocean Solitude。水色と紺', 'fall', '#EAF3F5', '#78B0BE', '#244A73', '#07111F'),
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
// キーカラーから 4 色を作る。色相はキーカラーのままにし、深い色だけ少しずらす（見本の組は、深い色が主な色より青に寄っている）。
// 彩度は、その明るさで出せる最も大きい彩度に対する割合で決め、キーカラーの彩度が低いほど下げる（灰色のキーカラーなら灰色になる）
const STEPS = [
  { L: 0.9, share: 0.35, dh: 0 },
  { L: 0.6, share: 0.8, dh: 0 },
  { L: 0.38, share: 0.7, dh: 18 },
  { L: 0.12, share: 0.5, dh: 0, cap: 0.02 },
];
export function fromKey(key) {
  const [, C, H] = rgbToOklch(toRgb(key));
  const vivid = Math.min(1, C / 0.12);
  return STEPS.map(({ L, share, dh, cap = 1 }) => {
    const h = (H + dh + 360) % 360;
    return oklch(L, Math.min(cap, maxChroma(L, h) * share * vivid), h);
  });
}

// ---- 背景の CSS ----
const alpha = (c, a) => c.replace(/\)$/, ` / ${a})`);
// 動きの進み。0 が光の入る前、1 が止まったあと。from から to へ動く値を作る
const move = (from, to, unit = '%') => (from === to ? `${to}${unit}` : `calc(${from}${unit} + ${+(to - from).toFixed(2)}${unit} * var(--liquid-t))`);
// 霧のようににじむ色。中心から外へ、なだらかに透明にする。at は [中心の x, 中心の y, 横の半径, 縦の半径]（どれも箱に対する %）。
// from を書くと、その形から at の形へ動く
const mist = (c, at, peak = 1, from = at) => {
  const [x, y, rx, ry] = at.map((n, i) => (typeof n === 'string' ? n : move(from[i], n)));
  return `radial-gradient(in oklab ${rx} ${ry} at ${x} ${y}, ${[[1, 0], [0.9, 14], [0.66, 34], [0.36, 56], [0.12, 78], [0, 100]]
    .map(([a, stop]) => `${alpha(c, +(a * peak).toFixed(3))} ${stop}%`).join(', ')})`;
};
// 暗い色の覆い。文字を置く側を暗く保つ。stops は [濃さ, 位置 %] の並び
const veil = (c, dir, stops) => `linear-gradient(in oklab ${dir}, ${stops.map(([a, at]) => `${alpha(c, a)} ${at}%`).join(', ')})`;
// 光の先頭になる弧の縁（1920×1080 のスライドでの px）。大きな円の右の縁で、はじめは左の外にあり、幅の 78% の所で止まる。
// 円は、はじめは大きく（縁がまっすぐに近く）、進むほど小さくする（縁が丸くふくらむ）
const EDGE = { from: -60, to: 1500, y: 600, rFrom: 1600, rTo: 800 };
const R = move(EDGE.rFrom, EDGE.rTo, 'px');
const CX = move(EDGE.from - EDGE.rFrom, EDGE.to - EDGE.rTo, 'px'); // 円の中心の x
// 縁の内側だけを見せるマスク。円と、円の中心より左の全部
const EDGE_MASK = `radial-gradient(circle ${R} at ${CX} ${EDGE.y}px, #000 calc(100% - 1px), transparent), linear-gradient(90deg, #000 ${CX}, transparent 0)`;
// 縁に沿った細い光。円の右半分だけに描く。back は縁から左へずらす幅、glow は内側へにじむ幅
const rim = (c, a, { back = 0, glow = 26 } = {}) =>
  `radial-gradient(circle ${R} at 0 ${EDGE.y}px, transparent calc(100% - ${glow}px), ${alpha(c, +(a * 0.14).toFixed(3))} calc(100% - 4px), ${alpha(c, a)} calc(100% - 2px), ${alpha(c, a)} calc(100% - 1px), transparent) calc(${CX} - ${back}px) 0 / 100% 100% no-repeat`;
// 色の境目の縞を消す、ごく弱い白い粒子。明るい粒だけを薄く乗せる（重ね方の指定がいらないので、動かしても描き直しが軽い）
const DUST = `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .16 0 0 0 -.065'/></filter><rect width='240' height='240' filter='url(#n)'/></svg>`.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}") 0 0 / 240px 240px`;

// 色の置き方（16:9 のスライド）。h はハイライト、m は主な色、d は深い色、b は背景の色。後ろに書いたものほど下に重なる。
// 文字は左の 6 割に収める。lit は流れる光、rest は光の外（スライドの背景に描く）
const LAYOUTS = {
  rise: ([h, m, d, b]) => ({
    lit: [rim(h, 0.85), veil(b, 'to bottom', [[0.9, 0], [0.7, 22], [0, 78]]), veil(b, 'to right', [[0.5, 0], [0.34, 44], [0, 66]]),
      // 縁のすぐ内側のいちばん明るい所。縁と一緒に動く
      mist(h, [`calc(${move(EDGE.from, EDGE.to, 'px')} - 130px)`, 62, 20, 52], 0.8),
      ...[70, 150, 250].map((back, i) => rim(h, [0.16, 0.11, 0.07][i], { back, glow: 6 })),
      mist(h, [58, 116, 40, 56], 0.6), mist(m, [52, 118, 84, 104])],
    rest: [mist(d, [100, 62, 34, 80], 0.45)],
  }),
  // 明るい所を右上に置き、左下へ斜めに暗くする
  fall: ([h, m, d, b]) => ({
    lit: [veil(b, '115deg', [[1, 0], [0.92, 38], [0.5, 54], [0, 74]]), veil(b, 'to top left', [[0.6, 0], [0.4, 10], [0, 24]]),
      mist(h, [90, -12, 62, 104], 1, [108, -40, 12, 20]),
      mist(m, [58, 30, 44, 70], 0.95, [112, -30, 14, 24]),
      mist(d, [100, 78, 46, 72], 1, [118, 10, 20, 30])],
    rest: [],
  }),
};
// 背景を 2 つの層に分けて作る。lit は流れる光（::before に描く。mask は光の先頭の形）、rest は光の外の背景（スライドの背景に描く）。
// 見本の一覧（build-examples.mjs）も使う
export function liquidLayers(colors, shape = 'rise') {
  const { lit, rest } = LAYOUTS[shape](colors);
  return {
    lit: [DUST, ...lit].join(',\n    '),
    mask: shape === 'rise' ? EDGE_MASK : 'none',
    rest: [...rest, `linear-gradient(${colors[3]}, ${colors[3]})`].join(',\n    '),
    base: colors[3],
  };
}

// <style id="grain"> の中身。カラーパレット（<style id="colors">）のあとに置き、表紙と章の区切りだけを替える。
// 背景の変数は、:root ではなくスライドに書く（:root に書くと、動きの進み --liquid-t がそこで固定され、動かないため）
export function liquidCss(name, p) {
  const l = liquidLayers(p.colors, p.shape);
  return `/* @liquid ${name} ${p.shape}
   ${p.about ?? ''}（${SHAPE_ABOUT[p.shape]}）
   表紙と章の区切りの背景だけを替える。文字は白にし、左の 6 割（--grain-measure）に収める。手で書き換えず、scripts/apply-liquid.mjs で入れる */
@property --liquid-t { syntax: "<number>"; inherits: false; initial-value: 1; }
:root {
${p.colors.map((c, i) => `  --liquid-${i + 1}: ${c}; /* ${ROLES[i]} */`).join('\n')}
  --cover-blend: normal;
  --cover-ink: ${WHITE};
  --cover-kicker: ${WHITE};
  --cover-band: transparent;
  --section-bg: ${l.base};
  --section-blend: normal;
  --section-ink: ${WHITE};
  /* soft-shadow の章の区切りの大きな番号（影で浮かせる）も、ほかのテーマと同じ薄い文字の色にする */
  --numeral-color: color-mix(in srgb, var(--section-ink) 7%, transparent);
  --numeral-shadow: none;
  --grain-measure: 1040px;
}
.slide-cover, .slide-section {
  --liquid-lit:
    ${l.lit};
  --liquid-mask: ${l.mask};
  --liquid-rest:
    ${l.rest};
  --cover-bg: var(--liquid-rest);
  --section-image: var(--liquid-rest);
  isolation: isolate;
}
/* 流れる光。文字の後ろに敷く */
:is(.slide-cover, .slide-section)::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--liquid-lit);
  -webkit-mask: var(--liquid-mask);
  mask: var(--liquid-mask);
  pointer-events: none;
}
/* 明るい所は右に寄せてあるので、文字は左の幅に収め、明るい所の上に文字が来ないようにする。
   文字の後ろのコントラスト比は、check-slides.mjs が、光が止まったあとの画像の明るさで確かめる */
.slide-cover :is(.kicker, h1, .cover-sub, .cover-meta),
.slide-section :is(.section-no, h2) { max-width: var(--grain-measure); }
/* glass と rim は章の番号を灰色にするので、暗い背景でも読めるよう、ほかの文字と同じ白にする */
.slide-section .section-no { color: var(--section-ink); }
/* スライドを開くと、光が一度だけ流れて止まる。速く入り、長く減速する（一覧では動かさない） */
@keyframes liquid-flow { from { --liquid-t: 0; } to { --liquid-t: 1; } }
@media screen and (prefers-reduced-motion: no-preference) {
  body:not(.is-overview) :is(.slide-cover, .slide-section).is-current { animation: liquid-flow 2.4s cubic-bezier(0.22, 0.7, 0.16, 1) both; }
}`;
}

// 資料に入っているリキッドグラデーションの名前と形（入っていなければ null）
export function liquidOf(html) {
  const m = html.match(/^<style id="grain">\s*\/\* @liquid (\S+) (rise|fall)/m);
  return m ? { name: m[1], shape: m[2] } : null;
}
export const keySet = (key, shape = 'rise') => ({ about: `キーカラー ${key} から作った`, shape, colors: fromKey(key) });

// リキッドグラデーションを入れる（name が null なら外す）。p は { about, shape, colors }
export const putLiquid = (html, name, p) => putStyle(html, name ? `\n${liquidCss(name, p)}\n` : '');

// キーカラーから作ったリキッドグラデーション（key）が入っていれば、今のキーカラーで作り直す（形はそのまま）。
// apply-colors.mjs と apply-theme.mjs が、キーカラーを替えたあとに呼ぶ
export function refreshLiquid(html) {
  const l = liquidOf(html);
  if (l?.name !== 'key') return { html, changed: false };
  const key = keyColorOf(html);
  if (!key) return { html, changed: false };
  const next = putLiquid(html, 'key', keySet(key, l.shape));
  return { html: next, changed: next !== html, key };
}
