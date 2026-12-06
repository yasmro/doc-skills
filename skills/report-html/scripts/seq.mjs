#!/usr/bin/env node
// このファイルは shared/scripts/seq.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// Mermaid の sequenceDiagram を、やり取りを 1 手ずつ送って見られる図（.seq）の HTML にする。
//
// 使い方: node scripts/seq.mjs <場面.mmd> [<場面2.mmd> …] [--label "<名前>" …] [--lang ja|en]
//   - 標準出力に <div class="seq">…</div> を出す。これを本文にそのまま貼る（<figure> では包まない）
//   - 1 つのファイルが 1 つの場面。2 つ以上渡すと、上のタブで場面を切り替えられる（「今」と「目指す形」など）
//   - 場面の名前は、ファイルの title 行か、--label（ファイルと同じ順）。どちらも無ければ「場面 1」「場面 2」
//   - 出てくるのは、図（SVG）と手順の番号付きリスト。リストは図の代わりの文と、印刷を兼ねる
//   - 色と動き（次へ・前へ・すべて表示・タブ）は、テンプレートの CSS とスクリプトが受け持つ。ここでは形と順番だけを書く
//   - --lang ja / --lang en: 日英を切り替える資料の図にする。ボタン・場面の名前・読み上げの名前をその言語で書き、
//     外側の <div class="seq"> に data-i18n と lang を付ける（言語ごとに 1 回ずつ作る）。省くと日本語の図で、data-i18n も付けない
//
// 読める書き方（Mermaid の sequenceDiagram の一部）:
//   participant A / participant A as 表示名      … 箱で描く
//   actor A / actor A as 表示名                  … 人の形で描く
//   box 名前 … end                               … 囲んだ登場人物を 1 つの枠にまとめる（名前の前の色の指定 rgb(…)・red などは読まない）
//   A->>B: 文  /  A-->>B: 文（点線＝返事）       … ->・-->・-)・--)・-x・--x も同じに扱う
//   A->>A: 文  /  Note over A: 文                … A の中の処理。矢印ではなく枠で描く（Note over A,B は 2 人の間に置く）
//   title・autonumber・activate・deactivate・%% のコメントは読み飛ばす
//   loop・alt・opt・par・rect などの囲みは描けないので、止めて知らせる（分かれ道は場面を分けるか、文で書く）
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { basename } from 'path';

const args = process.argv.slice(2);
const files = [];
const labels = [];
let lang = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--label') labels.push(args[++i] ?? '');
  else if (args[i] === '--lang') lang = args[++i] ?? '';
  else files.push(args[i]);
}
if (!files.length || (lang !== null && !['ja', 'en'].includes(lang))) {
  console.error('使い方: node scripts/seq.mjs <場面.mmd> [<場面2.mmd> …] [--label "<名前>" …] [--lang ja|en]');
  process.exit(2);
}

const W = 800;          // 図の幅（viewBox）。本文の幅に合わせて縮めて見せる
const TOP = 104;        // 1 手目の高さ
const ROW = 44;         // 1 手の高さ
const LANES_MAX = 7;    // これより多いと、箱の名前が読めない大きさになる
// CSS の色の名前。box の最初の語がこのどれかのときだけ、色の指定とみなす（Mermaid と同じ）
const CSS_COLORS = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue '
  + 'chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta '
  + 'darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink '
  + 'deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey '
  + 'honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow '
  + 'lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime '
  + 'limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen '
  + 'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid '
  + 'palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue '
  + 'saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle '
  + 'tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor').split(' '));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 文字の幅の見積もり（全角 1 文字＝文字の大きさ、半角＝その 0.62 倍）
const textWidth = (t, size) => [...t].reduce((w, ch) => w + size * (ch.codePointAt(0) < 0x2000 ? 0.62 : 1), 0);
const warnings = [];
const fail = (file, no, msg) => { console.error(`${file}:${no}: ${msg}`); process.exit(1); };

