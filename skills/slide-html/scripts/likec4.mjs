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
//   - 押して調べる図（--fit でない図）には、関係の図（拡大の枠で、箱の「関係を見る」から開く。LikeC4 の「Relationships of」）のデータも埋め込む。
//     要素ごと・範囲（モデル全体と、渡したビューの「この図の中」）ごとに、LikeC4 と同じ計算（compute.ts の列の決め方と、layout.ts の dagre の値）で、
//     箱の位置・線の道筋・線の名前の位置を組み立てるときに決め、詳細の欄（.c4-info）の中に <script type="application/json" class="c4-rel"> で入れる。
//     dagre（@dagrejs/dagre 1.1.8）はここで動的に読み込み、資料の HTML には入れない（slide-html には写る scripts/likec4.mjs だが、--fit のときは読み込まない）。
//     入っていないときは、標準エラーに知らせて、関係の図なしで図を出す。印刷とスクリプトが動かない表示先では、JSON は何も出さない
//   - 同じ JSON（c4-rel）に、拡大の枠の詳細の枠・線のポップオーバー・つながりの詳細の枠のデータも入れる。
//     els: 要素ごとの技術・説明・リンク・メタデータ・関係の数。rels と views[ビュー].ed: 図の線ごとの、元になった関係・元と先の要素・名前（ポップオーバーと線を選ぶ一覧に使う）。
//     views[ビュー].h: その図に描いていない関係の数（詳細の枠の「N 個の関係が隠れている」）。
//     rd（つながりの詳細の枠）: 図の線ごと（LikeC4 の computeEdgeDetailsViewData と同じに、その線の元になった関係）と、関係の図の線ごと
//     （computeRelationshipDetailsViewData と同じに、その線の元と先の要素の間のすべての関係）に、元の要素（左の列）・関係・先の要素（右の列）を決めて、
//     layout.ts の dagre の値（関係の図と同じ値。ただし線の名前の場所は名前の大きさ、4 本目の線から箱を高くする、線が 5 本・10 本を超えたら名前の幅を 400・800 以上にする）で
//     2 列に並べる。同じ並べ方は 1 つにまとめる。dagre はここで読み込み、資料の HTML には入れない
//
//   - 動的ビュー（dynamic view）は、ビューの variant で形を決める。variant sequence ならシーケンス図、書かなければ構成図で、本文の中に描く。
//     シーケンス図の形は、LikeC4 が likec4 export json に書き出す sequenceLayout（登場人物・活性化の帯・手順の線の端・線の名前の大きさ・囲み・まとまりの枠の位置）を
//     そのまま使い、ふだんの図と同じ倍率で描く（並べ方は計算し直さない）。生存線・活性化の帯・手順の線（返事は左向き・自分への呼び出しは右へ出て戻る）・
//     線の名前の札（番号のセルと名前）・囲み（parallel・opt・loop・break・alt・try）・まとまりの枠を描き、手順の番号は LikeC4 と同じ通し番号にする。
//     図の下に、手順の一覧（番号・元 → 先・手順の名前・notes の補足。notes は段落・箇条書き・太字だけ読む）と、本文の中の操作（最初から・前へ・次へ・すべて表示）を付ける
//     （操作はスクリプトが動いたときだけ出る）。押して調べる図では、もう一方の形の図を隠して入れ（.c4-alt）、手順を追う見方のデータ（script.c4-seq）も埋め込む。
//     拡大の枠の「図」「シーケンス」の切り替えと、「始める」で手順を追う見方は、template.html のスクリプトが付ける。--fit では、variant の形を 1 つだけ、動かない図で描く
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
    seqFirst: '最初から', seqPrev: '前へ', seqNext: '次へ', seqAll: 'すべて表示', seqCount: '手順 %1 / %2',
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
    seqFirst: 'Restart', seqPrev: 'Back', seqNext: 'Next', seqAll: 'Show all', seqCount: 'Step %1 of %2',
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
      // 四角の左に、人のアイコン（丸い頭と台形の胴体）を線の色で塗って置き、名前と説明はその右に書く
      // （四角に丸が乗った形では、人に見えにくい）
      const s = 1.25 * Math.min(1, h / 108), px = x + 22 * s, cy = y + h / 2;
      const hr = 7 * s, neck = cy - 2 * s, foot = cy + 16 * s;
      const torso = `M${r1(px - 6 * s)},${r1(neck)} L${r1(px + 6 * s)},${r1(neck)} L${r1(px + 12 * s)},${r1(foot)} L${r1(px - 12 * s)},${r1(foot)} Z`;
      return {
        svg: `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="8" ${paint}/>\n`
          + `<circle cx="${r1(px)}" cy="${r1(cy - 12 * s)}" r="${r1(hr)}" fill="${t.line}"/>`
          + `<path d="${torso}" fill="${t.line}" stroke="${t.line}" stroke-width="2" stroke-linejoin="round"/>`,
        inner: inset(40 * s, 8, 10, 8),
        corner: { x: x + w - 16, y: y + 6 },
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

// 図を描く倍率（LikeC4 の座標に何をかけるか）。--scale を書かないときは 0.6 で、図の枠の内側の幅（750px）を超えるときだけ、収まるまで縮める（0.5 まで。
// それより小さいと文字が箱に収まらない）。--fit では縮めない（幅の上限はなく、図ごと枠に合わせて縮めて置く）
const scaleOf = (viewId, bounds = views[viewId].bounds) => (scaleArg !== undefined ? Number(scaleArg) : fit ? 0.6 : Math.min(0.6, Math.max(0.5, (FIGURE_INNER_WIDTH - 2 * MARGIN) / bounds.width)));

// 箱の中の文字（名前・技術・説明）を、内側（inner）の真ん中に縦に並べて out に足す
function leafText(n, inner, where, out) {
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
}

// --- 箱ごとの詳細（押したときに図の下に出す）---
// 線は、この図に描いたものだけを挙げる。境界の箱は、境界をまたぐ線（中の箱と外の箱を結ぶ線）を挙げる。
// edges は、描いた線の { e: 線, name: 名前 }。navOf は、箱から中の図へ移る先（なければ null）
function detailsOf(viewId, edges, navOf) {
  const view = views[viewId];
  const nodeById = new Map(view.nodes.map(n => [n.id, n]));
  // 箱 id が箱 g の中にあるか（g 自身も含む）。囲む箱を parent でたどる
  const isIn = (id, g) => {
    for (let x = id; x; x = nodeById.get(x)?.parent) if (x === g) return true;
    return false;
  };
  const details = [];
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
  return details;
}

// --- 1 つのビューを描く ---
// SVG と、その幅と、箱ごとの詳細の HTML を返す
function render(viewId, alt, { isAlt = false } = {}) {
  const view = views[viewId];
  const where = specs.length > 1 ? `ビュー「${viewId}」の` : '';
  const b0 = view.bounds;
  // 倍率を書かないときは 0.6。図の枠の内側の幅（750px）を超えるときだけ、収まるまで縮める（0.5 まで。それより小さいと文字が箱に収まらない）。
  // --fit では縮めない（幅の上限はなく、図ごと枠に合わせて縮めて置く）
  const S = scaleOf(viewId);
  const X = x => MARGIN + (x - b0.x) * S;
  const Y = y => MARGIN + (y - b0.y) * S;
  // 小数の誤差で、ちょうど 750px に収まる図が 751px にならないよう、切り上げる前にわずかに引く
  const W = Math.ceil(b0.width * S + 2 * MARGIN - 1e-6);
  const H = Math.ceil(b0.height * S + 2 * MARGIN - 1e-6);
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
    leafText(n, inner, where, out);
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
    // 動的ビューの線には、手順の id を付ける（拡大の枠で、手順を追うときに使う）
    // data-c4-edge は、ビューの線の id（ポップオーバーとつながりの詳細の枠が、線の元になった関係を引くのに使う）
    const ends = ` data-c4-from="${escAttr(e.source)}" data-c4-to="${escAttr(e.target)}"${interactive ? ` data-c4-edge="${escAttr(e.id)}"` : ''}${interactive && view._type === 'dynamic' ? ` data-c4-step="${escAttr(e.id)}"` : ''}`;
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

  const details = interactive ? detailsOf(viewId, edges, navOf) : [];

  // 手順を追うときに合わせるカメラの範囲（構成図の形）。手順の線の両端と、元と先の箱を含む範囲を、四方に 32 広げる（LikeC4 の activeSequenceBounds）
  const stepFit = {};
  if (interactive && view._type === 'dynamic') {
    const boxOf = id => { const n = view.nodes.find(x => x.id === id); return n ? { x1: X(n.x), y1: Y(n.y), x2: X(n.x) + n.width * S, y2: Y(n.y) + n.height * S } : null; };
    for (const e of view.edges ?? []) {
      const pts = (e.points ?? []).map(([x, y]) => ({ x: X(x), y: Y(y) }));
      const boxes = [boxOf(e.source), boxOf(e.target)].filter(Boolean);
      const xs = [...pts.map(p => p.x), ...boxes.flatMap(b => [b.x1, b.x2])], ys = [...pts.map(p => p.y), ...boxes.flatMap(b => [b.y1, b.y2])];
      if (!xs.length) continue;
      const m = 32 * S;
      stepFit[e.id] = [r1(Math.min(...xs) - m), r1(Math.min(...ys) - m), r1(Math.max(...xs) - Math.min(...xs) + 2 * m), r1(Math.max(...ys) - Math.min(...ys) + 2 * m)];
    }
  }

  const svg = [
    `<svg id="${svgIdOf(viewId)}${isAlt ? '-diagram' : ''}" class="likec4" width="${fit ? W * FIT_ZOOM : W}" height="${fit ? H * FIT_ZOOM : H}" viewBox="0 0 ${W} ${H}" role="${interactive ? 'group' : 'img'}" aria-label="${escAttr(alt)}"${interactive ? ` data-c4-view="${escAttr(viewId)}" data-c4-title="${escAttr(viewTitle(viewId))}"${isAlt ? ' data-c4-alt="1"' : ''}` : ''} xmlns="http://www.w3.org/2000/svg">`,
    ...out.filter(Boolean),
    '</svg>',
  ].join('\n');
  return { svg, W, details, stepFit };
}

// --- 動的ビューのシーケンス図 ---
// LikeC4 が likec4 export json に書き出す sequenceLayout（登場人物の箱・活性化の帯・手順の線の端・線の名前の大きさ・囲み・まとまりの枠の位置）を、
// そのまま使って描く。並べ方は計算し直さない。描き方（帯の幅・線の名前の置き場所・自分への呼び出し・囲みの見た目）は、LikeC4 のソース
// （packages/diagram/src/likec4diagram/custom/nodes/SequenceActorNode.tsx・SequenceSubFlow.tsx、custom/edges/SequenceStepEdge.tsx）に合わせる
const hasSeq = v => v._type === 'dynamic' && Array.isArray(v.sequenceLayout?.actors) && v.sequenceLayout.actors.length > 0 && Array.isArray(v.edges);
// 囲みの種類ごとの色。意味の色（TOKENS）から選ぶ（LikeC4 は par を紫、loop を緑、opt を藍、break を赤、alt を青紫、try を黄にしている）
const FLOW_TONE = { loop: 'done', opt: 'normal', par: 'other', break: 'bad', alt: 'minor', 'alt-when': 'minor', 'alt-else': 'minor', 'alt-if': 'minor', try: 'warn', 'try-block': 'warn', 'try-catch': 'bad', 'try-finally': 'bad' };
const FLOW_TAG = { loop: 'LOOP', opt: 'OPT', par: 'PAR', break: 'BREAK', alt: 'ALT', 'alt-when': 'WHEN', 'alt-else': 'ELSE', 'alt-if': 'IF', try: 'TRY', 'try-block': 'BLOCK', 'try-catch': 'CATCH', 'try-finally': 'FINALLY' };
const BRANCHES = new Set(['alt-when', 'alt-else', 'alt-if', 'try-block', 'try-catch', 'try-finally']);
// 手順の id（step-04:par.01）から、すぐ外側の囲みの id（step-04:par）と、外側から内側までの囲みの id を取る（LikeC4 の parentFlow・flowAncestors）
const parentFlowOf = path => { const i = path.lastIndexOf('.'); const p = i < 0 ? '' : path.slice(0, i); return p.includes(':') ? p : null; };
const flowAncestorsOf = path => {
  if (!path.includes(':')) return [];
  const segs = path.split('.');
  const out = [];
  let prefix = '';
  for (let i = 0; i < segs.length - 1; i++) {
    prefix = prefix ? `${prefix}.${segs[i]}` : segs[i];
    if (segs[i].includes(':')) out.push(prefix);
  }
  return out;
};
// ビューの flow（手順の id と、囲みの入れ子）から、手順の順番と囲みの木を作る。flow が無いときは、線の順番にする
function flowInfo(view) {
  const ids = new Set(view.edges.map(e => e.id));
  const flows = new Map();
  const order = [];
  const walk = (list, parent) => list.flatMap(s => {
    if (typeof s === 'string') {
      if (!ids.has(s)) return [];
      order.push(s);
      return [s];
    }
    const f = { id: s.id, type: s._type, title: s.title ?? null, parent };
    flows.set(s.id, f);
    const c = walk(s.flow ?? [], s.id);
    f.first = order.find(id => id.startsWith(`${s.id}.`)) ?? null;
    return [{ id: s.id, t: s._type, title: f.title, c }];
  });
  const tree = Array.isArray(view.flow) ? walk(view.flow, null) : view.edges.map(e => e.id).map(id => { order.push(id); return id; });
  // flow に書かれていない線があるときは、最後に足す（描く手順と、手順を追う順番がずれないように）
  for (const e of view.edges) if (!order.includes(e.id)) { order.push(e.id); tree.push(e.id); }
  return { order, flows, tree };
}
// 手順の補足（Markdown）から、段落・箇条書き・太字だけを読んで HTML にする。ほかの書き方は、文字のまま出す
function notesHtml(notes) {
  const src = typeof notes === 'string' ? notes : notes?.md ?? notes?.txt;
  if (!src || !String(src).trim()) return null;
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`);
  const joinLines = ls => ls.reduce((acc, l) => (acc === '' ? l : `${acc}${/[^\x00-\x7f]$/.test(acc) && /^[^\x00-\x7f]/.test(l) ? '' : ' '}${l}`), '');
  const out = [];
  let para = [], list = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(joinLines(para))}</p>`);
    if (list) out.push(`<ul>${list.map(li => `<li>${inline(joinLines(li))}</li>`).join('')}</ul>`);
    para = []; list = null;
  };
  for (const raw of String(src).replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const m = /^[-*+]\s+(.*)$/.exec(line);
    if (!line) flush();
    else if (m) { if (para.length) { out.push(`<p>${inline(joinLines(para))}</p>`); para = []; } (list ??= []).push([m[1]]); }
    else if (list && /^\s/.test(raw)) list.at(-1).push(line);
    else { if (list) { out.push(`<ul>${list.map(li => `<li>${inline(joinLines(li))}</li>`).join('')}</ul>`); list = null; } para.push(line); }
  }
  flush();
  return out.join('') || null;
}
// xyflow の線の端の位置（登場人物の箱の中の帯の中心からのずれ）。右向きの端は帯の右へ、左向きの端は帯の左へ出る（SequenceActorNode.tsx の Handle）
const SEQ = { barW: 5, right: 9, left: -12, labelOffset: 16, loopOut: 30, loopRadius: 16, loopLabelOffset: 24 };
// 手順を追うときの、カメラを合わせる範囲を広げる量（LikeC4 の座標。activeSequenceBounds）
const SEQ_FIT = { x: 100, top: 20 };

