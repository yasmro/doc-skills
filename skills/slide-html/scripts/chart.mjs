#!/usr/bin/env node
// このファイルは shared/scripts/chart.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// スライドの中のグラフのデータ（JSON）から、テーマの色の <svg> を作って入れる。
// slide-html と report-html に写す。report-html では、graph.mjs がこのファイルの renderChart を呼んでグラフを描く
// （色の変数を report-html のトークンに置き換える）。グラフの描き方を変えると、両方のスキルの図が変わる。
//
// 使い方（スキルのフォルダで）:
//   node scripts/chart.mjs <HTML>          … グラフを描いて入れる。データを直したら、もう一度実行する（前の図は消して描き直す）
//   node scripts/chart.mjs <HTML> --check  … 書き換えずに、描き直しが要るかだけを調べる（要れば終了コード 1）
//
// HTML の中の書き方:
//   <figure class="figure chart">
//     <script type="application/json">{ "type": "col", "alt": "…", "width": 1080, "height": 560, … }</script>
//   </figure>
//   - <figure class="… chart …"> の中の、最初の <script type="application/json"> をデータとして読む（引用符は ' でも " でもよい。ほかの属性があってもよい）
//   - script のすぐ後ろに <svg class="chart" data-chart="<データの要約>"> が入る。手で書き換えない
//   - データのない figure.chart は、描かずに知らせる（--check と check-slides.mjs も問題として出す）
//   - width と height は、置く場所の大きさ（スライドの px）。縮めて置くと文字が 28px より小さくなり、check-slides.mjs が問題として出す
//   - 書けるグラフ（type）と項目は、numbers.md の「chart.mjs の書き方」（col・hbar・line・stacked・waterfall・scatter）と、
//     diagrams.md（hub・cycle・venn・rings・swimlane・gantt・bizmodel）
//   - <table class="data heatmap"> の数のセルには、値の大きさで濃さ（data-heat）を付ける（diagrams.md の「ヒートマップ」）
//
// グラフの作法（numbers.md）のうち、次のことはこのスクリプトが守る:
//   - 強調する項目（emph）だけをキーカラーにし、ほかは灰色にする。凡例は使わず、名前と値を直接書く
//   - 棒は 0 から伸ばす。目盛り線は横だけ（折れ線だけに引く。棒は値を書くので引かない）
//   - 横棒は、大きい順に並べる（"sort": false で元の順）
//   - 減った値は「△8」のように書く（"negative": "-" で「-8」）
//   - 値の小数の桁は、利用者が書いた値の桁にそろえる（足し合わせた合計の誤差の桁は出さない）。折れ線の目盛りは、目盛りの間隔の桁も入れる
// 色はテーマの CSS 変数（--primary・--rule-strong など）を style に書く。テーマを替えると、グラフの色も付いてくる。
// 文字の書体は、スライドの書体を受け継ぐ。HTML にスクリプトは足さない（描くのはここ、Node.js）
// hub・cycle・bizmodel のノードには、"icon" に Material Symbols の名前を書くと、名前の左にアイコン（48px）を置く（icons.mjs）。
// アイコンを置いたら、ライセンスの全文を HTML にコメントで 1 回だけ入れる
import { createHash } from 'crypto';
import { readFileSync, realpathSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { iconInSvg, isIcon, withIconLicense } from './icons.mjs';

// ---------- 色（テーマの変数） ----------
const C = {
  key: 'var(--primary)',
  keyText: 'var(--primary-text)',
  onKey: 'var(--on-primary)',
  bar: 'var(--rule-strong)',      // 強調しない棒・線（白の上で 3:1）
  total: 'var(--ink-sub)',        // ウォーターフォールの始まりと終わり
  grid: 'var(--rule)',
  axis: 'var(--ink)',
  ink: 'var(--ink)',
  sub: 'var(--ink-sub)',
  muted: 'var(--ink-muted)',
  paper: 'var(--paper)',
};
// 積み上げの、強調しない段の灰色（薄い順）。段の中の値の文字が 4.5:1 を保てる濃さだけを使う。
// 黒（#333333）と白の背景のテーマでは、24%・40% は黒の文字で 5.6:1 以上、70%・84% は白の文字で 4.9:1 以上になる。
// 56% のような中ほどの灰色は、黒でも白でも 4.5:1 に届かない（黒 3.8:1・白 3.3:1）ので使わない
const GRAYS = [24, 40, 70, 84].map(p => `color-mix(in srgb, var(--ink) ${p}%, var(--paper))`);
const DARK_GRAY = new Set([2, 3]);

// ---------- 文字の幅の見積もり（書体を読まずに並べるため、少し広めに見る） ----------
function textWidth(s, size) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (c >= 0x2e80) w += 1.0;                 // 日本語
    else if (/[0-9]/.test(ch)) w += 0.6;
    else if (/[,.:;'|]/.test(ch)) w += 0.32;
    else if (ch === ' ') w += 0.3;
    else if (/[A-Z%△+\-−()]/.test(ch)) w += 0.68;
    else w += 0.56;
  }
  return w * size;
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = n => Math.round(n * 10) / 10;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

// 書いた値の小数の桁。浮動小数点の誤差（0.30000000000000004 など）を拾わないよう、12 桁で丸めてから数える
function decimalsOf(values) {
  return Math.max(0, ...values.filter(isNum).map(v => (String(Number(v.toPrecision(12))).split('.')[1] ?? '').length));
}
// 値を文字にする。桁は spec.decimals、なければ values（利用者が書いた値）の桁
function formatter(spec, values) {
  const d = spec.decimals ?? decimalsOf(values);
  const suffix = spec.suffix ?? '';
  const neg = spec.negative ?? '△';
  const num = v => Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return {
    value: v => `${v < 0 ? neg : ''}${num(v)}${suffix}`,
    delta: v => `${v < 0 ? neg : '+'}${num(v)}${suffix}`,
  };
}

// 目盛りのきりのよい間隔。幅が 0 のときは、値の大きさから決める
function niceStep(range, count) {
  if (!(range > 0)) return 1;
  const raw = range / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return Number(((f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag).toPrecision(12));
}

// 強調する項目の番号を決める。数（負なら後ろから）・名前・その配列を受け付ける
function emphIndex(emph, names, fallback) {
  if (emph === undefined) return fallback;
  if (emph === null || emph === false) return [];
  const list = Array.isArray(emph) ? emph : [emph];
  return list.map(e => (typeof e === 'number' ? (e < 0 ? names.length + e : e) : names.indexOf(e))).filter(i => i >= 0 && i < names.length);
}

// 縦に並べたラベルが重ならないよう、間を空ける。y はラベルの中心。lh（1 行の高さ）を渡すと、2 行以上のラベル（lines）は
// 1 行目と最後の行の中心で、隣のラベルとの間と、上下の限りを比べる。上の限りを越えたら、越えたラベルと、それに重なるラベルだけを下げる
function spread(items, gap, top, bottom, lh = 0) {
  const half = s => (((s.lines ?? 1) - 1) * lh) / 2;
  const need = (a, b) => gap + half(a) + half(b);
  const sorted = [...items].sort((a, b) => a.y - b.y);
  const pushDown = () => { for (let i = 1; i < sorted.length; i++) if (sorted[i].y - sorted[i - 1].y < need(sorted[i - 1], sorted[i])) sorted[i].y = sorted[i - 1].y + need(sorted[i - 1], sorted[i]); };
  pushDown();
  const last = sorted.at(-1);
  const over = last ? last.y + half(last) - bottom : 0;
  if (over > 0) {
    last.y -= over;
    for (let i = sorted.length - 2; i >= 0; i--) if (sorted[i + 1].y - sorted[i].y < need(sorted[i], sorted[i + 1])) sorted[i].y = sorted[i + 1].y - need(sorted[i], sorted[i + 1]);
  }
  if (sorted.length && sorted[0].y - half(sorted[0]) < top) {
    sorted[0].y = top + half(sorted[0]);
    pushDown();
  }
  return items;
}

// ---------- SVG を組み立てる関数 ----------
function textEl(x, y, s, { size, anchor = 'start', fill = C.ink, weight = 400, baseline = 'alphabetic' }) {
  const lines = String(s).split('\n');
  const attrs = `x="${r1(x)}" text-anchor="${anchor}" style="fill: ${fill}; font-size: ${size}px; font-weight: ${weight}"`;
  if (lines.length === 1) return `<text ${attrs} y="${r1(y)}"${baseline === 'middle' ? ' dominant-baseline="middle"' : ''}>${esc(s)}</text>`;
  const lh = size * 1.25;
  const y0 = baseline === 'middle' ? y - ((lines.length - 1) * lh) / 2 : y;
  return `<text ${attrs} y="${r1(y0)}"${baseline === 'middle' ? ' dominant-baseline="middle"' : ''}>${lines.map((l, i) => `<tspan x="${r1(x)}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('')}</text>`;
}
const rect = (x, y, w, h, fill) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(0, w))}" height="${r1(Math.max(0, h))}" style="fill: ${fill}"/>`;
const line = (x1, y1, x2, y2, stroke, width = 2, dash) => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" style="stroke: ${stroke}; stroke-width: ${width}px${dash ? `; stroke-dasharray: ${dash}` : ''}"/>`;
const linesOf = s => String(s).split('\n').length;
const widestLine = (s, size) => Math.max(...String(s).split('\n').map(l => textWidth(l, size)));

// 区分と値の組を確かめる（col・hbar）
function needPairs(kind, cats, vals) {
  need(Array.isArray(cats) && cats.length > 0 && Array.isArray(vals) && cats.length === vals.length, `${kind} には categories と、同じ数の values が要る（1つ以上）`);
  need(vals.every(isNum), `${kind} の values は、どれも数にする`);
}
// 区分と系列を確かめる（line・stacked）
function needSeries(kind, cats, series) {
  need(Array.isArray(cats) && cats.length > 0 && Array.isArray(series) && series.length > 0 && series.every(s => Array.isArray(s?.values) && s.values.length === cats.length),
    `${kind} には categories と、同じ数の values を持つ series が要る（1つ以上）`);
}

// ---------- グラフの種類 ----------

// 縦棒。時系列や順序のある区分の大きさ。値は棒の上に書く。target で目標の線
function col(spec, W, H, F) {
  const cats = spec.categories, vals = spec.values;
  needPairs('col', cats, vals);
  if (spec.target !== undefined) need(isNum(spec.target?.value), 'target には value（数）が要る（{"value": 1300, "label": "中計目標"}）');
  const fmt = formatter(spec, vals);
  const key = new Set(emphIndex(spec.emph, cats, [cats.length - 1]));
  const catLines = Math.max(...cats.map(linesOf));
  const top = F * 1.8, bottom = F * 1.25 * catLines + F * 0.8;
  // 目標の名前と値は、棒の右の外に2行で書く。棒の上の値と重ならないようにするため。値の桁は、目標の値の桁にする
  const target = spec.target ? `${spec.target.label ?? '目標'}\n${formatter(spec, [spec.target.value]).value(spec.target.value)}` : null;
  const left = 8, right = target ? widestLine(target, F) + F * 0.8 : 8;
  const plotW = W - left - right, plotH = H - top - bottom;
  need(plotW > 0, 'グラフの幅が足りない（width を広げる）');
  let max = Math.max(0, ...vals, spec.target?.value ?? 0);
  const min = Math.min(0, ...vals);
  if (max === min) max = min + 1;
  const y = v => top + plotH * (1 - (v - min) / (max - min));
  const slot = plotW / cats.length;
  const bw = Math.min(slot * 0.62, 180);
  const out = [];
  cats.forEach((c, i) => {
    const cx = left + slot * (i + 0.5);
    const v = vals[i];
    const k = key.has(i);
    out.push(rect(cx - bw / 2, Math.min(y(v), y(0)), bw, Math.abs(y(v) - y(0)), k ? C.key : C.bar));
    out.push(textEl(cx, (v >= 0 ? y(v) : y(0)) - F * 0.4, fmt.value(v), { size: F, anchor: 'middle', fill: k ? C.keyText : C.ink, weight: k ? 700 : 400 }));
    out.push(textEl(cx, H - bottom + F * 1.3, c, { size: F, anchor: 'middle', fill: C.sub }));
  });
  out.push(line(left, y(0), left + plotW, y(0), C.axis, 3));
  if (target) {
    const ty = y(spec.target.value);
    out.push(line(left, ty, left + plotW, ty, C.ink, 3, '12 8'));
    out.push(textEl(left + plotW + F * 0.4, ty, target, { size: F, fill: C.ink, weight: 700, baseline: 'middle' }));
  }
  return out;
}

// 横棒。順位と大きさ。大きい順に並べ、名前は左、値は右に書く。
// emph を省いたときは、並べ方に関わらず、値がいちばん大きい行を強調する
function hbar(spec, W, H, F) {
  needPairs('hbar', spec.categories, spec.values);
  const rows = spec.categories.map((c, i) => ({ c, v: spec.values[i], i }));
  const keyOrig = new Set(emphIndex(spec.emph, spec.categories, [spec.values.indexOf(Math.max(...spec.values))]));
  if (spec.sort !== false) rows.sort((a, b) => b.v - a.v);
  const fmt = formatter(spec, spec.values);
  const labelW = Math.max(...rows.map(r => textWidth(r.c, F))) + F * 0.7;
  const valueW = Math.max(...rows.map(r => textWidth(fmt.value(r.v), F))) + F * 0.6;
  const plotW = W - labelW - valueW;
  need(plotW > 0, 'グラフの幅が足りない（width を広げるか、名前を短くする）');
  const rowH = H / rows.length;
  const bh = Math.min(rowH * 0.62, 64);
  const max = Math.max(...rows.map(r => r.v)) || 1;
  const out = [];
  rows.forEach((r, j) => {
    const cy = rowH * (j + 0.5);
    const k = keyOrig.has(r.i);
    const w = max > 0 ? plotW * Math.max(0, r.v) / max : 0;
    out.push(textEl(labelW - F * 0.5, cy, r.c, { size: F, anchor: 'end', fill: k ? C.keyText : C.ink, weight: k ? 700 : 400, baseline: 'middle' }));
    out.push(rect(labelW, cy - bh / 2, w, bh, k ? C.key : C.bar));
    out.push(textEl(labelW + w + F * 0.35, cy, fmt.value(r.v), { size: F, fill: k ? C.keyText : C.ink, weight: k ? 700 : 400, baseline: 'middle' }));
  });
  out.push(line(labelW, 0, labelW, H, C.axis, 3));
  return out;
}

// 折れ線。時系列。強調する1本だけをキーカラーにし、名前と最後の値を線の右端に書く
function lineChart(spec, W, H, F) {
  const cats = spec.categories, series = spec.series;
  needSeries('line', cats, series);
  need(series.every(s => s.values.every(v => v == null || isNum(v))), 'line の values は、数か null にする');
  const empty = series.find(s => !s.values.some(isNum));
  need(!empty, `値が1つもない系列がある（${empty?.name ?? '名前なし'}）`);
  const all = series.flatMap(s => s.values).filter(isNum);
  const fmt = formatter(spec, all);
  const lastOf = s => s.values.findLast(isNum);
  const key = new Set(emphIndex(spec.emph, series.map(s => s.name), [0]));
  const lo = spec.min ?? Math.min(0, ...all);
  const hi = spec.max ?? Math.max(...all);
  const step = niceStep(hi - lo || Math.abs(hi), 4);
  const min = Math.floor(lo / step) * step;
  let max = spec.max ?? Math.ceil(hi / step) * step;
  if (!(max > min)) max = min + step * 4;
  const ticks = [];
  for (let v = min; v <= max + step / 1000; v += step) ticks.push(Number(v.toPrecision(12)));
  // 目盛りの数字は、目盛りの間隔の桁も入れる（2.5 刻みを 0 桁で書くと、数字と線の位置が合わなくなる）
  const fmtTick = formatter({ ...spec, decimals: Math.max(spec.decimals ?? 0, decimalsOf([step])) }, []);
  const tickW = Math.max(...ticks.map(t => textWidth(fmtTick.value(t), F)));
  const nameW = Math.max(...series.map((s, i) => textWidth(key.has(i) ? `${s.name} ${fmt.value(lastOf(s))}` : s.name, F)));
  // 横軸の最初と最後の名前は、区分の位置に中央そろえで置くので、名前の半分の幅も余白に取る
  const left = Math.max(tickW + F * 0.6, textWidth(cats[0], F) / 2 + 4);
  const right = Math.max(nameW + F * 0.9, textWidth(cats.at(-1), F) / 2 + 4);
  const top = F * 1.0, bottom = F * 2.2;
  const plotW = W - left - right, plotH = H - top - bottom;
  need(plotW > 0, 'グラフの幅が足りない（width を広げる）');
  const x = i => left + (cats.length === 1 ? plotW / 2 : (plotW * i) / (cats.length - 1));
  const y = v => top + plotH * (1 - (v - min) / (max - min));
  const out = [];
  for (const t of ticks) {
    out.push(line(left, y(t), left + plotW, y(t), t === min ? C.axis : C.grid, t === min ? 3 : 2));
    out.push(textEl(left - F * 0.4, y(t), fmtTick.value(t), { size: F, anchor: 'end', fill: C.muted, baseline: 'middle' }));
  }
  // 横軸の名前。入りきらないときは、間を空けて書く。最初と最後は必ず書く
  const last = cats.length - 1;
  const slot = last > 0 ? plotW / last : plotW;
  const widest = Math.max(...cats.map(c => textWidth(c, F))) + F * 0.6;
  const every = Math.max(1, Math.ceil(widest / slot));
  cats.forEach((c, i) => {
    const show = i === 0 || i === last || (i % every === 0 && last - i >= every);
    if (show) out.push(textEl(x(i), H - bottom + F * 1.4, c, { size: F, anchor: 'middle', fill: C.sub }));
  });
  const order = series.map((s, i) => i).sort((a, b) => key.has(a) - key.has(b));
  const labels = [];
  for (const i of order) {
    const s = series[i], k = key.has(i);
    const pts = s.values.map((v, j) => (isNum(v) ? [x(j), y(v)] : null));
    const d = pts.reduce((acc, p, j) => (p ? `${acc}${acc && pts[j - 1] ? 'L' : 'M'}${r1(p[0])},${r1(p[1])}` : acc), '');
    out.push(`<path d="${d}" style="fill: none; stroke: ${k ? C.key : C.bar}; stroke-width: ${k ? 6 : 4}px; stroke-linejoin: round; stroke-linecap: round"/>`);
    const end = pts.findLast(p => p);
    out.push(`<circle cx="${r1(end[0])}" cy="${r1(end[1])}" r="${k ? 9 : 6}" style="fill: ${k ? C.key : C.bar}"/>`);
    labels.push({ i, k, y: end[1], text: k ? `${s.name} ${fmt.value(lastOf(s))}` : s.name, lines: linesOf(s.name) });
  }
  spread(labels, F * 1.25, top + F * 0.5, top + plotH, F * 1.25);
  for (const l of labels) out.push(textEl(left + plotW + F * 0.5, l.y, l.text, { size: F, fill: l.k ? C.keyText : C.sub, weight: l.k ? 700 : 400, baseline: 'middle' }));
  return out;
}

// 積み上げ縦棒。構成の変化。強調する段だけをキーカラーにし、段の名前は右端の棒の横に書く。"percent": true で 100% にそろえる
function stacked(spec, W, H, F) {
  const cats = spec.categories, series = spec.series;
  needSeries('stacked', cats, series);
  need(series.every(s => s.values.every(v => isNum(v) && v >= 0)), 'stacked の values は、どれも 0 以上の数にする');
  const pct = !!spec.percent;
  const inputs = series.flatMap(s => s.values);
  const totals = cats.map((_, j) => series.reduce((a, s) => a + s.values[j], 0));
  // 合計が 0 の区分は、100% にそろえるときも 0 のままにする
  const shown = series.map(s => s.values.map((v, j) => (pct ? (totals[j] ? (v / totals[j]) * 100 : 0) : v)));
  const fmt = pct ? formatter({ ...spec, suffix: spec.suffix ?? '%', decimals: spec.decimals ?? 0 }, []) : formatter(spec, inputs);
  // 合計の桁は、書いた値の桁にする（足し合わせた合計の誤差の桁は出さない）
  const fmtTotal = formatter(spec, inputs);
  const key = new Set(emphIndex(spec.emph, series.map(s => s.name), [series.length - 1]));
  const nameW = Math.max(...series.map(s => textWidth(s.name, F)));
  const catLines = Math.max(...cats.map(linesOf));
  const top = pct ? F * 0.5 : F * 1.8, bottom = F * 1.25 * catLines + F * 0.8;
  const left = 8, right = nameW + F * 1.0;
  const plotW = W - left - right, plotH = H - top - bottom;
  need(plotW > 0, 'グラフの幅が足りない（width を広げるか、系列の名前を短くする）');
  const max = pct ? 100 : Math.max(...totals) || 1;
  const slot = plotW / cats.length;
  const bw = Math.min(slot * 0.62, 180);
  const out = [];
  let grayN = 0;
  const fills = series.map((_, i) => (key.has(i) ? { fill: C.key, text: C.onKey } : (() => { const g = Math.min(grayN++, GRAYS.length - 1); return { fill: GRAYS[g], text: DARK_GRAY.has(g) ? C.paper : C.ink }; })()));
  const lastMid = [];
  cats.forEach((c, j) => {
    const cx = left + slot * (j + 0.5);
    let acc = 0;
    series.forEach((s, i) => {
      const v = shown[i][j];
      const y0 = top + plotH * (1 - acc / max), y1 = top + plotH * (1 - (acc + v) / max);
      out.push(`<rect x="${r1(cx - bw / 2)}" y="${r1(y1)}" width="${r1(bw)}" height="${r1(y0 - y1)}" style="fill: ${fills[i].fill}; stroke: ${C.paper}; stroke-width: 2px"/>`);
      const label = fmt.value(v);
      if (y0 - y1 >= F * 1.3 && textWidth(label, F) <= bw - 12) out.push(textEl(cx, (y0 + y1) / 2, label, { size: F, anchor: 'middle', fill: fills[i].text, weight: key.has(i) ? 700 : 400, baseline: 'middle' }));
      if (j === cats.length - 1) lastMid.push({ i, y: (y0 + y1) / 2, lines: linesOf(s.name) });
      acc += v;
    });
    if (!pct) out.push(textEl(cx, top + plotH * (1 - acc / max) - F * 0.4, fmtTotal.value(totals[j]), { size: F, anchor: 'middle', fill: C.ink, weight: 700 }));
    out.push(textEl(cx, H - bottom + F * 1.3, c, { size: F, anchor: 'middle', fill: C.sub }));
  });
  // 100% のときは上の余白が狭いので、名前の 1 行目の中心を、図の上の端から F * 0.8 より下に置く（字の上の端が図に入る）。
  // 横軸の線は名前の下まで伸びるので、最後の行の中心は軸より F * 0.6 上に置く（字の下の端が軸の線に重ならない）
  spread(lastMid, F * 1.2, Math.max(top, F * 0.8), top + plotH - F * 0.6, F * 1.25);
  for (const l of lastMid) out.push(textEl(left + plotW - slot / 2 + bw / 2 + F * 0.5, l.y, series[l.i].name, { size: F, fill: key.has(l.i) ? C.keyText : C.sub, weight: key.has(l.i) ? 700 : 400, baseline: 'middle' }));
  out.push(line(left, top + plotH, left + plotW, top + plotH, C.axis, 3));
  return out;
}

// ウォーターフォール。始まりから終わりまでの増減の内訳。"total": true の段は 0 から立てる（value を省くと、そこまでの合計）
function waterfall(spec, W, H, F) {
  const steps = spec.steps;
  need(Array.isArray(steps) && steps.length >= 2 && steps.every(s => s && s.name != null && (s.total ? s.value == null || isNum(s.value) : isNum(s.value))),
    'waterfall には、name と value（数。total の段は省いてよい）を持つ steps が2つ以上要る');
  let run = 0;
  const bars = steps.map(s => {
    if (s.total) { const v = s.value ?? run; run = v; return { ...s, from: 0, to: v, v }; }
    const from = run; run += s.value; return { ...s, from, to: run, v: s.value };
  });
  // 桁は、書いた value の桁にする（自動の合計の誤差の桁は出さない）
  const fmt = formatter(spec, steps.map(s => s.value));
  const key = new Set(emphIndex(spec.emph, steps.map(s => s.name), []));
  const catLines = Math.max(...steps.map(s => linesOf(s.name)));
  const top = F * 1.8, bottom = F * 1.25 * catLines + F * 0.8;
  const left = 8, right = 8;
  const plotW = W - left - right, plotH = H - top - bottom;
  let max = Math.max(0, ...bars.map(b => Math.max(b.from, b.to)));
  const min = Math.min(0, ...bars.map(b => Math.min(b.from, b.to)));
  if (max === min) max = min + 1;
  const y = v => top + plotH * (1 - (v - min) / (max - min));
  const slot = plotW / bars.length;
  const bw = Math.min(slot * 0.62, 160);
  const out = [];
  bars.forEach((b, i) => {
    const cx = left + slot * (i + 0.5);
    const k = key.has(i);
    const fill = k ? C.key : b.total ? C.total : C.bar;
    const yt = y(Math.max(b.from, b.to)), yb = y(Math.min(b.from, b.to));
    out.push(rect(cx - bw / 2, yt, bw, Math.max(2, yb - yt), fill));
    out.push(textEl(cx, yt - F * 0.4, b.total ? fmt.value(b.v) : fmt.delta(b.v), { size: F, anchor: 'middle', fill: k ? C.keyText : C.ink, weight: k || b.total ? 700 : 400 }));
    out.push(textEl(cx, H - bottom + F * 1.3, b.name, { size: F, anchor: 'middle', fill: C.sub }));
    if (i < bars.length - 1) out.push(line(cx + bw / 2, y(b.to), cx + slot - bw / 2, y(b.to), C.muted, 2, '6 6'));
  });
  out.push(line(left, y(0), left + plotW, y(0), C.axis, 3));
  return out;
}

// ---------- 図を組み立てる関数（散布図のほかは、数ではなく関係と流れを見せる図） ----------

// 箱。plain: 白い背景と灰色の枠 / key: 薄いキーカラーとキーカラーの太い枠 / fill: キーカラーの塗り / pane: 自社の枠（薄いキーカラーの背景）
function boxEl(x, y, w, h, kind = 'plain', dashed = false) {
  const st = {
    plain: `fill: ${C.paper}; stroke: ${C.bar}; stroke-width: 2px`,
    key: `fill: var(--primary-light); stroke: ${C.key}; stroke-width: 4px`,
    fill: `fill: ${C.key}; stroke: ${C.key}; stroke-width: 2px`,
    pane: `fill: var(--primary-light); stroke: ${C.key}; stroke-width: 2px`,
  }[kind];
  return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="8" style="${st}${dashed ? '; stroke-dasharray: 10 8' : ''}"/>`;
}
const LH = 1.3;   // 図の中の行の高さ（文字の大きさの倍）
const ICON = 48, ICON_GAP = 16;   // ノードのアイコンの一辺と、アイコンと名前の間
// 名前（太字）と説明の行数と、いちばん長い行の幅
function measure(name, desc, F) {
  const lines = [...String(name).split('\n'), ...(desc ? String(desc).split('\n') : [])];
  return { w: Math.max(...lines.map(l => textWidth(l, F))), n: lines.length };
}
// 箱の大きさ（中の余白を含む）。icon があれば、名前の左にアイコンの幅を足す
function nodeSize(name, desc, F, padX = 24, padY = 14, icon) {
  const m = measure(name, desc, F);
  return { w: m.w + (icon ? ICON + ICON_GAP : 0) + padX * 2, h: Math.max(m.n * F * LH, icon ? ICON : 0) + padY * 2 };
}
// 名前と説明を、(cx, cy) を中心に縦に並べて書く。icon があれば、名前と説明の左にアイコンを置き、全体を (cx, cy) の中心にそろえる。
// アイコンの色は名前の色と同じにする
function nodeText(cx, cy, name, desc, F, { fill = C.ink, sub = C.sub, weight = 700, icon } = {}) {
  const names = String(name).split('\n'), descs = desc ? String(desc).split('\n') : [];
  const n = names.length + descs.length, lh = F * LH;
  const out = [];
  if (icon) {
    const tw = measure(name, desc, F).w, left = cx - (ICON + ICON_GAP + tw) / 2;
    out.push(iconInSvg(icon, left, cy - ICON / 2, ICON, fill));
    cx = left + ICON + ICON_GAP + tw / 2;
  }
  let y = cy - ((n - 1) * lh) / 2;
  for (const l of names) { out.push(textEl(cx, y, l, { size: F, anchor: 'middle', fill, weight, baseline: 'middle' })); y += lh; }
  for (const l of descs) { out.push(textEl(cx, y, l, { size: F, anchor: 'middle', fill: sub, baseline: 'middle' })); y += lh; }
  return out.join('');
}
// 点の icon が一覧にある名前かを確かめる
const needIcons = list => list.forEach(p => need(p.icon == null || isIcon(p.icon), `「${p.name}」の icon「${p.icon}」は、アイコンの一覧にない（node scripts/icons.mjs --list で名前を見る）`));
// 矢印（線と、先の三角）。points は折れ線の点。最後の点に矢じりを付ける
function arrowPath(points, color, width = 3, dash) {
  const [x2, y2] = points.at(-1), [x1, y1] = points.at(-2);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const hl = Math.max(16, width * 4), hw = hl * 0.6, bx = x2 - ux * hl, by = y2 - uy * hl;
  const body = [...points.slice(0, -1), [bx, by]].map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
  return `<polyline points="${body}" style="fill: none; stroke: ${color}; stroke-width: ${width}px; stroke-linejoin: round${dash ? `; stroke-dasharray: ${dash}` : ''}"/>`
    + `<polygon points="${r1(x2)},${r1(y2)} ${r1(bx - uy * hw)},${r1(by + ux * hw)} ${r1(bx + uy * hw)},${r1(by - ux * hw)}" style="fill: ${color}"/>`;
}
// 箱の中心から向き (ux, uy) に進んで、箱の縁に着くまでの長さ
const toEdge = (w, h, ux, uy) => Math.min(Math.abs(ux) > 1e-9 ? w / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-9 ? h / 2 / Math.abs(uy) : Infinity);
const fits = (what, need_, have) => need(need_ <= have + 0.5, `${what}が入りきらない（短くするか、\\n で折るか、width・height を広げる）`);

// 目盛り（散布図）。範囲の端は、指定がなければきりのよい値にする
function niceAxis(lo, hi, fixLo, fixHi, count = 4) {
  const a = fixLo ?? lo, b = fixHi ?? hi;
  const step = niceStep(b - a || Math.abs(b), count);
  const min = fixLo ?? Math.floor(a / step) * step;
  let max = fixHi ?? Math.ceil(b / step) * step;
  if (!(max > min)) max = min + step * count;
  const ticks = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step / 1000; v += step) ticks.push(Number(v.toPrecision(12)));
  return { min, max, step, ticks };
}

// 散布図。2つの値の関係。強調する点だけをキーカラーにし、名前は点の横に直接書く。split で区切りの点線（平均など）
function scatter(spec, W, H, F) {
  const pts = spec.points;
  need(Array.isArray(pts) && pts.length > 0 && pts.every(p => p && p.name != null && isNum(p.x) && isNum(p.y)), 'scatter には、name と x・y（数）を持つ points が要る（1つ以上）');
  need(!spec.split || ((spec.split.x == null || isNum(spec.split.x)) && (spec.split.y == null || isNum(spec.split.y))), 'split の x・y は数にする');
  const key = new Set(emphIndex(spec.emph, pts.map(p => p.name), []));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const ax = niceAxis(Math.min(...xs), Math.max(...xs), spec.xMin, spec.xMax);
  const ay = niceAxis(Math.min(...ys), Math.max(...ys), spec.yMin, spec.yMax);
  // 目盛りの数字は目盛りの間隔の桁、区切りの値（split）は書いた値の桁で書く
  const fx = formatter({ ...spec, decimals: Math.max(spec.decimals ?? 0, decimalsOf([ax.step])) }, []);
  const fy = formatter({ ...spec, decimals: Math.max(spec.decimals ?? 0, decimalsOf([ay.step])) }, []);
  const sx = formatter(spec, [spec.split?.x]), sy = formatter(spec, [spec.split?.y]);
  const tickW = Math.max(...ay.ticks.map(t => textWidth(fy.value(t), F)));
  // 横軸の最後の目盛りの数字は中央そろえなので、その半分の幅を右の余白に取る
  const left = tickW + F * 0.6, right = Math.max(16, textWidth(fx.value(ax.ticks.at(-1)), F) / 2 + 4), top = spec.yTitle ? F * 1.8 : F * 0.8;
  const bottom = F * 1.6 + (spec.xTitle ? F * 1.4 : 0);
  const plotW = W - left - right, plotH = H - top - bottom;
  need(plotW > 0 && plotH > 0, 'グラフの幅か高さが足りない');
  const x = v => left + plotW * (v - ax.min) / (ax.max - ax.min);
  const y = v => top + plotH * (1 - (v - ay.min) / (ay.max - ay.min));
  const out = [];
  // 目盛り線は横だけ。太い軸の線は、目盛りの値に関わらず、描く範囲の下端（yMin の高さ）に引く
  for (const t of ay.ticks) {
    if (t !== ay.min) out.push(line(left, y(t), left + plotW, y(t), C.grid, 2));
    out.push(textEl(left - F * 0.4, y(t), fy.value(t), { size: F, anchor: 'end', fill: C.muted, baseline: 'middle' }));
  }
  out.push(line(left, top + plotH, left + plotW, top + plotH, C.axis, 3));
  for (const t of ax.ticks) out.push(textEl(x(t), top + plotH + F * 1.2, fx.value(t), { size: F, anchor: 'middle', fill: C.muted }));
  if (spec.yTitle) out.push(textEl(left, F * 1.0, spec.yTitle, { size: F, fill: C.sub, weight: 700 }));
  if (spec.xTitle) out.push(textEl(left + plotW, H - F * 0.3, spec.xTitle, { size: F, anchor: 'end', fill: C.sub, weight: 700 }));
  const sl = spec.split?.label;
  if (isNum(spec.split?.x)) {
    out.push(line(x(spec.split.x), top, x(spec.split.x), top + plotH, C.muted, 2, '8 8'));
    if (sl) out.push(textEl(x(spec.split.x) + 10, top + F * 0.9, `${sl} ${sx.value(spec.split.x)}`, { size: F, fill: C.muted }));
  }
  if (isNum(spec.split?.y)) {
    out.push(line(left, y(spec.split.y), left + plotW, y(spec.split.y), C.muted, 2, '8 8'));
    if (sl) out.push(textEl(left + plotW, y(spec.split.y) - 10, `${sl} ${sy.value(spec.split.y)}`, { size: F, anchor: 'end', fill: C.muted }));
  }
  // 点。強調しない点を先に描き、強調する点を上に重ねる
  const order = pts.map((p, i) => i).sort((a, b) => key.has(a) - key.has(b));
  for (const i of order) out.push(`<circle cx="${r1(x(pts[i].x))}" cy="${r1(y(pts[i].y))}" r="${key.has(i) ? 12 : 9}" style="fill: ${key.has(i) ? C.key : C.bar}"/>`);
  // 名前。強調する点は必ず書き、ほかは点が 8 つまでか "labels": "all" のときだけ書く（"labels": "emph" で強調する点だけ）。
  // 置く所は、点の右・左・上・下、次に右と左を上下にずらした所の順に試す。強調しない点で置ける所がなければ、名前を書かない
  const showAll = spec.labels === 'all' || (spec.labels !== 'emph' && pts.length <= 8);
  const placed = pts.map(p => ({ x1: x(p.x) - 14, x2: x(p.x) + 14, y1: y(p.y) - 14, y2: y(p.y) + 14 }));
  const hit = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
  for (const i of [...order].reverse()) {
    if (!key.has(i) && !showAll) continue;
    const p = pts[i], tw = textWidth(p.name, F), px = x(p.x), py = y(p.y);
    const at = (dx, dy, anchor) => {
      const x1 = anchor === 'start' ? px + dx : anchor === 'end' ? px - dx - tw : px - tw / 2;
      return { x: anchor === 'end' ? px - dx : anchor === 'start' ? px + dx : px, y: py + dy, anchor, b: { x1, x2: x1 + tw, y1: py + dy - F * 0.6, y2: py + dy + F * 0.6 } };
    };
    const tries = [at(20, 0, 'start'), at(20, 0, 'end'), at(0, -F * 1.05, 'middle'), at(0, F * 1.05, 'middle'),
      at(20, -F * 1.1, 'start'), at(20, F * 1.1, 'start'), at(20, -F * 1.1, 'end'), at(20, F * 1.1, 'end')];
    const inside = t => t.b.x1 >= 0 && t.b.x2 <= W && t.b.y1 >= 0 && t.b.y2 <= top + plotH;
    let best = tries.find(t => inside(t) && !placed.some(q => hit(t.b, q)));
    if (!best && !key.has(i)) continue;
    best ??= tries.find(inside) ?? tries[0];
    placed.push(best.b);
    out.push(textEl(best.x, best.y, p.name, { size: F, anchor: best.anchor, fill: key.has(i) ? C.keyText : C.sub, weight: key.has(i) ? 700 : 400, baseline: 'middle' }));
  }
  return out;
}

// 関係図。中央の要素と、まわりの要素（2〜6）を線でつなぐ。まわりは左右に分けて並べる
function hub(spec, W, H, F) {
  const c = spec.center, nodes = spec.nodes;
  need(c?.name != null && Array.isArray(nodes) && nodes.length >= 2 && nodes.length <= 6 && nodes.every(n => n?.name != null), 'hub には、name を持つ center と、name を持つ nodes が2〜6つ要る');
  needIcons([c, ...nodes]);
  const key = new Set(emphIndex(spec.emph, nodes.map(n => n.name), []));
  const cm = nodeSize(c.name, c.desc, F, 32, 24, c.icon);
  const R = Math.min(Math.max(cm.w, cm.h) / 2 + 12, H / 2 - 4);
  fits('中央の名前', Math.hypot(cm.w, cm.h) / 2, R + 24);
  const gap = Math.max(96, F * 3);
  const colW = (W - 2 * R - 2 * gap) / 2;
  const sides = [nodes.slice(0, Math.ceil(nodes.length / 2)), nodes.slice(Math.ceil(nodes.length / 2))];
  const cx = W / 2, cy = H / 2;
  const out = [];
  const boxes = [];
  sides.forEach((list, s) => list.forEach((n, k) => {
    const m = nodeSize(n.name, n.desc, F, 24, 14, n.icon);
    fits(`「${n.name}」の箱`, m.w, colW);
    const ny = H * (k + 0.5) / list.length;
    fits('箱の高さ', m.h * list.length, H);
    const bx = s === 0 ? 0 : W - colW;
    boxes.push({ n, i: nodes.indexOf(n), x: bx, y: ny - m.h / 2, w: colW, h: m.h, cy: ny, edge: s === 0 ? colW : W - colW });
  }));
  for (const b of boxes) {
    const k = key.has(b.i);
    const ux = b.edge - cx, uy = b.cy - cy, len = Math.hypot(ux, uy);
    out.push(line(cx + (R * ux) / len, cy + (R * uy) / len, b.edge, b.cy, k ? C.key : C.muted, k ? 4 : 2));
  }
  out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(R)}" style="fill: ${C.key}"/>`);
  out.push(nodeText(cx, cy, c.name, c.desc, F, { fill: C.onKey, sub: C.onKey, icon: c.icon }));
  for (const b of boxes) {
    out.push(boxEl(b.x, b.y, b.w, b.h, key.has(b.i) ? 'key' : 'plain'));
    out.push(nodeText(b.x + b.w / 2, b.cy, b.n.name, b.n.desc, F, { fill: key.has(b.i) ? C.keyText : C.ink, icon: b.n.icon }));
  }
  return out;
}