function parse(file) {
  const src = readFileSync(file, 'utf8').split('\n');
  const lanes = [];            // { id, name, actor, group }
  const byId = new Map();
  const groups = [];           // { name }
  const steps = [];            // { from, to, text, reply, self }
  let title = null;
  let group = null;
  let started = false;
  const lane = (id, name = id, actor = false, no = 0) => {
    if (byId.has(id)) {
      const l = byId.get(id);
      if (name !== id) l.name = name;
      if (actor) l.actor = true;
      return l;
    }
    const l = { id, name, actor, group };
    lanes.push(l); byId.set(id, l);
    return l;
  };
  src.forEach((raw, i) => {
    const no = i + 1;
    const line = raw.replace(/%%.*$/, '').trim();
    if (!line) return;
    if (!started) {
      if (line === 'sequenceDiagram') { started = true; return; }
      fail(file, no, '最初の行は sequenceDiagram にする');
    }
    let m;
    // title のあとは、空白か「:」で区切る（titleSvc のように title で始まる id の行を、題名として読まない）
    if ((m = line.match(/^title(?:\s*:\s*|\s+)(.+)$/))) { title = m[1].trim(); return; }
    if (/^(autonumber|activate|deactivate)\b/.test(line)) return;
    if ((m = line.match(/^(participant|actor)\s+(\S+?)(?:\s+as\s+(.+))?$/))) {
      lane(m[2], (m[3] ?? m[2]).trim(), m[1] === 'actor', no);
      return;
    }
    if ((m = line.match(/^box\b\s*(.*)$/))) {
      if (group) fail(file, no, 'box の中に box は書けない');
      // 色の指定（rgb(…)・色の名前）は読まずに、残りを枠の名前にする。
      // 最初の語が CSS の色の名前でなければ、その語も名前の一部（「box Slack ワークスペース」の Slack）
      const c = m[1].match(/^(?:(?:rgba?|hsla?)\s*\([^)]*\)|([A-Za-z]+))\s+(.+)$/);
      const name = (c && (c[1] === undefined || CSS_COLORS.has(c[1].toLowerCase())) ? c[2] : m[1]).trim();
      group = { name }; groups.push(group);
      return;
    }
    if (line === 'end') {
      if (!group) fail(file, no, 'end に対応する box がない（loop・alt などの囲みは使えない）');
      group = null;
      return;
    }
    if (/^(loop|alt|else|opt|par|and|critical|option|break|rect)\b/.test(line)) {
      fail(file, no, `「${line.split(/\s/)[0]}」の囲みは描けない。分かれ道は場面を分けるか、手順の文で書く`);
    }
    if ((m = line.match(/^Note\s+(?:over|left of|right of)\s+([^:]+?)\s*:\s*(.+)$/i))) {
      const ids = m[1].split(',').map(s => s.trim());
      for (const id of ids) lane(id);
      steps.push({ from: ids[0], to: ids[1] ?? null, text: m[2].trim(), self: true, note: true });
      return;
    }
    if ((m = line.match(/^(.+?)\s*(--?>>|--?>|--?\)|--?x)\s*[+-]?\s*(.+?)\s*:\s*(.+)$/))) {
      const [, a, arrow, b, text] = m;
      lane(a); lane(b);
      steps.push({ from: a, to: a === b ? null : b, text: text.trim(), reply: arrow.startsWith('--'), self: a === b });
      return;
    }
    fail(file, no, `読めない行: ${line}`);
  });
  if (!started) fail(file, 1, '最初の行は sequenceDiagram にする');
  if (group) fail(file, src.length, 'box が end で閉じていない');
  if (!steps.length) fail(file, src.length, 'やり取りが 1 つも無い');
  if (lanes.length > LANES_MAX) warnings.push(`${basename(file)}: 登場人物が ${lanes.length} 人いる。${LANES_MAX} 人までにしないと、箱の名前が読めない大きさになる`);
  return { title, lanes, byId, groups, steps };
}

