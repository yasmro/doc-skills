// このファイルは shared/scripts/theme-lib.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 色の計算。slide-html の make-theme.mjs・check-slides.mjs と、両方のスキルの palette.mjs（カラーパレット）が使う
// - 色の書き方: テーマ・カラーパレット・トークンの色は OKLCH（oklch(L% C H)。人の目の明るさにそろった色の表し方）で書く。
//   読むときは 16 進数（#rrggbb）も受け付ける。色を返す関数は、どれも toOklch の書き方で返す
// - コントラスト比: WCAG 2 の式
// - 明るさの段階（ライト・ダーク）: OKLCH で、色相を保ったまま明るさだけを変える
// - 原色に近いか: HSV の彩度と明度がどちらも高い色
// - テーマの2色と同じ系統の色か: OKLCH の色相の差

export const hexToRgb = hex => {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16));
};
export const rgbToHex = rgb => '#' + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

const toLinear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const fromLinear = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export const luminance = rgb => {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [la, lb] = [a, b].map(c => luminance(toRgb(c))).sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
};

export function rgbToOklch(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}

function oklchToLinear([L, C, H]) {
  const A = C * Math.cos(H * Math.PI / 180), B = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
// sRGB の色域に収まるか（少しの計算の誤差は許す）
const inGamut = lin => lin.every(v => v >= -1e-4 && v <= 1 + 1e-4);
// 色域（sRGB）に収まるまで彩度を下げる
export function oklchToHex([L, C, H]) {
  let c = C;
  for (let i = 0; i < 40; i++) {
    const lin = oklchToLinear([L, c, H]);
    if (inGamut(lin)) return rgbToHex(lin.map(v => fromLinear(Math.min(1, Math.max(0, v)))));
    c *= 0.9;
  }
  return rgbToHex(oklchToLinear([L, 0, H]).map(v => fromLinear(Math.min(1, Math.max(0, v)))));
}

// CSS の oklch() を読む。L は 0〜1 の数か %、色相が none（灰色）なら 0 とみなす。透明度（/ 0.5 など）は読み飛ばす
const OKLCH_RE = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+|none)\s*(?:\/\s*[\d.]+%?\s*)?\)$/i;
const parseOklch = str => {
  const m = String(str).trim().match(OKLCH_RE);
  return m && [m[2] ? +m[1] / 100 : +m[1], +m[3], m[4].toLowerCase() === 'none' ? 0 : +m[4]];
};
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

// 色として読めるか（#rrggbb・#rgb・oklch(L% C H)）
export const isColor = c => HEX_RE.test(String(c ?? '').trim()) || !!parseOklch(c ?? '');
// sRGB の色域に収まるか。外の色は、画面によって見え方が変わり、コントラスト比も決まらない。16 進数の色はいつも収まる。
// 桁を丸めた oklch() は、色域の端の色（#0000ff など）で少しだけ外に出るので、その分は許す
export const inSrgb = c => { const lch = parseOklch(c); return !lch || oklchToLinear(lch).every(v => v >= -2e-3 && v <= 1 + 2e-3); };

// どの書き方の色も [r, g, b]（0〜255 の整数。画面に出る 8 ビットの色）にする。[r, g, b] を渡せば、そのまま返す。
// oklch() の色が sRGB の色域から出ていれば、r・g・b をそれぞれ 0〜255 に切り詰める
export function toRgb(color) {
  if (Array.isArray(color)) return color;
  const s = String(color).trim();
  if (HEX_RE.test(s)) return hexToRgb(s);
  const lch = parseOklch(s);
  if (lch) return hexToRgb(rgbToHex(oklchToLinear(lch).map(v => fromLinear(Math.min(1, Math.max(0, v))))));
  throw new Error(`色として読めない: ${color}（#rrggbb か oklch(L% C H) で書く）`);
}
export const toHex = color => rgbToHex(toRgb(color));

