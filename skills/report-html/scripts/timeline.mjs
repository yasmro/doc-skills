#!/usr/bin/env node
// このファイルは shared/scripts/timeline.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 時間の流れの図（タイムライン）を、JSON で書いた行と出来事から SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/timeline.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、読み上げの名前も英語にする
//
// 入力の形（書き方は diagrams/timeline.md の「時間の流れの図」）:
//   {
//     "axis": { "min": "08:00", "max": "22:00", "step": 60 },
//     "lanes": [
//       { "label": "送る側", "items": [{ "at": "09:00", "label": "LINE で送る" }] },
//       { "label": "LINE の到達", "items": [{ "start": "09:00", "end": "09:15", "label": "約 9 割", "tone": "ok" }] },
//       { "label": "再送", "items": [{ "start": "09:00", "end": "21:00", "label": "待つ（12 時間）" }, { "at": "21:05", "label": "SMS で送る", "tone": "bad", "mark": "diamond" }] }
//     ]
//   }
//   - 時刻は、"HH:MM"（step は分。省くと 60）、"YYYY-MM-DD"（step は日。省くと 1）、数（step はその数。省くと 1）のどれかで書き、
//     軸と出来事でそろえる。数のときは、axis の unit で目盛りに単位を付けられる（"unit": "秒"）。
//     日付は 1 日を 1 ますにし、期間は end の日も含める（12/1〜12/3 なら、3 日分の帯）。時点はその日の真ん中に置く
//   - 出来事は、ある時点（at）か、期間（start と end）。tone: ok（緑）・info（青）・bad（赤）・warn（黄）・muted（灰）。
//     期間で省くと info、時点で省くと黒
//   - 時点の印（mark）は dot（丸。省くとこれ）か diamond（ひし形）。名前は印の右に、図の右端を越えるときは左に書く
//   - 期間の名前は、帯の中に収まれば帯の中に、収まらなければ帯の上に書く（"above": true で、いつも帯の上）
//   - 同じ行の出来事どうしが重なるときは、行の中で段を分ける
//   - 図の幅は、図の枠の内側の幅（750px）。"width" で変えられる。軸の右端の矢印は "arrow": false で消せる
import { FIGURE_INNER_WIDTH, cli, escAttr, output, r1, svgIdOf, text, textWidth, wrap } from './diagram.mjs';

// 色。文字と線は、組み合わせる背景（50）の上で 4.5:1 以上ある（tokens.css）
const TONES = {
  ok: { fill: 'var(--green-50, #e6f5ec)', line: 'var(--green-900, #115a36)' },
  info: { fill: 'var(--key-50, #e8f1fe)', line: 'var(--key-900, #0017c1)' },
  bad: { fill: 'var(--red-50, #fdeeee)', line: 'var(--red-1000, #a90000)' },
  warn: { fill: 'var(--yellow-50, #fbf5e0)', line: 'var(--yellow-1100, #6e5600)' },
  muted: { fill: 'var(--gray-50, #f2f2f2)', line: 'var(--gray-420, #949494)', ink: 'var(--gray-700, #4d4d4d)' },
};
const INK = 'var(--gray-900, #1a1a1a)';
const INK_SUB = 'var(--gray-700, #4d4d4d)';
const MARKS = ['dot', 'diamond'];

const { input, alt, lang, spec, fail, pick } = cli('timeline.mjs');
const warnings = [];

