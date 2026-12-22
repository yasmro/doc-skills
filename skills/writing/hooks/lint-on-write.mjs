#!/usr/bin/env node
// Claude Code の PostToolUse フック。Markdown を書いたら、書いた部分の表記を scripts/lint.mjs の決まりで調べ、
// 指摘を Claude に伝える。writing のスキルが呼ばれたかどうかに関係なく動く。
//
// - 調べるのは、Write・Edit・MultiEdit で書いた .md の、今回書いた部分だけ（Write は全文、Edit は new_string）。
//   もとからある文には指摘しない。ほかの人が書いた文書を少し直しただけで、全体に指摘が出ないようにするため
// - ファイルは書き換えない。指摘を伝えるだけで、作業は止めない
// - 日本語を含まない部分・スキルの定義（SKILL.md と skills/ の下）・node_modules は調べない
// - 調べないフォルダを足すときは、環境変数 WRITING_LINT_SKIP に、パスに含まれる文字列をコンマで区切って書く
//
// 登録の仕方は、README の「表記の点検をフックで必ず動かす」にある。

import { readFileSync } from 'node:fs';
import { lintText } from '../scripts/lint.mjs';

const SKIP = ['/node_modules/', '/skills/', '/.claude/', '/SKILL.md'].concat(
  (process.env.WRITING_LINT_SKIP || '').split(',').map((s) => s.trim()).filter(Boolean),
);
const MAX_FINDINGS = 20; // 指摘が多すぎるときは、先頭だけを伝える（Claude に渡す量を抑えるため）

function readStdin() {
  try { return JSON.parse(readFileSync(0, 'utf8')); } catch { return null; }
}

// 今回書いた部分と、それがファイルの何行目から始まるか
function writtenParts(input) {
  const ti = input.tool_input || {};
  if (input.tool_name === 'Write') return [{ text: ti.content || '', startLine: 1 }];
  const news = input.tool_name === 'MultiEdit' ? (ti.edits || []).map((e) => e.new_string) : [ti.new_string];
  let file = '';
  try { file = readFileSync(ti.file_path, 'utf8'); } catch { /* 読めなければ行番号を付けない */ }
  return news.filter(Boolean).map((text) => {
    const at = file.indexOf(text);
    return { text, startLine: at >= 0 ? file.slice(0, at).split('\n').length : 0 };
  });
}

const input = readStdin();
const path = input?.tool_input?.file_path || '';
if (!input || !/\.md$/i.test(path) || SKIP.some((s) => path.includes(s))) process.exit(0);

const findings = [];
for (const part of writtenParts(input)) {
  if (!/[぀-ヿ一-鿿]/.test(part.text)) continue;
  for (const f of lintText(part.text).findings) {
    const line = f.line && part.startLine ? part.startLine + f.line - 1 : 0;
    findings.push({ ...f, line });
  }
}
if (findings.length === 0) process.exit(0);

const lines = findings.slice(0, MAX_FINDINGS).map((f) => {
  const pos = f.line ? `${f.line}行目` : '書いた部分';
  return `- ${pos} [${f.rule}]${f.fixable ? '（--fix で直る）' : ''} ${f.message}: 「${f.context}」`;
});
if (findings.length > MAX_FINDINGS) lines.push(`- ほか ${findings.length - MAX_FINDINGS}件`);

const lintPath = new URL('../scripts/lint.mjs', import.meta.url).pathname;
const context = [
  `表記の点検（writing の lint.mjs）で、${path} の今回書いた部分に ${findings.length}件の指摘がある。`,
  ...lines,
  `「--fix で直る」ものは \`node ${lintPath} --fix ${path}\` で直せる。--fix はファイル全体を直すので、今回書いていない所も変わる。利用者の文書の校正なら --notation-only も付ける。`,
  'ほかの指摘は文脈を読んで直すかを決める。引用・固有名詞・例として挙げた語、お客様あての謝罪の「ございます」は直さない。',
].join('\n');

process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context },
}));
