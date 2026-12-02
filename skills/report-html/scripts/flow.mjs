#!/usr/bin/env node
// このファイルは shared/scripts/flow.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 判断の流れの図（問いへの答えで行き先が分かれるフローチャート）を、JSON で書いたノードと線から SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/flow.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、読み上げの名前も英語にする
//   - 線がほかのノードの上を通る・線の名前が収まらないなど、配置に無理があるときは、標準エラーに出す（図は出す）
//
// 入力の形（書き方は svg-guidelines.md の「判断の流れの図」）:
//   {
//     "nodes": [
//       { "id": "start", "label": "毎時のバッチ", "kind": "start" },
//       { "id": "done", "label": "配信が終わったか", "kind": "decision" },
//       { "id": "send", "label": "届かなかった人に送る", "kind": "end", "tone": "ok" },
//       { "id": "next", "label": "次のバッチで見る", "kind": "end", "tone": "warn" }
//     ],
//     "edges": [
//       { "from": "start", "to": "done" },
//       { "from": "done", "to": "send", "label": "はい" },
//       { "from": "done", "to": "next", "label": "いいえ", "tone": "warn" }
//     ]
//   }
//   - kind: start（始まり）・step（処理）・decision（問い）・end（行き着く先）。省くと step
//   - tone: end と線の色。ok（緑）・bad（赤）・warn（黄）・info（青）。end で省くと info、線で省くと灰色
//   - 置き場所は、ふつうは自動で決める。始まりから、各ノードの最初の線（edges に先に書いた線）をたどった道を左の列に縦に並べ、
//     ほかのノードは右の列に置く。行き着く先（end）は、いちばん下の行にまとめる。同じ行き着く先へ向かう同じ色の線は、1 本にまとめる
//   - 置き場所を自分で決めるときは、すべてのノードに "at": [行, 列]（1 から数える）を書く
//   - 名前（label）は、日英を切り替える資料では {"ja": "…", "en": "…"} で書ける。「\n」で折り返す所を決められる
import {
  cli, escAttr, goodBreak, head, output, pathD, placeLabels, r1, routeLinks, shorten, spreadPorts, svgIdOf, text, textWidth, wrap,
} from './diagram.mjs';

// 行き着く先と線の色。文字と線は、組み合わせる背景（50）の上で 4.5:1 以上ある（tokens.css）
const TONES = {
  ok: { fill: 'var(--green-50, #e6f5ec)', line: 'var(--green-900, #115a36)' },
  bad: { fill: 'var(--red-50, #fdeeee)', line: 'var(--red-1000, #a90000)' },
  warn: { fill: 'var(--yellow-50, #fbf5e0)', line: 'var(--yellow-1100, #6e5600)' },
  info: { fill: 'var(--key-50, #e8f1fe)', line: 'var(--key-900, #0017c1)' },
};
const KINDS = ['start', 'step', 'decision', 'end'];
const INK = 'var(--gray-900, #1a1a1a)';
const LINE = 'var(--gray-700, #4d4d4d)'; // 色を付けない線
const FRAME = 'var(--gray-420, #949494)'; // 始まり・処理・問いの枠
const PALE = 'var(--gray-50, #f2f2f2)'; // 始まりと問いの背景

const { input, alt, lang, spec, fail, pick } = cli('flow.mjs');
const warnings = [];
const warn = msg => warnings.push(msg);
const isPos = v => Number.isInteger(v) && v >= 1;

// --- 入力を読む ---
const nodes = (spec.nodes ?? []).map((n, i) => {
  const what = `nodes[${i}]（${n.id ?? '?'}）`;
  if (typeof n.id !== 'string' || !n.id) fail(`${what} に id がない`);
  const kind = n.kind ?? 'step';
  if (!KINDS.includes(kind)) fail(`${what} の kind は ${KINDS.join('・')} のどれか（省くと step）`);
  if (n.tone && !TONES[n.tone]) fail(`${what} の tone は ${Object.keys(TONES).join('・')} のどれか`);
  if (n.at !== undefined && (!Array.isArray(n.at) || n.at.length !== 2 || !n.at.every(isPos))) fail(`${what} の at は [行, 列]（1 から数える整数）で書く`);
  const label = pick(n.label, `${what} の label`);
  if (!label) fail(`${what} に label がない`);
  return { id: n.id, kind, tone: kind === 'end' ? (n.tone ?? 'info') : n.tone, label, at: n.at, outs: [], ins: [] };
});
if (!nodes.length) fail('nodes がない');
const byId = new Map();
for (const n of nodes) {
  if (byId.has(n.id)) fail(`id「${n.id}」のノードが 2 つある`);
  byId.set(n.id, n);
}
const edges = (spec.edges ?? []).map((e, i) => {
  const what = `edges[${i}]`;
  if (!byId.has(e.from)) fail(`${what} の元「${e.from}」のノードがない`);
  if (!byId.has(e.to)) fail(`${what} の先「${e.to}」のノードがない`);
  if (e.from === e.to) fail(`${what} は、元と先が同じノード`);
  if (e.tone && !TONES[e.tone]) fail(`${what} の tone は ${Object.keys(TONES).join('・')} のどれか`);
  const l = { from: byId.get(e.from), to: byId.get(e.to), tone: e.tone, label: pick(e.label, `${what} の label`) };
  l.from.outs.push(l);
  l.to.ins.push(l);
  return l;
});

