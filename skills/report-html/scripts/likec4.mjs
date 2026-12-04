#!/usr/bin/env node
// このファイルは shared/scripts/likec4.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// LikeC4 のモデル（.c4 ファイル）のビューを、デジタル庁の色の SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/likec4.mjs <モデルのフォルダ | 書き出した.json> <ビューの id> "<代替テキスト>" [<ビューの id> "<代替テキスト>" …]
//                                [--scale <倍率>] [--palette dads|theme] [--fit] [--lang ja|en]
//         node scripts/likec4.mjs <モデルのフォルダ | 書き出した.json> --list   （ビューの id と題名を出す）
//   - 標準出力に、<div class="figure-scroll"><svg ...>...</svg></div> と、詳細を出す欄（.c4-info）を出す。これを <figure> の中に貼る
//   - 読む人は、箱を押す（Enter・Space でも）と、図の下にその箱の詳細（説明・技術・入ってくる線・出ていく線）を見られる。
//     動きは report-html の template.html のスクリプトが付ける（スクリプトが動かないとき・印刷では、詳細は出さない）
//   - ビューを 2 つ以上渡すと、1 つの図の枠に入れる。最初は 1 つ目のビューを出し、中の図がある箱（LikeC4 の navigateTo）は、
//     詳細の「中の図を見る」で、その中の図に切り替える。図の上の「戻る」で元の図に戻る。スクリプトが動かないとき・印刷では、全部を並べて出す
//   - 配置（箱の位置と大きさ・線の通り道・線の名前の位置）は、LikeC4 が決めたものをそのまま使う。
//     モデルのフォルダを渡すと、下の LIKEC4 の版の likec4 で `likec4 export json` を実行して、配置を受け取る。
//     LikeC4 の拡張機能などで書き出した JSON（likec4 export json の出力）を渡してもよい
//   - 箱の形・色・線・文字は、このスクリプトが描き直す。色は svg-guidelines.md の色の表のトークン（var(--…)）で書くので、
//     ダークモードでは図も暗い配色になる。LikeC4 の色の名前（primary・red など）は、下の MEANINGS で表の意味に置き換える
//   - --scale は、LikeC4 の配置を何倍にして描くか。書かないときは 0.6 で、LikeC4 の標準の箱（320×180）が 192×108 になる。
//     図の枠の内側の幅（750px）を超えるときだけ、収まるまで縮める（0.5 まで）。文字は倍率によらず、決まった大きさ（名前 14px・説明 12px。--fit では 1.5 倍）で書く
//   - --palette theme: 色を、ページのテーマの CSS 変数（--paper・--ink・--primary など。slide-html のテーマ）で付ける。省くと dads
//   - --fit: 横に送らず、図の枠の幅に合わせて縮めて見せる（slide-html）。<div class="figure-fit"> で包み、幅の注意は出さない。
//     スライドでは押して調べないので、詳細の欄は出さず、ビューも 1 つだけ受け取る
//   - --lang en: 英語の図にする。読み上げの名前と、詳細の欄の見出し（Description など）を英語にする。図の中の文字はモデルに書いたまま
//   - 描かないもの（アイコン・モデルで決めた色）と、文字が箱に収まらないことは、標準エラーに出す（図は出す）
//
// LikeC4（MIT）は npm の likec4。npm exec で、入っていなければ止まる（入れるときは利用者に聞く。終了コード 3）
import { spawnSync } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { basename, join, resolve } from 'path';
import { FIGURE_INNER_WIDTH, esc, escAttr, output, r1, text, textWidth, wrap } from './diagram.mjs';

const LIKEC4 = 'likec4@1.61.1';