// 動的ビュー viewId のシーケンス図を描く。isAlt は、もう一方の形として隠して入れる図
function renderSeq(viewId, alt, { isAlt = false } = {}) {
  const view = views[viewId];
  const L = view.sequenceLayout;
  const where = specs.length > 1 ? `ビュー「${viewId}」の` : '';
  const b0 = L.bounds;
  const S = scaleOf(viewId, b0);
  const X = x => MARGIN + (x - b0.x) * S;
  const Y = y => MARGIN + (y - b0.y) * S;
  const nodeById = new Map(view.nodes.map(n => [n.id, n]));
  const edgeById = new Map(view.edges.map(e => [e.id, e]));
  const actorById = new Map(L.actors.map(a => [a.id, a]));
  const info = flowInfo(view);
  const numOf = new Map(info.order.map((id, i) => [id, i + 1]));
  const layoutNum = new Map(L.steps.map((s, i) => [s.id, i + 1]));
  for (const [id, n] of numOf) if (layoutNum.get(id) !== n) { warn(`${where}手順「${id}」の番号が、LikeC4 の図の番号とずれる（flow の順番と線の順番が違う）。図の番号は線の順番に合わせる`); break; }
  let maxX = X(b0.x + b0.width), maxY = Y(b0.y + b0.height);
  const grow = (x, y) => { maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); };

  const grp = [], sub = [], body = [], edgeOut = [], labelOut = [];
  // --- まとまりの枠（compounds）。生存線のうしろに置く ---
  for (const c of [...(L.compounds ?? [])].sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0))) {
    const n = nodeById.get(c.origin);
    if (!n) continue;
    const t = toneOf(n.color, `${where}箱「${n.title}」`);
    const x = X(c.x), y = Y(c.y), w = c.width * S, h = c.height * S;
    const tw = Math.ceil(textWidth(n.title, GROUP.size, true));
    const color = MEANINGS[n.color] === 'minor' ? P.sub : t.line;
    grp.push(`<g class="c4-grp" data-c4-id="${escAttr(c.origin)}">`
      + `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="8" fill="none" ${stroke(t.line, BORDERS[n.style?.border] ?? '6 4')}/>`
      + `<rect x="${r1(x + 8)}" y="${r1(y + 6)}" width="${tw + 8}" height="${GROUP.h}" rx="4" fill="${P.bg}"/>`
      + text(x + 12, y + 6 + GROUP.base, n.title, GROUP.size, ` font-weight="700" fill="${color}"`) + '</g>');
  }
  // --- 囲み（par・opt・loop・break・alt・try と、alt・try の枝）。外側から内側の順に置く ---
  const areas = Array.isArray(L.subflows) ? L.subflows
    : (L.parallelAreas ?? []).map(a => ({ id: a.parallelPrefix, x: a.x, y: a.y, width: a.width, height: a.height, legacy: true }));
  const depthOf = id => flowAncestorsOf(id).length;
  for (const a of [...areas].sort((p, q) => depthOf(p.id) - depthOf(q.id))) {
    const f = info.flows.get(a.id) ?? { id: a.id, type: 'par', title: null };
    const key = FLOW_TONE[f.type] ?? 'minor';
    const t = P.tones[key];
    const ink = key === 'minor' ? P.sub : t.line;
    const x = X(a.x), y = Y(a.y), w = a.width * S, h = a.height * S;
    const tag = FLOW_TAG[f.type] ?? String(f.type).toUpperCase();
    const tagSize = 10 * K, tagW = Math.ceil(textWidth(tag, tagSize, true)) + 14 * K, tagH = 18 * K;
    const parts = [];
    if (BRANCHES.has(f.type)) {
      // 枝: 上と下に細い線、左右に太い線。左上に、点の付いた札
      parts.push(`<rect class="c4-sub-bg" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${t.line}" fill-opacity="0.06" stroke="${t.line}" stroke-opacity="0.5" stroke-width="1.5"/>`);
      const pillW = Math.ceil(textWidth(tag, tagSize, true)) + 22 * K;
      parts.push(`<rect x="${r1(x + 6)}" y="${r1(y + 6)}" width="${pillW}" height="${tagH}" rx="4" fill="${t.line}" fill-opacity="0.2"/>`
        + `<circle cx="${r1(x + 6 + 9 * K)}" cy="${r1(y + 6 + tagH / 2)}" r="2.5" fill="${ink}" fill-opacity="0.6"/>`
        + text(x + 6 + 16 * K, y + 6 + tagH / 2 + tagSize * 0.36, tag, tagSize, ` font-weight="700" fill="${ink}"`));
      if (f.title) parts.push(text(x + 6 + pillW + 8, y + 6 + tagH / 2 + SMALL.size * 0.36, f.title, SMALL.size, ` fill="${ink}"`));
    } else {
      parts.push(`<rect class="c4-sub-bg" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="8" fill="${t.line}" fill-opacity="0.08" stroke="${t.line}" stroke-opacity="0.65" stroke-width="2"/>`);
      if (f.type === 'alt' || f.type === 'try') {
        const first = areas.filter(o => info.flows.get(o.id)?.parent === a.id).sort((p, q) => p.y - q.y)[0];
        const hh = (first ? first.y - a.y : 20) * S;
        parts.push(`<path d="M${r1(x)},${r1(y + hh)} V${r1(y + 8)} Q${r1(x)},${r1(y)} ${r1(x + 8)},${r1(y)} H${r1(x + w - 8)} Q${r1(x + w)},${r1(y)} ${r1(x + w)},${r1(y + 8)} V${r1(y + hh)} Z" fill="${t.line}" fill-opacity="0.2"/>`
          + `<line x1="${r1(x)}" y1="${r1(y + hh)}" x2="${r1(x + w)}" y2="${r1(y + hh)}" stroke="${t.line}" stroke-opacity="0.5" stroke-width="1"/>`);
      }
      // 左上の札（右下と左上だけ丸い）
      parts.push(`<path d="M${r1(x + 1)},${r1(y + 1)} H${r1(x + tagW - 4)} Q${r1(x + tagW)},${r1(y + 1)} ${r1(x + tagW)},${r1(y + 5)} V${r1(y + tagH - 4)} Q${r1(x + tagW)},${r1(y + tagH)} ${r1(x + tagW - 4)},${r1(y + tagH)} H${r1(x + 1)} Z" fill="${t.line}" fill-opacity="0.2"/>`
        + text(x + 7 * K, y + tagH / 2 + tagSize * 0.36, tag, tagSize, ` font-weight="700" fill="${ink}"`));
      if (f.title) parts.push(text(x + tagW + 8, y + tagH / 2 + SMALL.size * 0.36, f.title, SMALL.size, ` font-weight="500" fill="${ink}"`));
    }
    sub.push(`<g class="c4-sub" data-c4-flow="${escAttr(a.id)}" data-c4-type="${escAttr(f.type)}">${parts.join('')}</g>`);
  }
  // --- 登場人物（生存線・箱・活性化の帯）---
  const stepOfPort = id => id.replace(/_(source|target)$/, '');
  const nodeBoxes = [];
  const actorX = new Map();
  for (const a of L.actors) {
    const n = nodeById.get(a.id);
    if (!n) continue;
    const t = toneOf(n.color, `${where}箱「${n.title}」`);
    if (n.icon) warn(`アイコン（${n.icon} など）は描かない。形（shape）と名前で示す`);
    const box = { x: X(a.x), y: Y(a.y), w: a.width * S, h: a.height * S };
    nodeBoxes.push({ ...box, id: a.id });
    const cx = box.x + box.w / 2;
    actorX.set(a.id, cx);
    // 生存線は箱の真ん中から図の下まで（箱のうしろから出る）。帯は手順ごとに 1 つで、生存線の上に置く
    const life = [`<line x1="${r1(cx)}" y1="${r1(box.y + box.h / 2)}" x2="${r1(cx)}" y2="${r1(Y(b0.y + b0.height))}" stroke="${P.faint}" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>`];
    for (const p of a.ports ?? []) {
      if (p.hidden) continue;
      const k = numOf.get(stepOfPort(p.id));
      const ph = p.height * S, py = Y(a.y + p.cy) - ph / 2;
      life.push(`<rect class="c4-bar-st" data-k="${k ?? ''}" x="${r1(X(a.x + p.cx) - SEQ.barW / 2)}" y="${r1(py)}" width="${SEQ.barW}" height="${r1(ph)}" rx="2" fill="${t.line}"/>`);
    }
    const { svg, inner } = shapeOf(n.shape, box, t, BORDERS[n.style?.border]);
    const parts = [`<g class="c4-life" data-c4-id="${escAttr(a.id)}">${life.join('')}</g>`];
    parts.push(`<g class="c4-node" data-c4-id="${escAttr(a.id)}">${interactive ? ring(box) : ''}`);
    parts.push(svg);
    leafText(n, inner, where, parts);
    parts.push('</g>');
    body.push(parts.join('\n'));
  }
  // --- 手順（線と、線の名前の札）---
  const steps = [];
  const badges = [];
  for (const st of L.steps) {
    const e = edgeById.get(st.id);
    if (!e) continue;
    const sa = actorById.get(e.source), ta = actorById.get(e.target);
    const sp = sa?.ports.find(p => p.id === st.sourceHandle), tp = ta?.ports.find(p => p.id === st.targetHandle);
    if (!sa || !ta || !sp || !tp) { warn(`${where}手順「${st.id}」の端が見つからないので描かない`); continue; }
    const k = numOf.get(st.id);
    const self = e.source === e.target;
    const back = !self && sa.x > ta.x;
    const color = edgeColor(e.color);
    const head = e.head ?? 'normal', tail = e.tail ?? 'none';
    for (const type of [head, tail]) if (!(type in HEADS)) warn(`矢印の頭「${type}」は描けないので、ふつうの矢印で描く`);
    // 線の端: 右向きの端は帯の右へ、左向きの端は帯の左へ出る
    const endX = (a, p, pos) => X(a.x + p.cx) + (pos === 'left' ? SEQ.left : SEQ.right) * S;
    const x1 = endX(sa, sp, sp.position), y1 = Y(sa.y + sp.cy);
    const x2 = endX(ta, tp, tp.position), y2 = Y(ta.y + tp.cy);
    const dir = x2 >= x1 ? 1 : -1;
    const fx = HEADS[tail] ?? HEADS.normal, fh = HEADS[head] ?? HEADS.normal;
    let d, tipS, fromS, tipE, fromE;
    if (self) {
      const ox = x1 + SEQ.loopOut * S, r = Math.max(0, Math.min(SEQ.loopRadius * S, Math.abs(y2 - y1) / 2));
      const ex = head === 'none' ? x2 : x2 + fh;
      d = `M${r1(x1 + (tail === 'none' ? 0 : fx))},${r1(y1)} H${r1(ox - r)} Q${r1(ox)},${r1(y1)} ${r1(ox)},${r1(y1 + r)} V${r1(y2 - r)} Q${r1(ox)},${r1(y2)} ${r1(ox - r)},${r1(y2)} H${r1(ex)}`;
      tipS = { x: x1, y: y1 }; fromS = { x: x1 + 10, y: y1 };
      tipE = { x: x2, y: y2 }; fromE = { x: x2 + 10, y: y2 };
      grow(ox + 2, Math.max(y1, y2));
    } else {
      const sx = tail === 'none' ? x1 : x1 + dir * fx, ex = head === 'none' ? x2 : x2 - dir * fh;
      if (Math.abs(y1 - y2) < 0.5) d = `M${r1(sx)},${r1(y1)} L${r1(ex)},${r1(y2)}`;
      else { const mx = (sx + ex) / 2; d = `M${r1(sx)},${r1(y1)} H${r1(mx)} V${r1(y2)} H${r1(ex)}`; }
      tipS = { x: x1, y: y1 }; fromS = { x: x1 + dir * 10, y: y1 };
      tipE = { x: x2, y: y2 }; fromE = { x: x2 - dir * 10, y: y2 };
    }
    const ends = ` data-c4-from="${escAttr(e.source)}" data-c4-to="${escAttr(e.target)}"${interactive ? ` data-c4-edge="${escAttr(e.id)}"` : ''} data-c4-step="${escAttr(st.id)}" data-k="${k}"`;
    edgeOut.push(`<g class="c4-edge c4-step"${ends}>`
      + `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"${LINES[e.line] ? ` stroke-dasharray="${LINES[e.line]}"` : ''}/>`
      + marker(tail, tipS, fromS, color) + marker(head, tipE, fromE, color) + '</g>');
    // 線の名前の札: 番号のセルと名前を 1 つにする。左向きの線は線の元の左に、自分への呼び出しは右に出る輪の外に置く
    const label = plain(e.label);
    const numStr = String(k);
    const numW = Math.max(22 * K, Math.ceil(textWidth(numStr, SMALL.size, true)) + 10 * K);
    const nameLines = label ? wrap(label, SMALL.size, false, LABEL_MAX) : [];
    const techLines = e.technology ? wrap(`[${e.technology}]`, SMALL.size, false, LABEL_MAX) : [];
    const lines = [...nameLines, ...techLines];
    const textW = lines.length ? Math.ceil(Math.max(...lines.map(l => textWidth(l, SMALL.size)))) : 0;
    const w = numW + (textW ? textW + 14 * K : 0);
    const h = Math.max(lines.length * SMALL.lh + 4 * K, 22 * K);
    const lx = self ? x1 + (SEQ.loopLabelOffset + SEQ.labelOffset) * S : back ? x1 - SEQ.labelOffset * S - w : x1 + SEQ.labelOffset * S;
    const ly = self ? y1 : y1 + SEQ.labelOffset * S;
    badges.push({ x: lx, y: ly, w, h, id: st.id });
    grow(lx + w + 2, ly + h + 2);
    const parts = [
      `<rect x="${r1(lx)}" y="${r1(ly)}" width="${r1(w)}" height="${r1(h)}" rx="4" fill="${P.bg}" stroke="${P.faint}" stroke-opacity="0.35"/>`,
      `<path d="M${r1(lx + 4)},${r1(ly)} H${r1(lx + numW)} V${r1(ly + h)} H${r1(lx + 4)} Q${r1(lx)},${r1(ly + h)} ${r1(lx)},${r1(ly + h - 4)} V${r1(ly + 4)} Q${r1(lx)},${r1(ly)} ${r1(lx + 4)},${r1(ly)} Z" fill="${P.ink}" fill-opacity="0.1"/>`,
      text(lx + numW / 2, ly + h / 2 + 4.3 * K, numStr, SMALL.size, ` text-anchor="middle" font-weight="700" fill="${P.ink}"`),
    ];
    const top = ly + (h - lines.length * SMALL.lh) / 2;
    lines.forEach((ln, j) => parts.push(text(lx + numW + (w - numW) / 2, top + SMALL.base - 2 * K + j * SMALL.lh, ln, SMALL.size, ` text-anchor="middle" fill="${j < nameLines.length ? P.ink : P.sub}"`)));
    labelOut.push(`<g class="c4-label c4-step"${ends}>${parts.join('')}</g>`);

    // 手順を追うときに合わせるカメラの範囲（この図の座標）。両端を結ぶ範囲を、左右に 100・上に 20・下に線の名前の下まで広げる
    const bx1 = Math.min(x1, x2), bx2 = Math.max(x1, x2), by1 = Math.min(y1, y2), by2 = Math.max(y1, y2);
    const bottom = Math.max(by2 + (self ? 0 : SEQ.labelOffset * S) + h, by2);
    const fitBox = [r1(bx1 - SEQ_FIT.x * S), r1(by1 - SEQ_FIT.top * S), r1(bx2 - bx1 + 2 * SEQ_FIT.x * S), r1(bottom - by1 + SEQ_FIT.top * S)];
    const parent = parentFlowOf(st.id);
    steps.push({
      id: st.id, n: k, a: nodeById.get(e.source)?.title ?? e.source, b: nodeById.get(e.target)?.title ?? e.target,
      l: label || null, tc: e.technology || null, nt: notesHtml(e.notes), p: parent, f: fitBox,
    });
  }
  badges.forEach((b, i) => {
    const hit = nodeBoxes.find(n => meet(b, n));
    if (hit) warn(`${where}手順「${b.id}」の線の名前が、箱「${hit.id}」と重なる。名前を短くするか、倍率を上げる`);
    const other = badges.slice(0, i).find(o => meet(b, o));
    if (other) warn(`${where}手順「${b.id}」の線の名前と、手順「${other.id}」の線の名前が重なる。名前を短くするか、倍率を上げる`);
  });
  const W = Math.max(Math.ceil(b0.width * S + 2 * MARGIN - 1e-6), Math.ceil(maxX + MARGIN));
  const H = Math.max(Math.ceil(b0.height * S + 2 * MARGIN - 1e-6), Math.ceil(maxY + MARGIN));
  const id = isAlt ? `${svgIdOf(viewId)}-seq` : svgIdOf(viewId);
  const svg = [
    `<svg id="${id}" class="likec4" width="${fit ? W * FIT_ZOOM : W}" height="${fit ? H * FIT_ZOOM : H}" viewBox="0 0 ${W} ${H}" role="${interactive ? 'group' : 'img'}" aria-label="${escAttr(alt)}"${interactive ? ` data-c4-view="${escAttr(viewId)}" data-c4-title="${escAttr(viewTitle(viewId))}" data-c4-form="sequence"${isAlt ? ' data-c4-alt="1"' : ''}` : ''} xmlns="http://www.w3.org/2000/svg">`,
    ...grp, ...sub, ...body, ...edgeOut, ...labelOut,
    '</svg>',
  ].join('\n');
  // 手順の名前と補足の一覧（図の下）と、本文の中の操作
  const edgesForDetails = view.edges.map(e => ({ e, name: `${numOf.get(e.id)}. ${plain(e.label)}`.replace(/\.\s*$/, '') }));
  return { svg, W, steps, info, edgesForDetails };
}

