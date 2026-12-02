// このファイルは shared/scripts/palette.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// カラーパレット。1 つのカラーパレットから、report-html の --key-*（明るい配色と暗い配色）と、slide-html の --primary-* を作る。
// apply-colors.mjs（資料に入れる）と make-palette.mjs（好きな 1 色から作る）が使う。
//
// カラーパレットの形: { about, light: { 50, 100, 200, 800, 900, 1000 }, dark: { 同じ番号 } }
//   - 番号の役目は tokens.css の --key-* と同じ。900 は文字と濃い線、50〜200 は薄い背景と薄い線、800 と 1000 は 900 の前後の濃さ
//   - dark は暗い配色の値。900 を明るく、50 を暗くする（tokens-dark.css と同じ考え方）
//
// 用意したカラーパレットは、デジタル庁の「ダッシュボードデザインの実践ガイドブック」の 7 系統。
// 明るい配色の値は、デザイントークン（reference/dads-tokens-2.1.0.css）の同じ系統の色をそのまま使う。
// 900 には、ガイドブックの背景の Highlight（強調したい指標の背景）の色を当てた。灰色だけは 700（#4d4d4d）で、本文の黒と見分けられる
// 暗い配色の 800・900・1000 は、トークンの 400・300・200。暗い配色の背景（50・100・200）は、fromKey と同じ式で作った
import { NEUTRAL_CHROMA, contrast, hexToRgb, isPrimaryLike, oklchToHex, rgbToOklch, untilContrast } from './theme-lib.mjs';

export const STEPS = ['50', '100', '200', '800', '900', '1000'];

export const PRESETS = {
  'solid-gray': {
    about: 'Solid Gray（灰色）。色みを使わず、灰色の濃さだけで強調する項目を見せる',
    light: { 50: '#f2f2f2', 100: '#e6e6e6', 200: '#cccccc', 800: '#666666', 900: '#4d4d4d', 1000: '#333333' },
    dark: { 50: '#282828', 100: '#343434', 200: '#4c4c4c', 800: '#999999', 900: '#b3b3b3', 1000: '#cccccc' },
  },
  blue: {
    about: 'Blue（青色）。標準の色と同じ',
    light: { 50: '#e8f1fe', 100: '#d9e6ff', 200: '#c5d7fb', 800: '#0031d8', 900: '#0017c1', 1000: '#00118f' },
    dark: { 50: '#17244f', 100: '#1e2f66', 200: '#2d4594', 800: '#7096f8', 900: '#9db7f9', 1000: '#c5d7fb' },
  },
  'light-blue': {
    about: 'Light Blue（薄い青色）',
    light: { 50: '#f0f9ff', 100: '#dcf0ff', 200: '#c0e4ff', 800: '#0066be', 900: '#0055ad', 1000: '#00428c' },
    dark: { 50: '#07274e', 100: '#093365', 200: '#0c4b93', 800: '#57b8ff', 900: '#97d3ff', 1000: '#c0e4ff' },
  },
  cyan: {
    about: 'Cyan（シアン色）',
    light: { 50: '#e9f7f9', 100: '#c8f8ff', 200: '#99f2ff', 800: '#008299', 900: '#006f83', 1000: '#006173' },
    dark: { 50: '#022d37', 100: '#0a3b45', 200: '#075665', 800: '#2bc8e4', 900: '#79e2f2', 1000: '#99f2ff' },
  },
  green: {
    about: 'Green（緑色）',
    light: { 50: '#e6f5ec', 100: '#c2e5d1', 200: '#9bd4b5', 800: '#197a4b', 900: '#115a36', 1000: '#0c472a' },
    dark: { 50: '#01311a', 100: '#063f24', 200: '#125b37', 800: '#51b883', 900: '#71c598', 1000: '#9bd4b5' },
  },
  orange: {
    about: 'Orange（オレンジ色）',
    light: { 50: '#ffeee2', 100: '#ffdfca', 200: '#ffc199', 800: '#c74700', 900: '#ac3e00', 1000: '#8b3200' },
    dark: { 50: '#471602', 100: '#5b1d00', 200: '#803009', 800: '#ff8d44', 900: '#ffa66d', 1000: '#ffc199' },
  },
  red: {
    about: 'Red（赤色）',
    light: { 50: '#fdeeee', 100: '#ffdada', 200: '#ffbbbb', 800: '#ec0000', 900: '#ce0000', 1000: '#a90000' },
    dark: { 50: '#48140e', 100: '#5d1a13', 200: '#86251c', 800: '#ff7171', 900: '#ff9696', 1000: '#ffbbbb' },
  },
};

// カラーパレットを確かめるときの背景と文字。tokens.css・tokens-dark.css と、slide-html の標準のテーマ（dads）の値
const LIGHT = { page: '#fafafa', surface: '#ffffff', ink: '#333333', onFill: '#ffffff' };
const DARK = { page: '#141414', surface: '#1f1f1f', ink: '#f2f2f2', onFill: '#141414' };

