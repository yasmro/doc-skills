#!/usr/bin/env node
// このファイルは shared/scripts/states.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 状態遷移図（状態の箱の中に「操作 / 結果」の行を持つ図。画面の移り変わりなど）を、JSON で書いた状態と遷移から SVG にして、
// HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/states.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、読み上げの名前も英語にする
//   - 線がほかの状態の上を通る・同じ道に重なる・交わる・遷移の名前が収まらないなど、配置に無理があるときは、標準エラーに出す（図は出す）
//
// 入力の形（書き方は diagrams/business.md の「状態遷移図」）:
//   {
//     "direction": "LR",
//     "states": [
//       { "id": "init", "kind": "start" },
//       { "id": "list", "label": "一覧", "actions": ["条件を絞る / 絞った一覧を表示", { "op": "並べ替える", "result": "並べた一覧を表示" }] },
//       { "id": "detail", "label": "詳細", "state": "tbd" },
//       { "id": "done", "kind": "end" }
//     ],
//     "transitions": [
//       { "from": "init", "to": "list" },
//       { "from": "list", "to": "detail", "label": "行を選ぶ", "result": "詳細を表示" },
//       { "from": "detail", "to": "list", "label": "戻る", "kind": "return" }
//     ]
//   }
//   - states: id・kind（state 状態・start 始点・end 終点。省くと state）・label・sub（名前の上の小さな行）・
//     actions（状態の中の行。状態は変えずに、操作して結果が出るもの。"操作 / 結果" の文字列か、{ "op": "操作", "result": "結果" }）・
//     tone（色。省くと key）・state（tbd で未決の印。黄色の破線の枠で、「未決」の文字も付く）・at（[行, 列]）
//   - transitions: from・to・label（遷移のきっかけの操作）・result（その結果。名前の下に「/ 結果」と書く）・kind（return で戻る遷移の点線）・tone（線の色）
//   - 置き場所は、ふつうは自動で決める。始点から遷移をたどった順に、direction の向き（LR は左から右、TB は上から下）に段を分けて並べる。
//     自分で決めるときは、すべての状態に "at": [行, 列]（1 から数える）を書く
//   - 名前（label など）は、日英を切り替える資料では {"ja": "…", "en": "…"} で書ける
import {
  DASH, INK, PAPER, SUB_INK, TONE_NAMES, checkRoutes, cli, escAttr, extent, head, layers, output, pathD, placeLabels, r1, routeLinks, shorten, spreadPorts,
  svgIdOf, text, textWidth, toneOf, wrap, TONES,
} from './diagram.mjs';

const { input, alt, lang, spec, fail, pick } = cli('states.mjs');
const warnings = [];
const warn = msg => warnings.push(msg);
const isPos = v => Number.isInteger(v) && v >= 1;
const KINDS = ['state', 'start', 'end'];
const WORDS = lang === 'en' ? { tbd: 'TBD' } : { tbd: '未決' };
const direction = spec.direction ?? 'LR';
if (!['LR', 'TB'].includes(direction)) fail('direction は LR か TB');

