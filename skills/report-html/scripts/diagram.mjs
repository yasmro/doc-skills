// このファイルは shared/scripts/diagram.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 図を JSON から描くスクリプト（aws.mjs・flow.mjs・timeline.mjs・classes.mjs・swimlane.mjs・states.mjs・likec4.mjs）が共通に使うモジュール。
// - 引数と入力の読み込み、日英の名前の取り出し（cli）
// - 文字の幅の見積もりと折り返し（textWidth・wrap）
// - グリッドに置いたノードを結ぶ線の道筋（routeLinks）、線の端の散らし方（spreadPorts）、線の名前の置き場所（placeLabels）
// - SVG の書き出し（esc・escAttr・r1・text・pathD・head・shorten）と、HTML に貼る形での出力（output）
import { readFileSync } from 'fs';
import { basename } from 'path';

// --- 引数と入力 ---
// 引数（<入力.json> "<代替テキスト>" [--lang ja|en]）を読み、入力の JSON を返す。name は使い方に出すスクリプトの名前
export function cli(name, moreUsage = []) {
  const argv = process.argv.slice(2);
  const flag = n => { const i = argv.indexOf(n); if (i < 0) return undefined; const [, v] = argv.splice(i, 2); return v; };
  const lang = flag('--lang') ?? 'ja';
  const [input, alt] = argv;
  if (!input || !alt || !['ja', 'en'].includes(lang)) {
    console.error(`使い方: node scripts/${name} <入力.json> "<代替テキスト>" [--lang ja|en]`);
    for (const u of moreUsage) console.error(`       ${u}`);
    process.exit(2);
  }
  const fail = msg => {
    console.error(`${input}: ${msg}`);
    process.exit(1);
  };
  let spec;
  try {
    spec = JSON.parse(readFileSync(input, 'utf8'));
  } catch (e) {
    fail(`JSON として読めない: ${e.message}`);
  }
  // 名前を、出す言語の文字にする（{"ja": …, "en": …} で書いたときは lang の方）
  const pick = (v, what) => {
    if (v == null || v === '') return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'object' && typeof v[lang] === 'string') return v[lang];
    fail(`${what} に「${lang}」の文字がない: ${JSON.stringify(v)}`);
  };
  return { input, alt, lang, spec, fail, pick };
}

// 図の id。入力のファイル名から作り（名前の頭の「<prefix>-」は省く）、英語の図は後ろに -en を付ける（1 つの資料の中で、ファイル名を重ねない）
export const svgIdOf = (prefix, input, lang) => {
  const name = basename(input).replace(/\.json$/i, '').replace(/[^A-Za-z0-9_-]/g, '-').replace(new RegExp(`^${prefix}-`), '');
  return `${prefix}-${name}${lang === 'en' ? '-en' : ''}`;
};