// 循環・サイクル。手順（3〜6）を輪に並べ、時計回りの矢印でつなぐ。番号は箱の上の丸に書く
function cycle(spec, W, H, F) {
  const steps = spec.steps;
  need(Array.isArray(steps) && steps.length >= 3 && steps.length <= 6 && steps.every(s => s?.name != null), 'cycle には、name を持つ steps が3〜6つ要る');
  needIcons(steps);
  const key = new Set(emphIndex(spec.emph, steps.map(s => s.name), []));
  const nr = F * 0.75;
  // 番号の丸は箱の上の縁に置くので、丸が箱に入る分だけ箱を高くし、文を下げる
  const sizes = steps.map(s => { const m = nodeSize(s.name, s.desc, F, 24, 14, s.icon); return { w: m.w, h: m.h + nr }; });
  const bw = Math.max(...sizes.map(s => s.w));
  const cx = W / 2, cy = H / 2 + nr / 2;
  const rx = W / 2 - bw / 2 - 4, ry = H / 2 - Math.max(...sizes.map(s => s.h)) / 2 - nr - 4;
  need(rx > 0 && ry > 0, '箱が大きすぎて輪にならない（文を短くするか、width・height を広げる）');
  const pos = steps.map((s, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / steps.length;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), w: bw, h: sizes[i].h };
  });
  const out = [];
  pos.forEach((p, i) => {
    const q = pos[(i + 1) % pos.length];
    const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const s0 = toEdge(p.w, p.h, ux, uy) + 14, s1 = toEdge(q.w, q.h, ux, uy) + 14;
    need(len - s0 - s1 > 24, '箱どうしが近すぎて矢印を描けない（文を短くするか、width・height を広げる）');
    out.push(arrowPath([[p.x + ux * s0, p.y + uy * s0], [q.x - ux * s1, q.y - uy * s1]], C.muted, 3));
  });
  pos.forEach((p, i) => {
    const k = key.has(i);
    out.push(boxEl(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, k ? 'key' : 'plain'));
    out.push(nodeText(p.x, p.y + nr / 2, steps[i].name, steps[i].desc, F, { fill: k ? C.keyText : C.ink, icon: steps[i].icon }));
    out.push(`<circle cx="${r1(p.x)}" cy="${r1(p.y - p.h / 2)}" r="${r1(nr)}" style="fill: ${C.key}"/>`);
    out.push(textEl(p.x, p.y - p.h / 2, String(i + 1), { size: F, anchor: 'middle', fill: C.onKey, weight: 700, baseline: 'middle' }));
  });
  return out;
}

