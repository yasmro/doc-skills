#!/usr/bin/env node
// このファイルは shared/scripts/swimlane.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 業務の流れのスイムレーン図（担い手ごとの行に、作業・分岐・始点・終点を並べた図）を、JSON で書いた担い手・ノード・線から SVG にして、
// HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/swimlane.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、読み上げの名前も英語にする
//   - 線がほかのノードの上を通る・同じ道に重なる・交わる・線の名前が収まらないなど、配置に無理があるときは、標準エラーに出す（図は出す）
//
// 入力の形（書き方は diagrams/business.md の「スイムレーン」）:
//   {
//     "direction": "horizontal",
//     "lanes": [
//       { "id": "qa", "label": "QA", "kind": "human" },
//       { "id": "ai", "label": "Claude", "kind": "ai" }
//     ],
//     "nodes": [
//       { "id": "start", "lane": "qa", "kind": "start", "label": "ケースを直す必要が出た" },
//       { "id": "fix", "lane": "qa", "label": "ケースを直す", "n": "①" },
//       { "id": "check", "lane": "ai", "label": "ずれを調べる", "tool": "stg-e2e" },
//       { "id": "ok", "lane": "ai", "kind": "decision", "label": "ずれはあるか" },
//       { "id": "end", "lane": "ai", "kind": "end", "label": "取り込み済み" }
//     ],
//     "edges": [
//       { "from": "start", "to": "fix" },
//       { "from": "fix", "to": "check" },
//       { "from": "check", "to": "ok" },
//       { "from": "ok", "to": "end", "label": "いいえ" },
//       { "from": "ok", "to": "fix", "label": "はい", "kind": "return" }
//     ]
//   }
//   - direction: horizontal（担い手が行。左から右へ進む。省くとこれ）・vertical（担い手が列。上から下へ進む）
//   - lanes: id・label・kind（担い手の種類。human 人は青・ai AI は紫・system システムは灰色。担い手の名前の下に、種類の文字も付く）・tone（色を替えるとき）
//   - nodes: id・lane（担い手の id）・kind（start 始点・task 作業・decision 分岐・end 終点。省くと task）・label・
//     tool（作業の上の小さな行。使う道具など）・n（作業の頭の番号。「①」など）・state（tbd で未決の印。黄色の破線の枠）・
//     tone（終点の色。ok 緑・warn 黄・bad 赤・info 青。省くと緑）・step（進む向きの何番目に置くか。1 から数える。省くと自動）
//   - edges: from・to・label（「はい」「いいえ」など）・kind（return で差し戻しの点線）・tone（線の色）
//   - 置き場所は、担い手は lane で決め、進む向きの位置（段）は、線をたどって自動で決める（戻る線は数えない）。同じ担い手の同じ段に 2 つ置かれるときは、あとのものを 1 段ずらす
//   - 名前（label など）は、日英を切り替える資料では {"ja": "…", "en": "…"} で書ける。「\n」で折り返す所を決められる
import {
  DASH, INK, PAPER, SUB_INK, TONES, TONE_NAMES, checkRoutes, cli, escAttr, head, layers, output, pathD, placeLabels, r1, routeLinks, shorten,
  spreadPorts, svgIdOf, text, textWidth, toneOf, wrap, wrapAsk,
} from './diagram.mjs';

const { input, alt, lang, spec, fail, pick } = cli('swimlane.mjs');
const warnings = [];
const warn = msg => warnings.push(msg);
const isPos = v => Number.isInteger(v) && v >= 1;
const KINDS = ['start', 'task', 'decision', 'end'];
const LANE_KINDS = {
  human: { tone: 'key', word: lang === 'en' ? 'Human' : '人' },
  ai: { tone: 'purple', word: 'AI' },
  system: { tone: 'gray', word: lang === 'en' ? 'System' : 'システム' },
};
const WORDS = lang === 'en' ? { tbd: 'TBD' } : { tbd: '未決' };
const horizontal = (spec.direction ?? 'horizontal') === 'horizontal';
if (!['horizontal', 'vertical'].includes(spec.direction ?? 'horizontal')) fail('direction は horizontal か vertical');