function render(scene, label, sid) {
  const { lanes, byId, groups, steps } = scene;
  const colw = W / lanes.length;
  const xs = new Map(lanes.map((l, i) => [l.id, colw * (i + 0.5)]));
  const H = TOP + steps.length * ROW + 8;
  const g = [];
  g.push(`<defs><marker id="${sid}-m" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="seq-arrowhead" d="M0,0 L10,5 L0,10 z"/></marker>`
    + `<marker id="${sid}-mc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="seq-arrowhead is-current" d="M0,0 L10,5 L0,10 z"/></marker></defs>`);
  // 枠（box）。中の登場人物が並んでいないと 1 つの枠にできない
  for (const gr of groups) {
    const idx = lanes.map((l, i) => (l.group === gr ? i : -1)).filter(i => i >= 0);
    if (!idx.length) continue;
    if (idx[idx.length - 1] - idx[0] + 1 !== idx.length) warnings.push(`「${gr.name}」の枠の中の登場人物が並んでいない。participant を並べる順を変える`);
    const x1 = colw * idx[0] + 4, x2 = colw * (idx[idx.length - 1] + 1) - 4;
    // 枠は <path> で描く。<rect> にすると、check.mjs が枠をまたぐ矢印の文字を「箱からはみ出した文字」として拾う
    const r = 8, y1 = 2, y2 = H - 2;
    g.push(`<path class="seq-group" d="M${(x1 + r).toFixed(0)},${y1} H${(x2 - r).toFixed(0)} Q${x2.toFixed(0)},${y1} ${x2.toFixed(0)},${y1 + r} V${(y2 - r).toFixed(0)} Q${x2.toFixed(0)},${y2.toFixed(0)} ${(x2 - r).toFixed(0)},${y2.toFixed(0)} H${(x1 + r).toFixed(0)} Q${x1.toFixed(0)},${y2.toFixed(0)} ${x1.toFixed(0)},${(y2 - r).toFixed(0)} V${y1 + r} Q${x1.toFixed(0)},${y1} ${(x1 + r).toFixed(0)},${y1} Z"/>`);
    g.push(`<text class="seq-group-label" x="${(x1 + 8).toFixed(0)}" y="18">${esc(gr.name)}</text>`);
  }
  for (const l of lanes) {
    const x = xs.get(l.id);
    if (l.actor) {
      g.push(`<line class="seq-lifeline" x1="${x.toFixed(0)}" y1="84" x2="${x.toFixed(0)}" y2="${(H - 6).toFixed(0)}"/>`);
      g.push(`<g class="seq-actor"><circle cx="${x.toFixed(0)}" cy="30" r="7"/><line x1="${x.toFixed(0)}" y1="37" x2="${x.toFixed(0)}" y2="52"/>`
        + `<line x1="${(x - 11).toFixed(0)}" y1="42" x2="${(x + 11).toFixed(0)}" y2="42"/>`
        + `<line x1="${x.toFixed(0)}" y1="52" x2="${(x - 9).toFixed(0)}" y2="63"/><line x1="${x.toFixed(0)}" y1="52" x2="${(x + 9).toFixed(0)}" y2="63"/></g>`);
      g.push(`<text class="seq-head-label" x="${x.toFixed(0)}" y="80" text-anchor="middle">${esc(l.name)}</text>`);
      continue;
    }
    const bw = Math.min(colw - 16, 150);
    if (textWidth(l.name, 14) > bw - 8) warnings.push(`「${l.name}」が箱に収まらない。as で短い名前にする`);
    g.push(`<line class="seq-lifeline" x1="${x.toFixed(0)}" y1="70" x2="${x.toFixed(0)}" y2="${(H - 6).toFixed(0)}"/>`);
    g.push(`<rect class="seq-head${l.group ? ' is-grouped' : ''}" x="${(x - bw / 2).toFixed(0)}" y="28" width="${bw.toFixed(0)}" height="42" rx="8"/>`);
    g.push(`<text class="seq-head-label" x="${x.toFixed(0)}" y="54" text-anchor="middle">${esc(l.name)}</text>`);
  }
  steps.forEach((st, i) => {
    const k = i + 1, y = TOP + i * ROW;
    // 図には最初の文だけを出す。全文は下のリストに出る
    let lab = `${k}. ${st.text.split('。')[0]}`;
    const fit = W - 8;
    while (textWidth(lab, 13) > fit && lab.length > 4) lab = lab.slice(0, -2) + '…';
    const lw = textWidth(lab, 13);
    if (st.self) {
      const x = st.to ? (xs.get(st.from) + xs.get(st.to)) / 2 : xs.get(st.from);
      const rw = lw + 20, rx = Math.min(Math.max(x - rw / 2, 4), W - 4 - rw);
      g.push(`<g class="seq-msg is-self" data-k="${k}"><rect x="${rx.toFixed(0)}" y="${(y - 14).toFixed(0)}" width="${rw.toFixed(0)}" height="26" rx="6"/>`
        + `<text x="${(rx + 10).toFixed(0)}" y="${(y + 4).toFixed(0)}">${esc(lab)}</text></g>`);
      return;
    }
    const x1 = xs.get(st.from), x2 = xs.get(st.to), d = x2 > x1 ? 1 : -1;
    const tx = Math.min(Math.max((x1 + x2) / 2 - lw / 2, 4), W - 4 - lw);
    g.push(`<g class="seq-msg${st.reply ? ' is-reply' : ''}" data-k="${k}" data-m="${sid}-m" data-mc="${sid}-mc">`
      + `<line x1="${(x1 + d * 4).toFixed(0)}" y1="${(y + 6).toFixed(0)}" x2="${(x2 - d * 4).toFixed(0)}" y2="${(y + 6).toFixed(0)}" marker-end="url(#${sid}-m)"/>`
      + `<text x="${tx.toFixed(0)}" y="${(y - 4).toFixed(0)}">${esc(lab)}</text></g>`);
  });
  const sep = en ? ', ' : '・';
  const who = st => st.self ? (st.to ? `${byId.get(st.from).name}${sep}${byId.get(st.to).name}` : byId.get(st.from).name)
    : `${byId.get(st.from).name} → ${byId.get(st.to).name}`;
  const aria = (en ? `${label}: the exchange between ${lanes.map(l => l.name).join(', ')}. ` : `${label}のやり取り。登場するのは${lanes.map(l => l.name).join('・')}。`)
    + steps.map((st, i) => `${i + 1}. ${who(st)}${en ? ': ' : '：'}${st.text}`).join(' ');
  const svg = `<svg class="seq-svg" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="${esc(aria)}">${g.join('')}</svg>`;
  const lis = steps.map(st => `<li><span class="seq-who">${esc(who(st))}</span>${esc(st.text)}</li>`).join('');
  return `<div class="seq-panel" role="tabpanel"><p class="seq-panel-title">${esc(label)}</p>${svg}<ol class="seq-steps">${lis}</ol></div>`;
}