// ベン図。2つか3つの円の重なりで、共通の所と、それぞれだけの所を見せる。重なりの名前は overlap
function venn(spec, W, H, F) {
  const sets = spec.sets;
  need(Array.isArray(sets) && (sets.length === 2 || sets.length === 3) && sets.every(s => s?.name != null), 'venn には、name を持つ sets が2つか3つ要る');
  const ov = spec.overlap;
  const out = [];
  const circle = (x, y, r) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" style="fill: ${C.key}; fill-opacity: 0.1; stroke: ${C.key}; stroke-width: 3px"/>`;
  if (sets.length === 2) {
    const R = Math.min(H / 2 - 4, W / 3.3), d = R * 0.6, cy = H / 2;
    const c = [[W / 2 - d, cy], [W / 2 + d, cy]];
    c.forEach(([x, y]) => out.push(circle(x, y, R)));
    sets.forEach((s, i) => {
      const m = measure(s.name, s.desc, F);
      fits(`「${s.name}」`, m.w, R * 0.75);
      out.push(nodeText(c[i][0] + (i ? 1 : -1) * R * 0.5, cy, s.name, s.desc, F));
    });
    if (ov) { fits('重なりの名前', measure(ov.name, ov.desc, F).w, R * 0.75); out.push(nodeText(W / 2, cy, ov.name, ov.desc, F, { fill: C.keyText, sub: C.keyText })); }
  } else {
    // 3つの円の外形は、中心から上に R＋s/√3、下に R＋s/(2√3) 広がる。外形の中央を図の中央に置くよう、中心を s/(4√3) 下げる
    // 外形の高さは 2R＋s·√3/2（s＝1.1R）。上下に 4px ずつの余白（線の太さの分）を取って収める
    const R = Math.min((H - 8) / (2 + (1.1 * Math.sqrt(3)) / 2), W / 3.4), s = R * 1.1, cx = W / 2, cy = H / 2 + s / (4 * Math.sqrt(3));
    const c = [[cx, cy - s / Math.sqrt(3)], [cx - s / 2, cy + s / (2 * Math.sqrt(3))], [cx + s / 2, cy + s / (2 * Math.sqrt(3))]];
    c.forEach(([x, y]) => out.push(circle(x, y, R)));
    const at = [[cx, c[0][1] - R * 0.5], [c[1][0] - R * 0.42, c[1][1] + R * 0.3], [c[2][0] + R * 0.42, c[2][1] + R * 0.3]];
    sets.forEach((st, i) => {
      fits(`「${st.name}」`, measure(st.name, st.desc, F).w, R * 0.95);
      out.push(nodeText(at[i][0], at[i][1], st.name, st.desc, F));
    });
    if (ov) { fits('重なりの名前', measure(ov.name, ov.desc, F).w, R * 0.6); out.push(nodeText(cx, cy, ov.name, ov.desc, F, { fill: C.keyText, sub: C.keyText })); }
  }
  return out;
}