// --- 入力を読む ---
const lanes = (spec.lanes ?? []).map((l, i) => {
  const what = `lanes[${i}]（${l.id ?? '?'}）`;
  if (typeof l.id !== 'string' || !l.id) fail(`${what} に id がない`);
  if (l.kind !== undefined && !LANE_KINDS[l.kind]) fail(`${what} の kind は ${Object.keys(LANE_KINDS).join('・')} のどれか`);
  if (l.tone && !TONE_NAMES.includes(l.tone)) fail(`${what} の tone は ${TONE_NAMES.join('・')} のどれか`);
  const label = pick(l.label, `${what} の label`);
  if (!label) fail(`${what} に label がない`);
  return { id: l.id, label, tag: l.kind ? LANE_KINDS[l.kind].word : '', tone: toneOf(l.tone ?? (l.kind ? LANE_KINDS[l.kind].tone : 'key')), index: i, nodes: [] };
});
if (!lanes.length) fail('lanes がない');
const laneById = new Map();
for (const l of lanes) {
  if (laneById.has(l.id)) fail(`id「${l.id}」の担い手が 2 つある`);
  laneById.set(l.id, l);
}
const nodes = (spec.nodes ?? []).map((n, i) => {
  const what = `nodes[${i}]（${n.id ?? '?'}）`;
  if (typeof n.id !== 'string' || !n.id) fail(`${what} に id がない`);
  if (!laneById.has(n.lane)) fail(`${what} の lane「${n.lane}」の担い手がない`);
  const kind = n.kind ?? 'task';
  if (!KINDS.includes(kind)) fail(`${what} の kind は ${KINDS.join('・')} のどれか（省くと task）`);
  if (n.tone && !TONE_NAMES.includes(n.tone)) fail(`${what} の tone は ${TONE_NAMES.join('・')} のどれか`);
  if (n.state !== undefined && n.state !== 'tbd') fail(`${what} の state は tbd だけ`);
  if (n.step !== undefined && !isPos(n.step)) fail(`${what} の step は 1 から数える整数`);
  const label = pick(n.label, `${what} の label`);
  if (!label && kind !== 'start' && kind !== 'end') fail(`${what} に label がない`);
  let tool = pick(n.tool, `${what} の tool`);
  if (n.state === 'tbd') tool = tool ? `${WORDS.tbd}・${tool}` : WORDS.tbd;
  const lane = laneById.get(n.lane);
  const node = { id: n.id, kind, lane, label, tool, n: n.n ?? '', tbd: n.state === 'tbd', toneName: n.tone, step: n.step, outs: [], ins: [] };
  lane.nodes.push(node);
  return node;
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
  if (e.kind !== undefined && e.kind !== 'return') fail(`${what} の kind は return だけ（省くと ふつうの線）`);
  if (e.tone && !TONE_NAMES.includes(e.tone)) fail(`${what} の tone は ${TONE_NAMES.join('・')} のどれか`);
  const l = { from: byId.get(e.from), to: byId.get(e.to), tone: e.tone, ret: e.kind === 'return', label: pick(e.label, `${what} の label`) };
  l.from.outs.push(l);
  l.to.ins.push(l);
  return l;
});

// --- 大きさの決まり（px） ---
const FONT = 14, LH = 20; // ノードと担い手の名前
const SMALL = 12; // 線の名前・道具の行・担い手の種類
const TEXT_MAX = 168; // 作業の名前を折り返す幅
const ASK_MAX = 196; // 分岐の名前を折り返す幅
const PILL_PAD = 14, MARK = 10; // 始点・終点の、左右の余白と印の幅
const PAD = 40; // 担い手の枠と、いちばん大きいノードの間（線を通す道がこの真ん中に入る）
const STEP_GAP = 64; // 段の間（線の名前が入る）
const EDGE_PAD = 28; // 図の端と、最初と最後の段の間
const GAP = 1; // 線の端とノードの枠の間
const BORDER = 'var(--gray-420, #949494)';
const LINE = 'var(--gray-700, #4d4d4d)';
const PALE = 'var(--gray-50, #f2f2f2)';

