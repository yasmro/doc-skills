#!/usr/bin/env node
// レポートの HTML の見た目を、looks/<名前>.css に差し替える。<style id="look"> の中身だけを差し替える。
// 何も入れなければ（標準）、template.html の見た目（白に近いページに、線と見出しで区切る）で出る。
// 見た目は、キーカラー（<style id="colors">）・グレイングラデーション（<style id="grain">）・書体（<style id="fonts">）とは別に選べる。
//
// 使い方: node scripts/apply-look.mjs <レポートの HTML> <見た目の名前 か default>
//   例: node scripts/apply-look.mjs ~/work/review.html glass
//   見た目の一覧: node scripts/apply-look.mjs --list
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const looksDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'looks');
const [, , target, name] = process.argv;

if (target === '--list') {
  console.log(`${'default'.padEnd(10)} 標準。白に近いページに、灰色の線と見出しで区切る`);
  for (const f of readdirSync(looksDir).filter(f => f.endsWith('.css')).sort()) {
    const head = readFileSync(join(looksDir, f), 'utf8').match(/\/\* @look (\S+)\n\s*([^\n]*)/);
    console.log(`${f.replace(/\.css$/, '').padEnd(10)} ${head?.[2] ?? ''}`);
  }
  process.exit(0);
}
if (!target || !name) {
  console.error('使い方: node scripts/apply-look.mjs <レポートの HTML> <見た目の名前 か default>');
  console.error('見た目の一覧: node scripts/apply-look.mjs --list');
  process.exit(2);
}

const lookPath = join(looksDir, `${name}.css`);
if (name !== 'default' && !existsSync(lookPath)) {
  console.error(`見た目「${name}」がない。node scripts/apply-look.mjs --list で一覧を見る。`);
  process.exit(1);
}
// 見た目の頭のコメントに「@extends <見た目>」とあれば、その見た目を先に入れ、このファイルをあとに入れる（rim は glass の上に光る縁を重ねる）
const readLook = (n, seen = []) => {
  if (seen.includes(n)) throw new Error(`見た目の @extends が巡回している: ${[...seen, n].join(' → ')}`);
  const text = readFileSync(join(looksDir, `${n}.css`), 'utf8').trim();
  const base = text.match(/^\/\*[\s\S]*?\*\//)?.[0].match(/@extends (\S+)/)?.[1];
  return base ? `${readLook(base, [...seen, n])}\n\n${text}` : text;
};
const css = name === 'default' ? '' : `\n${readLook(name)}\n`;
const html = readFileSync(target, 'utf8');
const re = /(<style id="look">)[\s\S]*?(<\/style>)/;
// 見た目を差し替える場所のない古い HTML には、キーカラーの差し替えの前（なければ </head> の前）に足す。
// キーカラーとグレイングラデーションが、見た目の決まりのあとに効くようにするため
let next;
if (re.test(html)) next = html.replace(re, (_, a, b) => `${a}${css}${b}`);
else if (html.includes('<style id="colors">')) next = html.replace('<style id="colors">', () => `<style id="look">${css}</style>\n<style id="colors">`);
else next = html.replace(/<\/head>/i, () => `<style id="look">${css}</style>\n</head>`);
if (next === html && !re.test(html)) {
  console.error(`${target} に </head> がない。template.html から作った HTML か確かめること。`);
  process.exit(1);
}
if (next !== html) writeFileSync(target, next);
console.log(`見た目 ${name} を入れた: ${target}`);