// --- 大きさの決まり（px） ---
const FONT = 14, LH = 20; // ノードの名前
const SMALL = 12; // 線の名前
const TEXT_MAX = 168; // 始まり・処理・行き着く先の名前を折り返す幅
const ASK_MAX = 196; // 問いの名前を折り返す幅
const PILL_PAD = 14; // 始まりと行き着く先の、左右の余白
const MARK = 10; // 始まりの点・行き着く先の輪の幅
const CELL_PAD = 8; // ます目の左右の余白
const COL_GAP = 48; // 列の間（「いいえ」の名前と、まとめた線を通す）
const ROW_GAP = 48; // 行の間（「はい」の名前と矢印の頭が入る）
const MARGIN = 20; // 図の外周
const GAP = 1; // 線の端とノードの枠の間

// 問いは、行の長さをそろえて折り返す（ひし形が横に広がりすぎないように）。
// 同じ行の数になる折り返し方のうち、語の途中で切らないもの（goodBreak）を選び、その中で幅のいちばん狭いものにする
function wrapAsk(label) {
  const lines = wrap(label, FONT, false, ASK_MAX);
  if (lines.length < 2 || label.includes('\n')) return lines;
  const badBreaks = ls => ls.slice(1).filter((l, i) => !goodBreak(ls[i], l)).length;
  let best = { lines, bad: badBreaks(lines) };
  const total = textWidth(label.replace(/\s+/g, ''), FONT);
  for (let m = Math.ceil(total / lines.length); m < ASK_MAX; m += 4) {
    const even = wrap(label, FONT, false, m);
    if (even.length > lines.length) continue;
    const bad = badBreaks(even);
    if (bad < best.bad || (bad === best.bad && Math.max(...even.map(l => textWidth(l, FONT))) < Math.max(...best.lines.map(l => textWidth(l, FONT))))) best = { lines: even, bad };
    if (!bad) break;
  }
  return best.lines;
}

// --- ノードの大きさ ---
for (const n of nodes) {
  const bold = n.kind === 'end';
  n.lines = n.kind === 'decision' ? wrapAsk(n.label) : wrap(n.label, FONT, bold, TEXT_MAX);
  n.textW = Math.ceil(Math.max(...n.lines.map(l => textWidth(l, FONT, bold))));
  const th = n.lines.length * LH;
  if (n.kind === 'decision') {
    // ひし形に、文字の四隅が入るようにする（文字の上下は、行の高さより字の高さが 6px ほど小さい）。
    // 2 行以上のときは縦に高くして、横に広がりすぎないようにする
    const b = th / 2 + (n.lines.length > 1 ? 24 : 16);
    const a = (n.textW / 2 + 6) / (1 - (th - 6) / 2 / b);
    n.w = Math.ceil(2 * a);
    n.h = Math.ceil(2 * b);
  } else if (n.kind === 'step') {
    n.w = n.textW + 32;
    n.h = th + 20;
  } else {
    n.w = PILL_PAD + MARK + 8 + n.textW + PILL_PAD + 2;
    n.h = th + 16;
  }
}