// --- 文字の幅と折り返し ---
// SVG の文字は折り返さないので、幅をここで見積もって、折り返しと箱の幅を決める。
// 日本語は文字の大きさと同じ幅、英数字は書体を 106% に大きくしている分も含めて、字の形ごとに大きめに見積もる
// （svg-guidelines.md の「箱の幅の目安」と同じ考え。小さく見積もると文字が箱からはみ出し、check.mjs が知らせる）
export function textWidth(s, size, bold = false) {
  let em = 0;
  for (const ch of s) {
    if (ch.codePointAt(0) >= 0x2000) em += 1;
    else if (ch === ' ') em += 0.3;
    else if (/[ijlI.,:;'!|]/.test(ch)) em += 0.34;
    else if (/[frt()[\]{}"/-]/.test(ch)) em += 0.46;
    else if (/[mwMW@%]/.test(ch)) em += 1;
    else if (/[A-Z]/.test(ch)) em += 0.76;
    else em += 0.62;
  }
  return em * size * (bold ? 1.04 : 1);
}
// 行の頭に置かない文字と、行の終わりに置かない文字
const NO_START = /^[、。，．・：；？！ー）」』】〕〉》%,.)\]}:;!?]/;
const NO_END = /[（「『【〔〈《([{]$/;
// 切れ目として好ましい所（文節の切れ目に近い所）。ひらがなのあとに、ひらがなでない字が続く所（「連動を|開始」「した|後の」）、
// 句読点と中黒のあと、空白の前後
const HIRAGANA = /[ぁ-ゟ]/;
export const goodBreak = (before, u) =>
  /\s$/.test(before) || /^\s/.test(u) || /[、。，．・）」』】]$/.test(before) || (HIRAGANA.test(before.slice(-1)) && !HIRAGANA.test(u[0]));
// 決まった幅に収まるよう、行に分ける。英数字の語（記号でつながったものも含む）とカタカナの語は分けず、
// ほかの日本語は 1 文字ずつ分けられる（1 行に収まらないカタカナの語だけは、途中で分ける）。
// 行に収まらなくなったときは、行の半分より後ろに好ましい切れ目があれば、そこで分ける。「\n」を書いた所では必ず分ける
export function wrap(text, size, bold, max) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '', good = -1;
    const units = (para.match(/[\x21-\x7e]+\s*|[゠-ヿ]+|\s+|./gu) ?? [])
      .flatMap(u => (/^[゠-ヿ]/.test(u) && textWidth(u, size, bold) > max ? [...u] : [u]));
    for (const u of units) {
      if (line.trim() && textWidth((line + u).trimEnd(), size, bold) > max && !NO_START.test(u)) {
        const cut = good > 0 && textWidth(line.slice(0, good).trimEnd(), size, bold) >= max / 2 ? good : line.length;
        let first = line.slice(0, cut), carry = line.slice(cut);
        while (NO_END.test(first)) {
          carry = first.slice(-1) + carry;
          first = first.slice(0, -1);
        }
        if (first.trim()) lines.push(first.trimEnd());
        line = (carry + u).trimStart();
        good = -1;
      } else {
        if (line && goodBreak(line, u)) good = line.length;
        line += u;
      }
    }
    if (line.trim()) lines.push(line.trim());
  }
  return lines;
}

// --- 線の道筋 ---
export const ARROW = 8; // 矢印の頭の長さ
export const LABEL_H = 20; // 線の名前の背景の高さ

export const toSegs = pts => pts.slice(1).map((p, i) => ({ x1: pts[i].x, y1: pts[i].y, x2: p.x, y2: p.y }));
export const segLen = s => Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1);
export const isH = s => s.y1 === s.y2;
export const hitsBox = (s, b) => Math.max(s.x1, s.x2) > b.x && Math.min(s.x1, s.x2) < b.x + b.w && Math.max(s.y1, s.y2) > b.y && Math.min(s.y1, s.y2) < b.y + b.h;
export const boxesMeet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const overlap = (s, t) => {
  if (isH(s) && isH(t) && Math.abs(s.y1 - t.y1) < 2) return Math.min(Math.max(s.x1, s.x2), Math.max(t.x1, t.x2)) - Math.max(Math.min(s.x1, s.x2), Math.min(t.x1, t.x2));
  if (!isH(s) && !isH(t) && Math.abs(s.x1 - t.x1) < 2) return Math.min(Math.max(s.y1, s.y2), Math.max(t.y1, t.y2)) - Math.max(Math.min(s.y1, s.y2), Math.min(t.y1, t.y2));
  return 0;
};
const crosses = (s, t) => {
  if (isH(s) === isH(t)) return false;
  const [h, v] = isH(s) ? [s, t] : [t, s];
  return v.x1 > Math.min(h.x1, h.x2) && v.x1 < Math.max(h.x1, h.x2) && h.y1 > Math.min(v.y1, v.y2) && h.y1 < Math.max(v.y1, v.y2);
};
// 同じ点が続く所と、まっすぐ続く途中の点を除く
const simplify = pts => {
  const out = [];
  for (const p of pts) {
    if (out.length && out.at(-1).x === p.x && out.at(-1).y === p.y) continue;
    if (out.length >= 2) {
      const [a, b] = out.slice(-2);
      if ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y)) out.pop();
    }
    out.push(p);
  }
  return out;
};
// 道筋が、出る向きのとおりに進むか（アイコンの右から出て左へ戻る、のような道筋を除く）
const goesOut = (pts, dirs) => {
  const segs = toSegs(pts);
  if (segs.some(s => s.x1 !== s.x2 && s.y1 !== s.y2)) return false;
  const [first, last] = [segs[0], segs.at(-1)];
  const along = (s, d) => (d.x ? Math.sign(s.x2 - s.x1) === d.x : Math.sign(s.y2 - s.y1) === d.y);
  return along(first, dirs[0]) && along(last, dirs[1]);
};