// --- 関係の図（拡大の枠の中で開く。LikeC4 の「Relationships of」）---
// LikeC4 は関係の図を開くたびに、ブラウザで列の計算（@likec4/core の computeRelationshipsView）と並べ方（dagre）をやり直す。
// ここでは、組み立てるときに同じ計算を要素ごと・範囲ごとにして、結果（箱の位置・線の道筋・線の名前の位置）を図の HTML に JSON で埋め込む。
// 資料には dagre を入れない。計算は、LikeC4 のソース（packages/core/src/compute-view/relationships-view/compute.ts と utils.ts、
// packages/diagram/src/overlays/relationships-browser/layout.ts）と同じ値・同じ順番で書き直したもの
const REL = {
  dagre: { ranksep: 60, nodesep: 35, edgesep: 25 },
  edgeLabel: { width: 140, height: 10, minlen: 1, weight: 1, labelpos: 'c' },
  emptyNodeOffset: 120,
  nodeWidth: 330,
  nodeHeight: 180,
  compound: { labelHeight: 2, paddingTop: 50, paddingBottom: 32 },
};
const PORT_SUFFIX = '-port';
// 外側の箱の上下（上 50・下 32）は LikeC4 の座標。倍率をかけて描く

// FQN（a.b.c）の祖先を、近い方から並べる
const parentFqn = id => { const i = id.lastIndexOf('.'); return i > 0 ? id.slice(0, i) : null; };
const ancestorsFqn = id => { const out = []; for (let p = parentFqn(id); p; p = parentFqn(p)) out.push(p); return out; };
// 2 つの FQN の共通の祖先。末尾の名前は数えない（core の commonAncestor と同じ）
const commonAncestor = (a, b) => {
  const x = a.split('.'), y = b.split('.');
  if (x.length <= 1 || y.length <= 1) return null;
  const prefix = [];
  for (let i = 0; i < Math.min(x.length, y.length) - 1 && x[i] === y[i]; i++) prefix.push(x[i]);
  return prefix.length ? prefix.join('.') : null;
};
const isAncestorFqn = (ancestor, another) => another.id.startsWith(`${ancestor.id}.`);

