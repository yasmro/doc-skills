#!/usr/bin/env node
// テーマの見本を作る（リポジトリの直下の npm run build から呼ばれる）
//   - template.html に、標準のテーマ（themes/dads.css）を入れる
//   - themes/ のテーマごとに、template.html にそのテーマを入れた examples/<テーマ>.html を作る
//   - 用意したカラーパレット（palette.mjs の PRESETS）ごとに、標準のテーマ（dads）にそのカラーパレットを入れた examples/colors-<カラーパレット>.html を作る。
//     blue は dads と同じ色なので作らない
//   - グレイングラデーション（grain.mjs）の見本を作る。標準のテーマに、キーカラーから作ったもの（key）を入れた examples/grain-key.html
//     （淡い背景）と examples/grain-key-dark.html（暗い背景）と、key と用意した 10 組の表紙を、淡い背景と暗い背景で 1 枚ずつ並べた一覧 examples/grain.html
//   - 追加機能（addons/<名前>/）ごとに、見本のスライド（example-slide.html）を差し込んだ examples/addon-<名前>.html を作る
//   - リキッドグラデーション（liquid.mjs）の見本を作る。標準のテーマに、キーカラーから作ったもの（key）を入れた examples/liquid-key.html と、
//     key の 2 つの形と用意した 14 組の表紙を 1 枚ずつ並べた一覧 examples/liquid.html
//   - 手本（exemplars/<名前>.html）ごとに、そのスライドを template.html で包んだ examples/exemplar-<名前>.html を作る
//   - 型の見本（types/<名前>.html）ごとに、同じように包んでテーマを入れ、アイコンを入れてグラフを描いた examples/types-<名前>.html を作る
//   - 使えるアイコンを並べた一覧のページ examples/icons.html を作る（icons.mjs --catalog）
// テーマを足したり直したりしたら、npm run build を実行し、examples/ の見本を check-slides.mjs で画像にして見る
import { execFileSync } from 'child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { PRESETS } from './palette.mjs';
import { PRESETS as GRAINS, fromKey, grainLayers, hueFamilies, keyColorOf } from './grain.mjs';
import { PRESETS as LIQUIDS, keySet, liquidLayers } from './liquid.mjs';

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

// カラーパレットの見本。標準のテーマのまま、キーカラーだけを替える
for (const colors of Object.keys(PRESETS).filter(x => x !== 'blue')) {
  const out = join(outDir, `colors-${colors}.html`);
  copyFileSync(join(root, 'template.html'), out);
  execFileSync(process.execPath, [join(root, 'scripts/apply-colors.mjs'), out, colors], { stdio: 'pipe' });
  console.log(`カラーパレットの見本: skills/slide-html/examples/colors-${colors}.html`);
}

// グレイングラデーションの見本。表紙と章の区切りの背景だけが替わる
for (const [file, flags] of [['grain-key.html', []], ['grain-key-dark.html', ['--dark']]]) {
  const out = join(outDir, file);
  copyFileSync(join(root, 'template.html'), out);
  execFileSync(process.execPath, [join(root, 'scripts/apply-grain.mjs'), out, 'key', ...flags], { stdio: 'pipe' });
  console.log(`グレイングラデーションの見本: skills/slide-html/examples/${file}`);
}

// リキッドグラデーションの見本。表紙と章の区切りの背景だけが替わる
{
  const out = join(outDir, 'liquid-key.html');
  copyFileSync(join(root, 'template.html'), out);
  execFileSync(process.execPath, [join(root, 'scripts/apply-liquid.mjs'), out, 'key'], { stdio: 'pipe' });
  console.log('リキッドグラデーションの見本: skills/slide-html/examples/liquid-key.html');
}

// 追加機能の見本。コードのスライド（10枚目）のあとに見本のスライドを差し込み、追加機能を組み立てる。
// addons/ の中の、example-slide.html のあるフォルダだけを追加機能とみなす（.DS_Store などは飛ばす）
const ANCHOR = '<!-- ============ 11. 画面を枠に入れる ============ -->';
const addons = readdirSync(join(root, 'addons'), { withFileTypes: true })
  .filter(d => d.isDirectory() && existsSync(join(root, 'addons', d.name, 'example-slide.html')))
  .map(d => d.name);