// グリッドに置いたノードを結ぶ線の道筋を決め、線ごとに pts（折れ線の点）を入れる。
// 道筋の候補（まっすぐ・L 字・道を通る Z 字と U 字）を作り、ノードの上を通らないもののうち、
// 折れ曲がりが少なく、ほかの線と重ならず、短いものを選ぶ。
//   - nodes の各ノードには r・c（行と列）・cx・cy・boxes（線が避ける所）が要る
//   - side(n, d) はノードの横の線の端（d: 1 は右、-1 は左）、end(n, d) は上下の線の端（d: 1 は下、-1 は上）
//   - colLane・rowLane は、列と行の間の道（0 は 1 列目・1 行目の外、最後は最後の列・行の外）
//   - avoid は、線が通ると減点する所（まとまりの名前など。{ box, cost }）
//   - shareable(l, t) が true を返す線どうしは、重なっても減点しない（同じ先へ向かう線を 1 本にまとめるとき）
//   - extra(l, pts) は、道筋の候補ごとに足す減点（線の種類によって、出入りする辺の好みがあるとき）。線は、links に並べた順に決める
//   - 線がノードの上を通るときは、warn に「線「a → b」が、ほかのノードの上を通る。<hint>」を渡す
export function routeLinks(links, { nodes, side, end, colLane, rowLane, avoid = [], shareable = () => false, extra = () => 0, warn, hint }) {
  const drawn = [];
  for (const l of links) {
    const [A, B] = [l.from, l.to];
    const cands = [];
    const add = (pts, dirs) => {
      const p = simplify(pts);
      if (p.length >= 2 && goesOut(p, dirs)) cands.push(p);
    };
    const dx = Math.sign(B.cx - A.cx), dy = Math.sign(B.cy - A.cy);
    // まっすぐ
    if (A.r === B.r) add([side(A, dx), side(B, -dx)], [{ x: dx }, { x: dx }]);
    if (A.c === B.c) add([end(A, dy), end(B, -dy)], [{ y: dy }, { y: dy }]);
    // L 字
    if (A.r !== B.r && A.c !== B.c) {
      const s1 = side(A, dx), e1 = end(B, -dy);
      add([s1, { x: e1.x, y: s1.y }, e1], [{ x: dx }, { y: dy }]);
      const s2 = end(A, dy), e2 = side(B, -dx);
      add([s2, { x: s2.x, y: e2.y }, e2], [{ y: dy }, { x: dx }]);
    }
    // 列の間の道を通る（横・縦・横）
    if (A.r !== B.r) {
      for (let g = Math.min(A.c, B.c) - 1; g <= Math.max(A.c, B.c); g++) {
        const lx = colLane[g], da = Math.sign(lx - A.cx), db = Math.sign(lx - B.cx);
        const s = side(A, da), e = side(B, db);
        add([s, { x: lx, y: s.y }, { x: lx, y: e.y }, e], [{ x: da }, { x: -db }]);
      }
    }
    // 行の間の道を通る（縦・横・縦）
    if (A.c !== B.c) {
      for (let g = Math.min(A.r, B.r) - 1; g <= Math.max(A.r, B.r); g++) {
        const ly = rowLane[g], da = Math.sign(ly - A.cy), db = Math.sign(ly - B.cy);
        const s = end(A, da), e = end(B, db);
        add([s, { x: s.x, y: ly }, { x: e.x, y: ly }, e], [{ y: da }, { y: -db }]);
      }
    }
    let best = null;
    for (const pts of cands) {
      const segs = toSegs(pts);
      let score = (segs.length - 1) * 30 + extra(l, pts);
      segs.forEach((s, i) => {
        score += segLen(s) / 20;
        for (const n of nodes) {
          if ((n === A && i === 0) || (n === B && i === segs.length - 1)) continue;
          if (n.boxes.some(b => hitsBox(s, b))) score += 10000;
        }
        for (const a of avoid) if (hitsBox(s, a.box)) score += a.cost;
        for (const t of drawn) {
          const ov = overlap(s, t);
          if (ov > 0) {
            if (!shareable(l, t.link)) score += 30 + ov;
          } else if (crosses(s, t)) score += 20;
        }
      });
      if (!best || score < best.score) best = { pts, score };
    }
    l.pts = best.pts;
    if (best.score >= 10000) warn(`線「${A.id} → ${B.id}」が、ほかのノードの上を通る。${hint}`);
    for (const s of toSegs(l.pts)) drawn.push({ ...s, link: l });
  }
}