// 親が先に来るように並べ替える（core の sortParentsFirst。もとの順は保つ）
function sortParentsFirst(array) {
  const result = [];
  const items = [...array];
  const findTopAncestor = item => {
    let parent = item;
    for (const e of items) if (e !== parent && isAncestorFqn(e, parent)) parent = e;
    return parent !== item ? parent : null;
  };
  let item;
  while ((item = items.shift())) {
    let parent;
    while ((parent = findTopAncestor(item))) result.push(...items.splice(items.indexOf(parent), 1));
    result.push(item);
  }
  return result;
}

// 要素の一覧から木を作る（core の treeFromElements）
function treeFromElements(elements) {
  const sorted = sortParentsFirst([...elements]);
  const root = new Set(sorted);
  const lookup = new Map();
  const parents = new Map();
  const children = new Map();
  sorted.forEach((parent, i) => {
    lookup.set(parent.id, parent);
    const kids = [];
    for (const el of sorted.slice(i + 1)) {
      if (!isAncestorFqn(parent, el)) continue;
      root.delete(el);
      // 直接の子だけを入れる（すでに入れた子の子孫は入れない）
      if (!kids.some(k => isAncestorFqn(k, el))) {
        kids.push(el);
        parents.set(el.id, parent);
      }
    }
    children.set(parent.id, kids);
  });
  return {
    sorted,
    root,
    byId: id => lookup.get(id),
    parent: el => parents.get(el.id) ?? null,
    children: el => children.get(el.id) ?? [],
    // 間の階層を省いて浅くする。ただし、葉の直接の親は残す
    flatten() {
      const acc = [];
      for (const el of sorted) {
        const kids = children.get(el.id) ?? [];
        if (kids.length === 0) {
          acc.push(el);
          const parent = parents.get(el.id);
          if (parent) acc.push(parent);
        } else if (kids.length > 1) acc.push(...kids);
      }
      return new Set([...root, ...acc]);
    },
  };
}

// 1 つの列に入れる要素を決める（core の finalize）
function finalizeColumn(elements, explicits) {
  if (elements.size > 2 && explicits.size !== elements.size) return new Set(sortParentsFirst([...treeFromElements(elements).flatten(), ...explicits]));
  if (elements.size > 1) return new Set(sortParentsFirst([...elements]));
  return elements;
}

// 選んだ要素（subject）と、その外とのつながりから、3 つの列の要素を決める（core の computeRelationships）
function computeColumns(subject, others, relationships) {
  const isOther = e => others.has(e);
  const subjects = new Set([subject]);
  const explicits = { incomers: new Set(), subjects: new Set([subject]), outgoers: new Set() };
  const incomers = new Set(relationships.incoming.flatMap(r => {
    explicits.subjects.add(r.target);
    explicits.incomers.add(r.source);
    subjects.add(r.target);
    if (r.target !== subject) {
      for (let t = r.target.parent; t && t !== subject; t = t.parent) subjects.add(t);
    }
    const branch = [];
    for (let s = r.source; ; s = s.parent) {
      branch.push(s);
      if (isOther(s) || !s.parent) break;
    }
    return branch;
  }));
  const outgoers = new Set(relationships.outgoing.flatMap(r => {
    explicits.subjects.add(r.source);
    explicits.outgoers.add(r.target);
    subjects.add(r.source);
    if (r.source !== subject) {
      for (let s = r.source.parent; s && s !== subject; s = s.parent) subjects.add(s);
    }
    const branch = [];
    for (let t = r.target; ; t = t.parent) {
      branch.push(t);
      if (isOther(t) || !t.parent) break;
    }
    return branch;
  }));
  return {
    incomers: finalizeColumn(incomers, explicits.incomers),
    incoming: new Set(relationships.incoming),
    subjects: finalizeColumn(subjects, explicits.subjects),
    outgoing: new Set(relationships.outgoing),
    outgoers: finalizeColumn(outgoers, explicits.outgoers),
  };
}