// CSS の oklch() の書き方にする。L は小数 2 桁の %、C は小数 4 桁、H は小数 2 桁（末尾の 0 は省く）。
// ほとんどの色は、この桁で同じ 8 ビットの色に戻る。r・g・b のどれかが 0 に近い色で戻らなければ、1 桁ずつ増やす。
// 彩度が 0 の灰色は、色相も 0 にする
const fixed = (v, d) => String(+v.toFixed(d));
export function toOklch(color) {
  const rgb = toRgb(color).map(v => Math.round(Math.min(255, Math.max(0, v))));
  const [L, C, H] = rgbToOklch(rgb);
  let out;
  for (let d = 0; d < 3; d++) {
    const c = +C.toFixed(4 + d);
    out = `oklch(${fixed(Math.min(L, 1) * 100, 2 + d)}% ${c} ${c === 0 ? 0 : fixed(H % 360, 2 + d)})`;
    if (toRgb(out).every((v, i) => v === rgb[i])) break;
  }
  return out;
}
// OKLCH の L・C・H（L は 0〜1）から色を作る。sRGB の色域に収まるまで彩度を下げ、toOklch の書き方で返す
export const oklch = (L, C, H) => toOklch(oklchToHex([L, C, H]));

// 色を toOklch の書き方にする。sRGB の色域の外の oklch() は、切り詰めずに、色相と明るさを保って彩度を下げる（作る道具の入力に使う）
export const toGamut = c => { const lch = parseOklch(c); return lch && !inSrgb(c) ? oklch(...lch) : toOklch(c); };

export const WHITE = toOklch('#ffffff');
export const BLACK = toOklch('#000000');

// 色相を保ったまま、明るさ L（0〜1）の色にする。彩度は chroma で決める（省くと元の彩度）
export function tone(color, L, chroma) {
  const [, C, H] = rgbToOklch(toRgb(color));
  return oklch(L, chroma ?? C, H);
}

// 背景 bg の上で、目標のコントラスト比に届くまで暗く（bg が暗ければ明るく）する
export function untilContrast(color, bg, target) {
  if (contrast(color, bg) >= target) return toOklch(color);
  const [L, C, H] = rgbToOklch(toRgb(color));
  const darker = luminance(toRgb(bg)) > 0.18;
  for (let l = L; darker ? l > 0 : l < 1; l += darker ? -0.005 : 0.005) {
    const c = oklch(l, C, H);
    if (contrast(c, bg) >= target) return c;
  }
  return darker ? BLACK : WHITE;
}

// 2つの色を sRGB で混ぜる（t は a の割合）
export const mix = (a, b, t) => toOklch(toRgb(a).map((v, i) => Math.round(v * t + toRgb(b)[i] * (1 - t))));

// 原色に近いか（赤 #ff0000・青 #0000ff・黄 #ffff00 のような、彩度も明度も最も高い色）
export function isPrimaryLike(color) {
  const [r, g, b] = toRgb(color).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const s = max === 0 ? 0 : (max - min) / max;
  return s >= 0.9 && max >= 0.9;
}

export const hueOf = color => rgbToOklch(toRgb(color));
export const hueDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
// 灰色とみなす彩度（OKLCH の C）。これより低い色は、色の数に数えない
export const NEUTRAL_CHROMA = 0.03;

// テーマの変数（themes/*.css が決める値のうち、色のもの）
export const THEME_VARS = ['--ink', '--ink-sub', '--ink-muted', '--paper', '--paper-sub', '--primary-light', '--primary', '--primary-dark', '--primary-text', '--on-primary',
  '--secondary-light', '--secondary', '--secondary-dark', '--secondary-text', '--on-secondary', '--cover-ink', '--cover-kicker', '--section-bg', '--section-ink'];

// コントラスト比 4.5:1 以上が要る、文字と背景の組み合わせ（[名前, 文字の変数, 背景の変数]）。
// make-theme.mjs（作るとき）と check-slides.mjs（確かめるとき）の両方が、この一覧を使う。
// 表紙は背景がグラデーションのことがあるので、別に、--cover-ink と --cover-kicker を背景の色ごとに調べる
export const CONTRAST_PAIRS = [
  ['本文', '--ink', '--paper'],
  ['補助の文字', '--ink-sub', '--paper'],
  ['出典・ページ番号', '--ink-muted', '--paper-sub'],
  ['キーカラーの文字', '--primary-text', '--paper-sub'],
  ['キーカラーの文字（薄い背景の上）', '--primary-text', '--primary-light'],
  ['本文（キーカラーの薄い背景の上）', '--ink', '--primary-light'],
  ['キーカラーの塗りの上の文字', '--on-primary', '--primary'],
  ['セカンダリカラーの文字', '--secondary-text', '--paper-sub'],
  ['セカンダリカラーの塗りの上の文字', '--on-secondary', '--secondary'],
  ['章の区切りの文字', '--section-ink', '--section-bg'],
];
