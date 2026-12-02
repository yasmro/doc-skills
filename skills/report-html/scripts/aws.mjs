#!/usr/bin/env node
// このファイルは shared/scripts/aws.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// AWS の構成図を、JSON で書いた配置から SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/aws.mjs <入力.json> "<代替テキスト>" [--lang ja|en]
//         node scripts/aws.mjs --list   （使えるアイコンの名前と、まとまり・目立たせ方・線の種類を出す）
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - アイコンは、AWS 公式のアイコン（scripts/aws-icons.mjs）を、色と形を変えずに埋め込む
//   - まとまりの枠・線・文字の色はトークン（var(--…)）で書くので、ダークモードでは図も暗い配色になる。
//     AWS の外のもの（利用者など）のアイコンと AWS Cloud のロゴは、明るい背景用と暗い背景用を重ねて置き、配色に合う方だけを出す
//   - --lang en: 英語の図にする。名前を {"ja": "…", "en": "…"} で書いた所は en を使い、凡例・バッジ・読み上げの名前も英語にする
//   - 線がほかのノードの上を通る・文字が線の区間に収まらないなど、配置に無理があるときは、標準エラーに出す（図は出す）
//
// 入力の形（書き方は svg-guidelines.md の「AWS の構成図」）:
//   {
//     "groups": [{ "label": "AWS アカウント（本番）", "kind": "account", "area": [1, 1, 2, 3] }],
//     "nodes": [{ "id": "api", "icon": "lambda", "label": "API", "sub": "Lambda", "at": [1, 2], "tone": "new" }],
//     "links": [["user", "api", { "label": "① 申し込む" }], ["api", "db", { "kind": "store" }]]
//   }
//   - at は [行, 列]。area は [始めの行, 始めの列, 終わりの行, 終わりの列]。どちらも 1 から数え、終わりの行と列も含む
//   - まとまりは、同じ範囲か内側の範囲に置いたものが入れ子になる（同じ範囲なら、後に書いた方が内側）。一部だけ重ねることはできない
//   - 名前（label・sub）は、日英を切り替える資料では {"ja": "…", "en": "…"} で書ける
import { AWS_ICONS } from './aws-icons.mjs';
import {
  ARROW, LABEL_H, cli, escAttr, head, output, pathD, placeLabels, r1, routeLinks, shorten, spreadPorts, svgIdOf, text, textWidth, wrap,
} from './diagram.mjs';

// まとまり（groups の kind）。色は AWS のアイコンの決まり（AWS Architecture Icons）の色で、tokens.css の --aws-… で指す
const KINDS = {
  cloud: { icon: 'group-cloud', color: 'var(--aws-cloud, #242f3e)' },
  account: { icon: 'group-account', color: 'var(--aws-account, #e7157b)' },
  region: { icon: 'group-region', color: 'var(--aws-region, #00a4a6)', dash: true },
  az: { color: 'var(--aws-region, #00a4a6)', dash: true },
  vpc: { icon: 'group-vpc', color: 'var(--aws-vpc, #8c4fff)' },
  public: { icon: 'group-public-subnet', color: 'var(--aws-public, #7aa116)', tint: true },
  private: { icon: 'group-private-subnet', color: 'var(--aws-private, #00a4a6)', tint: true },
  asg: { icon: 'group-asg', color: 'var(--aws-asg, #ed7100)', dash: true },
  datacenter: { icon: 'group-datacenter', color: 'var(--aws-datacenter, #7d8998)' },
  external: { color: 'var(--gray-420, #949494)', dash: true },
  plain: { color: 'var(--gray-420, #949494)' }, // kind を省いたとき
};
// ノードの目立たせ方（nodes の tone）。色だけで伝えないよう、バッジの文字も付ける（focus はバッジなし。badge で文字を変えられる）
const TONES = {
  new: { fill: 'var(--green-50, #e6f5ec)', line: 'var(--green-900, #115a36)', badge: { ja: '新規', en: 'New' } },
  change: { fill: 'var(--yellow-50, #fbf5e0)', line: 'var(--yellow-1100, #6e5600)', badge: { ja: '変更', en: 'Changed' } },
  remove: { fill: 'var(--red-50, #fdeeee)', line: 'var(--red-1000, #a90000)', badge: { ja: '廃止', en: 'Removed' } },
  focus: { fill: 'var(--key-50, #e8f1fe)', line: 'var(--key-900, #0017c1)' },
};
// 線（links の kind）。色と線の形の両方で見分ける
const LINKS = {
  flow: { color: 'var(--key-900, #0017c1)', legend: { ja: 'データの流れ', en: 'Data flow' } },
  store: { color: 'var(--gray-600, #666666)', dash: '5 4', legend: { ja: '読み書き（データベース・保存先）', en: 'Reads and writes (databases, storage)' } },
};

