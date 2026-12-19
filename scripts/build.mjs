#!/usr/bin/env node
// shared/ の中身を各スキルに写す。スキルは1つのフォルダで完結している必要があるため
// （Claude Code はスキルのフォルダを1つずつ読み、claude.ai には ZIP で1フォルダずつ入れる）。
//
// 使い方（リポジトリの直下で）:
//   npm run build          … 写す。そのあと、見本のあるスキルは見本も作り直す
//   npm run build:check    … 写さずに、食い違いがないかだけを調べる（食い違いがあれば終了コード 1）
//
// 写すもの:
//   - CSS: スキルの HTML の中の「@shared-begin <名前>」〜「@shared-end <名前>」を、shared/css/<名前> の中身で差し替える
//   - ファイル: 下の SKILLS に書いたものを、そのまま写す（.mjs は先頭に「写し」であることの注意を足す）
//   - コードの色: 下の SKILLS の colored に書いたファイルのコードに、写した scripts/code-colors.mjs で色を付け直す
//     （/ で終わるものはフォルダで、中の .html をすべて対象にする）
//     （色の分け方を変えたときに、見本のコードもそろえる。--check では付け直しが要るかだけを調べる）
// 直すときは shared/ の方を直す。スキルの中の写しを直しても、次に build したときに上書きされる。
import { execFileSync, spawnSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');

// スキルごとに、shared/ から写すファイル（shared/ からの相対パス → スキルの中の相対パス）
const SKILLS = {
  'report-html': {
    files: {
      'scripts/mermaid.mjs': 'scripts/mermaid.mjs',
      'scripts/seq.mjs': 'scripts/seq.mjs',
      'scripts/diagram.mjs': 'scripts/diagram.mjs',
      'scripts/aws.mjs': 'scripts/aws.mjs',
      'scripts/aws-icons.mjs': 'scripts/aws-icons.mjs',
      'scripts/flow.mjs': 'scripts/flow.mjs',
      'scripts/timeline.mjs': 'scripts/timeline.mjs',
      'scripts/classes.mjs': 'scripts/classes.mjs',
      'scripts/swimlane.mjs': 'scripts/swimlane.mjs',
      'scripts/states.mjs': 'scripts/states.mjs',
      'scripts/likec4.mjs': 'scripts/likec4.mjs',
      'scripts/chart.mjs': 'scripts/chart.mjs',
      'scripts/icons.mjs': 'scripts/icons.mjs',
      'scripts/icons-data.mjs': 'scripts/icons-data.mjs',
      'scripts/graph.mjs': 'scripts/graph.mjs',
      'scripts/check.mjs': 'scripts/check.mjs',
      'scripts/browser.mjs': 'scripts/browser.mjs',
      'scripts/to-artifact.mjs': 'scripts/to-artifact.mjs',
      'scripts/code-colors.mjs': 'scripts/code-colors.mjs',
      'scripts/math.mjs': 'scripts/math.mjs',
      'scripts/theme-lib.mjs': 'scripts/theme-lib.mjs',
      'scripts/palette.mjs': 'scripts/palette.mjs',
      'scripts/apply-colors.mjs': 'scripts/apply-colors.mjs',
      'scripts/make-palette.mjs': 'scripts/make-palette.mjs',
      'scripts/grain.mjs': 'scripts/grain.mjs',
      'scripts/apply-grain.mjs': 'scripts/apply-grain.mjs',
      'scripts/bg-contrast.mjs': 'scripts/bg-contrast.mjs',
      'reference/dads-tokens-2.1.0.css': 'reference/dads-tokens-2.1.0.css',
      'reference/LICENSE-dads-design-tokens': 'reference/LICENSE-dads-design-tokens',
    },
    // 目印で囲んだ CSS を差し替えるファイル
    html: ['template.html'],
    // コードに色を付け直すファイル
    colored: ['template.html', 'examples/elements.body.html', 'examples/pages.body.html', 'examples/bilingual.body.html'],
  },
  'slide-html': {
    files: {
      'scripts/mermaid.mjs': 'scripts/mermaid.mjs',
      'scripts/likec4.mjs': 'scripts/likec4.mjs',
      'scripts/diagram.mjs': 'scripts/diagram.mjs',
      'scripts/chart.mjs': 'scripts/chart.mjs',
      'scripts/icons.mjs': 'scripts/icons.mjs',
      'scripts/icons-data.mjs': 'scripts/icons-data.mjs',
      'scripts/browser.mjs': 'scripts/browser.mjs',
      'scripts/to-artifact.mjs': 'scripts/to-artifact.mjs',
      'scripts/code-colors.mjs': 'scripts/code-colors.mjs',
      'scripts/math.mjs': 'scripts/math.mjs',
      'scripts/theme-lib.mjs': 'scripts/theme-lib.mjs',
      'scripts/palette.mjs': 'scripts/palette.mjs',
      'scripts/apply-colors.mjs': 'scripts/apply-colors.mjs',
      'scripts/make-palette.mjs': 'scripts/make-palette.mjs',
      'scripts/grain.mjs': 'scripts/grain.mjs',
      'scripts/apply-grain.mjs': 'scripts/apply-grain.mjs',
      'scripts/liquid.mjs': 'scripts/liquid.mjs',
      'scripts/apply-liquid.mjs': 'scripts/apply-liquid.mjs',
      'scripts/bg-contrast.mjs': 'scripts/bg-contrast.mjs',
      'reference/dads-tokens-2.1.0.css': 'reference/dads-tokens-2.1.0.css',
      'reference/LICENSE-dads-design-tokens': 'reference/LICENSE-dads-design-tokens',
    },
    html: ['template.html'],
    colored: ['template.html', 'exemplars/'],
  },
};

const read = p => readFileSync(p, 'utf8');
const changes = [];

function put(path, content) {
  const before = existsSync(path) ? read(path) : null;
  if (before === content) return;
  changes.push(relative(root, path));
  if (checkOnly) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function withNotice(src, from) {
  const notice = `// このファイルは ${from} の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する\n`;
  return src.startsWith('#!') ? src.replace(/^(#![^\n]*\n)/, `$1${notice}`) : notice + src;
}

function replaceSharedCss(html, file) {
  return html.replace(
    /(\/\* @shared-begin ([\w.-]+)\n[^\n]*\*\/\n)([\s\S]*?)(\/\* @shared-end \2 \*\/)/g,
    (_, begin, name, _old, end) => {
      const src = join(root, 'shared/css', name);
      if (!existsSync(src)) {
        console.error(`${file}: shared/css/${name} がない`);
        process.exit(1);
      }
      return begin + read(src) + end;
    },
  );
}

// ダークモードの色（shared/css/tokens-dark.css）は、画面の設定で効く塊と、data-theme="dark" で効く塊に、同じ値を 2 度書いている。
// 片方だけ直して食い違わないよう、2 つの塊の中身が同じかを調べる
{
  const blocks = [...read(join(root, 'shared/css/tokens-dark.css')).matchAll(/:root[^{]*\{([^}]*)\}/g)].map(m => m[1].replace(/\s+/g, ' ').trim());
  if (blocks.length !== 2 || blocks[0] !== blocks[1]) {
    console.error('shared/css/tokens-dark.css の 2 つの塊（画面の設定で効くものと、data-theme="dark" で効くもの）の中身が食い違っている。同じにすること');
    process.exit(1);
  }
}

for (const [skill, conf] of Object.entries(SKILLS)) {
  const dir = join(root, 'skills', skill);
  for (const [from, to] of Object.entries(conf.files)) {
    const src = read(join(root, 'shared', from));
    put(join(dir, to), from.endsWith('.mjs') ? withNotice(src, `shared/${from}`) : src);
  }
  for (const f of conf.html) {
    const p = join(dir, f);
    put(p, replaceSharedCss(read(p), relative(root, p)));
  }
}

// コードの色。写したあとの code-colors.mjs で付け直す
const uncolored = [];
for (const [skill, conf] of Object.entries(SKILLS)) {
  const dir = join(root, 'skills', skill);
  const files = conf.colored.flatMap(f => (f.endsWith('/') ? (existsSync(join(dir, f)) ? readdirSync(join(dir, f)).filter(x => x.endsWith('.html')).map(x => f + x) : []) : [f]));
  for (const f of files) {
    const p = join(dir, f);
    const before = read(p);
    const r = spawnSync(process.execPath, [join(dir, 'scripts/code-colors.mjs'), p, ...(checkOnly ? ['--check'] : [])], { encoding: 'utf8' });
    if (r.status === 3) {
      console.error(`skills/${skill} に、コードの色を付けるパッケージが入っていない。cd skills/${skill} && npm install を実行すること`);
      process.exit(1);
    }
    // 付け直しが要るとき以外（知らない言語など）は、code-colors.mjs の知らせをそのまま添える
    if (checkOnly && r.status === 1) uncolored.push(relative(root, p) + (r.stderr.startsWith('コードの色の付け直しが要る') ? '' : `\n${r.stderr.trimEnd()}`));
    else if (r.status !== 0) {
      console.error(`${relative(root, p)} にコードの色を付けられなかった:\n${r.stderr}`);
      process.exit(1);
    } else if (read(p) !== before) changes.push(relative(root, p));
  }
}

if (checkOnly) {
  if (changes.length) {
    console.error('shared/ とスキルの中の写しが食い違っている。npm run build を実行すること:');
    for (const c of changes) console.error(`  ${c}`);
  }
  if (uncolored.length) {
    console.error('コードの色の付け直しが要る。npm run build を実行すること:');
    for (const c of uncolored) console.error(`  ${c}`);
  }
  if (changes.length || uncolored.length) process.exit(1);
  console.log('shared/ とスキルの中の写しは一致し、コードの色も最新だった。');
  process.exit(0);
}

for (const c of changes) console.log(`更新: ${c}`);
if (!changes.length) console.log('写しは最新だった。');

// 見本のあるスキルは、見本も作り直す
for (const skill of readdirSync(join(root, 'skills'))) {
  const builder = join(root, 'skills', skill, 'scripts/build-examples.mjs');
  if (existsSync(builder)) execFileSync(process.execPath, [builder], { stdio: 'inherit' });
}