// --- 時刻 ---
// "HH:MM" は分に、"YYYY-MM-DD" は日に、数はそのまま、1 本の数の軸に直す
function parseTime(v, what) {
  if (typeof v === 'number' && Number.isFinite(v)) return { mode: 'num', v };
  if (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v)) {
    const [h, m] = v.split(':').map(Number);
    if (m < 60) return { mode: 'time', v: h * 60 + m };
  }
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const t = Date.parse(`${v}T00:00:00Z`);
    if (!Number.isNaN(t)) return { mode: 'date', v: t / 86400000 };
  }
  fail(`${what} の時刻「${JSON.stringify(v)}」を読めない。"HH:MM"・"YYYY-MM-DD"・数のどれかで書く`);
}
const axis = spec.axis ?? {};
const lo = parseTime(axis.min, 'axis.min'), hi = parseTime(axis.max, 'axis.max');
const mode = lo.mode;
if (hi.mode !== mode) fail('axis の min と max は、同じ書き方（時刻・日付・数）にする');
if (hi.v <= lo.v) fail('axis の max は min より後にする');
const step = axis.step ?? (mode === 'time' ? 60 : 1);
if (!(step > 0)) fail('axis の step は正の数にする');
if ((hi.v - lo.v) / step > 60) fail('目盛りが 60 を超える。axis の step を大きくする');
const unit = pick(axis.unit, 'axis.unit');
// 日付は、1 日を 1 ますにする。期間は start の日のはじめから end の日の終わりまで（end の日も含む）、時点はその日の真ん中
const DAY = mode === 'date';
const d0 = lo.v, d1 = hi.v + (DAY ? 1 : 0);
const at = (v, what) => {
  const t = parseTime(v, what);
  if (t.mode !== mode) fail(`${what} は、axis と同じ書き方（${{ time: '"HH:MM"', date: '"YYYY-MM-DD"', num: '数' }[mode]}）で書く`);
  if (t.v < lo.v || t.v > hi.v) fail(`${what}「${v}」が、axis の範囲（${axis.min} 〜 ${axis.max}）の外にある`);
  return t.v;
};
const tickLabel = v => {
  if (mode === 'time') return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(Math.round(v % 60)).padStart(2, '0')}`; // 次の日は 26:00 のように書く
  if (mode === 'date') {
    const d = new Date(v * 86400000);
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  }
  return unit ? `${v} ${unit}` : String(v);
};

// --- 入力を読む ---
const lanes = (spec.lanes ?? []).map((ln, i) => {
  const what = `lanes[${i}]`;
  const label = pick(ln.label, `${what} の label`);
  if (!label) fail(`${what} に label がない`);
  const items = (ln.items ?? []).map((it, j) => {
    const w = `${what}.items[${j}]`;
    if (it.tone && !TONES[it.tone]) fail(`${w} の tone は ${Object.keys(TONES).join('・')} のどれか`);
    if (it.mark && !MARKS.includes(it.mark)) fail(`${w} の mark は ${MARKS.join('・')} のどれか`);
    const item = { label: pick(it.label, `${w} の label`), tone: it.tone, above: !!it.above, mark: it.mark ?? 'dot' };
    if (it.at !== undefined) {
      if (it.start !== undefined || it.end !== undefined) fail(`${w} は、at か、start と end のどちらかで書く`);
      item.kind = 'point';
      item.t = at(it.at, `${w} の at`) + (DAY ? 0.5 : 0);
    } else {
      if (it.start === undefined || it.end === undefined) fail(`${w} に、at か、start と end がない`);
      item.kind = 'span';
      item.t1 = at(it.start, `${w} の start`);
      item.t2 = at(it.end, `${w} の end`) + (DAY ? 1 : 0);
      if (item.t2 < item.t1) fail(`${w} の end が start より前にある`);
    }
    return item;
  });
  return { label, items };
});
if (!lanes.length) fail('lanes がない');

// --- 大きさの決まり（px） ---
const W = Math.round(spec.width ?? FIGURE_INNER_WIDTH);
const MARGIN = 16; // 図の外周
const FONT = 14, LH = 20; // 行の名前（太字）
const SMALL = 12; // 目盛りと出来事の名前
const LANE_MAX = 140; // 行の名前を折り返す幅
const BAR = 22; // 期間の帯の高さ
const ROW = BAR + 10; // 行の中の 1 段の高さ
const ABOVE = 16; // 帯の上に名前を書く段で、足す高さ
const LANE_PAD = 8; // 行の上下の余白
const AXIS_H = 32; // 軸の目盛りの名前と線の高さ

// 行の名前の幅と、軸を置く範囲
for (const ln of lanes) {
  ln.lines = wrap(ln.label, FONT, true, LANE_MAX);
  ln.labelW = Math.max(...ln.lines.map(l => textWidth(l, FONT, true)));
}
const labelCol = Math.ceil(Math.max(64, ...lanes.map(ln => ln.labelW)) + 16);
// 目盛りの線（ticks）と、目盛りの名前を書く所（labels）。日付は、名前をますの真ん中に書く
const ticks = [];
for (let v = d0; v <= d1 + 1e-9; v += step) ticks.push(v);
const labels = DAY ? ticks.filter(v => v < d1).map(v => ({ v: v + 0.5, s: tickLabel(v) })) : ticks.map(v => ({ v, s: tickLabel(v) }));
const tickW = Math.max(...labels.map(l => textWidth(l.s, SMALL)));
const x0 = MARGIN + labelCol;
const x1 = W - MARGIN - Math.max(axis.arrow === false ? 0 : 12, DAY ? 0 : Math.ceil(tickW / 2));
if (x1 - x0 < 200) fail(`軸を置く幅が足りない（${Math.round(x1 - x0)}px）。行の名前を短くするか、width を広げる`);
const xOf = v => x0 + ((v - d0) / (d1 - d0)) * (x1 - x0);
// 目盛りの名前が重なるときは、何本かおきに書く
const every = Math.max(1, Math.ceil((tickW + 8) / ((x1 - x0) * step / (d1 - d0))));

// --- 出来事の置き場所 ---
// 出来事ごとに、帯の高さで横に占める範囲（帯、または印と横の名前）と、帯の上の名前が占める範囲を決め、
// 行の中で、どちらも重ならない段に入れる（帯どうしは、続けて並べてよい。名前とは 6px 離す）
const RIGHT = W - MARGIN;
const apart = (a, b, gap = 6) => !a || !b || a[0] >= b[1] + gap || a[1] <= b[0] - gap;
for (const ln of lanes) {
  ln.rows = [];
  for (const it of ln.items) {
    it.w = Math.ceil(textWidth(it.label, SMALL));
    if (it.kind === 'span') {
      it.xa = xOf(it.t1);
      it.xb = Math.max(xOf(it.t2), it.xa + 2);
      it.inside = !it.above && it.w + 12 <= it.xb - it.xa;
      it.band = [it.xa, it.xb];
      if (!it.inside && it.label) {
        // 帯の上に、帯の左端からそろえて書く。図の右端を越えるときは、帯の右端にそろえる
        it.lx = it.xa + it.w > RIGHT ? it.xb - it.w : it.xa;
        it.labelBand = [it.lx, it.lx + it.w];
      }
    } else {
      it.x = xOf(it.t);
      it.left = it.x + 10 + it.w > RIGHT;
      it.band = it.left ? [it.x - 10 - it.w, it.x + 7] : [it.x - 7, it.x + 10 + it.w];
    }
    const row = ln.rows.find(r => r.items.every(o => apart(it.band, o.band, it.kind === 'span' && o.kind === 'span' ? 0 : 6) && apart(it.labelBand, o.labelBand)));
    if (row) row.items.push(it);
    else ln.rows.push({ items: [it] });
  }
  if (!ln.rows.length) ln.rows.push({ items: [] });
  for (const r of ln.rows) r.h = ROW + (r.items.some(it => it.labelBand) ? ABOVE : 0);
  ln.h = Math.max(LH * ln.lines.length, ln.rows.reduce((s, r) => s + r.h, 0)) + 2 * LANE_PAD;
}
const top = MARGIN + AXIS_H;
let yy = top;
for (const ln of lanes) {
  ln.y = yy;
  yy += ln.h;
}
const H = Math.ceil(yy + MARGIN);

// --- SVG を書く ---
const svgId = svgIdOf('timeline', input, lang);
const out = [];
out.push(`<svg id="${svgId}" class="timeline" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">`);