// --- 入力を読む ---
const parseAction = (a, what) => {
  if (typeof a === 'string' || (a && typeof a === 'object' && ('ja' in a || 'en' in a))) {
    const s = pick(a, what);
    const i = s.indexOf(' / ');
    return i < 0 ? { op: s, result: '' } : { op: s.slice(0, i), result: s.slice(i + 3) };
  }
  if (!a || typeof a.op === 'undefined') fail(`${what} は "操作 / 結果" の文字列か、{ "op": …, "result": … }`);
  return { op: pick(a.op, `${what} の op`), result: pick(a.result, `${what} の result`) };
};
const states = (spec.states ?? []).map((s, i) => {
  const what = `states[${i}]（${s.id ?? '?'}）`;
  if (typeof s.id !== 'string' || !s.id) fail(`${what} に id がない`);
  const kind = s.kind ?? 'state';
  if (!KINDS.includes(kind)) fail(`${what} の kind は ${KINDS.join('・')} のどれか（省くと state）`);
  if (s.tone && !TONE_NAMES.includes(s.tone)) fail(`${what} の tone は ${TONE_NAMES.join('・')} のどれか`);
  if (s.state !== undefined && s.state !== 'tbd') fail(`${what} の state は tbd だけ`);
  if (s.at !== undefined && (!Array.isArray(s.at) || s.at.length !== 2 || !s.at.every(isPos))) fail(`${what} の at は [行, 列]（1 から数える整数）で書く`);
  const label = pick(s.label, `${what} の label`);
  if (kind === 'state' && !label) fail(`${what} に label がない`);
  let sub = pick(s.sub, `${what} の sub`);
  if (s.state === 'tbd') sub = sub ? `${WORDS.tbd}・${sub}` : WORDS.tbd;
  const actions = (s.actions ?? []).map((a, j) => parseAction(a, `${what} の actions[${j}]`));
  return {
    id: s.id, kind, label, sub, actions, tbd: s.state === 'tbd', at: s.at,
    tone: s.state === 'tbd' ? TONES.yellow : toneOf(s.tone ?? (kind === 'end' ? 'green' : 'key')), outs: [], ins: [],
  };
});
if (!states.length) fail('states がない');
const byId = new Map();
for (const s of states) {
  if (byId.has(s.id)) fail(`id「${s.id}」の状態が 2 つある`);
  byId.set(s.id, s);
}
const transitions = (spec.transitions ?? []).map((e, i) => {
  const what = `transitions[${i}]`;
  if (!byId.has(e.from)) fail(`${what} の元「${e.from}」の状態がない`);
  if (!byId.has(e.to)) fail(`${what} の先「${e.to}」の状態がない`);
  if (e.from === e.to) fail(`${what} は、元と先が同じ状態。状態を変えない操作は、状態の actions に書く`);
  if (e.kind !== undefined && e.kind !== 'return') fail(`${what} の kind は return だけ（省くと ふつうの遷移）`);
  if (e.tone && !TONE_NAMES.includes(e.tone)) fail(`${what} の tone は ${TONE_NAMES.join('・')} のどれか`);
  const l = { from: byId.get(e.from), to: byId.get(e.to), tone: e.tone, ret: e.kind === 'return', label: pick(e.label, `${what} の label`), result: pick(e.result, `${what} の result`) };
  l.from.outs.push(l);
  l.to.ins.push(l);
  return l;
});

// --- 大きさの決まり（px） ---
const NAME = 15, OP = 14, RES = 12, SUB = 12; // 状態の名前・行の操作・行の結果・名前の上の行
const LH = 20, SLH = 16; // 行の高さ（名前と操作・結果と遷移の名前）
const NAME_MAX = 240, OP_MAX = 252, LABEL_MAX = 200;
const GAP = 1;
const MARGIN = 20;
const BASE_COL = 72, BASE_ROW = 56;
const BORDER = 'var(--gray-420, #949494)';
const LINE = 'var(--gray-700, #4d4d4d)';
const PALE = 'var(--gray-50, #f2f2f2)';

// --- 状態の大きさ ---
for (const s of states) {
  if (s.kind !== 'state') {
    s.lines = s.label ? wrap(s.label, OP, s.kind === 'end', NAME_MAX) : [];
    s.textW = s.lines.length ? Math.ceil(Math.max(...s.lines.map(l => textWidth(l, OP, s.kind === 'end')))) : 0;
    s.w = s.textW ? 14 + 10 + 8 + s.textW + 14 + 2 : 22;
    s.h = s.textW ? Math.max(28, s.lines.length * LH + 16) : 22;
    continue;
  }
  s.nameLines = wrap(s.label, NAME, true, NAME_MAX);
  s.headH = (s.sub ? 18 : 0) + s.nameLines.length * LH + 14;
  s.rows = s.actions.map(a => {
    const op = wrap(a.op, OP, false, OP_MAX);
    const res = a.result ? wrap(`/ ${a.result}`, RES, false, OP_MAX) : [];
    const w = Math.max(...op.map(l => textWidth(l, OP)), ...res.map(l => textWidth(l, RES)));
    return { op, res, w, h: op.length * LH + res.length * SLH + 10 };
  });
  const rowsW = s.rows.length ? Math.max(...s.rows.map(r => r.w)) + 2 * 10 + 2 * 8 : 0;
  const nameW = Math.max(...s.nameLines.map(l => textWidth(l, NAME, true)), s.sub ? textWidth(s.sub, SUB) : 0) + 32;
  s.w = Math.max(96, Math.ceil(Math.max(nameW, rowsW)));
  s.h = s.headH + (s.rows.length ? s.rows.reduce((a, r) => a + r.h + 6, 0) + 4 : 0);
}