// 同心円。内から外への包み方で、範囲と優先を見せる。rings は内側から書く。desc があれば、右に説明を並べて線でつなぐ
function rings(spec, W, H, F) {
  const rs = spec.rings;
  need(Array.isArray(rs) && rs.length >= 2 && rs.length <= 4 && rs.every(r => r?.name != null), 'rings には、name を持つ rings が2〜4つ要る（内側から）');
  const key = new Set(emphIndex(spec.emph, rs.map(r => r.name), [0]));
  const withDesc = rs.some(r => r.desc);
  const Rmax = Math.min(H / 2 - 4, withDesc ? W * 0.24 : W / 2 - 4);
  const cx = withDesc ? Rmax + 4 : W / 2, cy = H / 2;
  const radii = rs.map((_, k) => (Rmax * (k + 1)) / rs.length);
  const band = Rmax / rs.length;
  need(band >= F * LH + 8, '輪の幅が足りない（輪を減らすか、height を広げる）');
  const out = [];
  for (let k = rs.length - 1; k >= 0; k--) {
    const fill = k === 0 && key.has(0) ? C.key : key.has(k) ? 'var(--primary-light)' : C.paper;
    out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(radii[k])}" style="fill: ${fill}; stroke: ${key.has(k) ? C.key : C.bar}; stroke-width: ${key.has(k) ? 3 : 2}px"/>`);
  }
  rs.forEach((r, k) => {
    // 内側の円は中心に、外側の輪は上の帯の中ほどに名前を書く。帯の中ほどの高さでの、円の横の幅に収める
    const rm = k === 0 ? 0 : (radii[k - 1] + radii[k]) / 2;
    const ty = cy - rm;
    const room = k === 0 ? radii[0] * 1.7 : 2 * Math.sqrt(radii[k] ** 2 - rm ** 2) * 0.9;
    fits(`「${r.name}」`, textWidth(r.name, F), room);
    out.push(textEl(cx, ty, r.name, { size: F, anchor: 'middle', fill: k === 0 && key.has(0) ? C.onKey : key.has(k) ? C.keyText : C.ink, weight: 700, baseline: 'middle' }));
  });
  if (withDesc) {
    // 説明の行は、中心の高さから下へ順に並べる。各輪の帯の中から、行の高さで水平に線を引く（線どうしが交わらない）
    const x0 = cx + Rmax + 48, gap = F * LH * 1.4;
    rs.forEach((r, k) => {
      const ry = cy + gap * k;
      // 内側の円は、中心の名前と重ならないよう、円の縁から引く
      const rm = k === 0 ? radii[0] : (radii[k - 1] + radii[k]) / 2;
      need(Math.abs(ry - cy) < rm && ry + F <= H, '説明の行が輪の外に出る（輪を減らすか、height を広げる）');
      const px = cx + Math.sqrt(rm ** 2 - (ry - cy) ** 2);
      const text = r.desc ? `${r.name}　${r.desc}` : r.name;
      fits(`「${r.name}」の説明`, textWidth(text, F), W - x0);
      out.push(line(px, ry, x0 - 12, ry, C.muted, 2));
      out.push(`<circle cx="${r1(px)}" cy="${r1(ry)}" r="6" style="fill: ${C.muted}"/>`);
      out.push(textEl(x0, ry, r.name, { size: F, fill: key.has(k) ? C.keyText : C.ink, weight: 700, baseline: 'middle' }));
      if (r.desc) out.push(textEl(x0 + textWidth(r.name, F) + F, ry, r.desc, { size: F, fill: C.sub, baseline: 'middle' }));
    });
  }
  return out;
}