// 1 つのノードの同じ辺に 2 本以上の線が出入りするときは、端を辺に沿ってずらし、線が重ならないようにする。
// 辺を離れたあとに向かう先の順に並べるので、ずらした線どうしは交わらない。
// slot(l, atStart) が同じ値（null 以外）を返す端どうしは、ずらさずに 1 つにまとめる（同じ先へ 1 本にまとめた線など）
export function spreadPorts(links, slot = () => null) {
  const ports = new Map();
  for (const l of links) {
    const p = l.pts, k = p.length;
    for (const atStart of [true, false]) {
      const [a, b] = atStart ? [p[0], p[1]] : [p[k - 1], p[k - 2]];
      const edge = a.x === b.x ? (b.y > a.y ? 'bottom' : 'top') : (b.x > a.x ? 'right' : 'left');
      const far = atStart ? (p[2] ?? p[1]) : (p[k - 3] ?? p[k - 2]);
      const key = `${(atStart ? l.from : l.to).id}:${edge}`;
      if (!ports.has(key)) ports.set(key, []);
      ports.get(key).push({ l, atStart, order: edge === 'top' || edge === 'bottom' ? far.x : far.y });
    }
  }
  for (const list of ports.values()) {
    const slots = [];
    for (const q of list) {
      const s = slot(q.l, q.atStart);
      const same = s != null && slots.find(x => x.key === s);
      if (same) same.ends.push(q);
      else slots.push({ key: s, ends: [q], order: q.order });
    }
    if (slots.length < 2) continue;
    const step = Math.min(12, 36 / (slots.length - 1));
    slots.sort((a, b) => a.order - b.order);
    slots.forEach((s, i) => {
      for (const q of s.ends) q.l[q.atStart ? 'startShift' : 'endShift'] = (i - (slots.length - 1) / 2) * step;
    });
  }
  const axisOf = (a, b) => (a.x === b.x ? 'x' : 'y'); // 縦に出入りする線は x を、横に出入りする線は y をずらす
  for (const l of links) {
    if (l.startShift === undefined && l.endShift === undefined) continue;
    const p = l.pts.map(q => ({ ...q }));
    const [s, e] = [l.startShift ?? 0, l.endShift ?? 0];
    if (p.length === 2) {
      const ax = axisOf(p[0], p[1]);
      if (l.startShift !== undefined && l.endShift !== undefined && s !== e) {
        // まっすぐな線の両端のずれが違うときは、真ん中で段を付ける
        const other = ax === 'x' ? 'y' : 'x';
        const mid = (p[0][other] + p[1][other]) / 2;
        p[0][ax] += s;
        p[1][ax] += e;
        l.pts = [p[0], { [ax]: p[0][ax], [other]: mid }, { [ax]: p[1][ax], [other]: mid }, p[1]];
        continue;
      }
      p[0][ax] += s || e;
      p[1][ax] += s || e;
    } else {
      const k = p.length;
      const [ax0, ax1] = [axisOf(p[0], p[1]), axisOf(p[k - 1], p[k - 2])];
      p[0][ax0] += s;
      p[1][ax0] += s;
      p[k - 1][ax1] += e;
      p[k - 2][ax1] += e;
    }
    l.pts = p;
  }
}