if (process.argv[2] === '--list') {
  const names = Object.entries(AWS_ICONS).filter(([k]) => !k.startsWith('group-'));
  const pad = Math.max(...names.map(([k]) => k.length)) + 2;
  console.log('アイコン（nodes の icon に書く名前）:');
  for (const [k, v] of names) console.log(`  ${k.padEnd(pad)}${v.title}${v.light ? '（明るい配色と暗い配色で別のアイコン）' : ''}`);
  console.log(`まとまり（groups の kind）: ${Object.keys(KINDS).filter(k => k !== 'plain').join('・')}（省くと灰色の枠だけ）`);
  console.log(`目立たせ方（nodes の tone）: ${Object.entries(TONES).map(([k, t]) => `${k}（${t.badge ? `バッジ「${t.badge.ja}」` : 'バッジなし'}）`).join('・')}`);
  console.log(`線（links の kind）: flow（${LINKS.flow.legend.ja}。実線。省くとこれ）・store（${LINKS.store.legend.ja}。破線）`);
  process.exit(0);
}

const { input, alt, lang, spec, fail, pick } = cli('aws.mjs', ['node scripts/aws.mjs --list']);
const warnings = [];
const warn = msg => warnings.push(msg);
const isPos = v => Number.isInteger(v) && v >= 1;

// --- 入力を読む ---
const nodes = (spec.nodes ?? []).map((n, i) => {
  const what = `nodes[${i}]（${n.id ?? '?'}）`;
  if (typeof n.id !== 'string' || !n.id) fail(`${what} に id がない`);
  if (!AWS_ICONS[n.icon] || n.icon.startsWith('group-')) {
    const near = Object.keys(AWS_ICONS).filter(k => !k.startsWith('group-') && n.icon && (k.includes(String(n.icon).toLowerCase()) || String(n.icon).toLowerCase().includes(k)));
    fail(`${what} の icon「${n.icon}」がない。${near.length ? `近いもの: ${near.join('・')}。` : ''}使える名前は node scripts/aws.mjs --list で出る`);
  }
  if (!Array.isArray(n.at) || n.at.length !== 2 || !n.at.every(isPos)) fail(`${what} の at は [行, 列]（1 から数える整数）で書く`);
  if (n.tone && !TONES[n.tone]) fail(`${what} の tone は ${Object.keys(TONES).join('・')} のどれか`);
  const label = pick(n.label, `${what} の label`);
  if (!label) fail(`${what} に label がない`);
  return {
    id: n.id, icon: n.icon, r: n.at[0], c: n.at[1], tone: n.tone,
    label, sub: pick(n.sub, `${what} の sub`),
    badge: n.badge != null ? pick(n.badge, `${what} の badge`) : (TONES[n.tone]?.badge?.[lang] ?? ''),
  };
});
const byId = new Map();
for (const n of nodes) {
  if (byId.has(n.id)) fail(`id「${n.id}」のノードが 2 つある`);
  byId.set(n.id, n);
  const other = nodes.find(m => m !== n && m.r === n.r && m.c === n.c);
  if (other) fail(`ノード「${n.id}」と「${other.id}」が、同じます目（${n.r} 行 ${n.c} 列）にある`);
}