// 関係の図のデータ（JSON）を作る。dagre が入っていないとき・関係が 1 つもないときは null
async function buildRelations() {
  const relations = Object.values(model.relations ?? {}).filter(r => r.source?.model && r.target?.model);
  const elementsRaw = model.elements ?? {};
  if (!relations.length || !Object.keys(elementsRaw).length) return null;
  let dagre;
  try {
    dagre = (await import('@dagrejs/dagre')).default;
  } catch {
    warn('関係の図に使う dagre（@dagrejs/dagre）が入っていないので、関係の図は付けない。スキルのフォルダで npm install を実行すると付く');
    return null;
  }

  // --- モデル ---
  const E = new Map();
  for (const [id, el] of Object.entries(elementsRaw)) {
    E.set(id, { id, title: el.title ?? id, technology: el.technology ?? null, description: plain(el.summary ?? el.description) || null, raw: el, parent: null, children: [] });
  }
  const roots = [];
  for (const e of E.values()) {
    let p = parentFqn(e.id);
    while (p && !E.has(p)) p = parentFqn(p);
    e.parent = p ? E.get(p) : null;
    (e.parent ? e.parent.children : roots).push(e);
  }
  const incomingOf = new Map(), outgoingOf = new Map();
  const bucket = (map, id) => { if (!map.has(id)) map.set(id, new Set()); return map.get(id); };
  const R = [];
  const relById = new Map();
  for (const r of relations) {
    const source = E.get(r.source.model), target = E.get(r.target.model);
    if (!source || !target) continue;
    const rel = { id: r.id, source, target, title: r.title ?? '', color: r.color, line: r.line, head: r.head, tail: r.tail, technology: r.technology ?? null, description: plain(r.summary ?? r.description) || null, kind: r.kind ?? null };
    R.push(rel);
    relById.set(rel.id, rel);
    // LikeC4Model.addRelation と同じ。関係は、端の要素と、共通の祖先より下の祖先に付ける
    bucket(incomingOf, target.id).add(rel);
    bucket(outgoingOf, source.id).add(rel);
    const common = commonAncestor(source.id, target.id);
    for (const a of ancestorsFqn(source.id)) {
      if (a === common) break;
      bucket(outgoingOf, a).add(rel);
    }
    for (const a of ancestorsFqn(target.id)) {
      if (a === common) break;
      bucket(incomingOf, a).add(rel);
    }
  }
  const siblingsOf = e => (e.parent ? e.parent.children : roots).filter(x => x !== e);
  const ancestorsOf = e => { const out = []; for (let p = e.parent; p; p = p.parent) out.push(p); return out; };
  const ascendingSiblings = e => [...siblingsOf(e), ...ancestorsOf(e).flatMap(siblingsOf)];

  // --- ビュー（「この図の中」の範囲）---
  const V = new Map();
  // 関係の図は、範囲やビューによらず同じ倍率で描く（LikeC4 も、関係の図の箱はいつも同じ大きさ）。拡大の枠の中で見るので、本文の幅には合わせない
  const relScale = scaleArg !== undefined ? Number(scaleArg) : 0.6;
  for (const s of specs) {
    const v = views[s.id];
    const nodeOf = new Map();
    for (const n of v.nodes) if (n.modelRef && !nodeOf.has(n.modelRef)) nodeOf.set(n.modelRef, n);
    const rels = new Set();
    for (const e of v.edges ?? []) for (const id of e.relations ?? []) rels.add(id);
    V.set(s.id, { id: s.id, view: v, nodeOf, rels, edges: v.edges ?? [], S: relScale });
  }
  const scaleGlobal = relScale;

  // --- 箱と線の描き方 ---
  // 箱は、LikeC4 の大きさ（330×180）に倍率をかけた大きさで描く。位置は (0, 0) を左上にして描き、置く所は JSON の座標で決める。
  // 同じ描き方の箱は 1 つにまとめる（defs）
  const defs = new Map();
  const defKey = svg => {
    if (!defs.has(svg)) defs.set(svg, `n${defs.size + 1}`);
    return defs.get(svg);
  };
  function drawNode(el, look, w, h, compound) {
    const t = toneOf(look.color, `関係の図の箱「${el.title}」`);
    const out = [];
    if (compound) {
      out.push(`<rect x="0" y="0" width="${r1(w)}" height="${r1(h)}" rx="8" fill="none" ${stroke(t.line, BORDERS[look.border] ?? '6 4')}/>`);
      const tw = Math.ceil(textWidth(el.title, GROUP.size, true));
      const color = MEANINGS[look.color] === 'minor' ? P.sub : t.line;
      out.push(`<rect x="8" y="6" width="${tw + 8}" height="${GROUP.h}" rx="4" fill="${P.bg}"/>`);
      out.push(text(12, 6 + GROUP.base, el.title, GROUP.size, ` font-weight="700" fill="${color}"`));
      return out.join('\n');
    }
    const { svg, inner } = shapeOf(look.shape, { x: 0, y: 0, w, h }, t, BORDERS[look.border]);
    out.push(svg);
    leafText({ title: el.title, technology: el.technology, description: el.description }, inner, '関係の図の', out);
    return out.join('\n');
  }
  // 線の名前の大きさ（px）。本文の図と同じ書き方
  function measureLabel(label) {
    const lines = wrap(label, SMALL.size, false, LABEL_MAX);
    const w = Math.ceil(Math.max(...lines.map(l => textWidth(l, SMALL.size)))) + 12 * K;
    const h = lines.length * SMALL.lh + 4 * K;
    return { lines, w, h };
  }
  const relLabel = rels => (rels.length > 1 ? (lang === 'en' ? `${rels.length} relationships` : `${rels.length} 個の関係`) : (rels[0].title || (lang === 'en' ? 'untitled' : '（名前なし）')));
  // xyflow の getBezierPath（左から右へ向かう線。曲がり具合 0.25）
  const offset = d => (d >= 0 ? 0.5 * d : 0.25 * 25 * Math.sqrt(-d));
  const bez = (sx, sy, tx, ty) => `M${r1(sx)},${r1(sy)} C${r1(sx + offset(tx - sx))},${r1(sy)} ${r1(tx - offset(tx - sx))},${r1(ty)} ${r1(tx)},${r1(ty)}`;

  // 列に入れる要素を、dagre のグラフの箱にする（子を持つ要素は、枠と、線をつなぐ箱の 2 つにする）
  const createNodes = (g, column, elements) => {
    const graphNodes = new Map();
    const tree = treeFromElements(elements);
    for (const element of tree.sorted) {
      const isCompound = tree.children(element).length > 0;
      const id = `${column}-${element.id}`;
      const portId = isCompound ? `${id}${PORT_SUFFIX}` : id;
      graphNodes.set(element.id, { id, portId });
      g.setNode(id, { column, element, isCompound, portId, inPorts: [], outPorts: [], width: REL.nodeWidth, height: REL.nodeHeight });
      if (isCompound) {
        g.setNode(portId, { element, portId, isCompound, inPorts: [], outPorts: [], width: REL.nodeWidth - REL.dagre.ranksep, height: REL.compound.labelHeight });
        g.setParent(portId, id);
      }
      const parent = tree.parent(element);
      if (parent) g.setParent(id, `${column}-${parent.id}`);
    }
    return { tree, graphNodes, byId: id => ({ element: tree.byId(id), graph: graphNodes.get(id) }) };
  };
  // 箱の色・形・枠線の種類。この図（scope）に箱がある要素は、その箱に合わせ、なければ囲む要素の箱、それもなければ要素の決めた値にする
  const lookOf = (el, scope) => {
    const inheritFromNode = scope?.nodeOf.get(el.id) ?? null;
    const scopedAncestor = scope && !inheritFromNode ? ancestorsOf(el).find(a => scope.nodeOf.has(a.id)) : null;
    const look0 = inheritFromNode ?? (scopedAncestor ? scope.nodeOf.get(scopedAncestor.id) : null);
    return {
      color: look0?.color ?? el.raw.style?.color ?? 'primary',
      shape: inheritFromNode?.shape ?? el.raw.style?.shape ?? 'rectangle',
      border: el.raw.style?.border ?? (inheritFromNode ?? look0)?.style?.border,
    };
  };

  // --- 1 つの要素の関係の図を並べる（layout.ts の layoutRelationshipsView）---
  function layoutOne(subjectEl, scope) {
    const S = scope ? scope.S : scaleGlobal;
    const data = (() => {
      if (!scope) return computeColumns(subjectEl, new Set(ascendingSiblings(subjectEl)), { incoming: [...(incomingOf.get(subjectEl.id) ?? [])], outgoing: [...(outgoingOf.get(subjectEl.id) ?? [])] });
      const isDesc = e => isAncestorFqn(subjectEl, e);
      const others = new Set([
        ...ascendingSiblings(subjectEl),
        ...[...scope.nodeOf.keys()].map(id => E.get(id)).filter(e => e && e !== subjectEl && isDesc(e)),
      ]);
      return computeColumns(subjectEl, others, {
        incoming: [...(incomingOf.get(subjectEl.id) ?? [])].filter(r => scope.rels.has(r.id)),
        outgoing: [...(outgoingOf.get(subjectEl.id) ?? [])].filter(r => scope.rels.has(r.id)),
      });
    })();

    const g = new dagre.graphlib.Graph({ directed: true, compound: true, multigraph: true });
    g.setGraph({ ...REL.dagre, rankdir: 'LR' });
    g.setDefaultEdgeLabel(() => ({ ...REL.edgeLabel }));
    g.setDefaultNodeLabel(() => ({}));

    const incomers = createNodes(g, 'incomers', data.incomers);
    const subjects = createNodes(g, 'subjects', data.subjects);
    const outgoers = createNodes(g, 'outgoers', data.outgoers);

    // 同じ 2 つの箱の間の関係は、1 本の線にまとめる
    const groups = new Map();
    for (const r of data.incoming) {
      const source = incomers.byId(r.source.id).graph, target = subjects.byId(r.target.id).graph;
      const expr = `${source.id}->${target.id}`;
      if (!groups.has(expr)) groups.set(expr, { expr, source, target, sourceFqn: r.source.id, targetFqn: r.target.id, rels: [] });
      groups.get(expr).rels.push(r);
    }
    for (const r of data.outgoing) {
      const source = subjects.byId(r.source.id).graph, target = outgoers.byId(r.target.id).graph;
      const expr = `${source.id}->${target.id}`;
      if (!groups.has(expr)) groups.set(expr, { expr, source, target, sourceFqn: r.source.id, targetFqn: r.target.id, rels: [] });
      groups.get(expr).rels.push(r);
    }
    const edges = [];
    for (const grp of groups.values()) {
      const { source, target, expr: name, rels } = grp;
      g.node(source.id).outPorts.push(target.id);
      g.node(target.id).inPorts.push(source.id);
      // 線の名前の場所は、本文の図と同じ字の大きさで描く大きさを、LikeC4 の座標に直して取っておく
      const label = measureLabel(relLabel(rels));
      g.setEdge(source.portId, target.portId, { ...REL.edgeLabel, width: Math.ceil(label.w / S), height: Math.ceil(label.h / S) }, name);
      edges.push({
        name, sourceFqn: grp.sourceFqn, targetFqn: grp.targetFqn, source: source.id, target: target.id,
        sourceHandle: `${source.id}_out${g.node(source.id).outPorts.length - 1}`,
        targetHandle: `${target.id}_in${g.node(target.id).inPorts.length - 1}`,
        rels, label,
      });
    }

    // 線が 3 本より多い箱は、1 本ごとに 14 高くする
    for (const sn of subjects.graphNodes.values()) {
      const node = g.node(sn.id);
      if (node.isCompound) continue;
      const count = Math.max(g.inEdges(sn.id)?.length ?? 0, g.outEdges(sn.id)?.length ?? 0);
      if (count > 2) node.height += (count - 3) * 14;
    }

    const nodeIds = [...incomers.graphNodes.values(), ...subjects.graphNodes.values(), ...outgoers.graphNodes.values()];
    const emptyColumn = (column, id, link) => {
      g.setNode(id, { column, element: null, isCompound: false, portId: id, inPorts: [], outPorts: [], width: REL.nodeWidth, height: REL.nodeHeight });
      for (const sn of subjects.graphNodes.values()) link(sn);
      nodeIds.push({ id, portId: id });
    };
    if (incomers.graphNodes.size === 0) emptyColumn('incomers', 'incomers-empty', sn => g.setEdge('incomers-empty', sn.portId));
    if (outgoers.graphNodes.size === 0) emptyColumn('outgoers', 'outgoers-empty', sn => g.setEdge(sn.portId, 'outgoers-empty'));

    const edgeCount = g.edgeCount();
    if (edgeCount > 10) {
      const minWidth = edgeCount > 25 ? 800 : 400;
      for (const edge of g.edges()) {
        const config = g.edge(edge);
        g.setEdge(edge, { ...config, width: Math.max(typeof config.width === 'number' ? config.width : 0, minWidth) });
      }
    }

    dagre.layout(g);
    const dagreBounds = id => {
      const { x, y, width, height } = g.node(id);
      return { position: { x: x - Math.round(width / 2), y: y - Math.round(height / 2) }, width, height };
    };
    const calc = {};
    for (const n of nodeIds) if (n.id === n.portId) calc[n.id] = dagreBounds(n.id);
    // 枠（子を持つ箱）は、中の箱に合わせて詰める
    const nodeBounds = id => (calc[id] ??= (() => {
      const kids = (g.children(id) ?? []).filter(c => !c.endsWith(PORT_SUFFIX));
      let minY = Infinity, maxY = -Infinity;
      for (const c of kids) {
        const b = nodeBounds(c);
        minY = Math.min(minY, b.position.y);
        maxY = Math.max(maxY, b.position.y + b.height);
      }
      const { position: { x }, width } = dagreBounds(id);
      minY -= REL.compound.paddingTop;
      maxY += REL.compound.paddingBottom;
      return { position: { x, y: minY }, width, height: maxY - minY };
    })());
    const nodeLevel = id => { const p = g.parent(id); return p ? nodeLevel(p) + 1 : 0; };
    // 箱の左右の辺に、相手の箱の上下の順に線をつなぐ
    const sortedPorts = (nodeId, type, ports) => ports
      .map((port, index) => ({ port: `${nodeId}_${type}${index}`, topY: nodeBounds(port).position.y }))
      .sort((a, b) => a.topY - b.topY)
      .map(p => p.port);

    const [subject] = [...subjects.tree.root];
    const subjectBounds = nodeBounds(subjects.graphNodes.get(subject.id).id);
    const ports = new Map();
    const placed = new Map();
    const nodes = nodeIds.map(({ id }) => {
      const gn = g.node(id);
      const b = nodeBounds(id);
      let { x, y } = b.position, width = b.width, height = b.height;
      if (!gn.element) {
        height = Math.min(subjectBounds.height, 300);
        y = subjectBounds.position.y + subjectBounds.height / 2 - height / 2;
        if (gn.column === 'incomers') width = subjectBounds.position.x - REL.emptyNodeOffset - x;
        else {
          const rightX = x + width;
          x = subjectBounds.position.x + subjectBounds.width + REL.emptyNodeOffset;
          width = rightX - x;
        }
      }
      ports.set(id, { in: sortedPorts(id, 'in', gn.inPorts), out: sortedPorts(id, 'out', gn.outPorts) });
      const rec = { id, gn, x, y, w: width, h: height, parent: g.parent(id) ?? null, level: nodeLevel(id), compound: !!gn.isCompound };
      placed.set(id, rec);
      return rec;
    });

    // --- px にして、箱を描く ---
    const px = v => v * S;
    const boxes = nodes.map(n => ({ n, x: px(n.x), y: px(n.y), w: px(n.w), h: px(n.h) }));
    // 外枠（左上が (0, 0) になるようにそろえる）。線の名前の場所も含める
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const grow = (x, y, w, h) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h); };
    for (const b of boxes) grow(b.x, b.y, b.w, b.h);
    const edgeGeo = [];
    for (const e of g.edges()) {
      if (!e.name) continue;
      const rec = edges.find(x => x.name === e.name);
      const cfg = g.edge(e);
      const s = placed.get(rec.source), t = placed.get(rec.target);
      const handleY = (n, list, handle) => {
        const i = list.indexOf(handle), count = list.length;
        return px(n.y + (n.compound ? 20 * (i + 1) : 15 + (i + 1) * ((n.h - 30) / (count + 1))));
      };
      const lw = rec.label.w, lh = rec.label.h;
      const geo = {
        rec,
        sx: px(s.x + s.w), sy: handleY(s, ports.get(rec.source).out, rec.sourceHandle),
        tx: px(t.x), ty: handleY(t, ports.get(rec.target).in, rec.targetHandle),
        lx: px(cfg.x) - lw / 2, ly: px(cfg.y) - lh / 2, lw, lh,
      };
      grow(geo.lx, geo.ly, lw, lh);
      edgeGeo.push(geo);
    }
    const dx = -minX, dy = -minY;

    const nodeOut = boxes.map(({ n, x, y, w, h }) => {
      const { gn } = n;
      const base = { i: n.id, c: gn.column === 'incomers' ? 'i' : gn.column === 'subjects' ? 's' : 'o', x: r1(x + dx), y: r1(y + dy), w: r1(w), h: r1(h), p: n.parent };
      if (!gn.element) return { ...base, em: 1 };
      const el = gn.element;
      return { ...base, f: el.id, k: defKey(drawNode(el, lookOf(el, scope), base.w, base.h, n.compound)) };
    });

    const edgeOut = edgeGeo.map(({ rec, sx, sy, tx, ty, lx, ly, lw, lh }) => {
      sx += dx; tx += dx; sy += dy; ty += dy; lx += dx; ly += dy;
      // 色・線・矢印は、この図の中なら、いまの図の線の描き方に合わせる（全部の関係で同じなときだけ）
      const scoped = scope ? scope.edges.filter(se => rec.rels.some(r => (se.relations ?? []).includes(r.id))) : [];
      const common = key => {
        const [v] = scoped.map(se => se[key]);
        return scoped.length > 0 && scoped.every(se => se[key] === v) ? { found: true, value: v } : { found: false };
      };
      const only = rec.rels.length === 1 ? rec.rels[0] : null;
      const pick = (c, own, dflt) => (c.found ? c.value ?? own ?? dflt : own ?? dflt);
      const color = pick(common('color'), only?.color, 'gray');
      const line = pick(common('line'), only?.line, 'dashed');
      const hc = common('head'), tc = common('tail');
      const head = (hc.found ? hc.value : only?.head) ?? 'normal';
      const tail = (tc.found ? tc.value : scoped.length === 0 ? only?.tail : undefined) ?? 'none';
      const startX = tail === 'none' ? sx : sx + (HEADS[tail] ?? HEADS.normal);
      const endX = head === 'none' ? tx : tx - (HEADS[head] ?? HEADS.normal);
      const mid = ly + lh / 2;
      // 線は、元の端から線の名前の左の真ん中まで、名前の右の真ん中から先の端までを、それぞれ曲線でつなぐ（edge-path-through-label.ts）
      const d = `${bez(startX, sy, lx, mid)} ${bez(lx + lw, mid, endX, ty)}`;
      const mk = marker(tail, { x: sx, y: sy }, { x: sx + 10, y: sy }, 'var(--ec)') + marker(head, { x: tx, y: ty }, { x: tx - 10, y: ty }, 'var(--ec)');
      const lab = [`<rect x="0" y="0" width="${lw}" height="${lh}" rx="4" fill="${P.bg}"/>`]
        .concat(rec.label.lines.map((ln, j) => text(lw / 2, SMALL.base + j * SMALL.lh, ln, SMALL.size, ` text-anchor="middle" fill="${P.ink}"`))).join('');
      return {
        i: rec.name, a: rec.source, b: rec.target, f: rec.sourceFqn, g: rec.targetFqn, n: rec.rels.length,
        d, da: LINES[line] ?? '', c: edgeColor(color), mk, lab, lb: [r1(lx), r1(ly), lw, lh], rels: rec.rels.map(r => r.id),
      };
    });
    return { sub: subject.id, b: [r1(maxX - minX), r1(maxY - minY)], n: nodeOut, e: edgeOut };
  }

  // --- つながりの詳細の枠（LikeC4 の relationship-details。compute.ts の元・先の決め方と、layout.ts の dagre の値）---
  // 左の列に関係の元の要素、右の列に先の要素を置く。1 つの関係が 1 本の線になる（関係の図のように、同じ 2 つの箱の間の線をまとめない）。
  // 関係の図と違う値: 線の名前の場所は、名前の大きさ（初めは 220×55）。線が 3 本より多い箱は、4 本目から 1 本ごとに 14 高くする。線が 5 本を超えたら 400、10 本を超えたら 800 以上に、名前の幅を広げる
  const DET = { edgeLabel: { width: 220, height: 55, labelpos: 'c' } };
  // 線の名前を折り返す幅。LikeC4 の字（14px）で 220 の幅に入る字数と同じになる幅
  const DET_LABEL_MAX = Math.round(220 * SMALL.size / 14);
  const sameHierarchy = (a, b) => a === b || isAncestorFqn(a, b) || isAncestorFqn(b, a);
  // 2 つの要素の間の関係（要素の中の要素の関係も含む）。LikeC4 の findConnection(source, target, 'directed')
  const pairRelations = (source, target) => {
    if (sameHierarchy(source, target)) return [];
    const incoming = incomingOf.get(target.id);
    if (!incoming) return [];
    return [...(outgoingOf.get(source.id) ?? [])].filter(r => incoming.has(r));
  };
  function collectDetails(source, target, rels) {
    const sources = new Set(), targets = new Set(), relationships = new Set();
    const explicit = { sources: new Set(), targets: new Set() };
    const addExplicit = (el, type) => {
      if (type === 'source') { sources.add(el); explicit.sources.add(el); } else { targets.add(el); explicit.targets.add(el); }
    };
    addExplicit(source, 'source');
    addExplicit(target, 'target');
    for (const r of rels) {
      relationships.add(r);
      if (r.source !== source) {
        addExplicit(r.source, 'source');
        for (const p of ancestorsOf(r.source)) { if (p === source) break; sources.add(p); }
      }
      if (r.target !== target) {
        addExplicit(r.target, 'target');
        for (const p of ancestorsOf(r.target)) { if (p === target) break; targets.add(p); }
      }
    }
    return { sources: finalizeColumn(sources, explicit.sources), targets: finalizeColumn(targets, explicit.targets), relationships };
  }
  const untitled = lang === 'en' ? 'untitled' : '（名前なし）';
  // 線の名前（名前と、技術の行）の大きさ（px）
  function measureDetailsLabel(r) {
    const nameLines = wrap(r.title || untitled, SMALL.size, false, DET_LABEL_MAX);
    const techLines = r.technology ? wrap(`[${r.technology}]`, SMALL.size, false, DET_LABEL_MAX) : [];
    const lines = [...nameLines, ...techLines];
    return { lines, nameCount: nameLines.length, w: Math.ceil(Math.max(...lines.map(l => textWidth(l, SMALL.size)))) + 12 * K, h: lines.length * SMALL.lh + 4 * K };
  }

  function layoutDetails(data, scope) {
    const S = scaleGlobal;
    const g = new dagre.graphlib.Graph({ directed: true, compound: true, multigraph: true });
    g.setGraph({ ...REL.dagre, rankdir: 'LR' });
    g.setDefaultEdgeLabel(() => ({ ...DET.edgeLabel }));
    g.setDefaultNodeLabel(() => ({}));
    const sources = createNodes(g, 'sources', data.sources);
    const targets = createNodes(g, 'targets', data.targets);

    const edges = [...data.relationships].map(r => {
      const source = sources.byId(r.source.id).graph, target = targets.byId(r.target.id).graph;
      g.node(source.id).outPorts.push(target.id);
      g.node(target.id).inPorts.push(source.id);
      const label = measureDetailsLabel(r);
      g.setEdge(source.portId, target.portId, { ...DET.edgeLabel, width: Math.ceil(label.w / S), height: Math.ceil(label.h / S) }, r.id);
      return {
        name: r.id, rel: r, label, source: source.id, target: target.id,
        sourceHandle: `${source.id}_out${g.node(source.id).outPorts.length - 1}`,
        targetHandle: `${target.id}_in${g.node(target.id).inPorts.length - 1}`,
      };
    });
    const nodeIds = [...sources.graphNodes.values(), ...targets.graphNodes.values()];
    for (const { id } of nodeIds) {
      const node = g.node(id);
      if (node.isCompound) continue;
      const count = Math.max(g.inEdges(id)?.length ?? 0, g.outEdges(id)?.length ?? 0);
      if (count > 3) node.height += (count - 4) * 14;
    }
    const edgeCount = g.edgeCount();
    if (edgeCount > 5) {
      const minWidth = edgeCount > 10 ? 800 : 400;
      for (const edge of g.edges()) {
        const config = g.edge(edge);
        g.setEdge(edge, { ...config, width: Math.max(typeof config.width === 'number' ? config.width : 0, minWidth) });
      }
    }

    dagre.layout(g);
    const dagreBounds = id => {
      const { x, y, width, height } = g.node(id);
      return { position: { x: x - Math.round(width / 2), y: y - Math.round(height / 2) }, width, height };
    };
    const calc = {};
    for (const n of nodeIds) if (n.id === n.portId) calc[n.id] = dagreBounds(n.id);
    const nodeBounds = id => (calc[id] ??= (() => {
      const kids = (g.children(id) ?? []).filter(c => !c.endsWith(PORT_SUFFIX));
      let minY = Infinity, maxY = -Infinity;
      for (const c of kids) {
        const b = nodeBounds(c);
        minY = Math.min(minY, b.position.y);
        maxY = Math.max(maxY, b.position.y + b.height);
      }
      const { position: { x }, width } = dagreBounds(id);
      minY -= REL.compound.paddingTop;
      maxY += REL.compound.paddingBottom;
      return { position: { x, y: minY }, width, height: maxY - minY };
    })());
    const nodeLevel = id => { const p = g.parent(id); return p ? nodeLevel(p) + 1 : 0; };
    const sortedPorts = (nodeId, type, ports) => ports
      .map((port, index) => ({ port: `${nodeId}_${type}${index}`, topY: nodeBounds(port).position.y }))
      .sort((a, b) => a.topY - b.topY)
      .map(p => p.port);

    const ports = new Map(), placed = new Map();
    const nodes = nodeIds.map(({ id }) => {
      const gn = g.node(id);
      const b = nodeBounds(id);
      ports.set(id, { in: sortedPorts(id, 'in', gn.inPorts), out: sortedPorts(id, 'out', gn.outPorts) });
      const rec = { id, gn, x: b.position.x, y: b.position.y, w: b.width, h: b.height, parent: g.parent(id) ?? null, compound: !!gn.isCompound };
      placed.set(id, rec);
      return rec;
    });

    const px = v => v * S;
    const boxes = nodes.map(n => ({ n, x: px(n.x), y: px(n.y), w: px(n.w), h: px(n.h) }));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const grow = (x, y, w, h) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h); };
    for (const b of boxes) grow(b.x, b.y, b.w, b.h);
    const geos = [];
    for (const e of g.edges()) {
      if (!e.name) continue;
      const rec = edges.find(x => x.name === e.name);
      const cfg = g.edge(e);
      const s = placed.get(rec.source), t = placed.get(rec.target);
      const handleY = (n, list, handle) => {
        const i = list.indexOf(handle), count = list.length;
        return px(n.y + (n.compound ? 20 * (i + 1) : 15 + (i + 1) * ((n.h - 30) / (count + 1))));
      };
      const lw = rec.label.w, lh = rec.label.h;
      const geo = {
        rec,
        sx: px(s.x + s.w), sy: handleY(s, ports.get(rec.source).out, rec.sourceHandle),
        tx: px(t.x), ty: handleY(t, ports.get(rec.target).in, rec.targetHandle),
        lx: px(cfg.x) - lw / 2, ly: px(cfg.y) - lh / 2, lw, lh,
      };
      grow(geo.lx, geo.ly, lw, lh);
      geos.push(geo);
    }
    const dx = -minX, dy = -minY;

    const nodeOut = boxes.map(({ n, x, y, w, h }) => {
      const el = n.gn.element;
      const base = { i: n.id, c: n.gn.column === 'sources' ? 's' : 't', x: r1(x + dx), y: r1(y + dy), w: r1(w), h: r1(h), p: n.parent };
      return { ...base, f: el.id, k: defKey(drawNode(el, lookOf(el, scope), base.w, base.h, n.compound)) };
    });
    const edgeOut = geos.map(({ rec, sx, sy, tx, ty, lx, ly, lw, lh }) => {
      sx += dx; tx += dx; sy += dy; ty += dy; lx += dx; ly += dy;
      const r = rec.rel;
      const head = 'normal', tail = 'none';
      const endX = tx - (HEADS[head] ?? HEADS.normal);
      const mid = ly + lh / 2;
      const d = `${bez(sx, sy, lx, mid)} ${bez(lx + lw, mid, endX, ty)}`;
      const mk = marker(tail, { x: sx, y: sy }, { x: sx + 10, y: sy }, 'var(--ec)') + marker(head, { x: tx, y: ty }, { x: tx - 10, y: ty }, 'var(--ec)');
      const lab = [`<rect x="0" y="0" width="${lw}" height="${lh}" rx="4" fill="${P.bg}"/>`]
        .concat(rec.label.lines.map((ln, j) => text(lw / 2, SMALL.base + j * SMALL.lh, ln, SMALL.size, ` text-anchor="middle" fill="${j < rec.label.nameCount ? P.ink : P.sub}"`))).join('');
      return {
        i: r.id, a: rec.source, b: rec.target, f: r.source.id, g: r.target.id,
        d, da: LINES[r.line ?? 'dashed'] ?? '', c: edgeColor(r.color ?? 'gray'), mk, lab, lb: [r1(lx), r1(ly), lw, lh],
      };
    });
    return { b: [r1(maxX - minX), r1(maxY - minY)], n: nodeOut, e: edgeOut };
  }

  // --- 全部の要素と範囲について作る ---
  // g: 「モデル全体」（要素ごと）。x は、開いた図ごとに「その線の関係が、いまの図にあるか」を線の順に 1 と 0 で並べたもの。
  // vw: 「この図の中」（図ごと・要素ごと。その図にある要素だけ）。線が全部いまの図にあるので x は持たない
  const strip = L => ({ b: L.b, n: L.n, e: L.e.map(({ rels, ...rest }) => rest) });
  const out = { v: 2, s: scaleGlobal, lang, els: {}, views: {}, defs: null, g: {}, vw: {} };
  for (const e of E.values()) {
    const rec = { t: e.title };
    if (e.technology) rec.tc = e.technology;
    if (e.description) rec.d = e.description;
    if (e.parent) rec.p = e.parent.id;
    out.els[e.id] = rec;
  }
  for (const [id, v] of V) out.views[id] = { t: viewTitle(id), e: [...v.nodeOf.keys()].filter(f => E.has(f)), ...(v.view.viewOf ? { of: v.view.viewOf } : {}) };
  for (const e of E.values()) {
    const L = layoutOne(e, null);
    out.g[e.id] = { ...strip(L), x: Object.fromEntries([...V].map(([id, v]) => [id, L.e.map(x => (x.rels.every(r => v.rels.has(r)) ? 1 : 0)).join('')])) };
    for (const [id, v] of V) {
      if (v.nodeOf.has(e.id)) (out.vw[id] ??= {})[e.id] = strip(layoutOne(e, v));
    }
  }
  // --- 要素の詳細（詳細の枠）と、線の元になった関係（ポップオーバー）---
  // els: 技術・説明・リンク・メタデータ・関係の数（n: 入ってくる数と出ていく数）。views[id].h: その図に描いていない関係の数（入ってくる数と出ていく数）
  for (const e of E.values()) {
    const rec = out.els[e.id];
    const raw = e.raw;
    const longText = plain(raw.description);
    if (longText) {
      const html = notesHtml(raw.description);
      if (html) rec.dh = html;
      if (plain(raw.summary)) rec.sm = plain(raw.summary);
    }
    if (Array.isArray(raw.links) && raw.links.length) rec.lk = raw.links.filter(l => l?.url).map(l => (l.title ? [l.url, l.title] : [l.url]));
    if (raw.metadata && Object.keys(raw.metadata).length) rec.md = raw.metadata;
    const ni = incomingOf.get(e.id)?.size ?? 0, no = outgoingOf.get(e.id)?.size ?? 0;
    if (ni || no) rec.n = [ni, no];
    for (const [id, v] of V) {
      const hi = [...(incomingOf.get(e.id) ?? [])].filter(r => !v.rels.has(r.id)).length;
      const ho = [...(outgoingOf.get(e.id) ?? [])].filter(r => !v.rels.has(r.id)).length;
      if (hi || ho) ((out.views[id].h ??= {})[e.id] = [hi, ho]);
    }
  }
  // views[id].ed: 図の線ごとに、元と先の要素（a・b）、線の元になった関係（r）、線の名前（l）、元と先の箱の名前（at・bt）。図の線の順に並べる
  const usedRels = new Set();
  for (const [id, v] of V) {
    const nodeById = new Map(v.view.nodes.map(n => [n.id, n]));
    out.views[id].ed = v.edges.flatMap(edge => {
      const sn = nodeById.get(edge.source), tn = nodeById.get(edge.target);
      if (!sn || !tn) return [];
      const r = (edge.relations ?? []).filter(x => relById.has(x));
      for (const x of r) usedRels.add(x);
      return [{ i: edge.id, a: sn.modelRef ?? null, b: tn.modelRef ?? null, r, l: plain(edge.label) || undefined, at: sn.title, bt: tn.title }];
    });
  }
  // rels: 線の元になった関係（元・先・名前・技術・説明・種類）
  out.rels = {};
  for (const id of usedRels) {
    const r = relById.get(id);
    out.rels[id] = { a: r.source.id, b: r.target.id, t: r.title, ...(r.technology ? { tc: r.technology } : {}), ...(r.description ? { d: r.description } : {}), ...(r.kind ? { k: r.kind } : {}) };
  }

  // --- つながりの詳細の枠のデータ ---
  // rd.l: 並べ方（同じものは 1 つにまとめる）。rd.e[図][線の id]: 図の線から開くとき（その線の元になった関係）。
  // rd.p[図]["元の要素>先の要素"]: 関係の図の線から開くとき（その 2 つの要素の間のすべての関係）
  const rd = { l: {}, e: {}, p: {} };
  const seen = new Map();
  const keep = layout => {
    const json = JSON.stringify(layout);
    if (!seen.has(json)) { const k = `d${seen.size + 1}`; seen.set(json, k); rd.l[k] = layout; }
    return seen.get(json);
  };
  const pairs = new Set();
  const addPairs = L => { for (const x of L.e) pairs.add(`${x.f}>${x.g}`); };
  for (const L of Object.values(out.g)) addPairs(L);
  for (const [id, v] of V) {
    for (const L of Object.values(out.vw[id] ?? {})) addPairs(L);
    const nodeById = new Map(v.view.nodes.map(n => [n.id, n]));
    for (const edge of v.edges) {
      const source = E.get(nodeById.get(edge.source)?.modelRef), target = E.get(nodeById.get(edge.target)?.modelRef);
      const rels = (edge.relations ?? []).map(x => relById.get(x)).filter(Boolean);
      if (!source || !target || !rels.length) continue;
      ((rd.e[id] ??= {})[edge.id] = keep(layoutDetails(collectDetails(source, target, rels), v)));
    }
  }
  for (const [id, v] of V) {
    for (const pair of pairs) {
      const [a, b] = pair.split('>');
      const source = E.get(a), target = E.get(b);
      if (!source || !target) continue;
      ((rd.p[id] ??= {})[pair] = keep(layoutDetails(collectDetails(source, target, pairRelations(source, target)), v)));
    }
  }
  out.rd = rd;
  out.defs = Object.fromEntries([...defs].map(([svg, key]) => [key, svg]));
  return out;
}

