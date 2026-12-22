#!/usr/bin/env node
// writing の「7. 表記」のうち、機械で見つけられる決まりを調べる。
// review.md に決まりを全部書く代わりに、書いたあとにこのスクリプトで調べる（スキルを読み込む量を減らすため）。
//
// 使い方:
//   node scripts/lint.mjs <ファイル>...          指摘を出す。指摘があれば終了コード 1
//   node scripts/lint.mjs --fix <ファイル>...    直し方が一つに決まるものを直し、直した所と残りの指摘を出す
//   node scripts/lint.mjs --fix --notation-only <ファイル>...  校正のとき。表記と記号だけを直し、語の言い換え（文体の決まり）は直さない
//   node scripts/lint.mjs --json <ファイル>...   指摘を JSON で出す
//   cat draft.md | node scripts/lint.mjs -       標準入力を調べる（--fix は直した全文を標準出力に出す）
//
// 調べないもの: コードブロック・インラインコード・URL・リンク先・HTML のタグ・引用（> の行）。
// 引用は書き換えないため（「7. 表記」の「強調と引用」）。
// 指摘は目安で、すべてが誤りとは限らない。「fix」の付かない指摘は、文脈を読んで直すかを決める。

import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// ---- 決まり ----
// id: 指摘の名前 / section: review.md の「7. 表記」の節 / re: 見つける正規表現（g を付ける）
// fix: 直し方が一つに決まるときの置き換え（文字列か関数）。ないものは指摘だけ
// message: 指摘の文
const COUNTERS = '件|円|人|名|個|回|枚|社|本|点|行|文字|字|ファイル|レコード|ドル';
const RULES = [
  // 文字と記号
  {
    id: 'fullwidth-alnum', section: '文字と記号',
    re: /[０-９Ａ-Ｚａ-ｚ]+/g,
    fix: (m) => m.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)),
    message: '英数字は半角で書く',
  },
  {
    id: 'halfwidth-kana', section: '繰り返し符号と記号',
    re: /[｡-ﾟ]+/g,
    fix: (m) => m.normalize('NFKC'),
    message: '半角カナは使わない',
  },
  {
    id: 'circled-number', section: '繰り返し符号と記号',
    re: /[①-⑳㉑-㉟㊱-㊿❶-❿]/g,
    message: '丸囲み数字は使わない。箇条書きの番号か「(1)」にする',
  },
  {
    id: 'kanji-adverb', section: '文字と記号',
    re: /(?<![\p{sc=Han}をにで])(例えば|全て|既に|更に|又は|但し|尚、|殆ど|予め|色々|即ち|若しくは|或いは|然し)/gu,
    fix: (m) => ({ 例えば: 'たとえば', 全て: 'すべて', 既に: 'すでに', 更に: 'さらに', 又は: 'または', 但し: 'ただし', '尚、': 'なお、', 殆ど: 'ほとんど', 予め: 'あらかじめ', 色々: 'いろいろ', 即ち: 'すなわち', 若しくは: 'もしくは', 或いは: 'あるいは', 然し: 'しかし' })[m] ?? m,
    message: '接続詞・副詞は、ひらがなで書く',
  },
  {
    id: 'kanji-conjunction', section: '文字と記号',
    re: /(?:^|(?<=[。、\s]))(従って|因って|故に|此の|其の)/g,
    fix: (m) => ({ 従って: 'したがって', 因って: 'よって', 故に: 'ゆえに', 此の: 'この', 其の: 'その' })[m] ?? m,
    message: '接続詞・指示語は、ひらがなで書く',
  },
  {
    id: 'kanji-formal-noun', section: '文字と記号',
    re: /(?<=[るたいな])(時[、はにの]|事[がをはにもで]|物[がをはにもで])/g,
    message: '実際の時間や物を指さない「とき・こと・もの」は、ひらがなで書く',
  },
  {
    id: 'question-mark', section: '文字と記号',
    re: /か？[ \u3000]?/g,
    fix: 'か。',
    message: '「〜か」で終わる疑問文に「？」を付けない',
  },
  {
    id: 'url-period', section: '文字と記号',
    re: /(?<=https?:\/\/[^\s)）」。、]+)。$/g,
    raw: true,
    fix: '',
    message: 'URL で終わる行の末尾に、句点を付けない',
  },
  // 数の書き方
  {
    id: 'number-comma', section: '数の書き方',
    re: new RegExp(`(?<![\\d,.#/:\\-vVｖ])\\d{4,}(?=(?:${COUNTERS}))`, 'g'),
    fix: (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    message: '4桁以上の数量は、3桁ごとにコンマで区切る',
  },
  {
    id: 'number-kanji-unit', section: '数の書き方',
    re: /\d+[千百](?![万億兆])/g,
    message: '千・百は数字で書く（5千 → 5,000）',
  },
  {
    id: 'ka-counter', section: '数の書き方',
    re: /(?<=[\d０-９一二三四五六七八九十何数])[ヶケカヵ](?=[所月国条年])/g,
    fix: 'か',
    message: '「3か所」「7か月」と書く。「ヶ」「カ」は使わない',
  },
  {
    id: 'number-unit-space', section: '数の書き方',
    re: new RegExp(`(?<=\\d)[ \\u3000]+(?=(?:${COUNTERS}|つ|分|秒|時間|日|か月|MB|KB|GB|TB|px|ms|%))`, 'g'),
    fix: '',
    message: '数字と、すぐ後に続く助数詞や単位の間に、空白を入れない',
  },
  // 括弧と句点
  {
    id: 'period-in-paren', section: '括弧と句点',
    re: /。(?=）)/g,
    fix: '',
    message: '括弧の中には、句点を打たない',
  },
  // 文体
  {
    id: 'colloquial', section: '文体',
    re: /(?:^|(?<=[。]))(なので|だから|でも|けど)、?|(?<=[^\s])けど[、。]/g,
    message: '書き言葉で書く（「なので」は「そのため」、「けど」は「しかし」）',
  },
  {
    id: 'koto-ga-dekiru', section: '文体',
    re: /することができ/g,
    fix: 'でき',
    message: '「することができる」は「できる」にする',
  },
  {
    id: 'verbose-wo-okonau', section: '文体',
    re: /を(?:実施|行[うっいわえお])/g,
    message: '「〜を行う」「〜を実施した」は、動詞にする（「確認を行う」→「確認する」）',
  },
  {
    id: 'verbose-particle', section: '文体',
    re: /において|に関して|に際して|という形で|ということ/g,
    message: '回りくどい言い方を削る（「において」→「で」、「に関して」→「について」、「ということ」は消せないか）',
  },
  {
    id: 'bungo', section: '文体',
    re: /のごとく|しつつも|すべく|するべき/g,
    fix: (m) => ({ のごとく: 'のように', しつつも: 'しながらも', すべく: 'するために', するべき: 'すべき' })[m] ?? m,
    message: '文語の名残は、口語に直す',
  },
  {
    id: 'beki-end', section: '文体',
    re: /べき。/g,
    message: '「べき」で文を終えず、「〜すべきである」「〜すべきです」で終える',
  },
  {
    id: 'humble-keigo', section: '文体',
    re: /ございます|申します|参ります/g,
    message: '新しく書く文書では使わない（社外のお客様あての謝罪とお知らせ、利用者の文書の敬語は除く）',
  },
  // 列挙
  {
    id: 'list-starts-with-number', section: '列挙',
    re: /^(\s*\d+\.\s+)\d/g,
    message: '番号付きの箇条書きの項目を数字で書き始めない（「1. 3を入力する」→「1. キーボードで3を入力する」）',
  },
];