const groups = (spec.groups ?? []).map((g, i) => {
  const what = `groups[${i}]`;
  if (!Array.isArray(g.area) || g.area.length !== 4 || !g.area.every(isPos)) fail(`${what} の area は [始めの行, 始めの列, 終わりの行, 終わりの列]（1 から数える整数）で書く`);
  const [r1, c1, r2, c2] = g.area;
  if (r2 < r1 || c2 < c1) fail(`${what} の area は、終わりの行と列を始めより後にする: ${JSON.stringify(g.area)}`);
  if (g.kind && (!KINDS[g.kind] || g.kind === 'plain')) fail(`${what} の kind は ${Object.keys(KINDS).filter(k => k !== 'plain').join('・')} のどれか（省くと灰色の枠だけ）`);
  const label = pick(g.label, `${what} の label`);
  if (!label) fail(`${what} に label がない`);
  return { index: i, r1, c1, r2, c2, kind: g.kind ?? 'plain', label };
});
const sameArea = (a, b) => a.r1 === b.r1 && a.c1 === b.c1 && a.r2 === b.r2 && a.c2 === b.c2;
// h が g の内側か（同じ範囲なら、後に書いた方が内側）
const inside = (h, g) => h !== g && h.r1 >= g.r1 && h.c1 >= g.c1 && h.r2 <= g.r2 && h.c2 <= g.c2 && (!sameArea(h, g) || h.index > g.index);
for (const g of groups) {
  for (const h of groups) {
    if (g.index >= h.index) continue;
    const meet = g.r1 <= h.r2 && h.r1 <= g.r2 && g.c1 <= h.c2 && h.c1 <= g.c2;
    if (meet && !inside(h, g) && !inside(g, h)) fail(`まとまり「${g.label}」と「${h.label}」が一部だけ重なっている。片方をもう片方の内側に入れるか、離す`);
  }
}

const links = (spec.links ?? []).map((l, i) => {
  const what = `links[${i}]`;
  if (!Array.isArray(l) || l.length < 2) fail(`${what} は ["元の id", "先の id", { … }] で書く`);
  const [from, to, opt = {}] = l;
  if (!byId.has(from)) fail(`${what} の元「${from}」のノードがない`);
  if (!byId.has(to)) fail(`${what} の先「${to}」のノードがない`);
  if (from === to) fail(`${what} は、元と先が同じノード`);
  if (opt.kind && !LINKS[opt.kind]) fail(`${what} の kind は ${Object.keys(LINKS).join('・')} のどれか`);
  return { from: byId.get(from), to: byId.get(to), kind: opt.kind ?? 'flow', both: !!opt.both, label: pick(opt.label, `${what} の label`) };
});
if (!nodes.length) fail('nodes がない');

// --- 大きさの決まり（px） ---
const ICON = 48; // ノードのアイコン
const GROUP_ICON = 24; // まとまりの名前の左のアイコン
const LABEL = { size: 14, lh: 20 }; // ノードの名前（太字）
const SUB = { size: 12, lh: 16 }; // ノードの説明
const SMALL = 12; // 線の名前・凡例・バッジ
const TEXT_MAX = 152; // ノードの名前と説明を折り返す幅
const CELL_PAD = 8; // ます目の左右の余白
const COL_MIN = 96; // ます目の幅の最小
const ROW_MIN = ICON + 6 + LABEL.lh;
const COL_GAP = 40; // ます目の間（まとまりの枠がないとき）
const ROW_GAP = 40;
const LANE = 24; // まとまりの枠と枠の間に空ける、線を通す道
const HEADER = 40; // まとまりの上の、名前を書く帯
const PAD = 16; // まとまりの左右と下の余白（入れ子 1 段ごと）
const MARGIN = 20; // 図の外周
const TONE_PAD = 8; // 目立たせたノードの、色の背景の余白
const GAP = 4; // 線の端とアイコンの間
const BADGE_H = 18; // バッジの高さ

