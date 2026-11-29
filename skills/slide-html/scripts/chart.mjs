#!/usr/bin/env node
// スライドの中のグラフのデータ（JSON）から、テーマの色の <svg> を作って入れる。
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
//   - 書けるグラフ（type）と項目は、下の「グラフの種類」と numbers.md の「chart.mjs の書き方」
//
// グラフの作法（numbers.md）のうち、次のことはこのスクリプトが守る:
//   - 主役（emph）だけを主の色にし、ほかは灰色にする。凡例は使わず、名前と値を直接書く
//   - 棒は 0 から伸ばす。目盛り線は横だけ（折れ線だけに引く。棒は値を書くので引かない）
//   - 横棒は、大きい順に並べる（"sort": false で元の順）
//   - 減った値は「△8」のように書く（"negative": "-" で「-8」）
//   - 値の小数の桁は、利用者が書いた値の桁にそろえる（足し合わせた合計の誤差の桁は出さない）。折れ線の目盛りは、目盛りの間隔の桁も入れる
// 色はテーマの CSS 変数（--primary・--rule-strong など）を style に書く。テーマを替えると、グラフの色も付いてくる。
// 文字の書体は、スライドの書体を受け継ぐ。HTML にスクリプトは足さない（描くのはここ、Node.js）
import { createHash } from 'crypto';
import { readFileSync, realpathSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';

// ---------- 色（テーマの変数） ----------
const C = {
  key: 'var(--primary)',
  keyText: 'var(--primary-text)',
  onKey: 'var(--on-primary)',
  bar: 'var(--rule-strong)',      // 主役でない棒・線（白の上で 3:1）
  total: 'var(--ink-sub)',        // ウォーターフォールの始まりと終わり
  grid: 'var(--rule)',
  axis: 'var(--ink)',
  ink: 'var(--ink)',
  sub: 'var(--ink-sub)',
  muted: 'var(--ink-muted)',
  paper: 'var(--paper)',
};
// 積み上げの、主役でない段の灰色（薄い順）。段の中の値の文字が 4.5:1 を保てる濃さだけを使う。
// 黒（#333333）と白の面のテーマでは、24%・40% は黒の文字で 5.6:1 以上、70%・84% は白の文字で 4.9:1 以上になる。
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

// 主役の番号を決める。数（負なら後ろから）・名前・その配列を受け付ける
function emphIndex(emph, names, fallback) {
  if (emph === undefined) return fallback;
  if (emph === null || emph === false) return [];
  const list = Array.isArray(emph) ? emph : [emph];
  return list.map(e => (typeof e === 'number' ? (e < 0 ? names.length + e : e) : names.indexOf(e))).filter(i => i >= 0 && i < names.length);
}

// 縦に並べたラベルが重ならないよう、間を空ける
function spread(items, gap, top, bottom) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].y - sorted[i - 1].y < gap) sorted[i].y = sorted[i - 1].y + gap;
  const over = sorted.length ? sorted[sorted.length - 1].y - bottom : 0;
  if (over > 0) {
    sorted[sorted.length - 1].y -= over;
    for (let i = sorted.length - 2; i >= 0; i--) if (sorted[i + 1].y - sorted[i].y < gap) sorted[i].y = sorted[i + 1].y - gap;
  }
  if (sorted.length && sorted[0].y < top) {
    const d = top - sorted[0].y;
    for (const s of sorted) s.y += d;
  }
  return items;
}

// ---------- SVG の部品 ----------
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
// 主役を省いたときは、並べ方に関わらず、値がいちばん大きい行を主役にする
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

// 折れ線。時系列。主役の1本だけを主の色にし、名前と最後の値を線の右端に書く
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
  const fmtTick = formatter({ ...spec, decimals: Math.max(spec.decimals ?? decimalsOf(all), decimalsOf([step])) }, []);
  const tickW = Math.max(...ticks.map(t => textWidth(fmtTick.value(t), F)));
  const nameW = Math.max(...series.map((s, i) => textWidth(key.has(i) ? `${s.name} ${fmt.value(lastOf(s))}` : s.name, F)));
  // 横軸の最初と最後の名前は、区分の位置に中央そろえで置くので、名前の半分の幅も余白に取る
  const left = Math.max(tickW + F * 0.6, textWidth(cats[0], F) / 2 + 4);
  const right = Math.max(nameW + F * 0.9, textWidth(cats.at(-1), F) / 2 + 4);
  const top = F * 0.8, bottom = F * 2.2;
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
    labels.push({ i, k, y: end[1], text: k ? `${s.name} ${fmt.value(lastOf(s))}` : s.name });
  }
  spread(labels, F * 1.25, top + F * 0.5, top + plotH);
  for (const l of labels) out.push(textEl(left + plotW + F * 0.5, l.y, l.text, { size: F, fill: l.k ? C.keyText : C.sub, weight: l.k ? 700 : 400, baseline: 'middle' }));
  return out;
}

// 積み上げ縦棒。構成の変化。主役の段だけを主の色にし、段の名前は右端の棒の横に書く。"percent": true で 100% にそろえる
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
      if (j === cats.length - 1) lastMid.push({ i, y: (y0 + y1) / 2 });
      acc += v;
    });
    if (!pct) out.push(textEl(cx, top + plotH * (1 - acc / max) - F * 0.4, fmtTotal.value(totals[j]), { size: F, anchor: 'middle', fill: C.ink, weight: 700 }));
    out.push(textEl(cx, H - bottom + F * 1.3, c, { size: F, anchor: 'middle', fill: C.sub }));
  });
  spread(lastMid, F * 1.2, top, top + plotH);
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

const KINDS = { col, hbar, line: lineChart, stacked, waterfall };

class SpecError extends Error {}
function need(ok, msg) { if (!ok) throw new SpecError(msg); }

export function renderChart(spec) {
  need(spec && typeof spec === 'object', 'データが JSON のオブジェクトではない');
  need(KINDS[spec.type], `type は ${Object.keys(KINDS).join('・')} のどれか（"${spec.type}" だった）`);
  need(typeof spec.alt === 'string' && spec.alt.trim(), 'alt（グラフが言っていることを1文で）が要る');
  const W = spec.width ?? 1664, H = spec.height ?? 560, F = spec.font ?? 28;
  need(isNum(W) && isNum(H) && W > 0 && H > 0, 'width と height は、0 より大きい数にする');
  need(isNum(F) && F >= 28, 'font は 28 以上にする（グランドルールの「図の中の文字も 28px 以上」）');
  const body = KINDS[spec.type](spec, W, H, F).join('');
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

export function chartProblems(html) {
  const out = [];
  for (const [fig] of html.matchAll(FIGURE_RE)) {
    const data = fig.match(SCRIPT_RE);
    if (!data) { out.push('グラフの figure（class に chart）に、データ（<script type="application/json">）がない'); continue; }
    let want;
    try { want = digest(data[2]); } catch { out.push('グラフのデータが JSON として読めない'); continue; }
    const have = fig.match(/<svg\b[^>]*\bdata-chart="([^"]+)"/)?.[1];
    if (!have) out.push('グラフのデータはあるが、図が描かれていない');
    else if (have !== want) out.push('グラフのデータを直したあと、図を描き直していない');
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
      const drawn = `\n<svg class="chart" data-chart="${digest(json)}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="${id}"><title id="${id}">${esc(spec.alt)}</title>${svg}</svg>`;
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
  if (errors.length) {
    console.error(`描けなかったグラフがある（${errors.length} 件）。HTML は書き換えていない:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  if (next !== html) writeFileSync(file, next);
  console.log(`グラフを ${n} つ描いた: ${file}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
