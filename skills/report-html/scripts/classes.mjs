#!/usr/bin/env node
// このファイルは shared/scripts/classes.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 業務で扱うもの（ビジネスオブジェクト）のクラス図を、JSON で書いたクラスと関係から SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/classes.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - 色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、読み上げの名前も英語にする
//   - 線がほかのクラスの上を通る・同じ道に重なる・交わる・名前や多重度が収まらないなど、配置に無理があるときは、標準エラーに出す（図は出す）
//
// 入力の形（書き方は diagrams/business.md の「クラス図」）:
//   {
//     "groups": [{ "id": "g-main", "label": "開発の変更", "members": ["issue", "pr"] }],
//     "classes": [
//       { "id": "issue", "name": "開発項目の Issue", "attrs": ["番号", "題名"], "at": [1, 1] },
//       { "id": "pr", "name": "PR", "sub": "コードの変更", "attrs": ["番号", "状態"], "at": [1, 2] },
//       { "id": "qa", "name": "QA の確認", "state": "tbd", "attrs": ["残し方は未決"], "at": [2, 2] }
//     ],
//     "relations": [
//       { "from": "issue", "to": "pr", "fromMult": "1", "toMult": "1..*", "label": "持つ" },
//       { "from": "pr", "to": "qa", "kind": "aggregation", "toMult": "0..1" }
//     ]
//   }
//   - classes: name（名前）・sub（名前の上の小さな行。«abstract» など）・attrs（属性の行）・tone（色。省くと key）・
//     state（tbd は未決の印、ref は別の図に定義がある印。どちらも破線の枠になり、「未決」「参照」の文字も付く）・abstract（true で名前を斜体にする）・at（[行, 列]）
//   - relations: from・to・kind・label・fromMult・toMult（元と先の端の多重度）・tbd（true で未決。黄色の破線）
//     kind: association（ただの線。省くとこれ）・arrow（先へ向かう矢印）・aggregation（集約。ひし形が元の側）・composition（コンポジション。塗ったひし形が元の側）・
//           inheritance（継承。元が子で、先が親。三角が先の側）・dependency（依存。破線の矢印）
//   - groups: members に入れたクラスを、名前の付いた破線の枠で囲む。枠の中には、そのまとまりのクラスだけを置く
//   - 置き場所は、ふつうは自動で決める。継承の親・集約の全体が上の段になるよう、段に分けて並べる。
//     自分で決めるときは、すべてのクラスに "at": [行, 列]（1 から数える）を書く
//   - 名前（name など）は、日英を切り替える資料では {"ja": "…", "en": "…"} で書ける
import {
  DASH, INK, PAPER, SUB_INK, TONE_NAMES, checkRoutes, cli, escAttr, extent, head, layers, output, pathD, placeLabels, r1, routeLinks, shorten, spreadPorts,
  svgIdOf, text, textWidth, toneOf, toSegs, wrap, hitsBox, boxesMeet,
} from './diagram.mjs';

const { input, alt, lang, spec, fail, pick } = cli('classes.mjs');
const warnings = [];
const warn = msg => warnings.push(msg);
const isPos = v => Number.isInteger(v) && v >= 1;
const KINDS = ['association', 'arrow', 'aggregation', 'composition', 'inheritance', 'dependency'];
const STATES = ['tbd', 'ref'];
const WORDS = lang === 'en' ? { tbd: 'TBD', ref: 'See other figure' } : { tbd: '未決', ref: '参照' };