// --- ノードの大きさ ---
for (const n of nodes) {
  n.lines = wrap(n.label, LABEL.size, true, TEXT_MAX);
  n.subLines = n.sub ? wrap(n.sub, SUB.size, false, TEXT_MAX) : [];
  // バッジは、名前と説明の下に置く（アイコンの横に置くと、ます目が広がるため）
  n.badgeW = n.badge ? Math.ceil(textWidth(n.badge, SMALL, true)) + 12 : 0;
  n.textW = Math.ceil(Math.max(n.badgeW, ...n.lines.map(l => textWidth(l, LABEL.size, true)), ...n.subLines.map(l => textWidth(l, SUB.size))));
  n.w = Math.max(ICON, n.textW);
  n.h = ICON + 6 + n.lines.length * LABEL.lh + (n.subLines.length ? 2 + n.subLines.length * SUB.lh : 0) + (n.badge ? 6 + BADGE_H : 0);
}
for (const g of groups) {
  g.textW = Math.ceil(textWidth(g.label, LABEL.size, true));
  g.needW = (KINDS[g.kind].icon ? GROUP_ICON + 8 : 10) + g.textW + 12;
}
for (const l of links) l.labelW = l.label ? Math.ceil(textWidth(l.label, SMALL)) + 12 : 0;

const R = Math.max(...nodes.map(n => n.r), ...groups.map(g => g.r2));
const C = Math.max(...nodes.map(n => n.c), ...groups.map(g => g.c2));
const colW = Array(C + 2).fill(COL_MIN);
const rowH = Array(R + 2).fill(ROW_MIN);
for (const n of nodes) {
  colW[n.c] = Math.max(colW[n.c], n.w + 2 * CELL_PAD);
  rowH[n.r] = Math.max(rowH[n.r], n.h);
}
const colExtra = Array(C + 2).fill(0); // 列 c と c+1 の間に足す幅（線の名前を収めるため）
const rowExtra = Array(R + 2).fill(0);

// --- まとまりの入れ子 ---
// 同じ辺にそろった内側のまとまりの数だけ、外側のまとまりの枠を外へ出す（上は名前の帯、左右と下は余白）
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
for (const g of groups) {
  const inner = groups.filter(h => inside(h, g));
  // 辺に沿ったます目ごとに、その辺にそろった内側のまとまりを数え、いちばん多い所に合わせる
  const stacked = (cells, pred) => Math.max(0, ...cells.map(k => inner.filter(h => pred(h, k)).length));
  g.top = 1 + stacked(range(g.c1, g.c2), (h, c) => h.r1 === g.r1 && h.c1 <= c && c <= h.c2);
  g.bottom = 1 + stacked(range(g.c1, g.c2), (h, c) => h.r2 === g.r2 && h.c1 <= c && c <= h.c2);
  g.left = 1 + stacked(range(g.r1, g.r2), (h, r) => h.c1 === g.c1 && h.r1 <= r && r <= h.r2);
  g.right = 1 + stacked(range(g.r1, g.r2), (h, r) => h.c2 === g.c2 && h.r1 <= r && r <= h.r2);
  g.depth = groups.filter(h => inside(g, h)).length;
}
const most = list => Math.max(0, ...list);
const startTop = r => most(groups.filter(g => g.r1 === r).map(g => g.top * HEADER));
const endBottom = r => most(groups.filter(g => g.r2 === r).map(g => g.bottom * PAD));
const startLeft = c => most(groups.filter(g => g.c1 === c).map(g => g.left * PAD));
const endRight = c => most(groups.filter(g => g.c2 === c).map(g => g.right * PAD));

const hasLegend = links.some(l => l.kind !== 'flow');
const LEGEND_H = hasLegend ? 32 : 0;

