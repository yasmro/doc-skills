#!/usr/bin/env node
// examples/ の見本ページを、いまの template.html の CSS とスクリプトで組み立て直す。
//
// 使い方: node scripts/build-examples.mjs
//   - examples/<名前>.body.html（本文だけ）を読み、template.html の <head> とページの最後のスクリプトで包んで
//     examples/<名前>.html を書き出す
//   - 書体（fonts/<書体>.css）ごとに、apply-fonts.mjs でその書体を入れた examples/<名前>-<書体>.html も書き出す
//   - 見た目（looks/<見た目>.css）ごとに、apply-look.mjs でその見た目を入れた examples/<名前>-<見た目>.html も書き出す
//   - 用意したカラーパレット（palette.mjs の PRESETS）ごとに、apply-colors.mjs でそのカラーパレットを入れた examples/<名前>-colors-<カラーパレット>.html も書き出す。
//     blue は標準と同じ色なので作らない
//   - apply-grain.mjs で、キーカラーから作ったグレイングラデーション（key）を入れた examples/<名前>-grain-key.html も書き出す（題名の帯が塗られる）。
//     要素の見本だけは、暗い背景（--dark）の examples/elements-grain-key-dark.html も書き出す
//   - グレイングラデーションの一覧のページ examples/grain.html も作る（key と用意した 10 組の題名の帯を、淡い背景で並べる。暗い配色では暗い帯になる）
//   - template.html を直したら、これを実行して見本を作り直し、check.mjs で崩れていないかを確かめる
//   - 本文の中の「<!-- @figure <スクリプト> <入力.json> "<代替テキスト>" -->」は、そのスクリプトの出力（図）に差し替える（examples/business-sample.body.html の、業務の図 3 種）。
//     business-sample は、図の見本だけなので、書体・見た目・カラーパレットごとの組は作らない
//   - 見本の Mermaid の図を描き直すときは、examples/<名前>.mmd を mermaid.mjs にかけ、本文の <div class="figure-scroll"> を差し替える
//   - 本文のアイコンの置き場所（<span class="icon" data-icon="…">）には、icons.mjs でアイコンを入れる（本文の .body.html は空のまま）
//   - 本文の数式（class="math"）は、math.mjs で SVG にする（examples/math-sample.body.html。数式の見本だけなので、business-sample と同じく、ほかの組は作らない）
//   - カードの見本（examples/cards-sample.body.html）は、見た目を見比べるためのものなので、見た目ごとの組だけを作る（書体・カラーパレット・グレイングラデーションの組は作らない）
//   - 使えるアイコンを並べた一覧のページ examples/icons.html も作る（icons.mjs --catalog）
import { execFileSync, spawnSync } from 'child_process';
import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { PRESETS } from './palette.mjs';
import { PRESETS as GRAINS, fromKey, grainLayers, hueFamilies, keyColorOf } from './grain.mjs';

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
  const body = readFileSync(join(dir, f), 'utf8').replace(/^<!--.*?-->\n/s, '').replace(/<!-- @figure (\S+) (\S+) "([^"]*)" -->/g, (_, script, json, alt) => {
    const r = spawnSync(process.execPath, [join(root, 'scripts', script), join(dir, json), alt], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`${f}: ${script} ${json} が失敗した:\n${r.stderr}`);
      process.exit(1);
    }
    // 幅の知らせ（横に送って見る図）以外の知らせは、配置に無理があるということなので、止める
    const problems = r.stderr.split('\n').filter(l => l && !/^この図は幅|^figcaption に|^作業の名前を短く|^クラスの属性を減らす|^状態の行を減らす/.test(l));
    if (problems.length) {
      console.error(`${f}: ${script} ${json} の配置に無理がある:\n${problems.join('\n')}`);
      process.exit(1);
    }
    return r.stdout.trimEnd();
  });
  const title = body.match(/<h1[^>]*>\s*([^<]+?)\s*</)?.[1] ?? '見本';
  const out = join(dir, f.replace(/\.body\.html$/, '.html'));
  writeFileSync(out, head.replace(/<title>.*?<\/title>/, `<title>${title}（見本）</title>`) + body.trim() + tail);
  execFileSync(process.execPath, [join(root, 'scripts/icons.mjs'), out], { stdio: 'pipe' });
  execFileSync(process.execPath, [join(root, 'scripts/math.mjs'), out], { stdio: 'pipe' }); // 数式があれば SVG にする（なければ何もしない）
  console.log(out);
  if (f === 'business-sample.body.html' || f === 'math-sample.body.html') continue; // 図・数式の見本だけ。ほかの組は作らない
  const looksOnly = f === 'cards-sample.body.html'; // カードの見本は、見た目を見比べるためのもの。見た目ごとの組だけを作る
  // 書体（fonts/<書体>.css）ごとに、その書体を入れた examples/<名前>-<書体>.html も作る
  for (const font of looksOnly ? [] : readdirSync(join(root, 'fonts')).filter(x => x.endsWith('.css')).map(x => x.replace(/\.css$/, ''))) {
    const fontOut = out.replace(/\.html$/, `-${font}.html`);
    writeFileSync(fontOut, readFileSync(out, 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts/apply-fonts.mjs'), fontOut, font], { stdio: 'pipe' });
    console.log(fontOut);
  }
  // 見た目（looks/<見た目>.css）ごとに、その見た目を入れた examples/<名前>-<見た目>.html も作る
  for (const look of readdirSync(join(root, 'looks')).filter(x => x.endsWith('.css')).map(x => x.replace(/\.css$/, ''))) {
    const lookOut = out.replace(/\.html$/, `-${look}.html`);
    writeFileSync(lookOut, readFileSync(out, 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts/apply-look.mjs'), lookOut, look], { stdio: 'pipe' });
    console.log(lookOut);
  }
  if (looksOnly) continue;
  // カラーパレットごとに、そのカラーパレットを入れた examples/<名前>-colors-<カラーパレット>.html も作る
  for (const colors of Object.keys(PRESETS).filter(x => x !== 'blue')) {
    const colorsOut = out.replace(/\.html$/, `-colors-${colors}.html`);
    writeFileSync(colorsOut, readFileSync(out, 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts/apply-colors.mjs'), colorsOut, colors], { stdio: 'pipe' });
    console.log(colorsOut);
  }
  // キーカラーから作ったグレイングラデーションを入れた examples/<名前>-grain-key.html
  for (const flags of f.startsWith('elements.') ? [[], ['--dark']] : [[]]) {
    const grainOut = out.replace(/\.html$/, `-grain-key${flags.length ? '-dark' : ''}.html`);
    writeFileSync(grainOut, readFileSync(out, 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts/apply-grain.mjs'), grainOut, 'key', ...flags], { stdio: 'pipe' });
    console.log(grainOut);
  }
}

// グレイングラデーションの一覧のページ。節ごとに、<style id="grain-catalog"> で --title-band-* を替える。暗い配色の値も、節ごとに替える
// （ふつうの資料では、apply-grain.mjs で資料全体に 1 つだけ入れる）
{
  const options = [['key', { about: '標準。資料のキーカラーから作る', colors: fromKey(keyColorOf(template)) }], ...Object.entries(GRAINS)];
  const families = p => (hueFamilies(p.colors) ? `色相 ${hueFamilies(p.colors)} 系統` : '灰色だけ');
  const nav = options.map(([name, p]) => `        <li><a href="#grain-${name}"><span class="nav-name">${name}</span><span class="nav-status">${families(p)}</span></a></li>`).join('\n');
  const decls = (p, tone) => {
    const b = grainLayers(p.colors, 'band', tone), n = grainLayers(p.colors, 'narrow', tone);
    return `--title-band-bg: ${b.bg}; --title-band-blend: ${b.blend}; --title-band-bg-narrow: ${n.bg}; --title-band-blend-narrow: ${n.blend};`;
  };
  const catalogCss = options.map(([name, p]) => [
    `#grain-${name} { ${decls(p, 'light')} }`,
    `@media screen and (prefers-color-scheme: dark) { :root:not([data-theme="light"]) #grain-${name} { ${decls(p, 'dark')} } }`,
    `@media screen { :root[data-theme="dark"] #grain-${name} { ${decls(p, 'dark')} } }`,
  ].join('\n')).join('\n').replace(/\s*\n\s*(?=[^#@])/g, ' ');
  const sections = options.map(([name, p]) => {
    return `    <section class="section" id="grain-${name}" aria-labelledby="grain-${name}-title">
      <header class="title-band">
        <h1 class="page-title" id="grain-${name}-title">${name}</h1>
        <ul class="meta">
          <li><span class="meta-label">中身:</span> ${p.about}</li>
          <li><span class="meta-label">色相:</span> ${families(p)}</li>
        </ul>
      </header>
      <p>入れ方: <code>node scripts/apply-grain.mjs &lt;資料の HTML&gt; ${name}</code>（どちらの配色でも暗い帯にするときは <code>--dark</code> を付ける）</p>
      <p>色（ハイライト・明るい色・中間の色・暗い色・背景の色）: ${p.colors.map(c => `<code>${c}</code>`).join('・')}</p>
    </section>`;
  }).join('\n\n');
  const body = `<div class="layout">

  <nav class="sidebar" aria-label="目次">
    <p class="sidebar-title">グレイングラデーションの一覧</p>
    <button type="button" class="width-toggle" aria-pressed="false" hidden>本文を画面の幅に広げる</button>
    <div class="nav-group">
      <ul class="nav-list">
${nav}
      </ul>
    </div>
  </nav>

  <main class="main">

${sections}

  </main>
</div>`;
  const out = join(dir, 'grain.html');
  writeFileSync(out, head.replace(/<title>.*?<\/title>/, '<title>グレイングラデーションの一覧（見本）</title>') + body + tail);
  execFileSync(process.execPath, [join(root, 'scripts/apply-grain.mjs'), out, 'key'], { stdio: 'pipe' });
  writeFileSync(out, readFileSync(out, 'utf8').replace(/^(<style id="grain">[\s\S]*?<\/style>)/m, m => `${m}\n<style id="grain-catalog">\n${catalogCss}\n</style>`));
  console.log(out);
}

// 使えるアイコンの一覧のページ
execFileSync(process.execPath, [join(root, 'scripts/icons.mjs'), '--catalog', join(dir, 'icons.html')], { stdio: 'pipe' });
console.log(join(dir, 'icons.html'));
