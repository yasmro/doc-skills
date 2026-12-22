#!/usr/bin/env node
// このファイルは shared/scripts/graph.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// グラフ（縦棒・横棒・折れ線・積み上げ・ウォーターフォール・散布図）を、JSON で書いたデータから SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/graph.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 描くのは chart.mjs（slide-html と同じもの）。強調する項目だけをキーカラーにする・凡例を使わず名前と値を直接書く・棒を 0 から伸ばす、を守る
//   - 色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、読み上げの名前も英語にする。
//     目標の線の既定の名前は「Target」、減った値の印は「-」にする（日本語の図では「目標」と「△」）
//
// 入力の形（書き方は diagrams/graph.md の「グラフ」）:
//   { "type": "col", "categories": ["2021", "2022", "2023"], "values": [18, 21, 24], "emph": -1 }
//   - type は col・hbar・line・stacked・waterfall・scatter。項目は slide-html の chart.mjs と同じ（alt は引数で渡す。font は書かない）
//   - 図の幅は、図の枠の内側の幅（750px）。高さは 300px。"width" と "height" で変えられる
import { FIGURE_INNER_WIDTH, cli, escAttr, output, svgIdOf } from './diagram.mjs';
import { renderChart } from './chart.mjs';

const GRAPHS = ['col', 'hbar', 'line', 'stacked', 'waterfall', 'scatter'];
// chart.mjs は文字を 28px 以上で描く。2 倍の大きさで描いて半分に縮めて貼り、図の文字を 14px にする（ほかの図と同じ大きさ）
const K = 2;
// chart.mjs が使うテーマの変数 → report-html のトークン。slide-html の標準のテーマ（dads）と同じ色になる
const TOKENS = {
  '--primary': 'var(--key-900, #0017c1)',
  '--primary-text': 'var(--key-900, #0017c1)',
  '--primary-light': 'var(--key-50, #e8f1fe)',
  '--on-primary': 'var(--on-fill, #ffffff)',
  '--rule-strong': 'var(--gray-420, #949494)',
  '--rule': 'var(--gray-200, #cccccc)',
  '--ink': 'var(--gray-900, #1a1a1a)',
  '--ink-sub': 'var(--gray-700, #4d4d4d)',
  '--ink-muted': 'var(--gray-600, #666666)',
  '--paper': 'var(--figure-bg, #ffffff)',
};

const { input, alt, lang, spec, fail } = cli('graph.mjs');
if (!GRAPHS.includes(spec.type)) fail(`type は ${GRAPHS.join('・')} のどれか（"${spec.type}" だった）`);
if (spec.font !== undefined) fail('font は書かない（図の文字は 14px にそろえる）');

// 名前を、出す言語の文字にする。{"ja": …, "en": …} の形で書いた所は、どの深さでも lang の方を使う
const isNames = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0
  && Object.keys(v).every(k => k === 'ja' || k === 'en') && Object.values(v).every(x => typeof x === 'string');
const localize = (v, path) => {
  if (Array.isArray(v)) return v.map((x, i) => localize(x, `${path}[${i}]`));
  if (isNames(v)) {
    if (typeof v[lang] !== 'string') fail(`${path} に「${lang}」の文字がない: ${JSON.stringify(v)}`);
    return v[lang];
  }
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, localize(x, path ? `${path}.${k}` : k)]));
  return v;
};
const data = localize(spec, '');
if (lang === 'en') {
  data.negative ??= '-';
  if (data.target && data.target.label === undefined) data.target = { ...data.target, label: 'Target' };
}

const W = Math.round(spec.width ?? FIGURE_INNER_WIDTH), H = Math.round(spec.height ?? 300);
let drawn;
try {
  drawn = renderChart({ ...data, alt, width: W * K, height: H * K });
} catch (e) {
  fail(e.message);
}
const body = drawn.svg.replace(/var\((--[a-z-]+)\)/g, (m, name) => TOKENS[name] ?? m);
// chart.mjs が新しい変数を使い始めたら、トークンの対応を足すまで止める（決まった値の色や、効かない変数を残さないため）
const left = [...new Set([...body.matchAll(/var\((--(?:primary|on-primary|ink|rule|paper)[a-z-]*)\)/g)].map(m => m[1]))];
if (left.length) fail(`chart.mjs の色の変数のうち、トークンに置き換えていないものがある: ${left.join('・')}。graph.mjs の TOKENS に足す`);

const svgId = svgIdOf('graph', input, lang);
output({
  svg: `<svg id="${svgId}" class="graph" width="${W}" height="${H}" viewBox="0 0 ${drawn.W} ${drawn.H}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`,
  width: W, alt, lang, warnings: [],
  hint: 'width を狭めて収まらないかを先に試すこと。',
});
