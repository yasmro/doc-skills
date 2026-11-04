#!/usr/bin/env node
// テーマの見本を作る（リポジトリの直下の npm run build から呼ばれる）
//   - template.html に、標準のテーマ（themes/dads.css）を入れる
//   - themes/ のテーマごとに、template.html にそのテーマを入れた examples/<テーマ>.html を作る
//   - 追加機能（addons/<名前>/）ごとに、見本のスライド（example-slide.html）を差し込んだ examples/addon-<名前>.html を作る
// テーマを足したり直したりしたら、npm run build を実行し、examples/ の見本を check-slides.mjs で画像にして見る
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apply = (html, theme) => execFileSync(process.execPath, [join(root, 'scripts/apply-theme.mjs'), html, theme], { stdio: 'pipe' });

apply(join(root, 'template.html'), 'dads');
const outDir = join(root, 'examples');
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f.endsWith('.html')) rmSync(join(outDir, f));
for (const f of readdirSync(join(root, 'themes')).filter(f => f.endsWith('.css'))) {
  const name = f.replace(/\.css$/, '');
  const out = join(outDir, `${name}.html`);
  copyFileSync(join(root, 'template.html'), out);
  apply(out, name);
  console.log(`見本: skills/slide-html/examples/${name}.html`);
}

// 追加機能の見本。コードのスライド（10枚目）のあとに見本のスライドを差し込み、追加機能を組み立てる
for (const name of readdirSync(join(root, 'addons'))) {
  const out = join(outDir, `addon-${name}.html`);
  const html = readFileSync(join(root, 'template.html'), 'utf8');
  const anchor = '<!-- ============ 11. 画面を枠に入れる ============ -->';
  writeFileSync(out, html.replace(anchor, `${readFileSync(join(root, 'addons', name, 'example-slide.html'), 'utf8')}\n${anchor}`));
  try {
    const log = execFileSync(process.execPath, [join(root, 'addons', name, 'build.mjs'), out], { stdio: 'pipe' }).toString();
    console.log(`見本: skills/slide-html/examples/addon-${name}.html（${log.match(/ファイルの大きさ: (.*)/)?.[1] ?? ''}）`);
  } catch (e) {
    rmSync(out);
    console.log(`見本を作れなかった: addon-${name}（${e.stderr?.toString().trim().split('\n')[0]}）`);
  }
}