// 線の名前の置き場所を決め、名前のある線に labelBox を入れる（名前の幅 labelW は呼ぶ側で入れておく。2 行以上の名前は、高さ labelH も入れておく）。
// 線の区間のうち、名前が収まり、ノード・avoid・ほかの線の名前と重ならず、図の範囲（size の幅と高さ）からはみ出さない区間に置く。
// at が 'middle' なら長い区間の真ん中（構成図）、'start' なら線の出だし（判断の流れの「はい」「いいえ」）を先に選ぶ
export function placeLabels(links, { nodes, avoid = [], at = 'middle', size, warn }) {
  const drawn = [];
  for (const l of links) for (const s of toSegs(l.pts)) drawn.push({ ...s, link: l });
  const labelBoxes = [];
  for (const l of links) {
    if (!l.label) continue;
    const segs = toSegs(l.pts);
    const opts = segs.map((s, i) => {
      const heads = (i === segs.length - 1 ? ARROW : 0) + (i === 0 && l.both ? ARROW : 0);
      const room = segLen(s) - heads - 8;
      const lh = l.labelH ?? LABEL_H;
      const box = { x: (s.x1 + s.x2) / 2 - l.labelW / 2, y: (s.y1 + s.y2) / 2 - lh / 2, w: l.labelW, h: lh };
      return { box, room, fits: room >= (isH(s) ? l.labelW : lh), first: 1 };
    });
    // 真ん中に置けないときの予備として、区間の中を真ん中から外へ 8px ずつずらした所も候補にする
    segs.forEach((s, i) => {
      const lh = l.labelH ?? LABEL_H, need = isH(s) ? l.labelW : lh;
      const len = segLen(s), tail = i === segs.length - 1 ? ARROW : 0;
      const half = need / 2 + 4;
      for (let k = 1; len / 2 - k * 8 >= half + tail || len / 2 - k * 8 >= half; k++) {
        for (const sign of [-1, 1]) {
          const t = 0.5 + (sign * k * 8) / len;
          if (t * len < half || (1 - t) * len < half + tail) continue;
          opts.push({ box: { x: s.x1 + (s.x2 - s.x1) * t - l.labelW / 2, y: s.y1 + (s.y2 - s.y1) * t - lh / 2, w: l.labelW, h: lh }, room: len - tail - 8, fits: len - tail - 8 >= need, first: 2 });
        }
      }
    });
    // 線の上に置けないとき（ほかの線の名前と並ぶ線など）の予備として、区間の真ん中の、線のすぐ横も候補にする
    segs.forEach((s, i) => {
      const lh = l.labelH ?? LABEL_H, need = isH(s) ? l.labelW : lh;
      const room = segLen(s) - (i === segs.length - 1 ? ARROW : 0) - 8;
      const [mx, my] = [(s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2];
      const boxes = isH(s)
        ? [{ x: mx - l.labelW / 2, y: my - 6 - lh, w: l.labelW, h: lh }, { x: mx - l.labelW / 2, y: my + 6, w: l.labelW, h: lh }]
        : [{ x: mx + 6, y: my - lh / 2, w: l.labelW, h: lh }, { x: mx - 6 - l.labelW, y: my - lh / 2, w: l.labelW, h: lh }];
      for (const box of boxes) opts.push({ box, room, fits: room >= need, first: 3 });
    });
    if (at === 'start') {
      // 出だしの区間の、線の元から少し離れた所
      const s = segs[0], ux = Math.sign(s.x2 - s.x1), uy = Math.sign(s.y2 - s.y1);
      const lh = l.labelH ?? LABEL_H;
      const off = 6 + (ux ? l.labelW : lh) / 2;
      const cx = s.x1 + ux * off, cy = s.y1 + uy * off;
      const room = segLen(s) - (segs.length === 1 ? ARROW : 0) - 6;
      opts.unshift({ box: { x: cx - l.labelW / 2, y: cy - lh / 2, w: l.labelW, h: lh }, room, fits: room >= (ux ? l.labelW : lh) + 6, first: 0 });
    }
    for (const o of opts) {
      o.bad = o.fits ? 0 : 100;
      for (const n of nodes) if (n.boxes.some(b => boxesMeet(o.box, b))) o.bad += 1000;
      for (const a of avoid) if (boxesMeet(o.box, a.box)) o.bad += 500;
      for (const b of labelBoxes) if (boxesMeet(o.box, b)) o.bad += 1000;
      for (const t of drawn) if (t.link !== l && hitsBox(t, o.box)) o.bad += 50;
      if (size && (o.box.x < 0 || o.box.y < 0 || o.box.x + o.box.w > size.w || o.box.y + o.box.h > size.h)) o.bad += 1000;
    }
    opts.sort((a, b) => a.bad - b.bad || a.first - b.first || b.room - a.room);
    const best = opts[0];
    if (best.bad >= 1000) warn(`線「${l.from.id} → ${l.to.id}」の名前「${l.label}」が、ノードかほかの線の名前と重なる。名前を短くするか、ノードを離す`);
    else if (best.bad >= 100) warn(`線「${l.from.id} → ${l.to.id}」の名前「${l.label}」が、線の区間に収まらない。名前を短くするか、ノードを離す`);
    l.labelBox = best.box;
    labelBoxes.push(best.box);
  }
}

// --- 色の組（svg-guidelines.md の「色の意味」の表と同じ。classes.mjs・swimlane.mjs・states.mjs が使う） ---
// line は線と枠、fill は背景、ink は文字（その背景の上で 4.5:1 以上ある色）。ok・bad・warn・info は flow.mjs と同じ名前の別名
export const TONES = {
  key: { line: 'var(--key-900, #0017c1)', fill: 'var(--key-50, #e8f1fe)', ink: 'var(--key-900, #0017c1)' },
  purple: { line: 'var(--purple-800, #5c10be)', fill: 'var(--purple-50, #f1eafa)', ink: 'var(--purple-800, #5c10be)' },
  green: { line: 'var(--green-900, #115a36)', fill: 'var(--green-50, #e6f5ec)', ink: 'var(--green-900, #115a36)' },
  yellow: { line: 'var(--yellow-1100, #6e5600)', fill: 'var(--yellow-50, #fbf5e0)', ink: 'var(--yellow-1100, #6e5600)' },
  red: { line: 'var(--red-1000, #a90000)', fill: 'var(--red-50, #fdeeee)', ink: 'var(--red-1000, #a90000)' },
  gray: { line: 'var(--gray-420, #949494)', fill: 'var(--gray-50, #f2f2f2)', ink: 'var(--gray-700, #4d4d4d)' },
};
const TONE_ALIAS = { ok: 'green', bad: 'red', warn: 'yellow', info: 'key' };
export const TONE_NAMES = [...Object.keys(TONES), ...Object.keys(TONE_ALIAS)];
export const toneOf = name => TONES[TONE_ALIAS[name] ?? name];
export const INK = 'var(--gray-900, #1a1a1a)';
export const SUB_INK = 'var(--gray-700, #4d4d4d)';
export const PAPER = 'var(--figure-bg, #ffffff)';
export const DASH = '5 4';

// --- 問い（ひし形）の名前の折り返し ---
// 問いは、行の長さをそろえて折り返す（ひし形が横に広がりすぎないように）。
// 同じ行の数になる折り返し方のうち、語の途中で切らないもの（goodBreak）を選び、その中で幅のいちばん狭いものにする
export function wrapAsk(label, size, max) {
  const lines = wrap(label, size, false, max);
  if (lines.length < 2 || label.includes('\n')) return lines;
  const badBreaks = ls => ls.slice(1).filter((l, i) => !goodBreak(ls[i], l)).length;
  let best = { lines, bad: badBreaks(lines) };
  const total = textWidth(label.replace(/\s+/g, ''), size);
  for (let m = Math.ceil(total / lines.length); m < max; m += 4) {
    const even = wrap(label, size, false, m);
    if (even.length > lines.length) continue;
    const bad = badBreaks(even);
    if (bad < best.bad || (bad === best.bad && Math.max(...even.map(l => textWidth(l, size))) < Math.max(...best.lines.map(l => textWidth(l, size))))) best = { lines: even, bad };
    if (!bad) break;
  }
  return best.lines;
}

// --- 自動の置き場所（層に分ける） ---
// nodes（id を持つ）と links（元 from と先 to の id。上流から下流へ向くように呼ぶ側で向きをそろえる）から、
// ノードごとの rank（0 から数える層）と order（層の中の並び）を決める。
//   - 戻る線（前のノードへ戻る線）は、層を決めるときに数えない。back に「元>先」の形で入れて返す
//   - 層は、始まり（入ってくる線のないノード）からの、いちばん長い道の長さ。topo は、層を決めた順（上流から）のノードの id
//   - 層の中の並びは、つながる相手の並びの平均に近い順（線が交わりにくい）。group(n) が同じノードは、近くにまとめる
export function layers(nodes, links, { group = () => null } = {}) {
  const ids = nodes.map(n => n.id);
  const outs = new Map(ids.map(i => [i, []]));
  const ins = new Map(ids.map(i => [i, []]));
  for (const l of links) {
    if (l.from === l.to || !outs.has(l.from) || !outs.has(l.to)) continue;
    outs.get(l.from).push(l.to);
    ins.get(l.to).push(l.from);
  }
  const back = new Set();
  const state = new Map();
  const visit = id => {
    state.set(id, 1);
    for (const t of outs.get(id)) {
      if (state.get(t) === 1) back.add(`${id}>${t}`);
      else if (!state.has(t)) visit(t);
    }
    state.set(id, 2);
  };
  for (const id of [...ids.filter(i => !ins.get(i).length), ...ids]) if (!state.has(id)) visit(id);
  const rank = new Map(ids.map(i => [i, 0]));
  const indeg = new Map(ids.map(i => [i, ins.get(i).filter(f => !back.has(`${f}>${i}`)).length]));
  const queue = ids.filter(i => !indeg.get(i));
  const topo = [];
  while (queue.length) {
    const id = queue.shift();
    topo.push(id);
    for (const t of outs.get(id)) {
      if (back.has(`${id}>${t}`)) continue;
      rank.set(t, Math.max(rank.get(t), rank.get(id) + 1));
      indeg.set(t, indeg.get(t) - 1);
      if (!indeg.get(t)) queue.push(t);
    }
  }
  const byRank = [];
  for (const id of ids) (byRank[rank.get(id)] ??= []).push(id);
  for (let r = 0; r < byRank.length; r++) byRank[r] ??= [];
  const pos = new Map();
  byRank.forEach(list => list.forEach((id, i) => pos.set(id, (i + 0.5) / list.length)));
  const nbrs = id => [...outs.get(id), ...ins.get(id)];
  const groupOf = id => group(nodes[ids.indexOf(id)]);
  for (let sweep = 0; sweep < 6; sweep++) {
    const down = sweep % 2 === 0;
    const rs = byRank.map((_, i) => i);
    for (const r of down ? rs : rs.reverse()) {
      const list = byRank[r];
      const key = new Map(list.map(id => {
        const ns = nbrs(id).filter(t => (down ? rank.get(t) < r : rank.get(t) > r));
        return [id, ns.length ? ns.reduce((a, t) => a + pos.get(t), 0) / ns.length : pos.get(id)];
      }));
      const groupKey = new Map();
      for (const id of list) {
        const g = groupOf(id);
        if (g == null) continue;
        const mates = list.filter(m => groupOf(m) === g);
        groupKey.set(id, mates.reduce((a, m) => a + key.get(m), 0) / mates.length);
      }
      list.sort((a, b) => (groupKey.get(a) ?? key.get(a)) - (groupKey.get(b) ?? key.get(b)) || key.get(a) - key.get(b) || ids.indexOf(a) - ids.indexOf(b));
      list.forEach((id, i) => pos.set(id, (i + 0.5) / list.length));
    }
  }
  const order = new Map();
  byRank.forEach(list => list.forEach((id, i) => order.set(id, i)));
  return { rank, order, topo, back };
}

// --- 線の重なりを調べる ---
// 線（pts を持つ）どうしが同じ道に重なっているときと、交わっているときを、warn に渡す。
// shareable(a, b) が true の線どうしは、重なってよい（同じ先へ 1 本にまとめた線など）
export function checkRoutes(links, { warn, shareable = () => false, name = l => `${l.from.id} → ${l.to.id}` }) {
  const segs = links.map(l => toSegs(l.pts));
  const crossed = [];
  for (let i = 0; i < links.length; i++) {
    for (let j = i + 1; j < links.length; j++) {
      let over = 0, cross = 0;
      for (const a of segs[i]) for (const b of segs[j]) {
        const o = overlap(a, b);
        if (o > 2) over += o;
        else if (crosses(a, b)) cross++;
      }
      if (over && !shareable(links[i], links[j])) warn(`線「${name(links[i])}」と「${name(links[j])}」が、同じ道に重なっている。置き場所を変えるか、線を減らす`);
      if (cross) crossed.push(`「${name(links[i])}」と「${name(links[j])}」`);
    }
  }
  if (crossed.length) warn(`線が ${crossed.length} か所で交わっている（${crossed.slice(0, 4).join('・')}${crossed.length > 4 ? ' など' : ''}）。交わりをなくすには、ノードの置き場所を入れ替える`);
}

// 図の外周の外に出た線の名前の箱があるときに、その分だけ図の範囲を広げる。canvas は { w, h }、boxes は名前の箱。
// 戻り値の x・y・w・h が、svg の viewBox（と width・height）になる
export function extent(canvas, boxes, pad = 8) {
  let x0 = 0, y0 = 0, x1 = canvas.w, y1 = canvas.h;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x - pad);
    y0 = Math.min(y0, b.y - pad);
    x1 = Math.max(x1, b.x + b.w + pad);
    y1 = Math.max(y1, b.y + b.h + pad);
  }
  return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1 - x0), h: Math.ceil(y1 - y0) };
}