// --- 置く場所を決める ---
const x = [], y = [], colLane = [], rowLane = [];
let W = 0, H = 0;
function layout() {
  y[1] = MARGIN + LEGEND_H + startTop(1);
  for (let r = 2; r <= R; r++) y[r] = y[r - 1] + rowH[r - 1] + Math.max(ROW_GAP, endBottom(r - 1) + LANE + startTop(r)) + rowExtra[r - 1];
  x[1] = MARGIN + startLeft(1);
  for (let c = 2; c <= C; c++) x[c] = x[c - 1] + colW[c - 1] + Math.max(COL_GAP, endRight(c - 1) + LANE + startLeft(c)) + colExtra[c - 1];
  W = Math.ceil(x[C] + colW[C] + endRight(C) + MARGIN);
  H = Math.ceil(y[R] + rowH[R] + endBottom(R) + MARGIN);
  // 線を通す道。ます目の間の、まとまりの枠のない所の真ん中（0 は 1 行目・1 列目の外、R・C は最後の行・列の外）
  rowLane[0] = y[1] - startTop(1) - MARGIN / 2;
  for (let r = 1; r < R; r++) rowLane[r] = (y[r] + rowH[r] + endBottom(r) + y[r + 1] - startTop(r + 1)) / 2;
  rowLane[R] = y[R] + rowH[R] + endBottom(R) + MARGIN / 2;
  colLane[0] = x[1] - startLeft(1) - MARGIN / 2;
  for (let c = 1; c < C; c++) colLane[c] = (x[c] + colW[c] + endRight(c) + x[c + 1] - startLeft(c + 1)) / 2;
  colLane[C] = x[C] + colW[C] + endRight(C) + MARGIN / 2;
  for (const n of nodes) {
    n.cx = x[n.c] + colW[n.c] / 2;
    n.iconX = n.cx - ICON / 2;
    n.iconY = y[n.r];
    n.cy = n.iconY + ICON / 2;
    n.bottom = n.iconY + n.h;
    n.toneBox = { x: n.cx - n.w / 2 - TONE_PAD, y: n.iconY - TONE_PAD, w: n.w + 2 * TONE_PAD, h: n.h + 2 * TONE_PAD };
    // 線と線の名前が避ける所。目立たせたノードは色の背景、ほかはアイコンと文字（バッジを含む）をそれぞれ（アイコンの横の空いた所は通れる）
    n.boxes = n.tone ? [n.toneBox] : [
      { x: n.iconX - 4, y: n.iconY - 4, w: ICON + 8, h: ICON + 8 },
      { x: n.cx - n.textW / 2 - 4, y: n.iconY + ICON + 2, w: n.textW + 8, h: n.h - ICON + 2 },
    ];
  }
  for (const g of groups) {
    g.x1 = x[g.c1] - g.left * PAD;
    g.x2 = x[g.c2] + colW[g.c2] + g.right * PAD;
    g.y1 = y[g.r1] - g.top * HEADER;
    g.y2 = y[g.r2] + rowH[g.r2] + g.bottom * PAD;
    const tx = g.x1 + (KINDS[g.kind].icon ? GROUP_ICON + 8 : 10);
    g.labelBox = { x: tx - 2, y: g.y1, w: g.textW + 4, h: GROUP_ICON };
  }
}
// 線の端。アイコンの横（d: 1 は右、-1 は左）と、上下（d: 1 は文字の下、-1 はアイコンの上）。目立たせたノードは色の背景の外から出る
const side = (n, d) => {
  const [l, r] = n.tone ? [n.toneBox.x, n.toneBox.x + n.toneBox.w] : [n.iconX, n.iconX + ICON];
  return { x: d > 0 ? r + GAP : l - GAP, y: n.cy };
};
const end = (n, d) => {
  const [t, b] = n.tone ? [n.toneBox.y, n.toneBox.y + n.toneBox.h] : [n.iconY, n.bottom];
  return { x: n.cx, y: d > 0 ? b + GAP : t - GAP };
};
// まとまりの名前と、隣のます目を結ぶ線の名前が収まるまで、列と行を広げる
for (let pass = 0; pass < 10; pass++) {
  layout();
  let changed = false;
  for (const g of groups) {
    const lack = g.needW - (g.x2 - g.x1);
    if (lack > 0) {
      colW[g.c2] += Math.ceil(lack);
      changed = true;
    }
  }
  for (const l of links) {
    if (!l.label) continue;
    const [a, b] = [l.from, l.to];
    const heads = (l.both ? 2 : 1) * ARROW;
    if (a.r === b.r && Math.abs(a.c - b.c) === 1) {
      const [p, q] = a.c < b.c ? [a, b] : [b, a];
      const lack = l.labelW + heads + 8 - (side(q, -1).x - side(p, 1).x);
      if (lack > 0) {
        colExtra[p.c] += Math.ceil(lack);
        changed = true;
      }
    }
    if (a.c === b.c && Math.abs(a.r - b.r) === 1) {
      const [p, q] = a.r < b.r ? [a, b] : [b, a];
      const lack = LABEL_H + heads + 8 - (end(q, -1).y - end(p, 1).y);
      if (lack > 0) {
        rowExtra[p.r] += Math.ceil(lack);
        changed = true;
      }
    }
  }
  if (!changed) break;
}