// --- ノードの大きさ ---
for (const n of nodes) {
  const tone = n.kind === 'end' ? toneOf(n.toneName ?? 'green') : n.tbd ? TONES.yellow : n.lane.tone;
  n.tone = tone;
  if (n.kind === 'task') {
    n.lines = wrap(`${n.n ? `${n.n} ` : ''}${n.label}`, FONT, false, TEXT_MAX);
    const textW = Math.max(...n.lines.map(l => textWidth(l, FONT)), n.tool ? textWidth(n.tool, SMALL, true) : 0);
    n.w = Math.max(96, Math.ceil(textW) + 28);
    n.h = (n.tool ? 20 : 0) + n.lines.length * LH + 18;
  } else if (n.kind === 'decision') {
    n.lines = wrapAsk(n.label, FONT, ASK_MAX);
    n.textW = Math.ceil(Math.max(...n.lines.map(l => textWidth(l, FONT))));
    const th = n.lines.length * LH;
    // ひし形に、文字の四隅が入るようにする（flow.mjs と同じ）
    const b = th / 2 + (n.lines.length > 1 ? 24 : 16);
    const a = (n.textW / 2 + 6) / (1 - (th - 6) / 2 / b);
    n.w = Math.ceil(2 * a);
    n.h = Math.ceil(2 * b);
  } else {
    n.lines = n.label ? wrap(n.label, FONT, n.kind === 'end', TEXT_MAX) : [];
    n.textW = n.lines.length ? Math.ceil(Math.max(...n.lines.map(l => textWidth(l, FONT, n.kind === 'end')))) : 0;
    n.w = PILL_PAD + MARK + (n.textW ? 8 + n.textW : 0) + PILL_PAD + 2;
    n.h = Math.max(28, n.lines.length * LH + 16);
  }
  n.main = horizontal ? n.w : n.h;
  n.cross = horizontal ? n.h : n.w;
}

// --- 段（進む向きの位置） ---
// 戻る線と、差し戻し（kind: return）の線は、段を決めるときに数えない
const forward = edges.filter(l => !l.ret);
const { topo, back } = layers(nodes, forward.map(l => ({ from: l.from.id, to: l.to.id })));
const isBack = l => back.has(`${l.from.id}>${l.to.id}`);
const taken = new Set();
for (const id of topo) {
  const n = byId.get(id);
  const preds = forward.filter(l => l.to === n && !isBack(l)).map(l => l.from.step0);
  let s = n.step !== undefined ? n.step - 1 : preds.length ? Math.max(...preds) + 1 : 0;
  if (n.step === undefined) while (taken.has(`${n.lane.id}:${s}`)) s++;
  else if (taken.has(`${n.lane.id}:${s}`)) fail(`ノード「${n.id}」と、同じ担い手の同じ段（${n.step}）に、ほかのノードがある`);
  taken.add(`${n.lane.id}:${s}`);
  n.step0 = s;
}
const S = Math.max(...nodes.map(n => n.step0)) + 1;

// --- 担い手の枠と段の位置 ---
// 担い手を並べる向き（cross）に、担い手ごとの太さ。進む向き（main）に、段ごとの太さ
const laneThick = lanes.map(l => Math.max(...l.nodes.map(n => n.cross), 0) + 2 * PAD);
const stepThick = Array.from({ length: S }, (_, s) => Math.max(...nodes.filter(n => n.step0 === s).map(n => n.main), 0));
let headSize; // 担い手の名前の枠の大きさ（横向きなら幅、縦向きなら高さ）
if (horizontal) {
  const labelW = Math.max(...lanes.flatMap(l => [...wrap(l.label, FONT, true, 96).map(t => textWidth(t, FONT, true)), l.tag ? textWidth(l.tag, SMALL) : 0]));
  headSize = Math.max(72, Math.ceil(labelW) + 24);
  for (const l of lanes) {
    l.labelLines = wrap(l.label, FONT, true, headSize - 24);
    const need = l.labelLines.length * LH + (l.tag ? 18 : 0) + 16;
    laneThick[l.index] = Math.max(laneThick[l.index], need);
  }
} else {
  for (const l of lanes) laneThick[l.index] = Math.max(laneThick[l.index], 120);
  let rowsNeed = 0;
  for (const l of lanes) {
    l.labelLines = wrap(l.label, FONT, true, laneThick[l.index] - 20);
    rowsNeed = Math.max(rowsNeed, l.labelLines.length * LH + (l.tag ? 18 : 0) + 16);
  }
  headSize = Math.max(48, rowsNeed);
}
// 進む向きの、段の位置
// 隣の段の同じ担い手を結ぶ線に名前があるときは、名前と矢印が入る分だけ、段の間を広げる（縦向きは、名前の高さの分）
const stepGap = Array.from({ length: S }, () => STEP_GAP);
for (const l of edges) {
  if (!l.label || l.from.lane !== l.to.lane || l.to.step0 - l.from.step0 !== 1) continue;
  const need = horizontal ? Math.ceil(textWidth(l.label, SMALL)) + 12 + 8 + 16 : 20 + 8 + 16;
  stepGap[l.from.step0] = Math.max(stepGap[l.from.step0], need);
}
const stepStart = [];
let pos = headSize + EDGE_PAD;
for (let s = 0; s < S; s++) {
  stepStart[s] = pos;
  pos += stepThick[s] + (s < S - 1 ? stepGap[s] : 0);
}
const mainEnd = pos + EDGE_PAD;
// 担い手を並べる向きの、担い手の位置
const laneStart = [];
let cpos = 0;
for (const l of lanes) {
  laneStart[l.index] = cpos;
  cpos += laneThick[l.index];
}
const crossEnd = cpos;
const W = Math.ceil(horizontal ? mainEnd : crossEnd);
const H = Math.ceil(horizontal ? crossEnd : mainEnd);