// スイムレーン。行が担当、列が手順。箱（tasks）を、links の順に矢印でつなぐ（links を省くと、tasks を書いた順につなぐ）
function swimlane(spec, W, H, F) {
  const lanes = spec.lanes, tasks = spec.tasks;
  need(Array.isArray(lanes) && lanes.length >= 2 && Array.isArray(tasks) && tasks.length > 0, 'swimlane には、2つ以上の lanes と、1つ以上の tasks が要る');
  const laneOf = t => (typeof t.lane === 'number' ? t.lane : lanes.indexOf(t.lane));
  need(tasks.every(t => t?.name != null && laneOf(t) >= 0 && laneOf(t) < lanes.length && Number.isInteger(t.step) && t.step >= 0), 'tasks には、name と、lanes にある lane と、0 からの step（列の番号）が要る');
  need(spec.steps == null || (Array.isArray(spec.steps) && spec.steps.every(x => typeof x === 'string')), 'steps は、列の名前（文字）の配列にする');
  need(spec.links == null || (Array.isArray(spec.links) && spec.links.every(l => Array.isArray(l) && l.length === 2)), 'links は、[つなぐ元, つなぐ先] の配列にする（例: [[0, 1], [1, 2]]）');
  const cols = Math.max(spec.steps?.length ?? 0, ...tasks.map(t => t.step + 1));
  const ids = tasks.map((t, i) => t.id ?? i);
  const links = spec.links ?? tasks.slice(1).map((t, i) => [ids[i], ids[i + 1]]);
  const find = id => ids.indexOf(id);
  need(links.every(([a, b]) => find(a) >= 0 && find(b) >= 0), 'links の id が tasks にない');
  const cell = t => `${laneOf(t)}:${t.step}`;
  const dup = tasks.find((t, i) => tasks.findIndex(u => cell(u) === cell(t)) !== i);
  need(!dup, `同じ担当・同じ列に、箱が2つある（「${dup?.name}」）。列を分ける`);
  const key = new Set(emphIndex(spec.emph, tasks.map(t => t.name), []));
  const laneW = Math.max(...lanes.map(l => widestLine(l, F))) + F;
  const headH = spec.steps ? F * 1.8 : 0;
  const colW = (W - laneW) / cols, laneH = (H - headH) / lanes.length;
  const out = [];
  lanes.forEach((l, k) => {
    const y0 = headH + laneH * k;
    if (k % 2 === 0) out.push(rect(0, y0, W, laneH, 'var(--paper-sub)'));
    out.push(textEl(F * 0.4, y0 + laneH / 2, l, { size: F, weight: 700, baseline: 'middle' }));
    out.push(line(0, y0, W, y0, C.grid, 2));
  });
  out.push(line(0, H - 1, W, H - 1, C.grid, 2));
  if (spec.steps) spec.steps.forEach((s, j) => out.push(textEl(laneW + colW * (j + 0.5), F * 1.1, s, { size: F, anchor: 'middle', fill: C.sub, weight: 700 })));
  const box = tasks.map((t, i) => {
    const m = nodeSize(t.name, null, F, 20, 12);
    fits(`「${t.name}」の箱`, m.w, colW - 32);
    fits(`「${t.name}」の箱の高さ`, m.h, laneH - 16);
    const cx = laneW + colW * (t.step + 0.5), cyy = headH + laneH * (laneOf(t) + 0.5);
    return { x: cx - m.w / 2, y: cyy - m.h / 2, w: m.w, h: m.h, cx, cy: cyy, i };
  });
  for (const [a, b] of links) {
    const p = box[find(a)], q = box[find(b)];
    const ta = tasks[p.i], tb = tasks[q.i];
    need(tb.step >= ta.step, `「${tb.name}」へ戻る線は描けない（列の番号が前の箱より小さい）`);
    // 横の線は、つなぐ先の担当の行を通る。その行の、間の列に箱があると重なるので止める
    const between = tasks.find(t => laneOf(t) === laneOf(tb) && t.step > ta.step && t.step < tb.step);
    need(!between, `「${ta.name}」から「${tb.name}」への線が、間の「${between?.name}」と重なる（links を直すか、箱の列を変える）`);
    if (tb.step === ta.step) {
      const down = q.cy > p.cy;
      out.push(arrowPath([[p.cx, down ? p.y + p.h : p.y], [q.cx, down ? q.y : q.y + q.h]], C.muted, 3));
    } else if (laneOf(ta) === laneOf(tb)) {
      out.push(arrowPath([[p.x + p.w, p.cy], [q.x, q.cy]], C.muted, 3));
    } else {
      // 曲げる所は、元の箱の列と次の列の境め（箱のない所）にする
      const mx = laneW + colW * (ta.step + 1);
      out.push(arrowPath([[p.x + p.w, p.cy], [mx, p.cy], [mx, q.cy], [q.x, q.cy]], C.muted, 3));
    }
  }
  box.forEach(b => {
    const k = key.has(b.i);
    out.push(boxEl(b.x, b.y, b.w, b.h, k ? 'key' : 'plain'));
    out.push(nodeText(b.cx, b.cy, tasks[b.i].name, null, F, { fill: k ? C.keyText : C.ink, weight: k ? 700 : 400 }));
  });
  return out;
}