// --- 置き場所 ---
if (states.some(s => s.at) && !states.every(s => s.at)) fail('at は、すべての状態に書くか、すべて省く（省くと自動で置く）');
if (states.every(s => s.at)) {
  for (const s of states) [s.r, s.c] = s.at;
} else {
  const { rank, order } = layers(states, transitions.map(l => ({ from: l.from.id, to: l.to.id })));
  for (const s of states) {
    const [a, b] = [rank.get(s.id) + 1, order.get(s.id) + 1];
    [s.r, s.c] = direction === 'LR' ? [b, a] : [a, b];
  }
}
for (const s of states) {
  const other = states.find(m => m !== s && m.r === s.r && m.c === s.c);
  if (other) fail(`状態「${s.id}」と「${other.id}」が、同じセル（${s.r} 行 ${s.c} 列）にある`);
}

// --- 遷移の名前（きっかけの操作と、「/ 結果」） ---
for (const l of transitions) {
  l.labelLines = [...(l.label ? wrap(l.label, RES, false, LABEL_MAX) : []), ...(l.result ? wrap(`/ ${l.result}`, RES, false, LABEL_MAX) : [])];
  if (!l.labelLines.length) continue;
  l.labelW = Math.ceil(Math.max(...l.labelLines.map(t => textWidth(t, RES)))) + 12;
  l.labelH = l.labelLines.length * SLH + 6;
  l.hasLabel = true;
}

const R = Math.max(...states.map(s => s.r));
const C = Math.max(...states.map(s => s.c));
const colW = Array(C + 2).fill(0);
const rowH = Array(R + 2).fill(0);
for (const s of states) {
  colW[s.c] = Math.max(colW[s.c], s.w);
  rowH[s.r] = Math.max(rowH[s.r], s.h);
}
// 隣の状態を結ぶ遷移に名前があるときは、名前が入る分だけ、行・列の間を広げる
const labelNeed = (axis, i) => transitions.reduce((m, l) => {
  if (!l.hasLabel) return m;
  const [a, b] = axis === 'r' ? [l.from.r, l.to.r] : [l.from.c, l.to.c];
  const [o, p] = axis === 'r' ? [l.from.c, l.to.c] : [l.from.r, l.to.r];
  if (o !== p || Math.min(a, b) !== i - 1 || Math.max(a, b) !== i) return m;
  return Math.max(m, axis === 'r' ? l.labelH + 36 : l.labelW + 36);
}, 0);
const x = [], y = [], colLane = [], rowLane = [];
x[1] = MARGIN;
for (let c = 2; c <= C; c++) x[c] = x[c - 1] + colW[c - 1] + Math.max(BASE_COL, labelNeed('c', c));
y[1] = MARGIN;
for (let r = 2; r <= R; r++) y[r] = y[r - 1] + rowH[r - 1] + Math.max(BASE_ROW, labelNeed('r', r));
const W = Math.ceil(x[C] + colW[C] + MARGIN);
const H = Math.ceil(y[R] + rowH[R] + MARGIN);
colLane[0] = x[1] - MARGIN / 2;
for (let c = 1; c < C; c++) colLane[c] = (x[c] + colW[c] + x[c + 1]) / 2;
colLane[C] = x[C] + colW[C] + MARGIN / 2;
rowLane[0] = y[1] - MARGIN / 2;
for (let r = 1; r < R; r++) rowLane[r] = (y[r] + rowH[r] + y[r + 1]) / 2;
rowLane[R] = y[R] + rowH[R] + MARGIN / 2;
for (const s of states) {
  s.cx = x[s.c] + colW[s.c] / 2;
  s.cy = y[s.r] + rowH[s.r] / 2;
  s.boxes = [{ x: s.cx - s.w / 2 - 6, y: s.cy - s.h / 2 - 6, w: s.w + 12, h: s.h + 12 }];
}

// --- 線の道筋と名前 ---
const side = (n, d) => ({ x: n.cx + d * (n.w / 2 + GAP), y: n.cy });
const end = (n, d) => ({ x: n.cx, y: n.cy + d * (n.h / 2 + GAP) });
routeLinks(transitions, {
  nodes: states, side, end, colLane, rowLane, warn,
  hint: 'すべての状態に at を書いて置き場所を決めるか、遷移を減らす',
});
spreadPorts(transitions);
placeLabels(transitions, { nodes: states, at: 'middle', warn });
// 外周の道を通る線の名前の箱が図の外に出るときは、図の範囲を広げる
const box = extent({ w: W, h: H }, transitions.filter(l => l.hasLabel).map(l => l.labelBox));
checkRoutes(transitions, { warn, name: l => `${l.from.id} → ${l.to.id}` });