// 線を通す道（担い手の中の、ノードの上と下の道。段の間の道）
const laneLine = [];
for (const l of lanes) {
  laneLine[2 * l.index] = laneStart[l.index] + PAD / 2;
  laneLine[2 * l.index + 1] = laneStart[l.index] + laneThick[l.index] - PAD / 2;
}
const stepLine = [];
stepLine[0] = headSize + EDGE_PAD / 2;
for (let s = 1; s < S; s++) stepLine[s] = stepStart[s - 1] + stepThick[s - 1] + stepGap[s - 1] / 2;
stepLine[S] = stepStart[S - 1] + stepThick[S - 1] + EDGE_PAD / 2;

for (const n of nodes) {
  const mc = stepStart[n.step0] + stepThick[n.step0] / 2;
  const cc = laneStart[n.lane.index] + laneThick[n.lane.index] / 2;
  n.cx = horizontal ? mc : cc;
  n.cy = horizontal ? cc : mc;
  // 横向きは、担い手を行にして、行を 1 つおきの番号（1, 3, 5…）にする。間の番号は、担い手の境目（太さ 0）
  n.r = horizontal ? 2 * n.lane.index + 1 : n.step0 + 1;
  n.c = horizontal ? n.step0 + 1 : 2 * n.lane.index + 1;
  n.boxes = [{ x: n.cx - n.w / 2 - 6, y: n.cy - n.h / 2 - 6, w: n.w + 12, h: n.h + 12 }];
}
const rowLane = horizontal ? laneLine : stepLine;
const colLane = horizontal ? stepLine : laneLine;

// --- 線の道筋と名前 ---
const side = (n, d) => ({ x: n.cx + d * (n.w / 2 + GAP), y: n.cy });
const end = (n, d) => ({ x: n.cx, y: n.cy + d * (n.h / 2 + GAP) });
const sameKind = (l, t) => l.to === t.to && (l.tone ?? '') === (t.tone ?? '') && l.ret === t.ret;
for (const l of edges) {
  l.labelW = l.label ? Math.ceil(textWidth(l.label, SMALL)) + 12 : 0;
}
routeLinks(edges, {
  nodes, side, end, colLane, rowLane, warn,
  hint: 'step で置き場所を変えるか、担い手の並びを入れ替えるか、線を減らす',
  shareable: sameKind,
});
// ひし形の角に集まる線は、端をずらさない（ずらすと、線の端がひし形の辺から離れるため）
spreadPorts(edges, (l, atStart) => {
  if ((atStart ? l.from : l.to).kind === 'decision') return 'corner';
  return atStart ? null : `${l.to.id}:${l.tone ?? ''}:${l.ret}`;
});
placeLabels(edges, { nodes, at: 'start', size: { w: W, h: H }, warn });
checkRoutes(edges, { warn, shareable: sameKind });

// --- SVG を書く ---
const svgId = svgIdOf('swimlane', input, lang);
const out = [];
out.push(`<svg id="${svgId}" class="swimlane" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">`);

// 担い手の枠と名前
const headRect = l => (horizontal
  ? { x: 0, y: laneStart[l.index], w: headSize, h: laneThick[l.index] }
  : { x: laneStart[l.index], y: 0, w: laneThick[l.index], h: headSize });