// ガントチャート。列が期間（月・週）、行が作業。start と end は期間の番号（0 から。end は含まない。小数でもよい）。
// "group": true の行は大きな区分の見出し。"milestone": 番号 で、その行に節目のひし形を置く。today で今日の線
function gantt(spec, W, H, F) {
  const periods = spec.periods, tasks = spec.tasks;
  need(Array.isArray(periods) && periods.length >= 2 && Array.isArray(tasks) && tasks.length > 0 && tasks.every(t => t?.name != null), 'gantt には、2つ以上の periods と、name を持つ tasks が要る');
  need(tasks.every(t => (t.start == null && t.end == null) || (isNum(t.start) && isNum(t.end) && t.end > t.start)), 'tasks の start と end は数にし、end を start より大きくする');
  need(tasks.every(t => t.milestone == null || isNum(t.milestone)) && (spec.today == null || isNum(spec.today)), 'milestone と today は数（期間の番号）にする');
  const inRange = v => v == null || (v >= 0 && v <= periods.length);
  const outside = tasks.find(t => ![t.start, t.end, t.milestone].every(inRange));
  need(!outside, `「${outside?.name}」の start・end・milestone が、期間（0〜${periods.length}）の外にある`);
  need(inRange(spec.today), `today が、期間（0〜${periods.length}）の外にある`);
  const key = new Set(emphIndex(spec.emph, tasks.map(t => t.name), []));
  const nameW = Math.max(...tasks.map(t => textWidth(t.name, F) + (t.group ? 0 : F * 0.8))) + F * 0.8;
  const topPad = spec.today != null ? F * 1.4 : 0, headH = topPad + F * 1.8;
  // 右の端の節目（ひし形）が切れないよう、右にひし形の半分の余白を取る
  const colW = (W - nameW - F * 0.5) / periods.length, rowH = (H - headH) / tasks.length;
  need(rowH >= F * LH, '行が多くて高さが足りない（行を減らすか、height を広げる）');
  fits('期間の名前', Math.max(...periods.map(p => textWidth(p, F))), colW - 8);
  const x = v => nameW + colW * v;
  const out = [];
  tasks.forEach((t, i) => { if (t.group) out.push(rect(0, headH + rowH * i, W, rowH, 'var(--paper-sub)')); });
  periods.forEach((p, j) => {
    out.push(textEl(x(j + 0.5), topPad + F * 1.15, p, { size: F, anchor: 'middle', fill: C.sub, weight: 700 }));
    if (j > 0) out.push(line(x(j), headH, x(j), H, C.grid, 2));
  });
  out.push(line(0, headH, W, headH, C.axis, 3));
  tasks.forEach((t, i) => {
    const cyy = headH + rowH * (i + 0.5), k = key.has(i);
    out.push(textEl(t.group ? F * 0.2 : F, cyy, t.name, { size: F, fill: k ? C.keyText : t.group ? C.ink : C.sub, weight: t.group || k ? 700 : 400, baseline: 'middle' }));
    if (isNum(t.start)) {
      const bh = t.group ? Math.min(rowH * 0.2, 12) : Math.min(rowH * 0.5, 36);
      out.push(rect(x(t.start), cyy - bh / 2, x(t.end) - x(t.start), bh, k ? C.key : t.group ? C.total : C.bar));
    }
    if (isNum(t.milestone)) {
      const mx = x(t.milestone), s = F * 0.45;
      out.push(`<polygon points="${r1(mx)},${r1(cyy - s)} ${r1(mx + s)},${r1(cyy)} ${r1(mx)},${r1(cyy + s)} ${r1(mx - s)},${r1(cyy)}" style="fill: ${k ? C.key : C.ink}"/>`);
    }
    if (i > 0 && tasks[i].group) out.push(line(0, headH + rowH * i, W, headH + rowH * i, C.grid, 2));
  });
  if (spec.today != null) {
    out.push(line(x(spec.today), F * 1.2, x(spec.today), H, C.key, 3, '10 6'));
    out.push(textEl(x(spec.today), F * 0.95, spec.todayLabel ?? '今日', { size: F, anchor: 'middle', fill: C.keyText, weight: 700 }));
  }
  return out;
}