// --- 入力を読む ---
const classes = (spec.classes ?? []).map((c, i) => {
  const what = `classes[${i}]（${c.id ?? '?'}）`;
  if (typeof c.id !== 'string' || !c.id) fail(`${what} に id がない`);
  if (c.tone && !TONE_NAMES.includes(c.tone)) fail(`${what} の tone は ${TONE_NAMES.join('・')} のどれか`);
  if (c.state !== undefined && !STATES.includes(c.state)) fail(`${what} の state は ${STATES.join('・')} のどれか`);
  if (c.at !== undefined && (!Array.isArray(c.at) || c.at.length !== 2 || !c.at.every(isPos))) fail(`${what} の at は [行, 列]（1 から数える整数）で書く`);
  const name = pick(c.name, `${what} の name`);
  if (!name) fail(`${what} に name がない`);
  const attrs = (c.attrs ?? []).map((a, j) => pick(a, `${what} の attrs[${j}]`));
  let sub = pick(c.sub, `${what} の sub`);
  if (c.state) sub = sub ? `${WORDS[c.state]}・${sub}` : WORDS[c.state];
  const tone = c.state === 'tbd' ? 'yellow' : c.state === 'ref' ? 'gray' : (c.tone ?? 'key');
  return { id: c.id, name, sub, attrs, tone: toneOf(tone), dashed: Boolean(c.state), abstract: Boolean(c.abstract), at: c.at, group: null };
});
if (!classes.length) fail('classes がない');
const byId = new Map();
for (const c of classes) {
  if (byId.has(c.id)) fail(`id「${c.id}」のクラスが 2 つある`);
  byId.set(c.id, c);
}
const relations = (spec.relations ?? []).map((e, i) => {
  const what = `relations[${i}]`;
  if (!byId.has(e.from)) fail(`${what} の元「${e.from}」のクラスがない`);
  if (!byId.has(e.to)) fail(`${what} の先「${e.to}」のクラスがない`);
  if (e.from === e.to) fail(`${what} は、元と先が同じクラス`);
  const kind = e.kind ?? 'association';
  if (!KINDS.includes(kind)) fail(`${what} の kind は ${KINDS.join('・')} のどれか（省くと association）`);
  let label = pick(e.label, `${what} の label`);
  if (e.tbd) label = label ? `${label}（${WORDS.tbd}）` : WORDS.tbd;
  return {
    from: byId.get(e.from), to: byId.get(e.to), kind, label, tbd: Boolean(e.tbd),
    fromMult: pick(e.fromMult, `${what} の fromMult`), toMult: pick(e.toMult, `${what} の toMult`),
  };
});
const groups = (spec.groups ?? []).map((g, i) => {
  const what = `groups[${i}]（${g.id ?? '?'}）`;
  const label = pick(g.label, `${what} の label`);
  if (!label) fail(`${what} に label がない`);
  if (!Array.isArray(g.members) || !g.members.length) fail(`${what} に members がない`);
  const members = g.members.map(id => {
    if (!byId.has(id)) fail(`${what} の members「${id}」のクラスがない`);
    const c = byId.get(id);
    if (c.group) fail(`クラス「${id}」が、2 つのまとまり（${c.group.id}・${g.id}）に入っている`);
    return c;
  });
  const group = { id: g.id ?? `group-${i + 1}`, label, members };
  for (const c of members) c.group = group;
  return group;
});

// --- 大きさの決まり（px） ---
const NAME = 15, ATTR = 14, SUB = 12, SMALL = 12; // 文字の大きさ（名前・属性・名前の上の行・線の名前と多重度）
const LH = 20; // 行の高さ
const NAME_MAX = 240, ATTR_MAX = 260; // 折り返す幅
const GAP = 1; // 線の端と枠の間
const MARGIN = 20; // 図の外周
const BASE_GAP = 56; // 列・行の間
const GP = 14; // まとまりの枠と、中のクラスの間
const GL = 26; // まとまりの名前の行の高さ

// --- クラスの大きさ ---
for (const c of classes) {
  c.nameLines = wrap(c.name, NAME, true, NAME_MAX);
  c.attrLines = c.attrs.map(a => wrap(a, ATTR, false, ATTR_MAX));
  const nameW = Math.max(...c.nameLines.map(l => textWidth(l, NAME, true)));
  const attrW = Math.max(0, ...c.attrLines.flat().map(l => textWidth(l, ATTR)));
  const subW = c.sub ? textWidth(c.sub, SUB) : 0;
  c.w = Math.max(96, Math.ceil(Math.max(nameW, subW) + 32), Math.ceil(attrW + 28));
  c.headH = (c.sub ? 18 : 0) + c.nameLines.length * LH + 14;
  const attrRows = c.attrLines.flat().length;
  c.h = c.headH + (attrRows ? attrRows * LH + 14 : 0);
}