for (const l of lanes) {
  const body = horizontal
    ? { x: headSize, y: laneStart[l.index], w: W - headSize, h: laneThick[l.index] }
    : { x: laneStart[l.index], y: headSize, w: laneThick[l.index], h: H - headSize };
  out.push(`<rect x="${r1(body.x)}" y="${r1(body.y)}" width="${r1(body.w)}" height="${r1(body.h)}" fill="none" stroke="${BORDER}" stroke-width="1"/>`);
  const h = headRect(l);
  out.push(`<rect x="${r1(h.x)}" y="${r1(h.y)}" width="${r1(h.w)}" height="${r1(h.h)}" fill="${l.tone.fill}" stroke="${BORDER}" stroke-width="1"/>`);
  const total = l.labelLines.length * LH + (l.tag ? 18 : 0);
  let ty = h.y + (h.h - total) / 2;
  for (const line of l.labelLines) {
    out.push(text(h.x + h.w / 2, ty + 15, line, FONT, ` text-anchor="middle" fill="${INK}" font-weight="700"`));
    ty += LH;
  }
  if (l.tag) out.push(text(h.x + h.w / 2, ty + 13, l.tag, SMALL, ` text-anchor="middle" fill="${l.tone.ink}"`));
}

// 線
const lineColor = l => (l.tone ? toneOf(l.tone).line : LINE);
for (const l of edges) {
  const color = lineColor(l);
  out.push(`<path d="${pathD(shorten(l.pts, false))}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"${l.ret ? ` stroke-dasharray="6 4"` : ''}/>`);
  out.push(head(l.pts.at(-2), l.pts.at(-1), color));
}

// ノード
const lines = (n, cx, color, attrs, from = 0) => {
  let ty = n.cy - (n.lines.length * LH) / 2 + from;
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
    out.push(`<path d="M${r1(n.cx)},${r1(n.cy - b)} L${r1(n.cx + a)},${r1(n.cy)} L${r1(n.cx)},${r1(n.cy + b)} L${r1(n.cx - a)},${r1(n.cy)} Z" fill="${PALE}" stroke="${BORDER}" stroke-width="1.5" stroke-linejoin="round"/>`);
    out.push(...lines(n, n.cx, INK, ''));
  } else if (n.kind === 'task') {
    out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${n.w}" height="${n.h}" rx="8" fill="${n.tone.fill}" stroke="${n.tone.line}" stroke-width="1.5"${n.tbd ? ` stroke-dasharray="${DASH}"` : ''}/>`);
    let ty = top + 8;
    if (n.tool) {
      out.push(text(left + 14, ty + 12, n.tool, SMALL, ` fill="${n.tone.ink}" font-weight="700"`));
      ty += 20;
    }
    for (const line of n.lines) {
      out.push(text(left + 14, ty + 15, line, FONT, ` fill="${INK}"`));
      ty += LH;
    }
  } else {
    // 始点は灰色の円に点、終点は色の円に輪。文字は印の右に置く
    const isEnd = n.kind === 'end', t = isEnd ? n.tone : null;
    out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${n.w}" height="${n.h}" rx="${Math.min(n.h / 2, 18)}" fill="${t ? t.fill : PALE}" stroke="${t ? t.line : BORDER}" stroke-width="1.5"/>`);
    const mx = n.textW ? left + PILL_PAD + MARK / 2 : n.cx;
    out.push(t
      ? `<circle cx="${r1(mx)}" cy="${r1(n.cy)}" r="4.5" fill="none" stroke="${t.line}" stroke-width="2"/>`
      : `<circle cx="${r1(mx)}" cy="${r1(n.cy)}" r="4" fill="${LINE}"/>`);
    if (n.textW) out.push(...lines(n, left + PILL_PAD + MARK + 8 + n.textW / 2, t ? t.ink : INK, t ? ' font-weight="700"' : ''));
  }
}

// 線の名前（線の上に、枠のついた小さなラベルで書く）
for (const l of edges.filter(m => m.label)) {
  const b = l.labelBox, color = lineColor(l);
  out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${b.w}" height="${b.h}" rx="4" fill="${PAPER}" stroke="${color}"/>`);
  out.push(text(b.x + b.w / 2, b.y + 14, l.label, SMALL, ` text-anchor="middle" fill="${l.tone ? toneOf(l.tone).ink : SUB_INK}"`));
}
out.push('</svg>');

output({
  svg: out.join('\n'), width: W, alt, lang, warnings,
  hint: '作業の名前を短くする・担い手を減らす・図を分ける・direction を vertical にする で収まらないかを先に試すこと。',
});