// --- SVG を書く ---
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escAttr = s => esc(s).replace(/"/g, '&quot;');
export const r1 = v => Math.round(v * 10) / 10;
export const text = (tx, ty, s, size, attrs = '') => `<text x="${r1(tx)}" y="${r1(ty)}" font-size="${size}"${attrs}>${esc(s)}</text>`;
// 折れ線の角を少し丸める
export function pathD(pts) {
  let d = `M${r1(pts[0].x)},${r1(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (i === pts.length - 1) {
      d += ` L${r1(p.x)},${r1(p.y)}`;
      break;
    }
    const [a, b] = [pts[i - 1], pts[i + 1]];
    const rad = Math.min(6, (Math.abs(p.x - a.x) + Math.abs(p.y - a.y)) / 2, (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)) / 2);
    const inP = { x: p.x - Math.sign(p.x - a.x) * rad, y: p.y - Math.sign(p.y - a.y) * rad };
    const outP = { x: p.x + Math.sign(b.x - p.x) * rad, y: p.y + Math.sign(b.y - p.y) * rad };
    d += ` L${r1(inP.x)},${r1(inP.y)} Q${r1(p.x)},${r1(p.y)} ${r1(outP.x)},${r1(outP.y)}`;
  }
  return d;
}
// 矢印の頭。tip が先端、from は手前の点
export function head(from, tip, color) {
  const ux = Math.sign(tip.x - from.x), uy = Math.sign(tip.y - from.y);
  const bx = tip.x - ux * ARROW, by = tip.y - uy * ARROW;
  const nx = -uy * 4.5, ny = ux * 4.5;
  return `<path d="M${r1(tip.x)},${r1(tip.y)} L${r1(bx + nx)},${r1(by + ny)} L${r1(bx - nx)},${r1(by - ny)} Z" fill="${color}"/>`;
}
// 線を、矢印の頭の手前で止める（線の太さで頭の先がつぶれないように）
export const shorten = (pts, atStart) => {
  const p = pts.map(q => ({ ...q }));
  const [i, j] = atStart ? [0, 1] : [p.length - 1, p.length - 2];
  p[i].x -= Math.sign(p[i].x - p[j].x) * (ARROW - 1);
  p[i].y -= Math.sign(p[i].y - p[j].y) * (ARROW - 1);
  return p;
};

// --- 出力 ---
// 図の枠（.figure）の内側の幅。本文の幅 800px から、左右の余白 24px と枠線 1px を引いたもの（mermaid.mjs と同じ）
export const FIGURE_INNER_WIDTH = 750;
// 知らせを標準エラーに出し、SVG を横に送れる枠（.figure-scroll）で包んで標準出力に出す。hint は、図が広すぎるときに先に試すこと。
// fit が true なら、図の枠の幅に合わせて縮めて見せる枠（.figure-fit。slide-html）で包み、幅の注意は出さない。
// before と after は、枠の前と後ろに出す HTML（likec4.mjs の、図の上の操作と図の下の詳細の欄）
export function output({ svg, width, alt, lang, warnings, hint, fit = false, before = '', after = '' }) {
  for (const w of warnings) console.error(w);
  if (fit) {
    process.stdout.write(`<div class="figure-fit">\n${svg}\n</div>\n`);
    return;
  }
  if (width > FIGURE_INNER_WIDTH) {
    console.error(`この図は幅 ${width}px で、図の枠の内側の幅（${FIGURE_INNER_WIDTH}px）より広い。縮めずに横に送って見る図になる。`);
    console.error(hint);
    console.error(lang === 'en' ? 'figcaption に「(scroll sideways to see all)」と書くこと。' : 'figcaption に「（横に送って見られます）」と書くこと。');
  }
  process.stdout.write(
    `${before}<div class="figure-scroll" tabindex="0" role="region" aria-label="${escAttr(alt)}${lang === 'en' ? ' (scroll sideways to see all)' : '（横に送って見られます）'}">\n${svg}\n</div>\n${after}`,
  );
}