// --- 置き場所 ---
if (classes.some(c => c.at) && !classes.every(c => c.at)) fail('at は、すべてのクラスに書くか、すべて省く（省くと自動で置く）');
if (classes.every(c => c.at)) {
  for (const c of classes) [c.r, c.c] = c.at;
} else {
  // 上の段に置くクラスを元にした向きの線にそろえる（継承は親が上。集約・コンポジションは全体が上）
  const down = relations.map(l => (l.kind === 'inheritance' ? { from: l.to.id, to: l.from.id } : { from: l.from.id, to: l.to.id }));
  const { rank, order } = layers(classes, down, { group: c => c.group?.id ?? null });
  for (const c of classes) {
    c.r = rank.get(c.id) + 1;
    c.c = order.get(c.id) + 1;
  }
}
for (const c of classes) {
  const other = classes.find(m => m !== c && m.r === c.r && m.c === c.c);
  if (other) fail(`クラス「${c.id}」と「${other.id}」が、同じセル（${c.r} 行 ${c.c} 列）にある`);
}

const R = Math.max(...classes.map(c => c.r));
const C = Math.max(...classes.map(c => c.c));
const colW = Array(C + 2).fill(0);
const rowH = Array(R + 2).fill(0);
for (const c of classes) {
  colW[c.c] = Math.max(colW[c.c], c.w);
  rowH[c.r] = Math.max(rowH[c.r], c.h);
}
// まとまりが占める行・列。まとまりの枠の分の余白を、行と列の間に足す
for (const g of groups) {
  g.r1 = Math.min(...g.members.map(m => m.r));
  g.r2 = Math.max(...g.members.map(m => m.r));
  g.c1 = Math.min(...g.members.map(m => m.c));
  g.c2 = Math.max(...g.members.map(m => m.c));
  for (const c of classes) {
    if (c.group !== g && c.r >= g.r1 && c.r <= g.r2 && c.c >= g.c1 && c.c <= g.c2) {
      warn(`クラス「${c.id}」が、まとまり「${g.label}」の枠の中にある（まとまりのクラスは、行 ${g.r1}〜${g.r2}・列 ${g.c1}〜${g.c2} に置いてある）。at で置き場所を変える`);
    }
  }
}
const padBefore = (axis, i) => groups.reduce((m, g) => Math.max(m, g[`${axis}1`] === i ? GP + (axis === 'r' ? GL : 0) : 0), 0);
const padAfter = (axis, i) => groups.reduce((m, g) => Math.max(m, g[`${axis}2`] === i ? GP : 0), 0);
// 隣のクラスを結ぶ線に名前があるときは、名前と多重度が入る分だけ、行・列の間を広げる
for (const l of relations) l.labelW = l.label ? Math.ceil(textWidth(l.label, SMALL)) + 12 : 0;
const labelNeed = (axis, i) => relations.reduce((m, l) => {
  if (!l.label) return m;
  const [a, b] = axis === 'r' ? [l.from.r, l.to.r] : [l.from.c, l.to.c];
  const [o, p] = axis === 'r' ? [l.from.c, l.to.c] : [l.from.r, l.to.r];
  if (o !== p || Math.min(a, b) !== i - 1 || Math.max(a, b) !== i) return m;
  return Math.max(m, axis === 'r' ? 60 : l.labelW + 56);
}, 0);
const x = [], y = [], colLane = [], rowLane = [];
const topPad = padBefore('r', 1), leftPad = padBefore('c', 1);
x[1] = MARGIN + leftPad;
for (let c = 2; c <= C; c++) x[c] = x[c - 1] + colW[c - 1] + Math.max(BASE_GAP, padAfter('c', c - 1) + padBefore('c', c) + Math.max(40, labelNeed('c', c)));
y[1] = MARGIN + topPad;
for (let r = 2; r <= R; r++) y[r] = y[r - 1] + rowH[r - 1] + Math.max(BASE_GAP, padAfter('r', r - 1) + padBefore('r', r) + Math.max(40, labelNeed('r', r)));
const W = Math.ceil(x[C] + colW[C] + padAfter('c', C) + MARGIN);
const H = Math.ceil(y[R] + rowH[R] + padAfter('r', R) + MARGIN);
colLane[0] = (x[1] - leftPad) / 2;
for (let c = 1; c < C; c++) colLane[c] = (x[c] + colW[c] + padAfter('c', c) + x[c + 1] - padBefore('c', c + 1)) / 2;
colLane[C] = (x[C] + colW[C] + padAfter('c', C) + W) / 2;
rowLane[0] = (y[1] - topPad) / 2;
for (let r = 1; r < R; r++) rowLane[r] = (y[r] + rowH[r] + padAfter('r', r) + y[r + 1] - padBefore('r', r + 1)) / 2;
rowLane[R] = (y[R] + rowH[R] + padAfter('r', R) + H) / 2;
for (const c of classes) {
  c.cx = x[c.c] + colW[c.c] / 2;
  c.cy = y[c.r] + rowH[c.r] / 2; // 同じ行のクラスは、真ん中をそろえる（横の線がまっすぐ通る）
  c.boxes = [{ x: c.cx - c.w / 2 - 6, y: c.cy - c.h / 2 - 6, w: c.w + 12, h: c.h + 12 }];
}
// まとまりの枠
const frames = groups.map(g => {
  const l = Math.min(...g.members.map(m => m.cx - m.w / 2)) - GP;
  const t = Math.min(...g.members.map(m => m.cy - m.h / 2)) - GP - GL;
  const rgt = Math.max(...g.members.map(m => m.cx + m.w / 2)) + GP;
  const b = Math.max(...g.members.map(m => m.cy + m.h / 2)) + GP;
  const labelW = Math.ceil(textWidth(g.label, 13, true)) + 8;
  const right = Math.max(rgt, l + labelW + 16);
  const frame = { g, x: l, y: t, w: right - l, h: b - t, label: { x: l + 10, y: t + 4, w: labelW, h: 18 } };
  if (right > rgt) warn(`まとまり「${g.label}」の名前が、枠より長い。名前を短くするか、クラスを横に離す`);
  return frame;
});
for (const [i, f] of frames.entries()) {
  for (const o of frames.slice(i + 1)) {
    if (boxesMeet(f, o)) warn(`まとまり「${f.g.label}」と「${o.g.label}」の枠が重なっている。at で置き場所を変える`);
  }
}