// 目盛りの縦の線と、行の区切り
const axisY = top - 8;
for (const v of ticks) out.push(`<path d="M${r1(xOf(v))},${axisY} V${r1(yy)}" stroke="var(--gray-100, #e6e6e6)" stroke-width="1"/>`);
for (const ln of lanes) out.push(`<path d="M${MARGIN},${r1(ln.y + ln.h)} H${W - MARGIN}" stroke="var(--gray-200, #cccccc)" stroke-width="1"/>`);

// 軸（目盛りの名前・線・右端の矢印）
for (const v of ticks) out.push(`<path d="M${r1(xOf(v))},${axisY - 3} V${axisY + 3}" stroke="var(--gray-600, #666666)" stroke-width="1.5"/>`);
labels.forEach((l, i) => {
  if (i % every === 0) out.push(text(xOf(l.v), axisY - 8, l.s, SMALL, ` text-anchor="middle" fill="${INK_SUB}"`));
});
const axisEnd = axis.arrow === false ? x1 : x1 + 10;
out.push(`<path d="M${r1(x0)},${axisY} H${r1(axisEnd)}" stroke="var(--gray-600, #666666)" stroke-width="1.5"/>`);
if (axis.arrow !== false) out.push(`<path d="M${r1(axisEnd + 2)},${axisY} L${r1(axisEnd - 6)},${axisY - 4.5} L${r1(axisEnd - 6)},${axisY + 4.5} Z" fill="var(--gray-600, #666666)"/>`);