// ビジネスモデル（仲介の形）。中央に自社の枠、左右に相手（各 2 つまで）、上に第三者（1 つまで）。
// 線は水平と垂直だけ。お金はキーカラーの太線、情報・依頼は灰色の細線、モノ・サービスは薄い灰色の線（ir-onetone-deck の決まり）
const FLOW = {
  money: { color: C.key, width: 5, text: C.keyText, weight: 700, name: 'お金' },
  info: { color: C.muted, width: 3, text: C.sub, weight: 400, name: '情報・依頼' },
  thing: { color: C.bar, width: 4, text: C.sub, weight: 400, name: 'モノ・サービス' },
};
function bizmodel(spec, W, H, F) {
  const own = spec.own, L = spec.left ?? [], R = spec.right ?? [], T = spec.top;
  need(own?.name != null && Array.isArray(L) && Array.isArray(R) && L.length <= 2 && R.length <= 2 && [...L, ...R, ...(T ? [T] : [])].every(p => p?.name != null) && L.length + R.length + (T ? 1 : 0) > 0,
    'bizmodel には、name を持つ own と、left・right（各 2 つまで）・top（1 つまで）の相手が要る');
  const flows = spec.flows ?? [];
  need(Array.isArray(flows) && flows.every(f => f && typeof f === 'object'), 'flows は、流れ（オブジェクト）の配列にする');
  need(own.functions == null || (Array.isArray(own.functions) && own.functions.every(fn => typeof fn === 'string')), 'own.functions は、文字の配列にする');
  // with は L0・L1・R0・R1・T のどれかと、文字がそのまま一致するものだけを受け付ける（描く側も同じ文字で線を探すため）
  const party = w => (typeof w !== 'string' || !/^(L[01]|R[01]|T)$/.test(w) ? null : w === 'T' ? T : (w[0] === 'L' ? L : R)[Number(w[1])]);
  need(flows.every(f => party(f.with) && FLOW[f.kind] && (f.dir === 'in' || f.dir === 'out') && f.label != null),
    'flows には、with（L0・L1・R0・R1・T）・dir（in＝自社へ・out＝自社から）・kind（money・info・thing）・label が要る');
  needIcons([own, ...L, ...R, ...(T ? [T] : [])]);
  const emph = spec.emph;
  const out = [];
  const usedKinds = [...new Set(flows.map(f => f.kind))];
  const keyH = usedKinds.length ? F * 1.8 : 0;
  // 上の相手と、縦の線の長さ
  const tm = T ? nodeSize(T.name, T.desc, F, 24, 14, T.icon) : null;
  const tFlows = flows.filter(f => f.with === 'T');
  need(tFlows.length <= 2, `「${T?.name}」との線は 2 本までにする（ラベルが重なるため）`);
  const vGap = T ? Math.max(F * 3, F * LH * Math.max(1, ...tFlows.map(f => linesOf(f.label))) + F) : 0;
  const topH = T ? tm.h + vGap : 0;
  const mainH = H - topH - keyH;
  // 左右の列の幅と、横の線の長さ（線のラベルが入る幅）
  const sideW = list => (list.length ? Math.max(...list.map(p => nodeSize(p.name, p.desc, F, 24, 14, p.icon).w)) : 0);
  const hFlows = flows.filter(f => f.with !== 'T');
  const gap = Math.max(F * 6, ...hFlows.map(f => widestLine(f.label, F) + F * 1.4));
  const lw = L.length ? sideW(L) + gap : 0, rw = R.length ? sideW(R) + gap : 0;
  const ownW = W - lw - rw;
  const fnSizes = (own.functions ?? []).map(fn => nodeSize(fn, null, F, 20, 8));
  const om = nodeSize(own.name, own.desc, F, 32, 20, own.icon);
  fits('自社の枠', Math.max(om.w, ...fnSizes.map(s => s.w + 48)), ownW);
  const ox = lw, oy = topH;
  fits('自社の枠の高さ', om.h + fnSizes.reduce((a, s) => a + s.h + 12, 0) + 24, mainH);
  out.push(boxEl(ox, oy, ownW, mainH, own.name === emph ? 'key' : 'pane'));
  // 自社の名前と機能の一覧は、枠の縦の真ん中に置く
  const contentH = om.h + fnSizes.reduce((a, s) => a + s.h + 12, 0);
  const cy0 = oy + Math.max(0, (mainH - contentH) / 2);
  out.push(nodeText(ox + ownW / 2, cy0 + om.h / 2, own.name, own.desc, F, { fill: C.keyText, icon: own.icon }));
  let fy = cy0 + om.h;
  for (const [i, fn] of (own.functions ?? []).entries()) {
    out.push(boxEl(ox + 24, fy, ownW - 48, fnSizes[i].h, fn === emph ? 'key' : 'plain'));
    out.push(textEl(ox + ownW / 2, fy + fnSizes[i].h / 2, fn, { size: F, anchor: 'middle', fill: C.ink, baseline: 'middle' }));
    fy += fnSizes[i].h + 12;
  }
  // 左右の相手と、横の線
  const sideBoxes = (list, side) => list.map((p, k) => {
    const m = nodeSize(p.name, p.desc, F, 24, 14, p.icon);
    const w = sideW(list), cyy = oy + mainH * (k + 0.5) / list.length;
    fits(`「${p.name}」の箱の高さ`, m.h * list.length, mainH);
    return { p, id: `${side}${k}`, x: side === 'L' ? 0 : W - w, y: cyy - m.h / 2, w, h: m.h, cy: cyy };
  });
  const boxes = [...sideBoxes(L, 'L'), ...sideBoxes(R, 'R')];
  for (const b of boxes) {
    const fl = flows.filter(f => f.with === b.id);
    need(fl.length <= 2, `「${b.p.name}」との線は 2 本までにする（ラベルが重なるため）`);
    const span = F * 1.9;
    fl.forEach((f, j) => {
      const dy = fl.length === 1 ? 0 : (j - (fl.length - 1) / 2) * span;
      fits('線の数', Math.abs(dy) * 2 + F, b.h + F * 2);
      const st = FLOW[f.kind], isKey = f.label === emph;
      const [ex, ix] = b.id[0] === 'L' ? [b.x + b.w, ox] : [b.x, ox + ownW];
      const yy = b.cy + dy;
      const pts = f.dir === 'in' ? [[ex, yy], [ix, yy]] : [[ix, yy], [ex, yy]];
      out.push(arrowPath(pts, st.color, isKey ? st.width + 3 : st.width));
      const above = dy <= 0, lx = (ex + ix) / 2;
      const n = linesOf(f.label);
      const ly = above ? yy - F * 0.5 - (n - 1) * F * LH : yy + F * 1.1;
      out.push(textEl(lx, ly, f.label, { size: F, anchor: 'middle', fill: isKey ? C.keyText : st.text, weight: isKey ? 700 : st.weight }));
    });
    out.push(boxEl(b.x, b.y, b.w, b.h, b.p.name === emph ? 'key' : 'plain'));
    out.push(nodeText(b.x + b.w / 2, b.cy, b.p.name, b.p.desc, F, { icon: b.p.icon }));
  }
  // 上の相手と、縦の線
  if (T) {
    const tx = ox + ownW / 2 - tm.w / 2;
    tFlows.forEach((f, j) => {
      const dx = tFlows.length === 1 ? 0 : (j - (tFlows.length - 1) / 2) * Math.min(tm.w * 0.6, F * 6);
      const st = FLOW[f.kind], isKey = f.label === emph, xx = ox + ownW / 2 + dx;
      const pts = f.dir === 'in' ? [[xx, tm.h], [xx, oy]] : [[xx, oy], [xx, tm.h]];
      out.push(arrowPath(pts, st.color, isKey ? st.width + 3 : st.width));
      const right = dx >= 0;
      out.push(textEl(xx + (right ? 14 : -14), tm.h + vGap / 2, f.label, { size: F, anchor: right ? 'start' : 'end', fill: isKey ? C.keyText : st.text, weight: isKey ? 700 : st.weight, baseline: 'middle' }));
    });
    out.push(boxEl(tx, 0, tm.w, tm.h, T.name === emph ? 'key' : 'plain'));
    out.push(nodeText(tx + tm.w / 2, tm.h / 2, T.name, T.desc, F, { icon: T.icon }));
  }
  // 線の見本（使った種類だけ。右下）
  let kx = W;
  for (const kind of [...usedKinds].reverse()) {
    const st = FLOW[kind], tw = textWidth(st.name, F);
    kx -= tw;
    out.push(textEl(kx, H - F * 0.55, st.name, { size: F, fill: C.sub, baseline: 'middle' }));
    out.push(line(kx - 72, H - F * 0.55, kx - 12, H - F * 0.55, st.color, st.width));
    kx -= 72 + F;
  }
  return out;
}