// 動的ビューは、ビューの variant で、シーケンス図の形（variant sequence）か、構成図の形（書かないとき）で本文に描く。
// 押して調べる図では、もう一方の形も隠して入れる（拡大の枠の「図」「シーケンス」の切り替えで見せる）
const seqViews = {};
const drawn = specs.map(s => {
  const v = views[s.id];
  const seq = hasSeq(v);
  if (v.variant === 'sequence' && !seq) warn(`ビュー「${s.id}」は variant sequence だが、シーケンス図の配置（sequenceLayout）がないので、構成図の形で描く（likec4 export json を --skip-layout なしで作る）`);
  const mainSeq = seq && v.variant === 'sequence';
  const navOf = n => (interactive && n.navigateTo && included.has(n.navigateTo) && n.navigateTo !== s.id ? n.navigateTo : null);
  let main, other = null, sq = null, stepFit = {};
  if (mainSeq) {
    sq = renderSeq(s.id, s.alt);
    main = { svg: sq.svg, W: sq.W, details: interactive ? detailsOf(s.id, sq.edgesForDetails, navOf) : [] };
    if (interactive) other = render(s.id, s.alt, { isAlt: true });
  } else {
    main = render(s.id, s.alt);
    stepFit = main.stepFit;
    if (seq && interactive) { sq = renderSeq(s.id, s.alt, { isAlt: true }); other = sq.svg; }
  }
  if (mainSeq && interactive) { stepFit = other.stepFit; other = other.svg; }
  if (sq && interactive) {
    const flowsOut = {};
    for (const f of sq.info.flows.values()) flowsOut[f.id] = { t: f.type, ti: f.title, p: f.parent };
    const desc = plain(v.description);
    for (const st of sq.steps) if (stepFit[st.id]) st.g = stepFit[st.id];
    seqViews[s.id] = { t: viewTitle(s.id), d: desc || null, steps: sq.steps, flows: flowsOut, tree: sq.info.tree };
  }
  return { ...main, other, sq: mainSeq ? sq : null, id: s.id };
});

