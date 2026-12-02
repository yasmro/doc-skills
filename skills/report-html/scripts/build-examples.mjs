#!/usr/bin/env node
// examples/ の見本ページを、いまの template.html の CSS とスクリプトで組み立て直す。
//
// 使い方: node scripts/build-examples.mjs
//   - examples/<名前>.body.html（本文だけ）を読み、template.html の <head> とページの最後のスクリプトで包んで
//     examples/<名前>.html を書き出す
//   - 書体（fonts/<書体>.css）ごとに、apply-fonts.mjs でその書体を入れた examples/<名前>-<書体>.html も書き出す
//   - 用意したカラーパレット（palette.mjs の PRESETS）ごとに、apply-colors.mjs でそのカラーパレットを入れた examples/<名前>-colors-<カラーパレット>.html も書き出す。
//     blue は標準と同じ色なので作らない
//   - template.html を直したら、これを実行して見本を作り直し、check.mjs で崩れていないかを確かめる
//   - 見本の Mermaid の図を描き直すときは、examples/<名前>.mmd を mermaid.mjs にかけ、本文の <div class="figure-scroll"> を差し替える
//   - 本文のアイコンの置き場所（<span class="icon" data-icon="…">）には、icons.mjs でアイコンを入れる（本文の .body.html は空のまま）
//   - 使えるアイコンを並べた一覧のページ examples/icons.html も作る（icons.mjs --catalog）
import { execFileSync } from 'child_process';
import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { PRESETS } from './palette.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const template = readFileSync(join(root, 'template.html'), 'utf8');

const start = template.indexOf('<div class="layout">');
const endMark = '</main>\n</div>';
const end = template.indexOf(endMark);
if (start < 0 || end < 0) {
  console.error('template.html の <div class="layout"> … </main></div> が見つからない（template.html の形が変わった可能性がある）');
  process.exit(1);
}
const head = template.slice(0, start);
const tail = template.slice(end + endMark.length);

const dir = join(root, 'examples');
for (const f of readdirSync(dir).filter(f => f.endsWith('.body.html'))) {
  const body = readFileSync(join(dir, f), 'utf8').replace(/^<!--.*?-->\n/s, '');
  const title = body.match(/<h1[^>]*>\s*([^<]+?)\s*</)?.[1] ?? '見本';
  const out = join(dir, f.replace(/\.body\.html$/, '.html'));
  writeFileSync(out, head.replace(/<title>.*?<\/title>/, `<title>${title}（見本）</title>`) + body.trim() + tail);
  execFileSync(process.execPath, [join(root, 'scripts/icons.mjs'), out], { stdio: 'pipe' });
  console.log(out);
  // 書体（fonts/<書体>.css）ごとに、その書体を入れた examples/<名前>-<書体>.html も作る
  for (const font of readdirSync(join(root, 'fonts')).filter(x => x.endsWith('.css')).map(x => x.replace(/\.css$/, ''))) {
    const fontOut = out.replace(/\.html$/, `-${font}.html`);
    writeFileSync(fontOut, readFileSync(out, 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts/apply-fonts.mjs'), fontOut, font], { stdio: 'pipe' });
    console.log(fontOut);
  }
  // カラーパレットごとに、そのカラーパレットを入れた examples/<名前>-colors-<カラーパレット>.html も作る
  for (const colors of Object.keys(PRESETS).filter(x => x !== 'blue')) {
    const colorsOut = out.replace(/\.html$/, `-colors-${colors}.html`);
    writeFileSync(colorsOut, readFileSync(out, 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts/apply-colors.mjs'), colorsOut, colors], { stdio: 'pipe' });
    console.log(colorsOut);
  }
}

// 使えるアイコンの一覧のページ
execFileSync(process.execPath, [join(root, 'scripts/icons.mjs'), '--catalog', join(dir, 'icons.html')], { stdio: 'pipe' });
console.log(join(dir, 'icons.html'));