const KINDS = { col, hbar, line: lineChart, stacked, waterfall, scatter, hub, cycle, venn, rings, swimlane, gantt, bizmodel };
// 数を書いた図。数を描くグラフと、線のラベルに数（金額など）を書いたビジネスモデル。
// SVG に data-numeric を付け、check-slides.mjs が出典（.source）と〈…〉を確かめる
const NUMERIC = new Set(['col', 'hbar', 'line', 'stacked', 'waterfall', 'scatter']);
const isNumeric = spec => NUMERIC.has(spec.type) || (spec.type === 'bizmodel' && (spec.flows ?? []).some(f => /[0-9０-９]/.test(String(f?.label ?? ''))));

class SpecError extends Error {}
function need(ok, msg) { if (!ok) throw new SpecError(msg); }

export function renderChart(spec) {
  need(spec && typeof spec === 'object', 'データが JSON のオブジェクトではない');
  need(typeof spec.type === 'string' && Object.hasOwn(KINDS, spec.type), `type は ${Object.keys(KINDS).join('・')} のどれか（"${spec.type}" だった）`);
  need(typeof spec.alt === 'string' && spec.alt.trim(), 'alt（グラフが言っていることを1文で）が要る');
  const W = spec.width ?? 1664, H = spec.height ?? 560, F = spec.font ?? 28;
  need(isNum(W) && isNum(H) && W > 0 && H > 0, 'width と height は、0 より大きい数にする');
  need(isNum(F) && F >= 28, 'font は 28 以上にする（グランドルールの「図の中の文字も 28px 以上」）');
  let body;
  try {
    body = KINDS[spec.type](spec, W, H, F).join('');
  } catch (e) {
    // 入れ子のデータの形の誤り（配列のはずの所が文字など）は、直し方の手がかりを添えて知らせる
    if (e instanceof SpecError || !(e instanceof TypeError)) throw e;
    throw new SpecError(`データの形が違う（${e.message}）。numbers.md か diagrams.md の書き方と見比べる`);
  }
  need(!body.includes('NaN'), 'グラフの位置を計算できなかった（値か width・height を見直す）');
  return { svg: body, W, H };
}

// HTML の中のグラフの figure。class に chart のある <figure> を、閉じる </figure> まで取る
const FIGURE_RE = /<figure\b[^>]*?\bclass\s*=\s*(["'])(?:(?!\1)[^>])*?\bchart\b(?:(?!\1)[^>])*\1[^>]*>[\s\S]*?<\/figure>/g;
// figure の中のデータ。最初の <script type="application/json">（引用符はどちらでもよく、ほかの属性があってもよい）
const SCRIPT_RE = /<script\b[^>]*\btype\s*=\s*(["'])application\/json\1[^>]*>([\s\S]*?)<\/script>/;
// figure の中の、前に描いた図
const SVG_RE = /\s*<svg\b[^>]*\bclass\s*=\s*(["'])chart\1[\s\S]*?<\/svg>/g;
const digest = json => createHash('sha256').update(JSON.stringify(JSON.parse(json))).digest('hex').slice(0, 8);

// ヒートマップの表（class に heatmap のある <table>）。数のセルに、値の大きさで 5 段の濃さ（data-heat="0"〜"4"）を付ける。
// 段は、表の中の最小から最大までを 5 等分して決める。表には、濃さを付けた値の要約（data-heat-of）を書き、付け直し忘れを確かめる
const HEAT_RE = /<table\b[^>]*?\bclass\s*=\s*(["'])(?:(?!\1)[^>])*?\bheatmap\b(?:(?!\1)[^>])*\1[^>]*>[\s\S]*?<\/table>/g;
const TD_RE = /<td\b([^>]*)>([\s\S]*?)<\/td>/g;
// セルの数。「1,234」「12%」「+5」「−5」（U+2212）「△5」「&nbsp;」を読む
const cellNumber = inner => {
  const t = inner.replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/g, '').replace(/[,\s\u00a0%]/g, '').replace(/^\+/, '').replace(/^[−△▲]/, '-');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
// 合計の行（<tr class="is-total">）と合計のセル（<td class="is-total">）は、濃さを付けず、最小と最大の計算にも入れない
const TR_TOTAL_RE = /<tr\b[^>]*\bclass\s*=\s*(["'])(?:(?!\1)[^>])*?\bis-total\b(?:(?!\1)[^>])*\1[^>]*>[\s\S]*?<\/tr>/g;
const isTotalCell = attrs => /\bclass\s*=\s*(["'])(?:(?!\1).)*?\bis-total\b/.test(attrs);
const withoutTotals = table => table.replace(TR_TOTAL_RE, '');
const heatValues = table => [...withoutTotals(table).matchAll(TD_RE)].filter(m => !isTotalCell(m[1])).map(m => cellNumber(m[2])).filter(v => v != null);
const heatSig = vals => createHash('sha256').update(vals.join(',')).digest('hex').slice(0, 8);
function heatTable(table) {
  const vals = heatValues(table);
  if (!vals.length) return { table, error: 'ヒートマップの表に、数のセルがない' };
  const min = Math.min(...vals), max = Math.max(...vals);
  const level = v => (max === min ? 2 : Math.min(4, Math.floor(((v - min) / (max - min)) * 5)));
  const ranges = [...table.matchAll(TR_TOTAL_RE)].map(m => [m.index, m.index + m[0].length]);
  const inTotalRow = at => ranges.some(([a, b]) => at >= a && at < b);
  const body = table.replace(TD_RE, (all, attrs, inner, at) => {
    const a = attrs.replace(/\s*data-heat="[^"]*"/, '');
    const v = inTotalRow(at) || isTotalCell(attrs) ? null : cellNumber(inner);
    return v == null ? `<td${a}>${inner}</td>` : `<td${a} data-heat="${level(v)}">${inner}</td>`;
  });
  return { table: body.replace(/^<table\b[^>]*>/, open => open.replace(/\s*data-heat-of="[^"]*"/, '').replace(/>$/, ` data-heat-of="${heatSig(vals)}">`)) };
}

export function chartProblems(html) {
  const out = [];
  for (const [fig] of html.matchAll(FIGURE_RE)) {
    const data = fig.match(SCRIPT_RE);
    if (!data) { out.push('グラフの figure（class に chart）に、データ（<script type="application/json">）がない'); continue; }
    let want;
    try { want = digest(data[2]); } catch { out.push('グラフのデータが JSON として読めない'); continue; }
    const svg = fig.match(/<svg\b[^>]*\bdata-chart="([^"]+)"[^>]*>/);
    const have = svg?.[1];
    if (!have) out.push('グラフのデータはあるが、図が描かれていない');
    else if (have !== want) out.push('グラフのデータを直したあと、図を描き直していない');
    // 図の種類の印（data-kind）がないのは、この印より前の chart.mjs で描いた図。出典などの確かめに要るので描き直す
    else if (!/\bdata-kind="/.test(svg[0])) out.push('前の chart.mjs で描いた図で、図の種類の印（data-kind）がない。描き直す');
  }
  for (const [table] of html.matchAll(HEAT_RE)) {
    const vals = heatValues(table);
    const have = table.match(/^<table\b[^>]*\bdata-heat-of="([^"]+)"/)?.[1];
    if (!vals.length) out.push('ヒートマップの表に、数のセルがない');
    else if (!have) out.push('ヒートマップの表に、濃さが付いていない');
    else if (have !== heatSig(vals)) out.push('ヒートマップの表の値を直したあと、濃さを付け直していない');
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const file = args.find(a => !a.startsWith('--'));
  if (!file) {
    console.error('使い方: node scripts/chart.mjs <HTML> [--check]');
    process.exit(2);
  }
  const html = readFileSync(file, 'utf8');
  if (check) {
    const p = chartProblems(html);
    for (const x of p) console.log(`- ${x}`);
    console.log(p.length ? `描き直しが要る（${p.length} 件）。node scripts/chart.mjs ${file} を実行する` : 'グラフはどれも描き直し済み');
    process.exit(p.length ? 1 : 0);
  }
  let n = 0;
  const errors = [];
  const next = html.replace(FIGURE_RE, fig => {
    n++;
    const data = fig.match(SCRIPT_RE);
    if (!data) { errors.push(`${n} つ目: figure の中に、データ（<script type="application/json">）がない`); return fig; }
    const json = data[2];
    let spec;
    try { spec = JSON.parse(json); } catch (e) { errors.push(`${n} つ目: JSON として読めない（${e.message}）`); return fig; }
    try {
      const { svg, W, H } = renderChart(spec);
      const id = `chart-${digest(json)}-${n}`;
      const drawn = `\n<svg class="chart" data-chart="${digest(json)}" data-kind="${spec.type}"${isNumeric(spec) ? ' data-numeric' : ''} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="${id}"><title id="${id}">${esc(spec.alt)}</title>${svg}</svg>`;
      // 前に描いた図を消し、データの script のすぐ後ろに描き直す
      const cleared = fig.replace(SVG_RE, '');
      const at = cleared.indexOf(data[0]) + data[0].length;
      return `${cleared.slice(0, at)}${drawn}${cleared.slice(at)}`;
    } catch (e) {
      if (!(e instanceof SpecError)) throw e;
      errors.push(`${n} つ目（${spec.type ?? '種類なし'}）: ${e.message}`);
      return fig;
    }
  });
  let heat = 0;
  const done = next.replace(HEAT_RE, table => {
    heat++;
    const r = heatTable(table);
    if (r.error) errors.push(`ヒートマップの表 ${heat} つ目: ${r.error}`);
    return r.table;
  });
  if (errors.length) {
    console.error(`描けなかったグラフがある（${errors.length} 件）。HTML は書き換えていない:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  const licensed = withIconLicense(done);
  if (licensed !== html) writeFileSync(file, licensed);
  console.log(`グラフを ${n} つ描いた${heat ? `。ヒートマップの表 ${heat} つに濃さを付けた` : ''}: ${file}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
