#!/usr/bin/env node
// 追加機能 controls（操作パネル）を、スライドの HTML に入れる（入れ直す）・外す。
// 画面の下に、前へ・次へ・ページ番号・一覧・発表者の画面・印刷・全画面のボタンを並べたパネルを出す。
// キーを知らない人や、タブレット・スマートフォンで見る人が、スライドを送れるようにする。
//
// 使い方（スキルのフォルダで）:
//   node addons/controls/build.mjs <スライドの HTML>           … 入れる。もう一度実行すると、入れ直す
//   node addons/controls/build.mjs <スライドの HTML> --remove  … 外す
//
// スライドの中には何も書かない。style.css と runtime.js を、</body> の前にまとめて入れるだけなので、
// スライドを直しても入れ直さなくてよい。npm install も要らない
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const [, , target, flag] = process.argv;
if (!target) {
  console.error('使い方: node addons/controls/build.mjs <スライドの HTML> [--remove]');
  process.exit(2);
}

const BEGIN = '<!-- @addon controls begin -->';
const END = '<!-- @addon controls end -->';
let html = readFileSync(target, 'utf8');
const before = Buffer.byteLength(html);
const kb = n => `${(n / 1024).toFixed(1)}KB`;
const assetsRe = new RegExp(`\\n?${BEGIN}[\\s\\S]*?${END}\\n?`, 'g');
html = html.replace(assetsRe, '\n');

if (flag === '--remove') {
  writeFileSync(target, html);
  console.log(`操作パネルを外した: ${target}（${kb(before)} → ${kb(Buffer.byteLength(html))}）`);
  process.exit(0);
}

// パネルは、スライドを動かすスクリプトの入り口（window.slideDeck）を使う
const bodyEnd = html.lastIndexOf('</body>');
if (bodyEnd < 0 || !html.includes('window.slideDeck')) {
  console.error('スライドを動かすスクリプト（window.slideDeck）か </body> が見つからない。template.html から作ったスライドを渡すこと。');
  process.exit(1);
}

const assets = `${BEGIN}
<!-- 追加機能 controls（操作パネル）。addons/controls/build.mjs が入れたもの。手で書き換えない（外すときは build.mjs に --remove を付ける） -->
<style>
${readFileSync(join(here, 'style.css'), 'utf8')}</style>
<script>
${readFileSync(join(here, 'runtime.js'), 'utf8')}</script>
${END}`;
html = html.slice(0, bodyEnd) + `${assets}\n` + html.slice(bodyEnd);
writeFileSync(target, html);

console.log(`操作パネルを入れた: ${target}`);
console.log(`  増えた大きさ: ${kb(Buffer.byteLength(assets))}`);
console.log(`  ファイルの大きさ: ${kb(before)} → ${kb(Buffer.byteLength(html))}`);