const template = readFileSync(join(root, 'template.html'), 'utf8');
if (addons.length && !template.includes(ANCHOR)) {
  console.error(`template.html に、追加機能の見本を差し込む目印がない: ${ANCHOR}`);
  console.error('スライドの番号や注釈を変えたなら、scripts/build-examples.mjs の ANCHOR も合わせること。');
  process.exit(1);
}
for (const name of addons) {
  const out = join(outDir, `addon-${name}.html`);
  try {
    const slide = readFileSync(join(root, 'addons', name, 'example-slide.html'), 'utf8');
    const at = template.indexOf(ANCHOR);
    writeFileSync(out, `${template.slice(0, at)}${slide}\n${template.slice(at)}`);
    const log = execFileSync(process.execPath, [join(root, 'addons', name, 'build.mjs'), out], { stdio: 'pipe' }).toString();
    console.log(`見本: skills/slide-html/examples/addon-${name}.html（${log.match(/ファイルの大きさ: (.*)/)?.[1] ?? ''}）`);
  } catch (e) {
    rmSync(out, { force: true });
    console.log(`見本を作れなかった: addon-${name}（${(e.stderr?.toString() || e.message).trim().split('\n')[0]}）`);
  }
}

// 手本。exemplars/<名前>.html にはスライドだけを書く（頭の注釈の 1 行目は「<!-- title: 題名 -->」）。
// template.html の見本のスライドを、手本のスライドに差し替える。見本の画面（スライド 11）だけで使う CSS とスクリプトは、あれば外す
const DECK_RE = /(<main class="deck"[^>]*>\r?\n)[\s\S]*?(<div class="deck-progress")/;
const DEMO_RE = /<!-- 見本の画面[\s\S]*?(?=<!-- =)/;
const exemplarDir = join(root, 'exemplars');
if (existsSync(exemplarDir)) {
  if (!DECK_RE.test(template)) {
    console.error('template.html に、手本を差し込む目印（<main class="deck"> と .deck-progress）がない。');
    console.error('template.html の形を変えたなら、scripts/build-examples.mjs の DECK_RE も合わせること。');
    process.exit(1);
  }
  for (const f of readdirSync(exemplarDir).filter(f => f.endsWith('.html'))) {
    const src = readFileSync(join(exemplarDir, f), 'utf8');
    const title = src.match(/<!--\s*title:\s*(.+?)\s*-->/)?.[1] ?? f;
    // 頭の注釈（題名と説明）だけを外す。スライドの区切りの注釈（<!-- ==== -->）は残す
    const slides = src.replace(/^\s*(?:<!--(?!\s*=)[\s\S]*?-->\s*)+/, '').trim();
    const html = template
      .replace(DECK_RE, (_, open, close) => `${open}${slides}\n\n${close}`)
      .replace(DEMO_RE, '')
      .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${title}</title>`);
    writeFileSync(join(outDir, `exemplar-${f}`), html);
    console.log(`手本: skills/slide-html/examples/exemplar-${f}`);
  }
}

// グレイングラデーションの一覧。key（標準のテーマのキーカラーから作ったもの）と用意した組の表紙を、淡い背景と暗い背景で 1 枚ずつ並べる。
// 表紙ごとに、style で --cover-bg・--cover-blend と文字の色を替える（ふつうの資料では、apply-grain.mjs で資料全体に 1 つだけ入れる）
{
  const key = keyColorOf(template);
  const options = [['key', { about: '標準。資料のキーカラーから作る', colors: fromKey(key) }], ...Object.entries(GRAINS)];
  const attr = v => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/\s*\n\s*/g, ' ');
  const covers = ['light', 'dark'].flatMap(tone => options.map(([name, p]) => ({ name, p, tone })));
  const slides = covers.map(({ name, p, tone }, i) => {
    const l = grainLayers(p.colors, 'slide', tone);
    const ink = tone === 'dark' ? '; --cover-ink: oklch(100% 0 0); --cover-kicker: oklch(100% 0 0)' : '';
    return `<!-- ============ ${i + 1}. ${name}（${tone}） ============ -->
<section class="slide slide-cover" style="--cover-bg: ${attr(l.bg)}; --cover-blend: ${l.blend}${ink}">
  <span class="kicker">グレイングラデーション ${i + 1} / ${covers.length}・${tone === 'light' ? '淡い背景' : '暗い背景'}</span>
  <h1>${name}</h1>
  <p class="cover-sub">${p.about}</p>
  <p class="cover-meta"><strong>apply-grain.mjs &lt;HTML&gt; ${name}${tone === 'dark' ? ' --dark' : ''}</strong>${hueFamilies(p.colors) ? `色相 ${hueFamilies(p.colors)} 系統` : '灰色だけ'}</p>
</section>`;
  }).join('\n\n');
  const out = join(outDir, 'grain.html');
  writeFileSync(out, template
    .replace(DECK_RE, (_, open, close) => `${open}${slides}\n\n${close}`)
    .replace(DEMO_RE, '')
    .replace(/<title>[\s\S]*?<\/title>/, () => '<title>グレイングラデーションの一覧</title>'));
  execFileSync(process.execPath, [join(root, 'scripts/apply-grain.mjs'), out, 'key'], { stdio: 'pipe' });
  console.log('グレイングラデーションの一覧: skills/slide-html/examples/grain.html');
}

// リキッドグラデーションの一覧。key（標準のテーマのキーカラーから作ったもの）の 2 つの形と、用意した組の表紙を 1 枚ずつ並べる。
// 表紙ごとに、style で --liquid-lit・--liquid-mask・--liquid-rest を替える（ふつうの資料では、apply-liquid.mjs で資料全体に 1 つだけ入れる）
{
  const key = keyColorOf(template);
  const options = [
    ['key', { ...keySet(key, 'rise'), about: '標準。資料のキーカラーから作る' }, 'key'],
    ['key', { ...keySet(key, 'fall'), about: '資料のキーカラーから作り、形を fall にする' }, 'key --fall'],
    ...Object.entries(LIQUIDS).map(([name, p]) => [name, p, name]),
  ];
  const attr = v => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/\s*\n\s*/g, ' ');
  const slides = options.map(([name, p, arg], i) => {
    const l = liquidLayers(p.colors, p.shape);
    return `<!-- ============ ${i + 1}. ${arg} ============ -->
<section class="slide slide-cover" style="--liquid-lit: ${attr(l.lit)}; --liquid-mask: ${attr(l.mask)}; --liquid-rest: ${attr(l.rest)}">
  <span class="kicker">リキッドグラデーション ${i + 1} / ${options.length}・${p.shape}</span>
  <h1>${name}</h1>
  <p class="cover-sub">${p.about}</p>
  <p class="cover-meta"><strong>apply-liquid.mjs &lt;HTML&gt; ${arg}</strong>${hueFamilies(p.colors) ? `色相 ${hueFamilies(p.colors)} 系統` : '灰色だけ'}</p>
</section>`;
  }).join('\n\n');
  const out = join(outDir, 'liquid.html');
  writeFileSync(out, template
    .replace(DECK_RE, (_, open, close) => `${open}${slides}\n\n${close}`)
    .replace(DEMO_RE, '')
    .replace(/<title>[\s\S]*?<\/title>/, () => '<title>リキッドグラデーションの一覧</title>'));
  execFileSync(process.execPath, [join(root, 'scripts/apply-liquid.mjs'), out, 'key'], { stdio: 'pipe' });
  console.log('リキッドグラデーションの一覧: skills/slide-html/examples/liquid.html');
}

// 型の見本。types/<名前>.html にはスライドだけを書く。頭の注釈に「<!-- title: 題名 -->」と「<!-- theme: テーマ -->」、
// 配る資料の大きさで見せるなら「<!-- handout -->」を書く（<main class="deck is-handout"> になる）。
// 手本と同じく template.html で包み、テーマを入れ、scripts/icons.mjs でアイコンを入れ、scripts/chart.mjs でグラフを描く
const typesDir = join(root, 'types');
if (existsSync(typesDir)) {
  for (const f of readdirSync(typesDir).filter(f => f.endsWith('.html'))) {
    const src = readFileSync(join(typesDir, f), 'utf8');
    const head = src.match(/^\s*(?:<!--(?!\s*=)[\s\S]*?-->\s*)+/)?.[0] ?? '';
    const title = head.match(/<!--\s*title:\s*(.+?)\s*-->/)?.[1] ?? f;
    const theme = head.match(/<!--\s*theme:\s*(\S+)\s*-->/)?.[1] ?? 'dads';
    const handout = /<!--\s*handout\s*-->/.test(head);
    const slides = src.slice(head.length).trim();
    const html = template
      .replace(DECK_RE, (_, open, close) => `${handout ? open.replace('class="deck"', 'class="deck is-handout"') : open}${slides}\n\n${close}`)
      .replace(DEMO_RE, '')
      .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${title}</title>`);
    const out = join(outDir, `types-${f}`);
    writeFileSync(out, html);
    if (theme !== 'dads') apply(out, theme);
    execFileSync(process.execPath, [join(root, 'scripts/icons.mjs'), out], { stdio: 'pipe' });
    execFileSync(process.execPath, [join(root, 'scripts/chart.mjs'), out], { stdio: 'pipe' });
    execFileSync(process.execPath, [join(root, 'scripts/math.mjs'), out], { stdio: 'pipe' }); // 数式があれば SVG にする（なければ何もしない）
    console.log(`型の見本: skills/slide-html/examples/types-${f}（テーマ ${theme}${handout ? '・配る資料の大きさ' : ''}）`);
  }
}

// 使えるアイコンの一覧のページ
execFileSync(process.execPath, [join(root, 'scripts/icons.mjs'), '--catalog', join(outDir, 'icons.html')], { stdio: 'pipe' });
console.log('アイコンの一覧: skills/slide-html/examples/icons.html');
