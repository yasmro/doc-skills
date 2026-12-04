#!/usr/bin/env node
// レポートの HTML の書体を、fonts/<名前>.css に差し替える。<style id="fonts"> の中身だけを差し替える。
// 何も入れなければ（標準）、template.html の書体（日本語は LINE Seed JP、英数字は Zoho Puvi / Graphik / Inter）で出る。
//
// 使い方: node scripts/apply-fonts.mjs <レポートの HTML> <書体の名前 か default>
//   例: node scripts/apply-fonts.mjs ~/work/review.html gen
//   書体の一覧: node scripts/apply-fonts.mjs --list
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const fontsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
const [, , target, name] = process.argv;

if (target === '--list') {
  console.log(`${'default'.padEnd(10)} 標準。日本語は LINE Seed JP、英数字は Zoho Puvi（なければ Graphik、それもなければ Inter）`);
  for (const f of readdirSync(fontsDir).filter(f => f.endsWith('.css')).sort()) {
    const head = readFileSync(join(fontsDir, f), 'utf8').match(/\/\* @fonts (\S+)\n\s*([^\n]*)/);
    console.log(`${f.replace(/\.css$/, '').padEnd(10)} ${head?.[2] ?? ''}`);
  }
  process.exit(0);
}
if (!target || !name) {
  console.error('使い方: node scripts/apply-fonts.mjs <レポートの HTML> <書体の名前 か default>');
  console.error('書体の一覧: node scripts/apply-fonts.mjs --list');
  process.exit(2);
}

const fontsPath = join(fontsDir, `${name}.css`);
if (name !== 'default' && !existsSync(fontsPath)) {
  console.error(`書体「${name}」がない。node scripts/apply-fonts.mjs --list で一覧を見る。`);
  process.exit(1);
}
const css = name === 'default' ? '' : `\n${readFileSync(fontsPath, 'utf8').trim()}\n`;
const html = readFileSync(target, 'utf8');
const re = /(<style id="fonts">)[\s\S]*?(<\/style>)/;
// 書体を差し替える場所のない古い HTML には、</head> の前に足す（template.html の CSS より後に置き、上書きできるように）
const next = re.test(html)
  ? html.replace(re, (_, a, b) => `${a}${css}${b}`)
  : html.replace(/<\/head>/i, () => `<style id="fonts">${css}</style>\n</head>`);
if (next === html && !re.test(html)) {
  console.error(`${target} に </head> がない。template.html から作った HTML か確かめること。`);
  process.exit(1);
}
if (next !== html) writeFileSync(target, next);
console.log(`書体 ${name} を入れた: ${target}`);