// --- 線の道筋 ---
const end = (c, d) => ({ x: c.cx, y: c.cy + d * (c.h / 2 + GAP) });
const side = (c, d) => ({ x: c.cx + d * (c.w / 2 + GAP), y: c.cy });
// 線が避ける所: まとまりの名前と、枠の線（名前の箱が枠の線の上にのらないように）
const avoid = frames.flatMap(f => [
  { box: f.label, cost: 200 },
  ...[
    { x: f.x - 3, y: f.y - 3, w: f.w + 6, h: 6 }, { x: f.x - 3, y: f.y + f.h - 3, w: f.w + 6, h: 6 },
    { x: f.x - 3, y: f.y - 3, w: 6, h: f.h + 6 }, { x: f.x + f.w - 3, y: f.y - 3, w: 6, h: f.h + 6 },
  ].map(box => ({ box, cost: 0, label: 300 })),
]);
// 継承は、同じ親へ向かう線を 1 本にまとめる
const merges = (l, t) => l.kind === 'inheritance' && t.kind === 'inheritance' && l.to === t.to;
// 継承は、親の上下の辺に付ける（親の下に子を並べる、ふつうの形）。近い線から先に道を決める（近い線がまっすぐ通れるように）
const dist = l => Math.abs(l.from.cx - l.to.cx) + Math.abs(l.from.cy - l.to.cy);
routeLinks([...relations].sort((a, b) => dist(a) - dist(b)), {
  nodes: classes, side, end, colLane, rowLane, avoid: avoid.filter(a => a.cost), warn,
  hint: 'すべてのクラスに at を書いて置き場所を決めるか、関係を減らす',
  shareable: merges,
  extra: (l, pts) => (l.kind === 'inheritance' && pts.at(-1).x !== pts.at(-2).x ? 60 : 0),
});
spreadPorts(relations, (l, atStart) => (!atStart && l.kind === 'inheritance' ? `${l.to.id}:inheritance` : null));
checkRoutes(relations, { warn, shareable: merges });