// --- 置き場所 ---
if (nodes.some(n => n.at) && !nodes.every(n => n.at)) fail('at は、すべてのノードに書くか、すべて省く（省くと自動で置く）');
if (nodes.every(n => n.at)) {
  for (const n of nodes) [n.r, n.c] = n.at;
} else {
  // 始まり: kind が start のノード。なければ、入ってくる線のないノード
  let starts = nodes.filter(n => n.kind === 'start');
  if (!starts.length) starts = nodes.filter(n => !n.ins.length);
  if (!starts.length) fail('始まりのノードがない（kind を start にするか、入ってくる線のないノードを置く）');
  // 戻る線（前のノードへ戻る線）は、行を決めるときに数えない
  const state = new Map();
  const visit = n => {
    state.set(n, 'open');
    for (const l of n.outs) {
      if (state.get(l.to) === 'open') l.back = true;
      else if (!state.has(l.to)) visit(l.to);
    }
    state.set(n, 'done');
  };
  for (const s of starts) if (!state.has(s)) visit(s);
  for (const n of nodes) if (!state.has(n)) visit(n);
  // 行: 始まりからの、いちばん長い道の長さ。行き着く先は、いちばん下の行にまとめる
  const rank = new Map(nodes.map(n => [n, 1]));
  const indeg = new Map(nodes.map(n => [n, n.ins.filter(l => !l.back).length]));
  const queue = nodes.filter(n => !indeg.get(n));
  while (queue.length) {
    const n = queue.shift();
    for (const l of n.outs.filter(m => !m.back)) {
      rank.set(l.to, Math.max(rank.get(l.to), rank.get(n) + 1));
      indeg.set(l.to, indeg.get(l.to) - 1);
      if (!indeg.get(l.to)) queue.push(l.to);
    }
  }
  const last = Math.max(1, ...nodes.filter(n => n.kind !== 'end').map(n => rank.get(n))) + 1;
  for (const n of nodes) n.r = n.kind === 'end' && !n.outs.length ? last : rank.get(n);
  // 列: 始まりから、各ノードの最初の線をたどった道を 1 列目に置く
  const spine = new Set();
  for (let n = starts[0]; n && !spine.has(n);) {
    spine.add(n);
    n = n.outs.find(l => !l.back)?.to;
  }
  for (const n of spine) n.c = 1;
  // ほかのノードは、行ごとに 2 列目から並べる（1 列目は、縦の道の線が通るため空けておく）。
  // 行き着く先は、来る線の元が下にあるものほど左に置く（線が交わりにくい）
  const avgFrom = n => n.ins.reduce((s, l) => s + l.from.r, 0) / Math.max(1, n.ins.length);
  for (const r of new Set(nodes.map(n => n.r))) {
    const rest = nodes.filter(n => n.r === r && !spine.has(n));
    if (r === last) rest.sort((a, b) => avgFrom(b) - avgFrom(a));
    let c = 2;
    for (const n of rest) n.c = c++;
  }
}
for (const n of nodes) {
  const other = nodes.find(m => m !== n && m.r === n.r && m.c === n.c);
  if (other) fail(`ノード「${n.id}」と「${other.id}」が、同じます目（${n.r} 行 ${n.c} 列）にある`);
}

const R = Math.max(...nodes.map(n => n.r));
const C = Math.max(...nodes.map(n => n.c));
const colW = Array(C + 2).fill(0);
const rowH = Array(R + 2).fill(0);
for (const n of nodes) {
  colW[n.c] = Math.max(colW[n.c], n.w + 2 * CELL_PAD);
  rowH[n.r] = Math.max(rowH[n.r], n.h);
}
for (const l of edges) l.labelW = l.label ? Math.ceil(textWidth(l.label, SMALL)) + 12 : 0;
const x = [], y = [], colLane = [], rowLane = [];
x[1] = MARGIN;
for (let c = 2; c <= C; c++) x[c] = x[c - 1] + colW[c - 1] + COL_GAP;
y[1] = MARGIN;
for (let r = 2; r <= R; r++) y[r] = y[r - 1] + rowH[r - 1] + ROW_GAP;
const W = Math.ceil(x[C] + colW[C] + MARGIN);
const H = Math.ceil(y[R] + rowH[R] + MARGIN);
colLane[0] = x[1] - MARGIN / 2;
for (let c = 1; c < C; c++) colLane[c] = (x[c] + colW[c] + x[c + 1]) / 2;
colLane[C] = x[C] + colW[C] + MARGIN / 2;
rowLane[0] = y[1] - MARGIN / 2;
for (let r = 1; r < R; r++) rowLane[r] = (y[r] + rowH[r] + y[r + 1]) / 2;
rowLane[R] = y[R] + rowH[R] + MARGIN / 2;
for (const n of nodes) {
  n.cx = x[n.c] + colW[n.c] / 2;
  n.cy = y[n.r] + rowH[n.r] / 2;
  n.boxes = [{ x: n.cx - n.w / 2 - 4, y: n.cy - n.h / 2 - 4, w: n.w + 8, h: n.h + 8 }];
}

