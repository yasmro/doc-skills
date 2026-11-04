#!/usr/bin/env node
// このファイルは shared/scripts/check.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 作った HTML を手元の Chrome で開き、見た目を画像にして、はみ出しなどを機械的に調べる。
//
// 使い方: node scripts/check.mjs <file.html> [出力先フォルダ] [幅]
//   - ページ全体を 1000px ずつ写し、shot-01.png, shot-02.png ... を作る（Read で開いて目で確かめる）
//   - 次のものを見つけたら一覧にして出す（見つかったら終了コード 1）
//       * 横にはみ出している要素
//       * 読み込めなかった画像
//       * SVG の描画範囲（viewBox）からはみ出した文字
//       * SVG の箱（rect）からはみ出した文字
//       * 外部へ通信する読み込み（http:// や https:// の src・href・@import）。
//         ただし書体の配信元（FONT_HOSTS）は通す
//   - 本文・見出し・表・図の文字が、実際にどの書体で表示されたかを出す
//   - 横に送って見る Mermaid の図（.figure-scroll）は、全体を1枚に写した wide-<id>.png も作る
//   - 図ごとに「拡大して見る」を押し、拡大の枠が開いて図が入るか・閉じられるかを試す
//   - Orca のチャットのように別の画面に埋め込んだとき（rsms.me は止める）に、高さが 860px に収まるか・
//     スクロールしても目次が上に留まるか・Inter を jsDelivr から読めるかを試し、embedded-01.png / embedded-02.png を作る
//   - 出力先フォルダの既定は /tmp/report-html-shots/<HTML の名前>/
//
// 動かすには、このスキルのフォルダで `npm install`（playwright-core が入る）と、Chrome か Edge が要る（README.md の「セットアップ」）。
// どちらかが足りないときは、何をすればよいかを出して終了コード 3 で終わる（画像での確認はできていない）
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { dirname as dirnameOf } from 'path';
import { fileURLToPath as toPath } from 'url';