const en = lang === 'en';
const scenes = files.map(parse);
const names = scenes.map((s, i) => labels[i] || s.title || (en ? `Scene ${i + 1}` : `場面 ${i + 1}`));
// 同じページに図が 2 つ以上あっても、矢印のマーカーの id が重ならないように、中身から名前を作る
const uid = 'seq-' + createHash('sha1').update(files.map(f => readFileSync(f, 'utf8')).join('\n')).digest('hex').slice(0, 6);
const panels = scenes.map((s, i) => render(s, names[i], `${uid}-${i}`)).join('');
// タブと操作のボタンは、スクリプトが動いたときだけ出す（hidden を外す）。動かないときは、場面も図もリストも全部見える
const tabs = scenes.length > 1
  ? `<div class="seq-tabs" role="tablist" aria-label="${en ? 'Scenes' : '場面'}" hidden>${names.map((n, i) => `<button type="button" class="seq-tab" role="tab" aria-selected="${i === 0}">${esc(n)}</button>`).join('')}</div>`
  : '';
const [first, prev, next, all] = en ? ['Restart', 'Back', 'Next', 'Show all'] : ['最初から', '前へ', '次へ', 'すべて表示'];
const controls = `<div class="seq-controls" hidden><button type="button" data-act="first">${first}</button><button type="button" data-act="prev">${prev}</button>`
  + `<button type="button" data-act="next">${next}</button><button type="button" data-act="all">${all}</button><span class="seq-count" aria-live="polite"></span></div>`;
const langAttr = lang ? ` data-i18n lang="${lang}"` : '';
process.stdout.write(`<div class="seq${scenes.length > 1 ? ' has-tabs' : ''}"${langAttr}>${tabs}${controls}${panels}</div>\n`);
for (const w of warnings) console.error(`注意: ${w}`);