// --- 線の道筋と名前 ---
// まとまりの名前の上は、線も線の名前も避ける
const avoid = groups.map(g => ({ box: g.labelBox, cost: 400 }));
routeLinks(links, { nodes, side, end, colLane, rowLane, avoid, warn, hint: 'ノードの at を動かすか、空いた行か列を間に足す' });
spreadPorts(links);
placeLabels(links, { nodes, avoid, size: { w: W, h: H }, warn });

// --- SVG を書く ---
const svgId = svgIdOf('aws', input, lang);

// アイコンを、色と形を変えずに埋め込む。切り抜きの id は、図ごと・置いた場所ごとに変える（同じアイコンが 2 つあっても取り違えないように）
let iconSeq = 0;
function icon(name, ix, iy, size) {
  const one = (v, style) => {
    const k = ++iconSeq;
    let inner = v.inner;
    for (const [, id] of [...inner.matchAll(/\sid="([^"]+)"/g)]) {
      const nid = `${svgId}-i${k}-${id.replace(/^aws-/, '')}`;
      inner = inner.split(`id="${id}"`).join(`id="${nid}"`).split(`#${id})`).join(`#${nid})`).split(`"#${id}"`).join(`"#${nid}"`);
    }
    return `<svg class="aws-icon" x="${r1(ix)}" y="${r1(iy)}" width="${size}" height="${size}" viewBox="${v.viewBox}"${style}>${inner}</svg>`;
  };
  const def = AWS_ICONS[name];
  if (!def.light) return one(def, '');
  // 明るい背景用と暗い背景用を重ね、配色に合う方だけを出す（--light-only・--dark-only は tokens.css と tokens-dark.css にある）
  return one(def.light, ' style="display: var(--light-only, inline)"') + one(def.dark, ' style="display: var(--dark-only, none)"');
}
const INK = 'var(--gray-900, #1a1a1a)';
const INK_SUB = 'var(--gray-700, #4d4d4d)';
const out = [];
out.push(`<svg id="${svgId}" class="aws" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escAttr(alt)}" xmlns="http://www.w3.org/2000/svg">`);