// --- SVG を書く ---
const svgId = svgIdOf('states', input, lang);
const out = [];
out.push(`<svg id="${svgId}" class="states" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">`);

const lineColor = l => (l.tone ? toneOf(l.tone).line : LINE);
for (const l of transitions) {
  const color = lineColor(l);
  out.push(`<path d="${pathD(shorten(l.pts, false))}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"${l.ret ? ' stroke-dasharray="6 4"' : ''}/>`);
  out.push(head(l.pts.at(-2), l.pts.at(-1), color));
}

for (const s of states) {
  const left = s.cx - s.w / 2, top = s.cy - s.h / 2;
  if (s.kind === 'state') {
    out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${s.w}" height="${s.h}" rx="8" fill="${s.tone.fill}" stroke="${s.tone.line}" stroke-width="1.5"${s.tbd ? ` stroke-dasharray="${DASH}"` : ''}/>`);
    let ty = top + 4;
    if (s.sub) {
      out.push(text(s.cx, ty + 12, s.sub, SUB, ` text-anchor="middle" fill="${s.tone.ink}"`));
      ty += 18;
    }
    for (const line of s.nameLines) {
      out.push(text(s.cx, ty + 16, line, NAME, ` text-anchor="middle" fill="${INK}" font-weight="700"`));
      ty += LH;
    }
    let ry = top + s.headH;
    for (const row of s.rows) {
      out.push(`<rect x="${r1(left + 10)}" y="${r1(ry)}" width="${s.w - 20}" height="${row.h}" rx="5" fill="${PAPER}" stroke="${s.tone.line}" stroke-width="1"/>`);
      let ly = ry + 5;
      for (const line of row.op) {
        out.push(text(left + 18, ly + 15, line, OP, ` fill="${INK}"`));
        ly += LH;
      }
      for (const line of row.res) {
        out.push(text(left + 18, ly + 12, line, RES, ` fill="${SUB_INK}"`));
        ly += SLH;
      }
      ry += row.h + 6;
    }
  } else if (!s.textW) {
    // 文字のない始点は黒い点、終点は輪の中に点
    out.push(s.kind === 'start'
      ? `<circle cx="${r1(s.cx)}" cy="${r1(s.cy)}" r="9" fill="${LINE}"/>`
      : `<circle cx="${r1(s.cx)}" cy="${r1(s.cy)}" r="9" fill="none" stroke="${s.tone.line}" stroke-width="2"/><circle cx="${r1(s.cx)}" cy="${r1(s.cy)}" r="5" fill="${s.tone.line}"/>`);
  } else {
    const isEnd = s.kind === 'end', t = isEnd ? s.tone : null;
    out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${s.w}" height="${s.h}" rx="${Math.min(s.h / 2, 18)}" fill="${t ? t.fill : PALE}" stroke="${t ? t.line : BORDER}" stroke-width="1.5"/>`);
    const mx = left + 14 + 5;
    out.push(t ? `<circle cx="${r1(mx)}" cy="${r1(s.cy)}" r="4.5" fill="none" stroke="${t.line}" stroke-width="2"/>` : `<circle cx="${r1(mx)}" cy="${r1(s.cy)}" r="4" fill="${LINE}"/>`);
    let ty = s.cy - (s.lines.length * LH) / 2;
    for (const line of s.lines) {
      out.push(text(left + 14 + 10 + 8 + s.textW / 2, ty + 15, line, OP, ` text-anchor="middle" fill="${t ? t.ink : INK}"${t ? ' font-weight="700"' : ''}`));
      ty += LH;
    }
  }
}

// 遷移の名前（線の上に、枠のついた小さなラベルで書く。「/ 結果」は灰色）
for (const l of transitions.filter(m => m.hasLabel)) {
  const b = l.labelBox, color = lineColor(l);
  out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${b.w}" height="${b.h}" rx="4" fill="${PAPER}" stroke="${color}"/>`);
  l.labelLines.forEach((t, i) => {
    out.push(text(b.x + b.w / 2, b.y + 3 + i * SLH + 12, t, RES, ` text-anchor="middle" fill="${t.startsWith('/ ') ? SUB_INK : l.tone ? toneOf(l.tone).ink : INK}"`));
  });
}
out.push('</svg>');

output({
  svg: out.join('\n'), width: box.w, alt, lang, warnings,
  hint: '状態の行を減らす・遷移の名前を短くする・direction を TB にする・図を分ける で収まらないかを先に試すこと。',
});
