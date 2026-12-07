#!/usr/bin/env node
// このファイルは shared/scripts/mermaid.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// Mermaid の .mmd を、デジタル庁の色で SVG にして、HTML にそのまま貼れる形で出す。
//
// 使い方: node scripts/mermaid.mjs <入力.mmd> "<代替テキスト>" [拡大率] [--palette dads|theme] [--fit] [--lang ja|en]
//   - 標準出力に <div class="figure-scroll"><svg ...>...</svg></div> を出す。これを <figure> の中に貼る
//   - --palette theme: 色を、ページのテーマの CSS 変数（--paper・--ink・--primary など。slide-html のテーマ）で付ける。
//     省くと dads（デジタル庁の色を直接書く。report-html）
//   - --fit: 横に送らず、図の枠の幅に合わせて縮めて見せる（slide-html）。<div class="figure-fit"> で包み、幅の注意は出さない
//   - --lang en: 英語の図にする（日英を切り替える資料の英語の図）。読み上げの名前に足す「（横に送って見られます）」を英語にし、
//     ER 図の「(no attributes)」も消さない。省くと日本語の図
//   - 同じフォルダに <入力>.svg も書き出す（確認用。HTML には埋め込むので後で消してよい）
//   - 拡大率の既定は 1.3。そのままだと文字が 11px 前後で、本文（16px）より小さすぎるため
//   - 本文の幅（800px）より広い図は縮めず、横に送って見る（.figure-scroll）
//
// SVG を HTML に直接貼るために、次のように直す:
//   - 図の中の CSS（text {} や svg {}）を、この図の中だけに効くようにする
//   - id（矢印のマーカーなど）に図ごとの名前を付け、図が2つ以上あっても取り違えないようにする
//   - 書体の指定と外部フォントの読み込みを消し、ページ本文の書体と字形の機能（palt など）を受け継ぐようにする
//   - クラス図の属性・操作の行と ER 図の属性の行の幅を、日本語の字の幅で見積もり直す（下の PATCHES の注釈）
//   - subgraph と入れ子の状態の見出しが枠に収まるよう、見出しの幅を枠の最小の幅にする（同じ）
//   - ER 図の関係の名前の箱を、英字の幅に合わせて広げる（同じ）
//   - ER 図の左に書いた「0 以上」（`}o`）を読めるようにする（同じ）
//   - 流れ図と状態遷移図で、主な流れの線がなるべく折れ曲がらないよう、配置の決め方を変える（同じ）
//   - ER 図で beautiful-mermaid が読めずに捨てた行があれば、その行を挙げて止まる
//
// 図を描くのは npm の beautiful-mermaid（MIT）。このスキルのフォルダで `npm install` しておく（README.md の「セットアップ」）
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { basename, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

// beautiful-mermaid を読み込むときに、次の 6 か所の式を書き換える（PATCHES）。
// beautiful-mermaid の版を上げて式が変わったら、書き換えずに止まる（気づかないまま直らない状態にしないため）
//   1. 等幅の文字の幅の見積もり（estimateMonoTextWidth）は、どの字も 1 字 0.6em と数える。
//      この見積もりを使うのは、クラス図の属性・操作の行と、ER 図の属性の行だけ。日本語の字は 1 字 1em ほどで描かれるので、
//      箱の幅が足りず、文字が箱からはみ出す（ER 図では、名前が型の文字に重なる）。そこで、全角の字 1 字ごとに 0.4em を足す
//      （合わせて 1em）。英字だけの行は今と同じ値になるので、日本語のない図の出力は変わらない。
//   2. subgraph と入れ子の状態の見出しの幅を、配置を決める ELK に渡していない。そのため、中のノードが少ないと、
//      見出しが枠の右へはみ出す。そこで、見出しの幅の見積もり（太字の分を見込んで 1.1 倍）に左右の余白 12px ずつを足し、
//      枠の最小の幅として渡す。見出しが収まる図の出力は変わらない。図全体が縦向き（TB・TD・BT）で、向きを変えた
//      subgraph がないときは、ELK が縦と横を入れ替えて読むので、(高さ, 幅) の順に渡す
//   3. ER 図の関係の名前（線の上の名前）の箱の幅は、名前の幅の見積もりに 8px を足しただけ。英字の見積もりは実際の字より
//      狭いので、左右の余白が 4px を下回り、書体によっては字が箱の線にかかる。そこで、全角でない字 1 字ごとに 0.14em を足す。
//      0.14 は、英語の名前 32 個を 5 つの書体（Zoho Puvi、size-adjust を付けた Inter と付けない Inter、LINE Seed JP、
//      ヒラギノ角ゴ）で測って決めた。
//      日本語だけの名前の箱は変わらない
//   4. ER 図の多重度の記号は、字を並べ替えてから見分ける。ところが、左に書く「0 以上」（`}o`）を並べ替えた "o}" を
//      見分けず、並べ替えた後には出ない "{o" と比べている。そのため、`}o` を書いた関係は何も知らせずに捨てられ、その関係に
//      しか出ない実体も図から消える。そこで "{o" を "o}" に替える。いま描ける図の出力は変わらない
//   5・6. 流れ図と状態遷移図の配置の決め方（図全体と、subgraph・入れ子の状態の中）。次の 2 つの設定のため、
//      まっすぐ引ける線にも折れ曲がりができていた。
//      - ノードの揃え方（elk.layered.nodePlacement.bk.fixedAlignment）が BALANCED。主な流れのノードが左右にずれて
//        置かれ、まっすぐ下りられる線にも段差ができる。そこで NONE にし、ELK に揃え方を選ばせる
//      - 戻る線の扱い（elk.layered.cycleBreaking.strategy）が既定の GREEDY。「差し戻し → 申請中」のような戻る線があると、
//        戻る先が上の段に置かれ、流れが上下に行き来する。そこで DEPTH_FIRST にし、書いた順に上から並べる
//      流れ図と状態遷移図 12 枚（見本と、要求仕様書・設計書の例）で、折れ曲がりが合わせて 122 か所から 76 か所に減った。
//      クラス図・ER 図・シーケンス図は別の設定で配置するので変わらない
const HEAD_W = '(measureMultilineText(sg.label, FONT_SIZES.groupHeader, FONT_WEIGHTS.groupHeader).width * 1.1 + 24).toFixed(1)';
const VERTICAL = '(/^(TB|TD|BT)$/.test(graph.direction) && !graph.subgraphs.some(function f(s) { return s.direction !== undefined || s.children.some(f); }))';
const PATCHES = [
  {
    what: '等幅の字の幅の見積もり',
    from: 'return text.length * fontSize * 0.6;',
    to: 'return text.length * fontSize * 0.6 + (text.match(/[\\u1100-\\u115f\\u2e80-\\ua4cf\\uac00-\\ud7a3\\uf900-\\ufaff\\ufe30-\\ufe4f\\uff00-\\uff60\\uffe0-\\uffe6]/g) || []).length * fontSize * 0.4;',
  },
  {
    what: 'subgraph の見出しの渡し方',
    from: 'labels: sg.label ? [{ text: sg.label }] : void 0,',
    to: `labels: sg.label ? [{ text: sg.label }] : void 0, ...(sg.label ? (Object.assign(layoutOptions, { "elk.nodeSize.constraints": "[MINIMUM_SIZE]", "elk.nodeSize.minimum": ${VERTICAL} ? "(20.0," + ${HEAD_W} + ")" : "(" + ${HEAD_W} + ",20.0)" }), {}) : {}),`,
  },
  {
    what: 'ER 図の関係の名前の箱の幅',
    from: 'const bgW = metrics.width + 8;',
    to: 'const bgW = metrics.width + 8 + [...rel.label].filter((c) => !isFullwidth(c.codePointAt(0))).length * FONT_SIZES.edgeLabel * 0.14;',
  },
  {
    what: 'ER 図の多重度の記号の見分け方',
    from: 'if (sorted === "{o" || sorted === "o{") return "zero-many";',
    to: 'if (sorted === "o}" || sorted === "o{") return "zero-many";',
  },
  {
    what: '流れ図と状態遷移図の配置の決め方（図全体）',
    from: '"elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",\n      "elk.contentAlignment"',
    to: '"elk.layered.nodePlacement.bk.fixedAlignment": "NONE", "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",\n      "elk.contentAlignment"',
  },
  {
    what: '流れ図と状態遷移図の配置の決め方（subgraph と入れ子の状態の中）',
    from: '"elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",\n    "elk.layered.spacing.nodeNodeBetweenLayers"',
    to: '"elk.layered.nodePlacement.bk.fixedAlignment": "NONE", "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",\n    "elk.layered.spacing.nodeNodeBetweenLayers"',
  },
];
const BM = join(skillRoot, 'node_modules/beautiful-mermaid/dist/index.js');
if (existsSync(BM)) {
  const source = readFileSync(BM, 'utf8');
  for (const { what, from } of PATCHES) {
    if (!source.includes(from)) {
      console.error(`beautiful-mermaid の${what}が、書き換えを前提にした形でなくなった（版が変わった可能性がある）。mermaid.mjs の PATCHES を見直すこと。`);
      process.exit(1);
    }
  }
  const { register } = await import('node:module');
  if (typeof register !== 'function') {
    console.error(`Node.js 20.6 以上で実行すること（いまは ${process.version}）。beautiful-mermaid の式を書き換えるのに、Node.js の module.register を使う。`);
    process.exit(1);
  }
  const hooks = `const PATCHES = ${JSON.stringify(PATCHES)};
export async function load(url, context, next) {
  const r = await next(url, context);
  if (!url.endsWith('/beautiful-mermaid/dist/index.js')) return r;
  return { ...r, source: PATCHES.reduce((s, p) => s.replace(p.from, () => p.to), String(r.source)) };
}`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
}

let renderMermaidSVG;
try {
  ({ renderMermaidSVG } = await import('beautiful-mermaid'));
} catch {
  console.error(`図を描くパッケージ（beautiful-mermaid）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
  console.error(`入れられないとき（ネットにつながらないなど）は、Mermaid をやめて手描きの SVG で描く${existsSync(join(skillRoot, 'svg-guidelines.md')) ? '（svg-guidelines.md）' : ''}。`);
  process.exit(3);
}

const argv = process.argv.slice(2);
const flag = name => { const i = argv.indexOf(name); if (i < 0) return undefined; const [, v] = argv.splice(i, 2); return v; };
const fitAt = argv.indexOf('--fit');
const fit = fitAt >= 0;
if (fit) argv.splice(fitAt, 1);
const palette = flag('--palette') ?? 'dads';
const lang = flag('--lang') ?? 'ja';
const [input, alt, scaleArg] = argv;
if (!input || !alt || !['dads', 'theme'].includes(palette) || !['ja', 'en'].includes(lang)) {
  console.error('使い方: node scripts/mermaid.mjs <入力.mmd> "<代替テキスト>" [拡大率] [--palette dads|theme] [--fit] [--lang ja|en]');
  process.exit(2);
}
const scale = Number(scaleArg ?? 1.3);
const svgPath = input.replace(/\.mmd$/i, '') + '.svg';
const prefix = 'mmd-' + basename(input).replace(/\.mmd$/i, '').replace(/[^A-Za-z0-9_-]/g, '-');

// 図の色。dads はデジタル庁の色（report-html の svg-guidelines.md の「通常」と文字・線の色）を、ページの色のトークン（tokens.css）で指す。
// report-html のダークモードではトークンが暗い配色の値に替わるので、図の色も付いてくる。トークンのないページでも同じ色になるよう、
// 明るい配色の値を代わりの値として添える。図の地の色（--bg）は、図の中の --surface（箱の色）と名前が重なるので、--figure-bg で指す。
// theme はページのテーマの CSS 変数を指すだけなので、テーマを替えると図の色も付いてくる
const PALETTES = {
  dads: {
    bg: 'var(--figure-bg, #ffffff)', fg: 'var(--gray-900, #1a1a1a)', line: 'var(--gray-600, #666666)', accent: 'var(--gray-800, #333333)',
    muted: 'var(--gray-700, #4d4d4d)', surface: 'var(--key-50, #e8f1fe)', border: 'var(--key-900, #0017c1)',
  },
  theme: { bg: 'var(--paper)', fg: 'var(--ink)', line: 'var(--ink-muted)', accent: 'var(--ink)', muted: 'var(--ink-sub)', surface: 'var(--primary-light)', border: 'var(--primary)' },
};

let svg;
try {
  svg = renderMermaidSVG(readFileSync(input, 'utf8'), {
    ...PALETTES[palette],
    font: 'Inter', // 箱の大きさを決めるときの目安。書体の指定はあとで消し、ページの書体を受け継ぐ
    padding: 24,
    nodeSpacing: 24,
    layerSpacing: 40,
    componentSpacing: 24,
    // 背景を透明にする。横に送れることを示す影（.figure-scroll の背景）を見せるため
    transparent: true,
  });
} catch (e) {
  console.error(`Mermaid の書き方の誤り: ${e.message}`);
  process.exit(1);
}
writeFileSync(svgPath, svg);

const expect = (cond, what) => {
  if (!cond) {
    console.error(`${what}（beautiful-mermaid の出力の形が変わった可能性がある）`);
    process.exit(1);
  }
};

// ER 図で、beautiful-mermaid が読めずに捨てた行を探して止まる。beautiful-mermaid は読めない行を知らせずに捨て、
// その行にしか出ない実体も図から消すため（Mermaid の別名の `zero or more`・`to`、引用符で囲んだ実体名、実体だけの行など）。
// 属性の { … } の外の行を上から順に、描けた関係の線（er-relationship）の左右の実体と突き合わせる。線は .mmd の行の順に並ぶ。
// direction・style・classDef・class の行は、beautiful-mermaid が使わないだけで、関係も実体も消さないので、知らせるだけにする
const srcLines = readFileSync(input, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('%%'));
if (/^erdiagram$/i.test(srcLines[0] ?? '')) {
  const unesc = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const drawn = [...svg.matchAll(/<polyline class="er-relationship" data-entity1="([^"]*)" data-entity2="([^"]*)"/g)].map(m => [unesc(m[1]), unesc(m[2])]);
  const lost = [], unused = [];
  let inBlock = false;
  for (const line of srcLines.slice(1)) {
    if (inBlock) { if (line === '}') inBlock = false; continue; }
    if (/^\S+\s*\{$/.test(line)) { inBlock = true; continue; }
    if (/^(direction|style|classDef|class)\s/.test(line)) { unused.push(line); continue; }
    const head = line.split(':')[0].trim();
    const [a, b] = drawn[0] ?? [];
    if (a !== undefined && head.startsWith(a + ' ') && head.endsWith(' ' + b)) drawn.shift();
    else lost.push(line);
  }
  if (unused.length) {
    console.error(`ER 図の次の ${unused.length} 行は、beautiful-mermaid が使わないので、図に効かない（向き・色は変わらない）:`);
    for (const l of unused) console.error(`  ${l}`);
  }
  if (lost.length) {
    console.error(`ER 図の次の ${lost.length} 行を、beautiful-mermaid が読めなかった。この行の関係と、この行にしか出ない実体は図に出ない:`);
    for (const l of lost) console.error(`  ${l}`);
    console.error('多重度と線は記号で書く（左は |o・||・}o・}|、右は o|・||・o{・|{、線は -- か ..）。別名（zero or more・to など）は使わない。');
    console.error('実体の名前は空白を入れず、引用符で囲まない。関係のない実体は、名前だけの行でなく「名前 {」と「}」の 2 行で書く。');
    process.exit(1);
  }
}

// 外部フォントの読み込みと書体の指定を消す（ページの書体を受け継ぐ）
// クラス図と ER 図は、等幅の書体（型や属性の名前に使う .mono）も読み込むので、読み込みは全部消し、
// .mono はページの等幅の書体（--font-mono）にする
svg = svg.replace(/^\s*@import url\([^)]*\);?\s*$/gm, '');
svg = svg.replace(/^\s*text\s*\{\s*font-family:[^}]*\}\s*$/m, '');
svg = svg.replace(/^(\s*)\.mono\s*\{\s*font-family:[^}]*\}\s*$/m, `$1#${prefix} .mono { font-family: var(--font-mono, monospace); }`);
expect(!/font-family:(?! var\(--font-mono)/.test(svg.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? ''), '書体の指定を消せなかった');

// classDef・linkStyle・style で書いた色（svg-guidelines.md の色の表の値）を、トークンで指す。ダークモードで暗い配色に替わるようにするため。
// 表にない色はそのまま残して知らせる（ダークモードでも色が変わらない）。theme の図は、色をテーマの変数で書くので対象にしない
const TOKENS = {
  '#0017c1': 'key-900', '#e8f1fe': 'key-50', '#a90000': 'red-1000', '#fdeeee': 'red-50', '#6e5600': 'yellow-1100', '#fbf5e0': 'yellow-50',
  '#115a36': 'green-900', '#e6f5ec': 'green-50', '#949494': 'gray-420', '#f2f2f2': 'gray-50', '#5c10be': 'purple-800', '#f1eafa': 'purple-50',
  '#1a1a1a': 'gray-900', '#4d4d4d': 'gray-700', '#333333': 'gray-800', '#666666': 'gray-600',
};
if (palette === 'dads') {
  const unknown = new Set();
  svg = svg.replace(/\b((?:fill|stroke|color|stop-color)\s*(?:=\s*"|:\s*))(#[0-9a-fA-F]{3,8})\b/g, (m, head, hex) => {
    const token = TOKENS[hex.toLowerCase()];
    if (!token) {
      unknown.add(hex);
      return m;
    }
    return `${head}var(--${token}, ${hex.toLowerCase()})`;
  });
  if (unknown.size) {
    console.error(`svg-guidelines.md の色の表にない色がある: ${[...unknown].join('・')}。ダークモードでも色が変わらないので、表の色に替えること。`);
  }
}

// ER 図で属性のない実体に出る英語の「(no attributes)」を消す。日本語の資料に英語が混ざらないようにするため（英語の図では残す）
if (lang === 'ja') svg = svg.replace(/^\s*<text\b[^>]*>\(no attributes\)<\/text>\s*$/gm, '');

// CSS を、この図の中だけに効くようにする
svg = svg.replace(/(<style>[\s\S]*?)(^\s*)svg(\s*\{)/m, `$1$2#${prefix}$3`);
expect(!/^\s*(svg|text)\s*\{/m.test(svg), '図の中の CSS を閉じ込められなかった');

// id に図ごとの名前を付ける
const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
for (const id of ids) {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  svg = svg
    .replace(new RegExp(`(\\sid=")${esc}(")`, 'g'), `$1${prefix}-${id}$2`)
    .replace(new RegExp(`url\\(#${esc}\\)`, 'g'), `url(#${prefix}-${id})`)
    .replace(new RegExp(`(href=")#${esc}(")`, 'g'), `$1#${prefix}-${id}$2`);
}

// ルートの <svg> に id・大きさ・読み上げ用の名前を付ける
const root = svg.match(/<svg\b[^>]*>/)[0];
const vb = root.match(/viewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)"/);
expect(vb, 'viewBox を読めなかった');
const w = Math.round(Number(vb[1]) * scale);
const h = Math.round(Number(vb[2]) * scale);
const escAttr = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const newRoot = root
  .replace(/\swidth="[^"]*"/, '')
  .replace(/\sheight="[^"]*"/, '')
  .replace('<svg', `<svg id="${prefix}" class="mermaid" width="${w}" height="${h}" role="img" aria-label="${escAttr(alt)}"`);
svg = svg.replace(root, newRoot);

// 図の枠（.figure）の内側の幅。本文の幅 800px から、左右の余白 24px と枠線 1px を引いたもの
const FIGURE_INNER_WIDTH = 750;
if (fit) {
  process.stdout.write(`<div class="figure-fit">\n${svg.trim()}\n</div>\n`);
  process.exit(0);
}
if (w > FIGURE_INNER_WIDTH) {
  console.error(`この図は幅 ${w}px で、図の枠の内側の幅（${FIGURE_INNER_WIDTH}px）より広い。縮めずに横に送って見る図になる。`);
  console.error('縦向き（flowchart TB）にする・問いを菱形でなく角の丸い箱にする・倍率を下げる（3つ目の引数）で収まらないかを先に試すこと。');
  console.error(lang === 'en' ? 'figcaption に「(scroll sideways to see all)」と書くこと。' : 'figcaption に「（横に送って見られます）」と書くこと。');
}

process.stdout.write(
  `<div class="figure-scroll" tabindex="0" role="region" aria-label="${escAttr(alt)}${lang === 'en' ? ' (scroll sideways to see all)' : '（横に送って見られます）'}">\n${svg.trim()}\n</div>\n`,
);