// --- 関係の端の印（三角・ひし形・矢印）と多重度 ---
const TRI = 14, DIA = 18;
const SYMBOLS = { inheritance: ['to', TRI], aggregation: ['from', DIA], composition: ['from', DIA], arrow: ['to', 8], dependency: ['to', 8] };
const unit = (a, b) => ({ x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) });
for (const l of relations) {
  const p = l.pts, k = p.length;
  l.line = p.map(q => ({ ...q }));
  const sym = SYMBOLS[l.kind];
  if (!sym) continue;
  const [which, len] = sym;
  const [i, j] = which === 'from' ? [0, 1] : [k - 1, k - 2];
  // 線を、印の手前で止める
  const u = unit(p[i], p[j]);
  l.line[i] = { x: p[i].x + u.x * (len - (l.kind === 'arrow' || l.kind === 'dependency' ? 1 : 0)), y: p[i].y + u.y * (len - (l.kind === 'arrow' || l.kind === 'dependency' ? 1 : 0)) };
}
// 多重度は、線の端の近くで、ほかのものと重ならない所に置く
const taken = frames.map(f => f.label);
const allSegs = relations.flatMap(l => toSegs(l.pts).map(s => ({ ...s, link: l })));
const multText = [];
for (const l of relations) {
  for (const atStart of [true, false]) {
    const m = atStart ? l.fromMult : l.toMult;
    if (!m) continue;
    const p = l.pts, k = p.length;
    const [a, b] = atStart ? [p[0], p[1]] : [p[k - 1], p[k - 2]];
    const u = unit(a, b);
    const sym = SYMBOLS[l.kind];
    const symLen = sym && sym[0] === (atStart ? 'from' : 'to') ? sym[1] : 0;
    const w = Math.ceil(textWidth(m, SMALL)) + 4, h = 16;
    const cands = [];
    if (u.x) {
      // 横に出る線: 線の上か下に置く
      const bx = u.x > 0 ? a.x + symLen + 4 : a.x - symLen - 4 - w;
      for (const dy of [-1, 1]) cands.push({ x: bx, y: dy < 0 ? a.y - h - 1 : a.y + 2, w, h });
    } else {
      // 縦に出る線: 線の左か右に置く
      const by = u.y > 0 ? a.y + symLen + 2 : a.y - symLen - 2 - h;
      for (const dx of [1, -1]) cands.push({ x: dx > 0 ? a.x + 4 : a.x - 4 - w, y: by, w, h });
    }
    let best = null;
    for (const box of cands) {
      let bad = 0;
      for (const c of classes) if (boxesMeet(box, { x: c.cx - c.w / 2, y: c.cy - c.h / 2, w: c.w, h: c.h })) bad += 1000;
      for (const t of taken) if (boxesMeet(box, t)) bad += 1000;
      for (const s of allSegs) if (hitsBox(s, box)) bad += 100;
      if (!best || bad < best.bad) best = { box, bad };
    }
    if (best.bad >= 100) warn(`線「${l.from.id} → ${l.to.id}」の端の多重度「${m}」が、ほかの線かクラスと重なる。クラスを離す`);
    taken.push(best.box);
    multText.push({ box: best.box, m, anchor: 'start' });
  }
}

// 線の名前は、多重度と重ならない所に置く
placeLabels(relations, { nodes: classes, avoid: [...avoid.map(a => ({ box: a.box })), ...multText.map(t => ({ box: t.box }))], at: 'middle', warn });
// 外周の道を通る線の名前と多重度が図の外に出るときは、図の範囲を広げる
const view = extent({ w: W, h: H }, [...relations.filter(l => l.labelBox).map(l => l.labelBox), ...multText.map(t => t.box), ...frames]);

// --- SVG を書く ---
const svgId = svgIdOf('classes', input, lang);
const out = [];
out.push(`<svg id="${svgId}" class="classes" width="${view.w}" height="${view.h}" viewBox="${view.x} ${view.y} ${view.w} ${view.h}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">`);

// まとまりの枠
for (const f of frames) {
  out.push(`<rect x="${r1(f.x)}" y="${r1(f.y)}" width="${r1(f.w)}" height="${r1(f.h)}" rx="8" fill="none" stroke="var(--gray-420, #949494)" stroke-width="1.5" stroke-dasharray="2 4" stroke-linecap="round"/>`);
  out.push(text(f.label.x, f.label.y + 13, f.g.label, 13, ` fill="${SUB_INK}" font-weight="700"`));
}