const argv = process.argv.slice(2);
const flag = name => { const i = argv.indexOf(name); if (i < 0) return undefined; const [, v] = argv.splice(i, 2); return v; };
const takeSwitch = name => { const i = argv.indexOf(name); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const fit = takeSwitch('--fit');
const list = takeSwitch('--list');
const palette = flag('--palette') ?? 'dads';
const lang = flag('--lang') ?? 'ja';
const scaleArg = flag('--scale');
const [input, ...rest] = argv;
const specs = [];
for (let i = 0; i < rest.length; i += 2) specs.push({ id: rest[i], alt: rest[i + 1] });
if (!input || (!list && (!specs.length || specs.some(s => !s.alt))) || !['dads', 'theme'].includes(palette) || !['ja', 'en'].includes(lang)) {
  console.error('使い方: node scripts/likec4.mjs <モデルのフォルダ | 書き出した.json> <ビューの id> "<代替テキスト>" [<ビューの id> "<代替テキスト>" …]');
  console.error('                              [--scale <倍率>] [--palette dads|theme] [--fit] [--lang ja|en]');
  console.error('       node scripts/likec4.mjs <モデルのフォルダ | 書き出した.json> --list');
  process.exit(2);
}
if (scaleArg !== undefined && !(Number(scaleArg) > 0)) {
  console.error(`倍率（--scale）は 0 より大きい数で書く: ${scaleArg}`);
  process.exit(2);
}
if (fit && specs.length > 1) {
  console.error('--fit（スライド）では、ビューを 1 つだけ渡す。スライドでは押して図を切り替えないので、ビューごとにスライドを分ける');
  process.exit(2);
}
const fail = msg => {
  console.error(`${input}: ${msg}`);
  process.exit(1);
};

// --- モデルを読む ---
function loadModel() {
  if (!existsSync(input)) fail('見つからない');
  if (/\.(c4|likec4)$/i.test(input)) fail('.c4 のファイルではなく、それを入れたフォルダを渡す（フォルダの中の .c4 をすべて読む）');
  if (statSync(input).isFile()) {
    try {
      return JSON.parse(readFileSync(input, 'utf8'));
    } catch (e) {
      fail(`JSON として読めない（likec4 export json の出力を渡す）: ${e.message}`);
    }
  }
  const dir = mkdtempSync(join(tmpdir(), 'likec4-'));
  const out = join(dir, 'model.json');
  // 止まるときも一時フォルダを消せるよう、結果（JSON か、止まる理由）を受け取ってから消し、そのあとで止まる
  // （try の中で process.exit すると、finally が実行されない）
  let result;
  try {
    // --no: 入っていなければ、ダウンロードせずに止める。Windows の npm は npm.cmd なので、シェルを通して起動する
    const win = process.platform === 'win32';
    const args = ['exec', '--no', `--package=${LIKEC4}`, '--', 'likec4', 'export', 'json', '-o', out, resolve(input)];
    const r = spawnSync(win ? 'npm.cmd' : 'npm', win ? args.map(a => (/\s/.test(a) ? `"${a}"` : a)) : args, {
      encoding: 'utf8', shell: win, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });
    const log = `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '');
    // likec4 export json は、モデルに誤りがあっても、読めた所だけで書き出して終了コード 0 で終わる。
    // そこで、ログの「ERR」の行と、その下の字下げした行（誤りの中身）を出して止まる
    const lines = log.split('\n');
    const errors = [];
    lines.forEach((l, i) => {
      if (!/\bERR\b/.test(l)) return;
      errors.push(l.replace(/^[\d:.]+\s+ERR\s+\S+\s*/, ''));
      for (let j = i + 1; j < lines.length && /^\s/.test(lines[j]); j++) errors.push(lines[j]);
    });
    if (r.error || /missing packages|could not determine executable/i.test(log)) result = { missing: true };
    else if (r.status !== 0 || !existsSync(out) || errors.length) result = { errors: errors.length ? errors : lines.slice(-10) };
    else result = { model: JSON.parse(readFileSync(out, 'utf8')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (result.missing) {
    console.error(`LikeC4（${LIKEC4}）が入っていない。次を実行してよいかを利用者に聞き、よければ実行してから、もう一度実行すること（npm のキャッシュに入る）:`);
    console.error(`  npm exec --yes --package=${LIKEC4} -- likec4 --version`);
    console.error('入れられないとき（ネットにつながらないなど）は、LikeC4 をやめて、今までの描き方（Mermaid・aws.mjs・手描きの SVG）で描く。');
    process.exit(3);
  }
  if (result.errors) fail(`LikeC4 がモデルを読めなかった（.c4 の書き方を直す。Line の番号は 0 から数える）:\n${result.errors.join('\n')}`);
  return result.model;
}
const model = loadModel();
const views = model.views ?? {};
if (list) {
  const ids = Object.keys(views);
  const pad = Math.max(...ids.map(k => k.length)) + 2;
  const KIND = { element: '要素のビュー', dynamic: '動的ビュー', deployment: '配置ビュー' };
  console.log('ビュー（2 つ目の引数に書く id）:');
  for (const [id, v] of Object.entries(views)) console.log(`  ${id.padEnd(pad)}${v.title ?? ''}（${KIND[v._type] ?? v._type}）`);
  process.exit(0);
}
for (const s of specs) {
  const v = views[s.id];
  if (!v) fail(`ビュー「${s.id}」がない。ある id: ${Object.keys(views).join('・')}（node scripts/likec4.mjs ${input} --list で題名も出る）`);
  if (!v.bounds || !Array.isArray(v.nodes)) fail(`ビュー「${s.id}」に配置がない（likec4 export json の出力を、--skip-layout を付けずに作る）`);
  if (specs.filter(t => t.id === s.id).length > 1) fail(`ビュー「${s.id}」を 2 回渡している`);
}

const warnings = [];
const warned = new Set();
const warn = msg => { if (!warned.has(msg)) { warned.add(msg); warnings.push(msg); } };

// --- 色 ---
// LikeC4 の色の名前を、svg-guidelines.md の色の表の意味に置き換える。表の組（線・文字の色と背景の色）で描く
const MEANINGS = {
  primary: 'normal', secondary: 'normal', blue: 'normal', sky: 'normal',
  indigo: 'other', red: 'bad', amber: 'warn', green: 'done', muted: 'minor', gray: 'minor', slate: 'minor',
};
const TOKENS = {
  normal: { fill: 'var(--key-50, #e8f1fe)', line: 'var(--key-900, #0017c1)' },
  bad: { fill: 'var(--red-50, #fdeeee)', line: 'var(--red-1000, #a90000)' },
  warn: { fill: 'var(--yellow-50, #fbf5e0)', line: 'var(--yellow-1100, #6e5600)' },
  done: { fill: 'var(--green-50, #e6f5ec)', line: 'var(--green-900, #115a36)' },
  minor: { fill: 'var(--gray-50, #f2f2f2)', line: 'var(--gray-420, #949494)' },
  other: { fill: 'var(--purple-50, #f1eafa)', line: 'var(--purple-800, #5c10be)' },
};
// theme は、「通常」だけをテーマのキーカラーにする（ほかの意味の色は、slide-html にも同じトークンがある）
const PALETTES = {
  dads: { tones: TOKENS, ink: 'var(--gray-900, #1a1a1a)', sub: 'var(--gray-700, #4d4d4d)', arrow: 'var(--gray-800, #333333)', faint: 'var(--gray-600, #666666)', bg: 'var(--figure-bg, #ffffff)' },
  theme: { tones: { ...TOKENS, normal: { fill: 'var(--primary-light)', line: 'var(--primary)' } }, ink: 'var(--ink)', sub: 'var(--ink-sub)', arrow: 'var(--ink)', faint: 'var(--ink-muted)', bg: 'var(--paper)' },
};
const P = PALETTES[palette];
const toneOf = (color, what) => {
  if (MEANINGS[color]) return P.tones[MEANINGS[color]];
  warn(`${what}の色「${color}」は、色の表にないので「通常」の色で描く（モデルで決めた色は使わない）。色は ${Object.keys(MEANINGS).join('・')} から選ぶ`);
  return P.tones.normal;
};
// 線の色。LikeC4 の標準（gray）は矢印の色。目立たない線（muted など）は薄い灰色
const edgeColor = color => {
  if (color === 'gray' || !color) return P.arrow;
  if (MEANINGS[color] === 'minor') return P.faint;
  return toneOf(color, '線').line;
};

// --- 大きさの決まり（px） ---
// 文字は、--fit（スライド）では 1.5 倍にする。スライドは図を枠に合わせて縮めて置き、図の中の文字も画面で 28px 以上にするため
const K = fit ? 1.5 : 1;
const TITLE = { size: 14 * K, lh: 20 * K, base: 15 * K }; // 箱の名前（太字）。base は行の上からベースラインまで
const SUB = { size: 12 * K, lh: 16 * K, base: 12 * K }; // 技術と説明
const GROUP = { size: 13 * K, h: 20 * K, base: 15 * K }; // 中に箱を持つ箱（境界）の名前
const SMALL = { size: 12 * K, lh: 16 * K, base: 15 * K }; // 線の名前
const LABEL_MAX = 168 * K; // 線の名前を折り返す幅
// --fit のとき、<svg> の width と height を何倍にするか（mermaid.mjs の倍率と同じ。枠より大きくしておき、CSS で枠に合わせて縮める）
const FIT_ZOOM = 3;
const MARGIN = 16; // 図の外周
const ARROW = 8; // 矢印の頭の長さ
const plain = d => (typeof d === 'string' ? d : d?.txt ?? d?.md?.replace(/[*_`#>]/g, '') ?? '').trim();
// 押して調べる図にするか（スライドでは押さないので、しない）
const interactive = !fit;

// 詳細の欄と、図の操作の文字
const UI = {
  ja: {
    hint: '箱を押すと、説明とつながりが出ます。',
    node: t => `${t}（詳細を見る）`,
    tech: '技術', desc: '説明', incoming: '入ってくる線', outgoing: '出ていく線', none: 'この図の中には、説明もつながりもない。',
    from: (a, l) => `「${a}」から${l ? `：${l}` : ''}`,
    to: (b, l) => `「${b}」へ${l ? `：${l}` : ''}`,
    across: (a, b, l) => `「${a}」から「${b}」へ${l ? `：${l}` : ''}`,
    open: t => `中の図を見る（${t}）`,
    back: '「%s」に戻る',
  },
  en: {
    hint: 'Select a box to see its description and connections.',
    node: t => `${t} (show details)`,
    tech: 'Technology', desc: 'Description', incoming: 'Incoming', outgoing: 'Outgoing', none: 'No description or connections in this view.',
    from: (a, l) => `From ${a}${l ? `: ${l}` : ''}`,
    to: (b, l) => `To ${b}${l ? `: ${l}` : ''}`,
    across: (a, b, l) => `From ${a} to ${b}${l ? `: ${l}` : ''}`,
    open: t => `Open the inside view (${t})`,
    back: 'Back to %s',
  },
}[lang];

// 図の id。モデルのフォルダ（か JSON）の名前とビューの id から作る（1 つの資料の中で重ねない。フォルダ名の頭の likec4- は省く）
const base = basename(resolve(input)).replace(/\.json$/i, '').replace(/^likec4-/, '');
const svgIdOf = viewId => `c4-${`${base}-${viewId}`.replace(/[^A-Za-z0-9_-]/g, '-')}${lang === 'en' ? '-en' : ''}`;
const viewTitle = viewId => views[viewId]?.title ?? viewId;
const included = new Set(specs.map(s => s.id));

// --- 箱の形 ---
// 形ごとに、輪郭の SVG と、文字を置く内側（inner）と、中の図がある印を置く右上の角（corner）を返す
const stroke = (line, dash) => `stroke="${line}" stroke-width="1.5"${dash ? ` stroke-dasharray="${dash}"` : ''}`;
function shapeOf(kind, b, t, dash) {
  const { x, y, w, h } = b;
  const paint = `fill="${t.fill}" ${stroke(t.line, dash)}`;
  const inset = (l, tp, r, bt) => ({ x: x + l, y: y + tp, w: w - l - r, h: h - tp - bt });
  switch (kind) {
    case 'person': {
      // 頭の丸を、体の箱の上の辺に重ねる
      const rad = Math.min(16, h * 0.16), top = y + rad * 1.4;
      return {
        svg: `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(w)}" height="${r1(y + h - top)}" rx="14" ${paint}/>\n<circle cx="${r1(x + w / 2)}" cy="${r1(y + rad)}" r="${r1(rad)}" ${paint}/>`,
        inner: inset(12, rad * 2 + 4, 12, 8),
        corner: { x: x + w - 20, y: top + 6 },
      };
    }
    case 'storage':
    case 'cylinder': {
      const ry = Math.min(9, h * 0.1);
      return {
        svg: `<path d="M${r1(x)},${r1(y + ry)} A${r1(w / 2)},${r1(ry)} 0 0 1 ${r1(x + w)},${r1(y + ry)} L${r1(x + w)},${r1(y + h - ry)} A${r1(w / 2)},${r1(ry)} 0 0 1 ${r1(x)},${r1(y + h - ry)} Z" ${paint}/>\n`
          + `<path d="M${r1(x)},${r1(y + ry)} A${r1(w / 2)},${r1(ry)} 0 0 0 ${r1(x + w)},${r1(y + ry)}" fill="none" ${stroke(t.line, dash)}/>`,
        inner: inset(10, ry * 2 + 4, 10, ry + 4),
        corner: { x: x + w - 20, y: y + ry * 2 + 4 },
      };
    }
    case 'queue': {
      const rx = Math.min(10, w * 0.06);
      return {
        svg: `<path d="M${r1(x + rx)},${r1(y)} L${r1(x + w - rx)},${r1(y)} A${r1(rx)},${r1(h / 2)} 0 0 1 ${r1(x + w - rx)},${r1(y + h)} L${r1(x + rx)},${r1(y + h)} A${r1(rx)},${r1(h / 2)} 0 0 1 ${r1(x + rx)},${r1(y)} Z" ${paint}/>\n`
          + `<path d="M${r1(x + w - rx)},${r1(y)} A${r1(rx)},${r1(h / 2)} 0 0 0 ${r1(x + w - rx)},${r1(y + h)}" fill="none" ${stroke(t.line, dash)}/>`,
        inner: inset(rx + 8, 8, rx * 2 + 8, 8),
        corner: { x: x + w - rx * 2 - 16, y: y + 6 },
      };
    }
    case 'browser': {
      const bar = 16;
      const dots = [0, 1, 2].map(i => `<circle cx="${r1(x + 10 + i * 9)}" cy="${r1(y + bar / 2)}" r="2.5" fill="${t.line}"/>`).join('');
      return {
        svg: `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="6" ${paint}/>\n<path d="M${r1(x)},${r1(y + bar)} L${r1(x + w)},${r1(y + bar)}" ${stroke(t.line)}/>${dots}`,
        inner: inset(10, bar + 6, 10, 6),
        corner: { x: x + w - 16, y: y + 3 },
      };
    }
    case 'mobile': {
      return {
        svg: `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="10" ${paint}/>\n`
          + `<circle cx="${r1(x + 12)}" cy="${r1(y + h / 2)}" r="4" fill="none" ${stroke(t.line)}/>`
          + `<rect x="${r1(x + 24)}" y="${r1(y + 8)}" width="${r1(w - 32)}" height="${r1(h - 16)}" rx="3" fill="none" ${stroke(t.line)}/>`,
        inner: inset(30, 12, 14, 12),
        corner: { x: x + w - 24, y: y + 12 },
      };
    }
    case 'document': {
      const wv = Math.min(8, h * 0.08);
      return {
        svg: `<path d="M${r1(x)},${r1(y)} L${r1(x + w)},${r1(y)} L${r1(x + w)},${r1(y + h - wv)} Q${r1(x + w * 0.75)},${r1(y + h - wv * 3)} ${r1(x + w / 2)},${r1(y + h - wv)} T${r1(x)},${r1(y + h - wv)} Z" ${paint}/>`,
        inner: inset(10, 8, 10, wv * 2 + 4),
        corner: { x: x + w - 16, y: y + 6 },
      };
    }
    case 'bucket': {
      const ry = Math.min(9, h * 0.1);
      return {
        svg: `<path d="M${r1(x)},${r1(y + ry)} L${r1(x + w * 0.12)},${r1(y + h - ry)} A${r1(w * 0.38)},${r1(ry)} 0 0 0 ${r1(x + w * 0.88)},${r1(y + h - ry)} L${r1(x + w)},${r1(y + ry)} Z" ${paint}/>\n`
          + `<ellipse cx="${r1(x + w / 2)}" cy="${r1(y + ry)}" rx="${r1(w / 2)}" ry="${r1(ry)}" ${paint}/>`,
        inner: inset(w * 0.15, ry * 2 + 4, w * 0.15, ry + 4),
        corner: { x: x + w * 0.85 - 14, y: y + ry * 2 + 4 },
      };
    }
    case 'component': {
      const tab = (ty) => `<rect x="${r1(x)}" y="${r1(ty)}" width="16" height="10" rx="2" ${paint}/>`;
      return {
        svg: `<rect x="${r1(x + 8)}" y="${r1(y)}" width="${r1(w - 8)}" height="${r1(h)}" rx="4" ${paint}/>\n${tab(y + h * 0.25 - 5)}${tab(y + h * 0.6 - 5)}`,
        inner: inset(24, 8, 10, 8),
        corner: { x: x + w - 16, y: y + 6 },
      };
    }
    default: {
      if (kind && kind !== 'rectangle') warn(`形「${kind}」は描けないので、四角で描く`);
      return { svg: `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="6" ${paint}/>`, inner: inset(10, 8, 10, 8), corner: { x: x + w - 16, y: y + 6 } };
    }
  }
}
const BORDERS = { dashed: '6 4', dotted: '2 3' };
// 中の図がある印（四角の右上から矢印が出る形）。c は左上の角
const navIcon = (c, color) => `<path class="c4-nav-icon" d="M${r1(c.x + 4)},${r1(c.y)} L${r1(c.x)},${r1(c.y)} L${r1(c.x)},${r1(c.y + 10)} L${r1(c.x + 10)},${r1(c.y + 10)} L${r1(c.x + 10)},${r1(c.y + 6)} M${r1(c.x + 5)},${r1(c.y + 5)} L${r1(c.x + 10)},${r1(c.y)} M${r1(c.x + 7)},${r1(c.y)} L${r1(c.x + 10)},${r1(c.y)} L${r1(c.x + 10)},${r1(c.y + 3)}" fill="none" stroke="${color}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
// 押して調べる箱の、選んだときの縁取り（色と見え方は template.html の CSS で付ける。CSS がなければ見えない）
const ring = b => `<rect class="c4-ring" x="${r1(b.x - 4)}" y="${r1(b.y - 4)}" width="${r1(b.w + 8)}" height="${r1(b.h + 8)}" rx="10" fill="none"/>`;
// data-c4-parent は、この箱を囲む箱の id。ビューの group（id が @gr1 など）の中の箱は、id の頭が group の id にならないので、
// 箱の入れ子は id でなく、これで決める（template.html のスクリプトが使う）
const nodeOpen = n => (interactive ? `<g class="c4-node" data-c4-id="${escAttr(n.id)}"${n.parent ? ` data-c4-parent="${escAttr(n.parent)}"` : ''} tabindex="0" role="button" aria-label="${escAttr(UI.node(n.title))}">` : '');
const gClose = interactive ? '</g>' : '';

// --- 線 ---
// 矢印の頭。tip が先端、from は手前の点（曲線の向きのとおりに傾ける）。HEADS は、線を頭の手前で止める長さ
const HEADS = {
  normal: ARROW - 1, onormal: ARROW, open: 1, vee: 1, diamond: 11, odiamond: 12, dot: 7, odot: 8, crow: 0, none: 0,
};
function marker(type, tip, from, color) {
  const dx = tip.x - from.x, dy = tip.y - from.y, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const at = (a, s) => `${r1(tip.x - ux * a - uy * s)},${r1(tip.y - uy * a + ux * s)}`;
  const hollow = `fill="${P.bg}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"`;
  switch (type) {
    case 'none': return '';
    case 'onormal': return `<path d="M${at(0, 0)} L${at(ARROW, 4.5)} L${at(ARROW, -4.5)} Z" ${hollow}/>`;
    case 'open':
    case 'vee': return `<path d="M${at(ARROW, 4.5)} L${at(0, 0)} L${at(ARROW, -4.5)}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`;
    case 'diamond': return `<path d="M${at(0, 0)} L${at(6, 4)} L${at(12, 0)} L${at(6, -4)} Z" fill="${color}"/>`;
    case 'odiamond': return `<path d="M${at(0, 0)} L${at(6, 4)} L${at(12, 0)} L${at(6, -4)} Z" ${hollow}/>`;
    case 'dot': case 'odot': {
      const [cx, cy] = at(4, 0).split(',');
      return `<circle cx="${cx}" cy="${cy}" r="4" ${type === 'dot' ? `fill="${color}"` : hollow}/>`;
    }
    case 'crow': return `<path d="M${at(ARROW, 0)} L${at(0, 4.5)} M${at(ARROW, 0)} L${at(0, 0)} M${at(ARROW, 0)} L${at(0, -4.5)}" fill="none" stroke="${color}" stroke-width="1.5"/>`;
    default: return `<path d="M${at(0, 0)} L${at(ARROW, 4.5)} L${at(ARROW, -4.5)} Z" fill="${color}"/>`;
  }
}
// 線の端の向きを決める手前の点（端と同じ点が続くときは、さらに手前を見る）
const before = (pts, i, step) => {
  for (let j = i + step; j >= 0 && j < pts.length; j += step) if (Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y) > 0.5) return pts[j];
  return pts[i];
};
// 点 p を、from から p への向きに d だけ進める（d が負なら戻す）
const advance = (p, from, d) => {
  const len = Math.hypot(p.x - from.x, p.y - from.y) || 1;
  return { x: p.x + ((p.x - from.x) / len) * d, y: p.y + ((p.y - from.y) / len) * d };
};
// LikeC4 の配置を決める Graphviz は、矢印の頭のある端では、曲線を頭の長さ（LikeC4 の配置で 10）だけ手前で止める。
// 頭の先端は、そこから同じ長さだけ先（箱の縁）に置く。頭のない端の曲線は、箱の縁まで届いている
const GV_HEAD = 10;
// 線の上の点。曲線（始めの点と、3 つずつの組）は、組ごとに 10 に分けた点にする。組にならないときは、折れ線の点のまま
function along(p, k) {
  if (k % 3 !== 0) return p;
  const out = [p[0]];
  for (let i = 0; i + 3 <= k; i += 3) {
    const [a, b, c, d] = p.slice(i, i + 4);
    for (let j = 1; j <= 10; j++) {
      const t = j / 10, u = 1 - t;
      out.push({
        x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
        y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
      });
    }
  }
  return out;
}
const LINES = { dashed: '6 4', dotted: '2 3' };
const CIRCLED = n => (n >= 1 && n <= 20 ? String.fromCodePoint(0x245f + n) : `(${n})`);
// 動的ビューの手順の番号。手順は id が step-01、parallel の中の手順は step-02:par.01 のようになる。
// 1 段目は ①②、parallel の中は LikeC4 の画面と同じ「2.1」の形にする
const stepOf = id => {
  const m = /^step-(\d+)(?::[a-z]+\.(\d+))?$/.exec(id);
  if (!m) return '';
  return m[2] ? `${Number(m[1])}.${Number(m[2])}` : CIRCLED(Number(m[1]));
};
const meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// --- 1 つのビューを描く ---
// SVG と、その幅と、箱ごとの詳細の HTML を返す
function render(viewId, alt) {
  const view = views[viewId];
  const where = specs.length > 1 ? `ビュー「${viewId}」の` : '';
  const b0 = view.bounds;
  // 倍率を書かないときは 0.6。図の枠の内側の幅（750px）を超えるときだけ、収まるまで縮める（0.5 まで。それより小さいと文字が箱に収まらない）。
  // --fit では縮めない（幅の上限はなく、図ごと枠に合わせて縮めて置く）
  const S = scaleArg !== undefined ? Number(scaleArg) : fit ? 0.6 : Math.min(0.6, Math.max(0.5, (FIGURE_INNER_WIDTH - 2 * MARGIN) / b0.width));
  const X = x => MARGIN + (x - b0.x) * S;
  const Y = y => MARGIN + (y - b0.y) * S;
  // 小数の誤差で、ちょうど 750px に収まる図が 751px にならないよう、切り上げる前にわずかに引く
  const W = Math.ceil(b0.width * S + 2 * MARGIN - 1e-6);
  const H = Math.ceil(b0.height * S + 2 * MARGIN - 1e-6);
  const nodeById = new Map(view.nodes.map(n => [n.id, n]));
  // 箱 id が箱 g の中にあるか（g 自身も含む）。囲む箱を parent でたどる
  const isIn = (id, g) => {
    for (let x = id; x; x = nodeById.get(x)?.parent) if (x === g) return true;
    return false;
  };
  // 中の図へ移れる箱（移る先のビューを、この図の枠に入れたときだけ）
  const navOf = n => (interactive && n.navigateTo && included.has(n.navigateTo) && n.navigateTo !== viewId ? n.navigateTo : null);

  // --- 箱 ---
  const out = [];
  const nodeBoxes = [];
  const groups = view.nodes.filter(n => n.children?.length).sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const leaves = view.nodes.filter(n => !n.children?.length);
  // 中に箱を持つ箱（境界）は、色の線の破線で囲み、左上に名前を書く。名前は、線を描いたあとに背景の四角を敷いて書く
  // （LikeC4 は名前の所にも線を通すので、線の上に書かないと、名前が線で読みにくくなる）
  const groupTitles = [];
  for (const n of groups) {
    const t = toneOf(n.color, `${where}箱「${n.title}」`);
    const x = X(n.x), y = Y(n.y), w = n.width * S, h = n.height * S;
    out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="8" fill="none" ${stroke(t.line, BORDERS[n.style?.border] ?? '6 4')}/>`);
    const tw = Math.ceil(textWidth(n.title, GROUP.size, true));
    if (tw + 24 > w) warn(`${where}箱「${n.title}」の名前が、枠からはみ出す。名前を短くする`);
    // 名前は線の色で書く。ただし「補足」の線の色（--gray-420）は文字には薄すぎる（白の上で 3.03:1）ので、補助の文字の色にする
    groupTitles.push({ x: x + 8, y: y + 6, w: tw + 8, h: GROUP.h, n, color: MEANINGS[n.color] === 'minor' ? P.sub : t.line, line: t.line, nav: navOf(n) });
  }
  for (const n of leaves) {
    const t = toneOf(n.color, `${where}箱「${n.title}」`);
    if (n.icon) warn(`アイコン（${n.icon} など）は描かない。形（shape）と名前で示す`);
    const box = { x: X(n.x), y: Y(n.y), w: n.width * S, h: n.height * S };
    nodeBoxes.push({ ...box, id: n.id });
    const { svg, inner, corner } = shapeOf(n.shape, box, t, BORDERS[n.style?.border]);
    out.push(nodeOpen(n) + (interactive ? ring(box) : ''));
    out.push(svg);
    if (navOf(n)) out.push(navIcon(corner, t.line));
    const title = wrap(n.title, TITLE.size, true, inner.w);
    const tech = n.technology ? wrap(n.technology, SUB.size, false, inner.w) : [];
    const desc = plain(n.description) ? wrap(plain(n.description), SUB.size, false, inner.w) : [];
    const blockH = title.length * TITLE.lh + (tech.length ? 2 * K + tech.length * SUB.lh : 0) + (desc.length ? 4 * K + desc.length * SUB.lh : 0);
    if (blockH > inner.h + 2) warn(`${where}箱「${n.title}」に、名前と説明が収まらない。説明を短くするか、倍率を上げるか、箱を大きくする（style { size lg }）`);
    const cx = inner.x + inner.w / 2;
    let ty = inner.y + (inner.h - blockH) / 2;
    for (const line of title) {
      out.push(text(cx, ty + TITLE.base, line, TITLE.size, ` text-anchor="middle" font-weight="700" fill="${P.ink}"`));
      ty += TITLE.lh;
    }
    if (tech.length) ty += 2 * K;
    for (const line of tech) {
      out.push(text(cx, ty + SUB.base, line, SUB.size, ` text-anchor="middle" fill="${P.sub}"`));
      ty += SUB.lh;
    }
    if (desc.length) ty += 4 * K;
    for (const line of desc) {
      out.push(text(cx, ty + SUB.base, line, SUB.size, ` text-anchor="middle" fill="${P.sub}"`));
      ty += SUB.lh;
    }
    out.push(gClose);
  }

  // --- 線 ---
  const labels = [];
  const edges = [];
  for (const e of view.edges ?? []) {
    const pts = (e.points ?? []).map(([x, y]) => ({ x: X(x), y: Y(y) }));
    if (pts.length < 2) continue;
    const color = edgeColor(e.color);
    // dir が back の線は、点が先（target）から元（source）の順に並ぶ。矢印の頭は、点の始め（先の側）に付ける
    const back = e.dir === 'back';
    const atStart = (back ? e.head ?? 'normal' : e.tail) ?? 'none';
    const atEnd = (back ? e.tail : e.head ?? 'normal') ?? 'none';
    for (const type of [atStart, atEnd]) if (!(type in HEADS)) warn(`矢印の頭「${type}」は描けないので、ふつうの矢印で描く`);
    const k = pts.length - 1;
    const fromS = before(pts, 0, 1), fromE = before(pts, k, -1);
    const tipS = atStart === 'none' ? pts[0] : advance(pts[0], fromS, GV_HEAD * S);
    const tipE = atEnd === 'none' ? pts[k] : advance(pts[k], fromE, GV_HEAD * S);
    // 線は、頭の手前まで引く（線の太さで頭の先がつぶれないように）
    const line = pts.map(p => ({ ...p }));
    if (atStart !== 'none') line[0] = advance(tipS, fromS, -(HEADS[atStart] ?? HEADS.normal));
    if (atEnd !== 'none') line[k] = advance(tipE, fromE, -(HEADS[atEnd] ?? HEADS.normal));
    // 点は、始めの点と、3 つずつの組（2 つの制御点と、次の点）の 3 次ベジェ曲線（Graphviz の曲線）。組にならないときは折れ線
    let d = `M${r1(line[0].x)},${r1(line[0].y)}`;
    if (k % 3 === 0) for (let i = 1; i < line.length; i += 3) d += ` C${[line[i], line[i + 1], line[i + 2]].map(p => `${r1(p.x)},${r1(p.y)}`).join(' ')}`;
    else for (const p of line.slice(1)) d += ` L${r1(p.x)},${r1(p.y)}`;
    const ends = ` data-c4-from="${escAttr(e.source)}" data-c4-to="${escAttr(e.target)}"`;
    out.push(interactive ? `<g class="c4-edge"${ends}>` : '');
    out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"${LINES[e.line] ? ` stroke-dasharray="${LINES[e.line]}"` : ''}/>`);
    out.push(marker(atStart, tipS, fromS, color));
    out.push(marker(atEnd, tipE, fromE, color));
    out.push(gClose);
    // 動的ビューの線は、手順の番号（①②…。parallel の中は 2.1 など）を名前の頭に付ける
    const name = [stepOf(e.id), plain(e.label)].filter(Boolean).join(' ');
    edges.push({ e, name });
    if (!name) continue;
    // 技術（technology）は、名前の下の行に補助の文字の色で書く
    const nameLines = wrap(name, SMALL.size, false, LABEL_MAX);
    const lines = [...nameLines, ...(e.technology ? wrap(`[${e.technology}]`, SMALL.size, false, LABEL_MAX) : [])];
    const lw = Math.ceil(Math.max(...lines.map(l => textWidth(l, SMALL.size)))) + 12 * K;
    const lh = lines.length * SMALL.lh + 4 * K;
    // LikeC4 が決めた名前の位置の真ん中に置く（名前の位置がないときは、線の真ん中の点）
    const mid = e.labelBBox
      ? { x: X(e.labelBBox.x + e.labelBBox.width / 2), y: Y(e.labelBBox.y + e.labelBBox.height / 2) }
      : pts[Math.floor(k / 2)];
    const box = { x: mid.x - lw / 2, y: mid.y - lh / 2, w: lw, h: lh, lines, nameCount: nameLines.length, name, e, ends };
    // この図の文字は LikeC4 の文字より大きいので、名前の四角が自分の線を覆うことがある。覆うときは、
    // 線から名前の位置へ向かう向き（名前の位置が線の上なら、線に直角な向き。横の線なら上、縦の線なら右）に、覆わなくなるまでずらす
    const curve = along([tipS, ...line.slice(1, k), tipE], k);
    const covers = () => curve.some(p => p.x > box.x - 2 && p.x < box.x + box.w + 2 && p.y > box.y - 2 && p.y < box.y + box.h + 2);
    if (covers()) {
      const dist = p => Math.hypot(p.x - mid.x, p.y - mid.y);
      const i = curve.reduce((b, p, j) => (dist(p) < dist(curve[b]) ? j : b), 0);
      let vx = mid.x - curve[i].x, vy = mid.y - curve[i].y;
      if (Math.hypot(vx, vy) < 1) {
        const tx = curve[Math.min(i + 1, curve.length - 1)].x - curve[Math.max(i - 1, 0)].x;
        const ty = curve[Math.min(i + 1, curve.length - 1)].y - curve[Math.max(i - 1, 0)].y;
        [vx, vy] = Math.abs(tx) >= Math.abs(ty) ? [ty, -Math.abs(tx)] : [Math.abs(ty), -tx];
      }
      const len = Math.hypot(vx, vy) || 1;
      for (let n = 0; n < 80 && covers(); n++) {
        box.x += (vx / len) * 2;
        box.y += (vy / len) * 2;
      }
    }
    box.x = Math.max(0, Math.min(W - lw, box.x));
    box.y = Math.max(0, Math.min(H - lh, box.y));
    labels.push(box);
  }
  for (const g of groupTitles) {
    const chip = { x: g.x, y: g.y, w: g.w + (g.nav ? 16 : 0), h: g.h };
    out.push(interactive ? nodeOpen(g.n) + ring(chip) : '');
    out.push(`<rect x="${r1(chip.x)}" y="${r1(chip.y)}" width="${r1(chip.w)}" height="${chip.h}" rx="4" fill="${P.bg}"/>`);
    out.push(text(g.x + 4, g.y + GROUP.base, g.n.title, GROUP.size, ` font-weight="700" fill="${g.color}"`));
    if (g.nav) out.push(navIcon({ x: g.x + g.w + 2, y: g.y + (g.h - 10) / 2 }, g.line));
    out.push(gClose);
  }
  for (const [i, l] of labels.entries()) {
    const hit = nodeBoxes.find(n => meet(l, n));
    if (hit) warn(`${where}線「${l.e.source} → ${l.e.target}」の名前「${l.name}」が、箱「${hit.id}」と重なる。名前を短くするか、ビューの autoLayout で間隔を広げる（例: autoLayout TopBottom 120 100）か、倍率を上げる`);
    const title = groupTitles.find(g => meet(l, g));
    if (title) warn(`${where}線「${l.e.source} → ${l.e.target}」の名前「${l.name}」が、境界の名前「${title.n.title}」と重なる。名前を短くするか、ビューの autoLayout で間隔を広げる`);
    const other = labels.slice(0, i).find(m => meet(l, m));
    if (other) warn(`${where}線「${l.e.source} → ${l.e.target}」の名前と、線「${other.e.source} → ${other.e.target}」の名前が重なる。名前を短くするか、ビューの autoLayout で間隔を広げる`);
    out.push(interactive ? `<g class="c4-label"${l.ends}>` : '');
    out.push(`<rect x="${r1(l.x)}" y="${r1(l.y)}" width="${l.w}" height="${l.h}" rx="4" fill="${P.bg}"/>`);
    l.lines.forEach((line, j) => out.push(text(l.x + l.w / 2, l.y + SMALL.base + j * SMALL.lh, line, SMALL.size, ` text-anchor="middle" fill="${j < l.nameCount ? P.ink : P.sub}"`)));
    out.push(gClose);
  }

  // --- 箱ごとの詳細（押したときに図の下に出す）---
  // 線は、この図に描いたものだけを挙げる。境界の箱は、境界をまたぐ線（中の箱と外の箱を結ぶ線）を挙げる
  const details = [];
  if (interactive) {
    const titleOf = id => nodeById.get(id)?.title ?? id;
    for (const n of view.nodes) {
      const group = !!n.children?.length;
      const ins = edges.filter(({ e }) => isIn(e.target, n.id) && !isIn(e.source, n.id));
      const outs = edges.filter(({ e }) => isIn(e.source, n.id) && !isIn(e.target, n.id));
      // 境界の箱の線は、中のどの箱につながるかも書く
      const item = ({ e, name }, incoming) => {
        if (group) return UI.across(titleOf(e.source), titleOf(e.target), name);
        return incoming ? UI.from(titleOf(e.source), name) : UI.to(titleOf(e.target), name);
      };
      const rows = [];
      if (n.technology) rows.push([UI.tech, esc(n.technology)]);
      if (plain(n.description)) rows.push([UI.desc, esc(plain(n.description))]);
      if (ins.length) rows.push([UI.incoming, `<ul>${ins.map(x => `<li>${esc(item(x, true))}</li>`).join('')}</ul>`]);
      if (outs.length) rows.push([UI.outgoing, `<ul>${outs.map(x => `<li>${esc(item(x, false))}</li>`).join('')}</ul>`]);
      const nav = navOf(n);
      details.push(
        `<div class="c4-detail" data-c4-view="${escAttr(viewId)}" data-c4-id="${escAttr(n.id)}" hidden>`
        + `<p class="c4-detail-title">${esc(n.title)}</p>`
        + (rows.length ? `<dl class="c4-detail-list">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : `<p>${UI.none}</p>`)
        + (nav ? `<p class="c4-detail-actions"><button type="button" class="c4-open" data-c4-nav="${escAttr(nav)}">${esc(UI.open(viewTitle(nav)))}</button></p>` : '')
        + '</div>',
      );
    }
  }

  const svg = [
    `<svg id="${svgIdOf(viewId)}" class="likec4" width="${fit ? W * FIT_ZOOM : W}" height="${fit ? H * FIT_ZOOM : H}" viewBox="0 0 ${W} ${H}" role="${interactive ? 'group' : 'img'}" aria-label="${escAttr(alt)}"${interactive ? ` data-c4-view="${escAttr(viewId)}" data-c4-title="${escAttr(viewTitle(viewId))}"` : ''} xmlns="http://www.w3.org/2000/svg">`,
    ...out.filter(Boolean),
    '</svg>',
  ].join('\n');
  return { svg, W, details };
}

const drawn = specs.map(s => render(s.id, s.alt));

// 2 つ目からのビューは、前のビューの箱から移れるものだけを入れる（移れないビューは、見る手立てがない）
if (specs.length > 1) {
  const reach = new Set([specs[0].id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const id of [...reach]) {
      for (const n of views[id].nodes) {
        if (n.navigateTo && included.has(n.navigateTo) && !reach.has(n.navigateTo)) {
          reach.add(n.navigateTo);
          changed = true;
        }
      }
    }
  }
  for (const s of specs.slice(1)) {
    if (!reach.has(s.id)) warn(`ビュー「${s.id}」には、1 つ目のビューの箱からたどって移れない。箱から移れるのは、その箱の中を開いたビュー（view <id> of <要素の id>）だけ。移れないビューは、別の図にする`);
  }
}

// 図の上の操作（「戻る」と、いまどの図か）と、図の下の詳細の欄
const bar = specs.length > 1 ? `<div class="c4-bar" data-c4-back="${escAttr(UI.back)}" hidden><button type="button" class="c4-back"></button><span class="c4-where" aria-live="polite"></span></div>\n` : '';
const info = interactive ? `<div class="c4-info" aria-live="polite">\n<p class="c4-hint" hidden>${UI.hint}</p>\n${drawn.flatMap(d => d.details).join('\n')}\n</div>\n` : '';

output({
  svg: drawn.map(d => d.svg).join('\n'), width: Math.max(...drawn.map(d => d.W)), alt: specs[0].alt, lang, warnings, fit,
  before: bar, after: info,
  hint: 'ビューを縦向き（autoLayout TopBottom）にする・include で箱を減らす・箱を小さくする（style { size sm }）で収まらないかを先に試すこと。',
});