// 関係の図のデータ。押して調べる図（--fit でない図）にだけ付ける
const relData = interactive ? await buildRelations() : null;
let relJson = '';
if (relData) {
  relJson = JSON.stringify(relData).replace(/</g, '\\u003c');
  if (relJson.length > 400 * 1024) warn(`関係の図のデータが ${Math.round(relJson.length / 1024)}KB ある（資料の HTML に埋め込む）。渡すビューを減らすと小さくなる`);
}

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
// シーケンス図の形の図の、本文の中の操作（最初から・前へ・次へ・すべて表示）と、手順の一覧。操作はスクリプトが動いたときだけ出す。
// 一覧は図の代わりの文と印刷を兼ねるので、スクリプトが動かなくても出す
const seqCtl = drawn.filter(d => d.sq && interactive).map(d => (
  `<div class="seq-controls c4-seqctl" data-c4-view="${escAttr(d.id)}" data-c4-count="${escAttr(UI.seqCount)}" hidden>`
  + [['first', UI.seqFirst], ['prev', UI.seqPrev], ['next', UI.seqNext], ['all', UI.seqAll]].map(([a, t]) => `<button type="button" data-act="${a}">${t}</button>`).join('')
  + '<span class="seq-count" aria-live="polite"></span></div>\n'
)).join('');
const seqList = drawn.filter(d => d.sq && interactive).map(d => {
  const lis = d.sq.steps.map(st => {
    const e = views[d.id].edges.find(x => x.id === st.id);
    const who = e.source === e.target ? st.a : `${st.a} → ${st.b}`;
    const chain = flowAncestorsOf(st.id).map(id => d.sq.info.flows.get(id)).filter(Boolean)
      .map(f => `${FLOW_TAG[f.type] ?? f.type.toUpperCase()}${f.title ? ` ${f.title}` : ''}`).join(' › ');
    return `<li data-k="${st.n}">${chain ? `<span class="c4-seqflow">${esc(chain)}</span>` : ''}<span class="seq-who">${esc(who)}</span>${esc(st.l ?? '')}${st.tc ? ` <span class="c4-seqtech">[${esc(st.tc)}]</span>` : ''}${st.nt ? `<div class="c4-seqnote">${st.nt}</div>` : ''}</li>`;
  }).join('');
  return `<ol class="seq-steps c4-seqlist" data-c4-view="${escAttr(d.id)}">${lis}</ol>\n`;
}).join('');
const seqJson = Object.keys(seqViews).length ? JSON.stringify({ v: 1, lang, views: seqViews }).replace(/</g, '\\u003c') : '';
const alts = drawn.filter(d => d.other).map(d => d.other).join('\n');
// 本文の中で箱を押して調べられる図がないとき（シーケンス図の形だけ）は、「箱を押すと」の案内は出さない
const canSelect = drawn.some(d => !d.sq);
const info = interactive ? `<div class="c4-info" aria-live="polite">\n${canSelect ? `<p class="c4-hint" hidden>${UI.hint}</p>\n` : ''}${drawn.flatMap(d => d.details).join('\n')}\n${relJson ? `<script type="application/json" class="c4-rel">${relJson}</script>\n` : ''}${seqJson ? `<script type="application/json" class="c4-seq">${seqJson}</script>\n` : ''}${alts ? `<div class="c4-alt" hidden>\n${alts}\n</div>\n` : ''}</div>\n` : '';

output({
  svg: drawn.map(d => d.svg).join('\n'), width: Math.max(...drawn.map(d => d.W)), alt: specs[0].alt, lang, warnings, fit,
  before: bar + seqCtl, after: seqList + info,
  hint: 'ビューを縦向き（autoLayout TopBottom）にする・include で箱を減らす・箱を小さくする（style { size sm }）で収まらないかを先に試すこと。',
});