// 凡例（線の種類が 2 つ以上あるとき）
if (hasLegend) {
  let lx = MARGIN;
  const ly = MARGIN + 10;
  for (const kind of Object.keys(LINKS).filter(k => links.some(l => l.kind === k))) {
    const k = LINKS[kind];
    out.push(`<path d="M${lx},${ly} L${lx + 28},${ly}" stroke="${k.color}" stroke-width="1.5"${k.dash ? ` stroke-dasharray="${k.dash}"` : ''}/>`);
    out.push(head({ x: lx, y: ly }, { x: lx + 32, y: ly }, k.color));
    const t = k.legend[lang];
    out.push(text(lx + 40, ly + 4, t, SMALL, ` fill="${INK_SUB}"`));
    lx += 40 + Math.ceil(textWidth(t, SMALL)) + 24;
  }
}

// まとまり（外側から）
for (const g of [...groups].sort((a, b) => a.depth - b.depth || a.index - b.index)) {
  const k = KINDS[g.kind];
  const fill = k.tint ? `fill="${k.color}" fill-opacity="0.08"` : 'fill="none"';
  out.push(`<rect x="${r1(g.x1)}" y="${r1(g.y1)}" width="${r1(g.x2 - g.x1)}" height="${r1(g.y2 - g.y1)}" ${fill} stroke="${k.color}" stroke-width="1.5"${k.dash ? ' stroke-dasharray="6 4"' : ''}/>`);
  if (k.icon) out.push(icon(k.icon, g.x1, g.y1, GROUP_ICON));
  out.push(text(g.labelBox.x + 2, g.y1 + 17, g.label, LABEL.size, ` font-weight="700" fill="${INK}"`));
}

// 目立たせたノードの色の背景
for (const n of nodes.filter(m => m.tone)) {
  const b = n.toneBox, t = TONES[n.tone];
  out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="8" fill="${t.fill}" stroke="${t.line}" stroke-width="1.5"/>`);
}

// 線
for (const l of links) {
  const k = LINKS[l.kind];
  let pts = shorten(l.pts, false);
  if (l.both) pts = shorten(pts, true);
  out.push(`<path d="${pathD(pts)}" fill="none" stroke="${k.color}" stroke-width="1.5" stroke-linejoin="round"${k.dash ? ` stroke-dasharray="${k.dash}"` : ''}/>`);
  out.push(head(l.pts.at(-2), l.pts.at(-1), k.color));
  if (l.both) out.push(head(l.pts[1], l.pts[0], k.color));
}

// ノード
for (const n of nodes) {
  out.push(icon(n.icon, n.iconX, n.iconY, ICON));
  let ty = n.iconY + ICON + 6;
  for (const line of n.lines) {
    out.push(text(n.cx, ty + 15, line, LABEL.size, ` text-anchor="middle" font-weight="700" fill="${INK}"`));
    ty += LABEL.lh;
  }
  ty += 2;
  for (const line of n.subLines) {
    out.push(text(n.cx, ty + 12, line, SUB.size, ` text-anchor="middle" fill="${INK_SUB}"`));
    ty += SUB.lh;
  }
  if (n.badge) {
    const t = TONES[n.tone] ?? TONES.focus;
    ty += 6 - (n.subLines.length ? 0 : 2);
    out.push(`<rect x="${r1(n.cx - n.badgeW / 2)}" y="${r1(ty)}" width="${n.badgeW}" height="${BADGE_H}" rx="4" fill="${t.line}"/>`);
    out.push(text(n.cx, ty + 13, n.badge, SMALL, ' text-anchor="middle" font-weight="700" fill="var(--on-fill, #ffffff)"'));
  }
}

// 線の名前（線の上に、図の背景と同じ色の四角を敷いて書く）
for (const l of links.filter(m => m.label)) {
  const b = l.labelBox;
  out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${b.w}" height="${b.h}" rx="4" fill="var(--figure-bg, #ffffff)"/>`);
  out.push(text(b.x + b.w / 2, b.y + 14, l.label, SMALL, ` text-anchor="middle" fill="${INK}"`));
}
out.push('</svg>');

output({
  svg: out.join('\n'), width: W, alt, lang, warnings,
  hint: '列を減らす（縦に並べる）・名前を短くする・説明（sub）を「\\n」で折り返す で収まらないかを先に試すこと。',
});