// 関係の線と端の印
const lineColor = l => (l.tbd ? toneOf('yellow').line : 'var(--gray-800, #333333)');
for (const l of relations) {
  const color = lineColor(l);
  const dash = l.tbd || l.kind === 'dependency' ? ` stroke-dasharray="${DASH}"` : '';
  out.push(`<path d="${pathD(l.line)}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"${dash}/>`);
  const p = l.pts, k = p.length;
  if (l.kind === 'arrow' || l.kind === 'dependency') out.push(head(p[k - 2], p[k - 1], color));
  if (l.kind === 'inheritance') {
    const tip = p[k - 1], u = unit(p[k - 1], p[k - 2]), n = { x: -u.y, y: u.x };
    const bx = tip.x + u.x * TRI, by = tip.y + u.y * TRI;
    out.push(`<path d="M${r1(tip.x)},${r1(tip.y)} L${r1(bx + n.x * 7)},${r1(by + n.y * 7)} L${r1(bx - n.x * 7)},${r1(by - n.y * 7)} Z" fill="${PAPER}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`);
  }
  if (l.kind === 'aggregation' || l.kind === 'composition') {
    const tip = p[0], u = unit(p[0], p[1]), n = { x: -u.y, y: u.x };
    const mx = tip.x + u.x * DIA / 2, my = tip.y + u.y * DIA / 2, ex = tip.x + u.x * DIA, ey = tip.y + u.y * DIA;
    out.push(`<path d="M${r1(tip.x)},${r1(tip.y)} L${r1(mx + n.x * 5)},${r1(my + n.y * 5)} L${r1(ex)},${r1(ey)} L${r1(mx - n.x * 5)},${r1(my - n.y * 5)} Z" fill="${l.kind === 'composition' ? color : PAPER}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`);
  }
}

// クラス
for (const c of classes) {
  const left = c.cx - c.w / 2, top = c.cy - c.h / 2;
  const dash = c.dashed ? ` stroke-dasharray="${DASH}"` : '';
  out.push(`<rect x="${r1(left)}" y="${r1(top)}" width="${c.w}" height="${c.h}" rx="6" fill="${c.tone.fill}" stroke="${c.tone.line}" stroke-width="1.5"${dash}/>`);
  let ty = top + 4;
  if (c.sub) {
    out.push(text(c.cx, ty + 12, c.sub, SUB, ` text-anchor="middle" fill="${c.tone.ink}"`));
    ty += 18;
  }
  for (const line of c.nameLines) {
    out.push(text(c.cx, ty + 16, line, NAME, ` text-anchor="middle" fill="${INK}" font-weight="700"${c.abstract ? ' font-style="italic"' : ''}`));
    ty += LH;
  }
  if (c.attrLines.length) {
    out.push(`<line x1="${r1(left)}" y1="${r1(top + c.headH)}" x2="${r1(left + c.w)}" y2="${r1(top + c.headH)}" stroke="${c.tone.line}" stroke-width="1"/>`);
    let ay = top + c.headH + 7;
    for (const lines of c.attrLines) {
      for (const line of lines) {
        out.push(text(left + 14, ay + 15, line, ATTR, ` fill="${INK}"`));
        ay += LH;
      }
    }
  }
}

// 線の名前と多重度
for (const l of relations.filter(m => m.label)) {
  const b = l.labelBox, color = lineColor(l);
  out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${b.w}" height="${b.h}" rx="4" fill="${PAPER}" stroke="${color}"/>`);
  out.push(text(b.x + b.w / 2, b.y + 14, l.label, SMALL, ` text-anchor="middle" fill="${l.tbd ? toneOf('yellow').ink : SUB_INK}"`));
}
for (const t of multText) out.push(text(t.box.x + 2, t.box.y + 12, t.m, SMALL, ` fill="${SUB_INK}"`));
out.push('</svg>');

output({
  svg: out.join('\n'), width: view.w, alt, lang, warnings,
  hint: 'クラスの属性を減らす・列を減らす・図を分ける で収まらないかを先に試すこと。',
});