// --- 線の道筋と名前 ---
// 線の端は、ノードの枠の上（問いは、ひし形の角）
const side = (n, d) => ({ x: n.cx + d * (n.w / 2 + GAP), y: n.cy });
const end = (n, d) => ({ x: n.cx, y: n.cy + d * (n.h / 2 + GAP) });
const toneOf = l => l.tone ?? '';
routeLinks(edges, {
  nodes, side, end, colLane, rowLane, warn,
  hint: 'すべてのノードに at を書いて置き場所を決めるか、線を減らす',
  shareable: (l, t) => l.to === t.to && toneOf(l) === toneOf(t),
});
// ひし形の角に集まる線は、端をずらさない（ずらすと、線の端がひし形の辺から離れるため）
spreadPorts(edges, (l, atStart) => {
  if ((atStart ? l.from : l.to).kind === 'decision') return 'corner';
  return atStart ? null : `${l.to.id}:${toneOf(l)}`;
});
placeLabels(edges, { nodes, at: 'start', size: { w: W, h: H }, warn });

// --- SVG を書く ---
const svgId = svgIdOf('flow', input, lang);
const out = [];
out.push(`<svg id="${svgId}" class="flow" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">`);

// 線（同じ先へまとめた線は、同じ所を重ねて描く）
for (const l of edges) {
  const color = l.tone ? TONES[l.tone].line : LINE;
  out.push(`<path d="${pathD(shorten(l.pts, false))}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`);
  out.push(head(l.pts.at(-2), l.pts.at(-1), color));
}

// ノード
const lines = (n, cx, color, attrs) => {
  let ty = n.cy - (n.lines.length * LH) / 2;
  return n.lines.map(line => {
    const t = text(cx, ty + 15, line, FONT, ` text-anchor="middle" fill="${color}"${attrs}`);
    ty += LH;
    return t;
  });
};
for (const n of nodes) {
  const left = n.cx - n.w / 2, top = n.cy - n.h / 2;
  if (n.kind === 'decision') {
    const a = n.w / 2, b = n.h / 2;
    out.push(`<path d="M${r1(n.cx)},${r1(n.cy - b)} L${r1(n.cx + a)},${r1(n.cy)} L${r1(n.cx)},${r1(n.cy + b)} L${r1(n.cx - a)},${r1(n.cy)} Z" fill="${PALE}" stroke="${FRAME}" stroke-width="1.5" stroke-linejoin="round"/>`);
    out.push(...lines(n, n.cx, INK, ''));
  } else if (n.kind === 'step') {
    out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${n.w}" height="${n.h}" rx="8" fill="var(--figure-bg, #ffffff)" stroke="${FRAME}" stroke-width="1.5"/>`);
    out.push(...lines(n, n.cx, INK, ''));
  } else {
    // 始まりは灰色の円に点、行き着く先は色の円に輪。文字は印の右に置く
    const t = n.kind === 'end' ? TONES[n.tone] : null;
    out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${n.w}" height="${n.h}" rx="${Math.min(n.h / 2, 18)}" fill="${t ? t.fill : PALE}" stroke="${t ? t.line : FRAME}" stroke-width="1.5"/>`);
    const mx = left + PILL_PAD + MARK / 2;
    out.push(t
      ? `<circle cx="${r1(mx)}" cy="${r1(n.cy)}" r="4.5" fill="none" stroke="${t.line}" stroke-width="2"/>`
      : `<circle cx="${r1(mx)}" cy="${r1(n.cy)}" r="4" fill="${LINE}"/>`);
    const tx = left + PILL_PAD + MARK + 8 + n.textW / 2;
    out.push(...lines(n, tx, t ? t.line : INK, t ? ' font-weight="700"' : ''));
  }
}

// 線の名前（線の上に、枠のついた小さなラベルで書く）
for (const l of edges.filter(m => m.label)) {
  const b = l.labelBox, color = l.tone ? TONES[l.tone].line : LINE;
  out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${b.w}" height="${b.h}" rx="4" fill="var(--figure-bg, #ffffff)" stroke="${color}"/>`);
  out.push(text(b.x + b.w / 2, b.y + 14, l.label, SMALL, ` text-anchor="middle" fill="${color}"`));
}
out.push('</svg>');

output({
  svg: out.join('\n'), width: W, alt, lang, warnings,
  hint: '問いを短くする・「\\n」で折り返す・行き着く先を減らす で収まらないかを先に試すこと。',
});
