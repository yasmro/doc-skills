#!/usr/bin/env node
// 指摘された語を、リポジトリの文書から探して、使う語に置き換える。
// 手で1か所ずつ直すと、直し漏れや、ふつうの意味の語まで直してしまう誤りが出るため、機械で探して機械で置き換える。
//
// 使い方（リポジトリの直下で）:
//   node skills/term-feedback/scripts/replace.mjs --from 仕事 --to ジョブ --when 'キュー|SQS|DLQ' --keep '人の仕事'
//     一覧だけを出す（ファイルは書き換えない）。一覧を読んで、直す箇所が合っているかを確かめる
//   node skills/term-feedback/scripts/replace.mjs --from 仕事 --to ジョブ --when 'キュー|SQS|DLQ' --keep '人の仕事' --apply
//     「直す」に分けた箇所だけを置き換える
//
// 引数:
//   --from <語>        使わない語（必須）
//   --to <語>          使う語（必須）
//   --when <正規表現>  指定すると、その行にこの正規表現が当たるときだけ「直す」。当たらない行は「迷う」（置き換えない）
//   --keep <正規表現>  その行にこの正規表現が当たるときは「残す」（置き換えない）。--when より優先する
//   --root <フォルダ>  探す起点。既定は現在のフォルダ
//   --include-examples  `examples/` の下の HTML も対象にする。既定では対象にしない（元のファイルを直して `npm run build` で作り直すため）
//   --json             一覧を JSON で出す
//
// 分け方（1行ごと）:
//   決まりの行 … 使わない語の説明として書いた行。置き換えない。次のどれかに当たる行
//               ・`.yomiyasu-words/` と、このスキル（`skills/term-feedback/`）の中のファイル
//               ・行に「使わない語」と「使う語」の両方が入っている（「A → B」の例や、表の行）
//   残す       … --keep に当たる行
//   直す       … --when がなければ、残りのすべて。あれば、--when に当たる行
//   迷う       … --when があるとき、当たらない行。人が読んで決める
//
// 対象: .md・.html・.txt・.mjs・.json・.css。git のリポジトリでは、.gitignore に入っているファイルを除く。node_modules・.git・package-lock.json も除く。
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (name) => args.includes(name);

const from = opt('--from');
const to = opt('--to');
if (!from || !to) {
  console.error('--from と --to は必須です。使い方はこのファイルの先頭に書いてある');
  process.exit(2);
}
const when = opt('--when') ? new RegExp(opt('--when')) : null;
const keep = opt('--keep') ? new RegExp(opt('--keep')) : null;
const root = opt('--root') ?? process.cwd();
const apply = has('--apply');
const asJson = has('--json');
const includeExamples = has('--include-examples');

const EXT = /\.(md|html|txt|mjs|json|css)$/;
const SKIP_DIRS = new Set(['node_modules', '.git']);
const SKIP_FILES = new Set(['package-lock.json']);

// git のリポジトリなら、追跡しているファイルと、無視されていない新しいファイルだけを対象にする（.gitignore のものを除くため）
function* walk(dir) {
  try {
    const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    for (const rel of out.split('\0')) {
      if (!rel || !EXT.test(rel) || rel.split('/').some((d) => SKIP_DIRS.has(d))) continue;
      if (SKIP_FILES.has(rel.split('/').pop())) continue;
      try { if (statSync(join(dir, rel)).isFile()) yield join(dir, rel); } catch { /* 消したファイル */ }
    }
    return;
  } catch { /* git のリポジトリでなければ、フォルダをたどる */ }
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (EXT.test(name) && !SKIP_FILES.has(name)) yield p;
  }
}

const isExample = (rel) => rel.split(sep).includes('examples') && rel.endsWith('.html');

const result = { 決まりの行: [], 残す: [], 直す: [], 迷う: [], 見本: [] };
const edits = new Map(); // ファイル → 直したあとの全文

for (const file of walk(root)) {
  const rel = relative(root, file);
  const text = readFileSync(file, 'utf8');
  if (!text.includes(from)) continue;

  if (!includeExamples && isExample(rel)) {
    const n = text.split(from).length - 1;
    result.見本.push({ file: rel, count: n });
    continue;
  }

  const lines = text.split('\n');
  let changed = false;
  lines.forEach((line, i) => {
    if (!line.includes(from)) return;
    const item = { file: rel, line: i + 1, text: line.trim().slice(0, 140) };
    let kind;
    if (rel.split(sep).includes('.yomiyasu-words') || rel.startsWith(join('skills', 'term-feedback') + sep) || line.includes(to)) kind = '決まりの行';
    else if (keep && keep.test(line)) kind = '残す';
    else if (when && !when.test(line)) kind = '迷う';
    else kind = '直す';
    result[kind].push(item);
    if (kind === '直す') {
      lines[i] = line.split(from).join(to);
      changed = true;
    }
  });
  if (changed) edits.set(file, lines.join('\n'));
}

if (apply) for (const [file, body] of edits) writeFileSync(file, body);

if (asJson) {
  console.log(JSON.stringify({ applied: apply, ...result }, null, 2));
} else {
  console.log(`「${from}」→「${to}」${apply ? '（置き換えた）' : '（一覧だけ。置き換えていない）'}`);
  for (const kind of ['直す', '迷う', '残す', '決まりの行']) {
    console.log(`\n## ${kind}: ${result[kind].length}件`);
    for (const r of result[kind]) console.log(`${r.file}:${r.line}\t${r.text}`);
  }
  if (result.見本.length) {
    console.log(`\n## 見本（対象外。元のファイルを直して npm run build で作り直す）: ${result.見本.length}ファイル`);
    for (const r of result.見本) console.log(`${r.file}\t${r.count}か所`);
  }
  if (!apply && result.直す.length) console.log('\n一覧を確かめたら、--apply を付けて置き換える');
}