const skillRoot = join(dirnameOf(toPath(import.meta.url)), '..');
let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error(`ブラウザを動かす部品（playwright-core）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
  console.error('入れられないときは、この確認は飛ばし、出力した HTML を自分のブラウザで開いて目で確かめるよう利用者に頼むこと。');
  process.exit(3);
}
import { basename, resolve, join } from 'path';
import { pathToFileURL } from 'url';

const [, , input, outArg, widthArg] = process.argv;
if (!input) {
  console.error('使い方: node scripts/check.mjs <file.html> [出力先フォルダ] [幅]');
  process.exit(2);
}

const htmlPath = resolve(input);
const outDir = outArg ? resolve(outArg) : join('/tmp/report-html-shots', basename(htmlPath, '.html'));
const width = Number(widthArg ?? 1280);
const chunk = 1000;

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (/^(shot-\d+|wide-.+|embedded-\d+)\.png$/.test(f)) rmSync(join(outDir, f));

// 手元の Chrome → Edge → Playwright が入れた Chromium の順に試す
let browser;
for (const opts of [{ channel: 'chrome' }, { channel: 'msedge' }, {}]) {
  try {
    browser = await chromium.launch({ ...opts, headless: true });
    break;
  } catch {}
}
if (!browser) {
  console.error('Chrome・Edge・Playwright の Chromium のどれも見つからない。次のどれかをしてから、もう一度実行すること:');
  console.error('  - Google Chrome を入れる');
  console.error(`  - cd "${skillRoot}" && npx playwright-core install chromium （Chromium を入れる。約 150MB）`);
  console.error('どれもできないときは、この確認は飛ばし、出力した HTML を自分のブラウザで開いて目で確かめるよう利用者に頼むこと。');
  process.exit(3);
}
const page = await browser.newPage({ viewport: { width, height: chunk } });

// 書体の配信元。これ以外への通信は止め、記録だけする
const FONT_HOSTS = ['rsms.me', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const isFontHost = url => FONT_HOSTS.includes(new URL(url).hostname);
const external = [];
await page.route(/^https?:\/\//, route => {
  const url = route.request().url();
  if (isFontHost(url)) return route.continue();
  external.push(url);
  return route.abort();
});

await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);

// 実際に使われた書体を調べる（Chrome の開発者向けの機能で、文字ごとの書体を取る）
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOM.enable');
await cdp.send('CSS.enable');
const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
const fontsUsed = {};
for (const [name, selector] of [
  ['本文', '.summary p'],
  ['見出し', 'h2'],
  ['表', 'table.data td'],
  ['手描きの図', '.figure svg text'],
  ['コード', 'code'],
]) {
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) continue;
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  fontsUsed[name] = fonts.map(f => `${f.familyName}${f.isCustomFont ? '（Web）' : '（手元）'}`).join('、');
}

const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));

const problems = await page.evaluate(fontHosts => {
  const out = [];
  const label = el => {
    const id = el.id ? `#${el.id}` : '';
    const cls = el.classList?.length ? `.${[...el.classList].join('.')}` : '';
    const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    return `<${el.tagName.toLowerCase()}${id}${cls}> 「${text}」`;
  };

  // 横のはみ出し（表の .table-wrap・Mermaid の .figure-scroll・pre は中で横に送れるので除く）
  const docWidth = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.table-wrap, .figure-scroll, pre, svg')) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > docWidth + 1) out.push(`横にはみ出している: ${label(el)}`);
  }

  // 読み込めなかった画像
  for (const img of document.images) {
    if (!img.complete || img.naturalWidth === 0) out.push(`画像を読み込めない: ${label(img)}`);
  }

  // SVG の文字
  for (const svg of document.querySelectorAll('svg')) {
    const vb = svg.viewBox.baseVal;
    const rects = [...svg.querySelectorAll('rect')].map(r => r.getBBox());
    for (const t of svg.querySelectorAll('text')) {
      const b = t.getBBox();
      if (vb && vb.width && (b.x < vb.x || b.y < vb.y || b.x + b.width > vb.x + vb.width || b.y + b.height > vb.y + vb.height)) {
        out.push(`SVG の描画範囲から文字がはみ出している: 「${t.textContent}」`);
      }
      // 文字の中心を含む箱のうち、いちばん小さいものを、その文字の箱とみなす
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const owner = rects
        .filter(r => cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height)
        .sort((a, c) => a.width * a.height - c.width * c.height)[0];
      if (owner && (b.x < owner.x + 4 || b.x + b.width > owner.x + owner.width - 4)) {
        out.push(`SVG の箱から文字がはみ出している（左右の余白 4px 未満）: 「${t.textContent}」`);
      }
    }
  }

  // ファイルの中に書かれた外部への読み込み
  for (const el of document.querySelectorAll('[src], [href]')) {
    const v = el.getAttribute('src') || el.getAttribute('href');
    if (/^https?:\/\//.test(v) && el.tagName !== 'A' && !fontHosts.includes(new URL(v).hostname)) {
      out.push(`外部を読み込んでいる: ${v}`);
    }
  }
  for (const s of document.querySelectorAll('style')) {
    if (/@import\s+url\(\s*['"]?https?:/.test(s.textContent)) out.push('外部を読み込んでいる: <style> の @import');
  }
  return out;
}, FONT_HOSTS);

for (const url of external) problems.push(`外部へ通信しようとした（止めた）: ${url}`);

// 拡大表示を試す
const figureCount = await page.locator('.figure').count();
const zoomButtons = page.locator('.zoom-open');
const zoomCount = await zoomButtons.count();
if (zoomCount < figureCount) problems.push(`「拡大して見る」が付いていない図がある（図 ${figureCount} 個、ボタン ${zoomCount} 個）`);
for (let i = 0; i < zoomCount; i++) {
  await zoomButtons.nth(i).click();
  const ok = await page.evaluate(() => {
    const d = document.querySelector('dialog.zoom');
    const el = d?.querySelector('.zoom-stage > svg, .zoom-stage > img');
    return Boolean(d?.open && el && el.getBoundingClientRect().width > 0);
  });
  const caption = await page.evaluate(() => document.querySelector('.zoom-title')?.textContent);
  if (!ok) problems.push(`拡大表示が開かない: ${i + 1} 個目の図（${caption}）`);
  await page.keyboard.press('Escape');
  if (await page.evaluate(() => document.querySelector('dialog.zoom')?.open)) {
    problems.push(`拡大表示が閉じない: ${i + 1} 個目の図`);
    await page.evaluate(() => document.querySelector('dialog.zoom').close());
  }
}
for (const e of pageErrors) problems.push(`スクリプトのエラー: ${e}`);

// 拡大表示を試したときにページが送られ、ボタンも選ばれたままなので、選択を外して先頭に戻してから写す
// ページは scroll-behavior: smooth なので、instant を指定しないと戻る途中で写してしまう
await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); });
const height = await page.evaluate(() => document.documentElement.scrollHeight);
const shots = [];
for (let y = 0, i = 1; y < height; y += chunk, i++) {
  const file = join(outDir, `shot-${String(i).padStart(2, '0')}.png`);
  await page.screenshot({ path: file, fullPage: true, clip: { x: 0, y, width, height: Math.min(chunk, height - y) } });
  shots.push(file);
}