// 好きな 1 色（key）からカラーパレットを作る。明るさの段階は、標準の青（blue）の各番号の明るさ（OKLCH の L）にそろえ、色相は key のまま、
// 彩度は key の彩度と、青のその番号の彩度の小さいほうにする（灰色に近い色は、背景も灰色に近くなる）。
// 900 は key をそのまま使い、文字に薄すぎるときだけ、4.5:1 に届くまで暗くする（暗い配色では明るくする）
export function fromKey(key) {
  key = key.toLowerCase();
  const [, C, H] = rgbToOklch(hexToRgb(key));
  const at = (l, c) => oklchToHex([l, Math.min(C, c), H]);
  const notes = [];
  const warnings = [];
  if (isPrimaryLike(key)) warnings.push(`${key} は原色に近い。彩度か明るさを少し下げた色にすると、目が疲れにくい`);

  const l50 = at(0.955, 0.020), l100 = at(0.923, 0.037), l200 = at(0.877, 0.054);
  const l900 = [LIGHT.page, l50].reduce((c, bg) => untilContrast(c, bg, 4.6), key);
  if (l900 !== key) notes.push(`${key} は文字には薄いので、明るい配色の 900（文字と濃い線）には、暗くした ${l900} を使う`);
  const [L9, C9] = rgbToOklch(hexToRgb(l900));
  // 灰色に近いキーカラーは、明るさでしか本文の黒（report-html の --gray-900）と見分けられない。
  // 灰色のカラーパレット（solid-gray）の 900 #4d4d4d と黒の比は 2.1:1 なので、それより小さい 1.5:1 を境にする
  if (C9 < NEUTRAL_CHROMA && contrast(l900, '#1a1a1a') < 1.5) warnings.push(`${l900} は本文の黒（#1a1a1a）に近く、キーカラーで強調した所（目次の現在地・推奨のラベルなど）が本文と見分けにくい`);
  // 800 は slide-html の表紙のグラデーションの端にも使う。白い文字が 4.5:1 に届くまで暗くする
  const l800 = untilContrast(oklchToHex([Math.min(L9 + 0.057, 0.95), C9, H]), '#ffffff', 4.6);
  const l1000 = oklchToHex([Math.max(L9 - 0.073, 0.05), C9 * 0.8, H]);

  const d50 = at(0.276, 0.081), d100 = at(0.325, 0.099), d200 = at(0.418, 0.133);
  const d900 = [DARK.page, d50].reduce((c, bg) => untilContrast(c, bg, 4.6), at(0.785, 0.13));
  const Ld9 = rgbToOklch(hexToRgb(d900))[0];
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

// カラーパレットの形を確かめる。足りない番号や、#rrggbb でない値があれば、その一覧を返す
export function shapeProblems(p) {
  const out = [];
  for (const mode of ['light', 'dark']) {
    for (const s of STEPS) {
      const v = p?.[mode]?.[s];
      if (!/^#[0-9a-f]{6}$/i.test(v ?? '')) out.push(`${mode}.${s} が #rrggbb の色でない（${v ?? 'ない'}）`);
    }
  }
  return out;
}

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
    ['暗い配色: キーカラーの文字（部品の背景の上）', d[900], DARK.surface],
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

// slide-html でキーカラーの文字に使う濃さ（--primary-text）。カラーパレットの 900 は #fafafa の背景で確かめてあるが、テーマの少し暗い背景
// （--paper-sub。soft-shadow は #e9ecf1）の上では足りないことがある。そのときだけ、4.5:1 に届くまで暗くする（make-theme.mjs と同じ）
export function slideText(p, paperSub) {
  const bgs = [paperSub, p.light[50]].filter(c => /^#[0-9a-f]{6}$/i.test(c ?? ''));
  return bgs.reduce((c, bg) => untilContrast(c, bg, 4.6), p.light[900]);
}

// slide-html の <style id="colors"> の中身。テーマ（<style id="theme">）のあとに置き、キーカラー・蛍光ペン・表紙・章の区切りを替える。
// 表紙と章の区切りは、キーカラーで塗る（テーマが表紙を暗い色や白にしていても、キーカラーに替わる）。text は slideText で決めた文字の濃さ
export function slideCss(name, p, text = p.light[900]) {
  const l = p.light;
  return `/* @colors ${name}
   ${p.about ?? ''}
   キーカラー・蛍光ペン・表紙・章の区切りだけを替える。書体・セカンダリカラー・角の丸みはテーマのまま。手で書き換えず、scripts/apply-colors.mjs で入れる */
:root {
${block({
    '--primary-light': l[50],
    '--primary': l[900],
    '--primary-dark': l[1000],
    '--primary-text': text,
    '--on-primary': LIGHT.onFill,
    '--mark': l[100],
    '--cover-bg': `radial-gradient(circle at 85% 20%, rgb(255 255 255 / 0.12), transparent 40%), linear-gradient(135deg, ${l[1000]}, ${l[900]} 70%, ${l[800]})`,
    '--cover-ink': LIGHT.onFill,
    '--cover-kicker': LIGHT.onFill,
    '--cover-band': 'transparent',
    '--section-bg': l[900],
    '--section-ink': LIGHT.onFill,
  }, '  ')}
}`;
}