// 行の名前と出来事
for (const ln of lanes) {
  let ty = ln.y + ln.h / 2 - (ln.lines.length * LH) / 2;
  for (const line of ln.lines) {
    out.push(text(MARGIN, ty + 15, line, FONT, ` font-weight="700" fill="${INK}"`));
    ty += LH;
  }
  let ry = ln.y + (ln.h - ln.rows.reduce((s, r) => s + r.h, 0)) / 2;
  for (const row of ln.rows) {
    const barY = ry + (row.h - ROW) + (ROW - BAR) / 2;
    for (const it of row.items) {
      if (it.kind === 'span') {
        const t = TONES[it.tone ?? 'info'];
        out.push(`<rect x="${r1(it.xa)}" y="${r1(barY)}" width="${r1(it.xb - it.xa)}" height="${BAR}" rx="4" fill="${t.fill}" stroke="${t.line}" stroke-width="1"/>`);
        if (it.inside) out.push(text((it.xa + it.xb) / 2, barY + 15, it.label, SMALL, ` text-anchor="middle" fill="${t.ink ?? t.line}"`));
        else if (it.label) out.push(text(it.lx, barY - 5, it.label, SMALL, ` fill="${INK}"`));
      } else {
        const color = it.tone ? TONES[it.tone].line : INK;
        const cy = barY + BAR / 2;
        out.push(it.mark === 'diamond'
          ? `<path d="M${r1(it.x)},${r1(cy - 7)} L${r1(it.x + 7)},${r1(cy)} L${r1(it.x)},${r1(cy + 7)} L${r1(it.x - 7)},${r1(cy)} Z" fill="${color}"/>`
          : `<circle cx="${r1(it.x)}" cy="${r1(cy)}" r="5.5" fill="var(--figure-bg, #ffffff)" stroke="${color}" stroke-width="2"/><circle cx="${r1(it.x)}" cy="${r1(cy)}" r="2.5" fill="${color}"/>`);
        if (it.label) out.push(text(it.left ? it.x - 10 : it.x + 10, cy + 4, it.label, SMALL, `${it.left ? ' text-anchor="end"' : ''} fill="${INK}"`));
      }
    }
    ry += row.h;
  }
}
out.push('</svg>');

output({
  svg: out.join('\n'), width: W, alt, lang, warnings,
  hint: 'width を狭めるか、行の名前を短くして収まらないかを先に試すこと。',
});