// 横に送って見る図は、送らないと見えない部分があるので、全体を別に写す
const wideIds = await page.evaluate(() => [...document.querySelectorAll('.figure-scroll')]
  .filter(d => d.scrollWidth > d.clientWidth + 1)
  .map(d => d.querySelector('svg')?.id)
  .filter(Boolean));
const wideShots = [];
for (const id of wideIds) {
  const svgWidth = await page.evaluate(i => document.getElementById(i).getBoundingClientRect().width, id);
  await page.setViewportSize({ width: Math.ceil(svgWidth) + 80, height: chunk });
  await page.evaluate(i => { document.getElementById(i).parentElement.style.overflow = 'visible'; }, id);
  const file = join(outDir, `wide-${id}.png`);
  await page.locator(`#${id}`).screenshot({ path: file });
  wideShots.push(file);
}

// 別の画面に埋め込んだとき（Orca のチャットなど）を試す
const embedShots = [];
{
  const ep = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // Orca は rsms.me を読み込ませないので、同じように止める
  await ep.route(/^https?:\/\//, route => {
    const host = new URL(route.request().url()).hostname;
    return ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'].includes(host) ? route.continue() : route.abort();
  });
  const wrapper = join(outDir, 'embedded.html');
  writeFileSync(wrapper, `<!doctype html><body style="margin:0"><iframe src="${pathToFileURL(htmlPath).href}" style="border:0;width:1280px;height:860px"></iframe></body>`);
  await ep.goto(pathToFileURL(wrapper).href, { waitUntil: 'networkidle' });
  const frame = ep.frames().find(f => f !== ep.mainFrame());
  await frame.evaluate(() => document.fonts.ready);
  const r = await frame.evaluate(async () => {
    const out = { embedded: document.documentElement.classList.contains('is-embedded'), height: document.documentElement.scrollHeight };
    const faces = await document.fonts.load("16px 'Report Inter'");
    out.inter = faces.length > 0 && faces.every(f => f.status === 'loaded');
    const layout = document.querySelector('.layout');
    const sidebar = document.querySelector('.sidebar');
    out.scrollable = layout ? layout.scrollHeight > layout.clientHeight : false;
    if (layout && sidebar) {
      layout.scrollTop = Math.min(1500, layout.scrollHeight - layout.clientHeight);
      await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
      out.sidebarTop = Math.round(sidebar.getBoundingClientRect().top);
    }
    return out;
  });
  if (!r.embedded) problems.push('埋め込んだとき: 埋め込みの判定（.is-embedded）が付かない');
  if (r.height > 861) problems.push(`埋め込んだとき: ページの高さが 860px を超えている（${r.height}px）`);
  if (r.scrollable && r.sidebarTop !== undefined && r.sidebarTop !== 0) problems.push(`埋め込んだとき: スクロールすると目次が動く（上端 ${r.sidebarTop}px）`);
  if (!r.inter) problems.push('埋め込んだとき: rsms.me を止めると Inter を読み込めない（jsDelivr からも読めていない）');
  for (const [i, top] of [[1, 0], [2, 1500]]) {
    await frame.evaluate(y => { const l = document.querySelector('.layout'); if (l) l.scrollTop = y; }, top);
    const file = join(outDir, `embedded-0${i}.png`);
    await ep.screenshot({ path: file, clip: { x: 0, y: 0, width: 1280, height: 860 } });
    embedShots.push(file);
  }
  rmSync(wrapper);
}

await browser.close();

console.log('使われた書体:');
for (const [name, fonts] of Object.entries(fontsUsed)) console.log(`  ${name}: ${fonts}`);
console.log(`\n画像（${shots.length} 枚）:`);
for (const s of shots) console.log(`  ${s}`);
console.log(`\n埋め込んだとき（Orca など）の画像（${embedShots.length} 枚。2 枚目はスクロールしたあと）:`);
for (const s of embedShots) console.log(`  ${s}`);
if (wideShots.length) {
  console.log(`\n横に送って見る図の全体（${wideShots.length} 枚）:`);
  for (const s of wideShots) console.log(`  ${s}`);
}
if (problems.length) {
  console.log(`\n見つかった問題（${problems.length} 件）:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log('\n機械的に見つかった問題はなし。画像を開いて目でも確かめること。');