// ---- 調べない所を隠す ----
// 列の位置を保つため、隠す所は同じ長さの空白（全角は全角の空白）にする
const blank = (s) => s.replace(/[^\s]/g, (c) => (c.charCodeAt(0) > 0xff ? '　' : ' '));
const MASKS = [
  /`[^`]*`/g, // インラインコード
  /\]\([^)]*\)/g, // リンク先
  /<[^>\n]+>/g, // HTML のタグ
  /https?:\/\/[^\s)）」。、]+/g, // URL（後ろの句読点は含めない）
];
function maskLine(line) {
  let out = line;
  for (const re of MASKS) out = out.replace(re, (m) => blank(m));
  return out;
}

export function lintText(text, { fix = false, notationOnly = false } = {}) {
  const lines = text.split('\n');
  const findings = [];
  const fixed = [];
  let inFence = false;
  let polite = 0;
  let plain = 0;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence || /^\s*>/.test(line) || /^\s*\|?\s*:?-{3,}/.test(line)) continue;

    // 文末のそろい（です・ます と だ・である）を数える。箇条書き・表・見出しは数えない
    if (!/^\s*([-*+#|]|\d+\.)/.test(line)) {
      polite += (maskLine(line).match(/(?:です|ます|でした|ました|ません)。/g) || []).length;
      plain += (maskLine(line).match(/(?:である|だ|した|する|ない|った)。/g) || []).length;
    }

    for (const rule of RULES) {
      const masked = rule.raw ? line : maskLine(line);
      rule.re.lastIndex = 0;
      const hits = [...masked.matchAll(rule.re)];
      if (hits.length === 0) continue;
      const canFix = rule.fix !== undefined && !(notationOnly && rule.section === '文体');
      if (fix && canFix) {
        // 後ろから置き換えて、前の位置をずらさない
        for (const h of hits.reverse()) {
          const before = line.slice(h.index, h.index + h[0].length);
          const after = typeof rule.fix === 'function' ? rule.fix(before) : rule.fix;
          if (before === after) continue;
          line = line.slice(0, h.index) + after + line.slice(h.index + h[0].length);
          fixed.push({ line: i + 1, rule: rule.id, section: rule.section, before, after });
        }
        continue;
      }
      for (const h of hits) {
        findings.push({
          line: i + 1, col: h.index + 1, rule: rule.id, section: rule.section,
          text: line.slice(h.index, h.index + h[0].length).trim() || h[0],
          context: line.slice(Math.max(0, h.index - 12), h.index + h[0].length + 12).trim(),
          message: rule.message, fixable: canFix,
        });
      }
    }
    lines[i] = line;
  }
  if (polite > 0 && plain > 0) {
    const minor = Math.min(polite, plain);
    findings.push({
      line: 0, col: 0, rule: 'mixed-style', section: '文体', text: '', context: `です・ます ${polite}文 / だ・である ${plain}文`,
      message: `「だ・である」と「です・ます」を一つの文書の中でそろえる（少ないほうが ${minor}文）`, fixable: false,
    });
  }
  fixed.sort((a, b) => a.line - b.line);
  findings.sort((a, b) => a.line - b.line || a.col - b.col);
  return { text: lines.join('\n'), findings, fixed };
}

// ---- 実行 ----
// フック（hooks/lint-on-write.mjs）から import したときは、ここを動かさない
const isMain = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) main();

function main() {
  const args = process.argv.slice(2);
  const opts = { fix: args.includes('--fix'), json: args.includes('--json'), notationOnly: args.includes('--notation-only') };
  const files = args.filter((a) => !a.startsWith('--'));
  if (files.length === 0) {
    console.error('使い方: node scripts/lint.mjs [--fix [--notation-only]] [--json] <ファイル>...（- で標準入力）');
    process.exit(2);
  }

  let total = 0;
  const report = [];
  for (const file of files) {
    const src = readFileSync(file === '-' ? 0 : file, 'utf8');
    const r = lintText(src, opts);
    total += r.findings.length;
    if (opts.fix) {
      if (file === '-') process.stdout.write(r.text);
      else if (r.fixed.length) writeFileSync(file, r.text);
    }
    report.push({ file, ...r, text: undefined });
  }

  const out = opts.fix && files.includes('-') ? process.stderr : process.stdout;
  if (opts.json) {
    out.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    for (const r of report) {
      for (const f of r.fixed) out.write(`${r.file}:${f.line} 直した [${f.rule}]「${f.before}」→「${f.after}」（${f.section}）\n`);
      for (const f of r.findings) {
        const pos = f.line ? `${r.file}:${f.line}:${f.col}` : r.file;
        out.write(`${pos} [${f.rule}]${f.fixable ? '（--fix で直る）' : ''} ${f.message}: 「${f.context}」\n`);
      }
    }
    const fixedCount = report.reduce((n, r) => n + r.fixed.length, 0);
    out.write(`指摘 ${total}件${opts.fix ? `、直した所 ${fixedCount}件` : ''}\n`);
  }
  process.exit(total > 0 ? 1 : 0);
}
