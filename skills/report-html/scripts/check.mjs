#!/usr/bin/env node
// このファイルは shared/scripts/check.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 作った HTML を手元の Chrome で開き、見た目を画像にして、はみ出しなどを機械的に調べる。
//
// 使い方: node scripts/check.mjs <file.html> [出力先フォルダ] [幅] [--max-chars <字数>]
//   - ページ全体を 1000px ずつ写し、shot-01.png, shot-02.png ... を作る（Read で開いて目で確かめる）
//   - 次のものを見つけたら一覧にして出す（見つかったら終了コード 1）
//       * 横にはみ出している要素
//       * 読み込めなかった画像
//       * SVG の描画範囲（viewBox）からはみ出した文字
//       * SVG の箱（rect）からはみ出した文字
//       * SVG の中で重なっている文字どうし（ER 図の属性の行では、型と名前のすき間が字の半分より狭いものも）
//       * 外部へ通信する読み込み（http:// や https:// の src・href・@import）。
//         ただし書体の配信元（browser.mjs の isFontRequest）は通す
//       * 「#」のリンクが付いていない見出し・id がなく番号で補った見出し・同じ id の重なり
//       * 比べる相手（.kpi-compare）のない数字（.kpi）。上限・目標の印（.meter-target）か、値・範囲（--value・--max）のないメーター（.meters）
//       * カード（.card）の中の、比べる相手のない数字（.kpi-value）。意味（aria-label）のない丸（table.dots の td）。値（--value）か名前・値の文字のない内訳の区分（ul.breakdown の li）
//       * 未決論点（.decisions）の書き忘れ: 問い（legend）のない枠・name のない欄・2 つの問いにまたがるラジオボタンの name
//       * 目次の見出しの一覧（.nav-sub）で、読んでいる見出しが強調されない（見出しへ移って試す）
//       * 目次の決まり（components.md）に合わないもの: 目次にない節・本文と違う目次の並び・優先度でない印・リンクにしたまとまりの名前
//       * グレイングラデーション（apply-grain.mjs）の題名の帯で、文字の後ろの背景とのコントラスト比が 4.5:1 に届かない文字（画像の明るさで測る）
//       * 決まった値（#e8f1fe・oklch(95.52% 0.02 257.47) など）で色を書いた図。ダークモードで色が変わらない（svg-guidelines.md のトークンで書く）。
//         AWS の構成図（aws.mjs）の中の、AWS 公式のアイコンは除く（AWS の決まりで色を変えない）
//       * 文字と背景のコントラスト比が 4.5:1（大きい文字は 3:1）に届かない所。明るい配色とダークモードの両方で調べる
//       * 言語を書いたのに、色を付けていないコード。言語やコードを直したあと、色を付け直していないコード（scripts/code-colors.mjs）
//       * 右上にコピーのボタンが付いていないコード
//       * アイコン（scripts/icons.mjs）: 入れ忘れ・一覧にない名前・名前を直したあとの入れ直し忘れ・ライセンスの全文の入れ忘れ・
//         文字と組になっていないアイコン・見出しの中のアイコン
//   - 要点・補足・注意などのラベル（.summary-label・.note-label）の外にあるアイコンは、問題にはせず「注意」として出す（終了コードは変えない）
//   - 本文・見出し・表・図の文字が、実際にどの書体で表示されたかを出す
//   - 横に送って見る図（Mermaid の図と、aws.mjs・flow.mjs・timeline.mjs・classes.mjs・swimlane.mjs・states.mjs・likec4.mjs の図の .figure-scroll）は、全体を1枚に写した wide-<id>.png も作る
//   - 図ごとに「拡大して見る」を押し、拡大の枠が開いて図が入るか・閉じられるかを試す
//   - Orca のチャットのように別の画面に埋め込んだとき（rsms.me は止める）に、高さが 860px に収まるか・
//     スクロールしても目次が上に留まるか・Inter を jsDelivr から読めるかを試し、embedded-01.png / embedded-02.png を作る
//   - ページに分けた資料（<main class="main" data-pages>）では:
//       * 上の調べものは、全ページを出してから資料全体に行う
//       * # なしで開くと最初のページが出るか・# を変えると切り替わるか・「戻る」で戻るか・見出しの # でそのページの見出しへ移るか・
//         印刷で全ページが出るかを試す。ページの中のリンク先（# の後ろの id）がすべてあるかも調べる
//       * shot-01.png … の代わりに、ページごとに開いて page-<順>-<節の id>-01.png … を作る
//   - ダークモード（読み手の画面が暗い配色のとき）でも開き直し、色が切り替わるかを調べ、dark-01.png …（ページに分けた資料では
//     dark-page-01-<節の id>-01.png …）を作る
//   - 日英を切り替える資料（data-i18n のある資料）では:
//       * 日本語と英語の数が合わない所・日英の両方で出る所（data-i18n の外）の日本語・英語の所に残った日本語を、問題として出す
//       * 上の調べものは html の lang の言語で行い、もう一方の言語でも開き直して、はみ出し・文字の重なり・コントラスト・拡大表示・やり取りの図を調べ、
//         en-shot-01.png …（ページに分けた資料では en-page-01-<節の id>-01.png …。言語は ja か en）を作る
//   - 本文の字数を数え、目安（既定は 2,500字。日本語を 1分に 500字として 5分で読める量）を超えたら問題として出す。
//     数えないもの: 開閉（<details>）の中（<summary> は数える）・付録（見出しが「付録」か「A.1」のような番号で始まる節）・
//     コード（<pre>）・図（<figure>・SVG）・目次・ボタン・もう一方の言語（日英の資料）。
//     ページに分けた資料では、ページごとに数える。日本語でない資料は数えない。
//     --max-chars <字数> で目安を変える（利用者が長さを決めたとき）。--max-chars 0 で数えない（使い方を調べるための資料）
//   - 出力先フォルダの既定は /tmp/report-html-shots/<HTML の名前>/
//
// 動かすには、このスキルのフォルダで `npm install`（playwright-core が入る）と、Chrome か Edge が要る（README.md の「セットアップ」）。
// どちらかが足りないときは、何をすればよいかを出して終了コード 3 で終わる（画像での確認はできていない）
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { isFontRequest, launchBrowser, platformFonts } from './browser.mjs';
import { colorProblem, langOf } from './code-colors.mjs';
import { findIconPlacement, iconProblems } from './icons.mjs';
import { mathProblems } from './math.mjs';
import { contrastOverImage } from './bg-contrast.mjs';
import { rgbToHex, toOklch } from './theme-lib.mjs';

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

// 本文の字数の目安。--max-chars <字数> で変え、0 なら数えない
const args = process.argv.slice(2);
let maxChars = 2500;
const maxCharsAt = args.indexOf('--max-chars');
if (maxCharsAt !== -1) {
  maxChars = Number(args[maxCharsAt + 1]);
  args.splice(maxCharsAt, 2);
}
const [input, outArg, widthArg] = args;
if (!input || !Number.isInteger(maxChars) || maxChars < 0) {
  console.error('使い方: node scripts/check.mjs <file.html> [出力先フォルダ] [幅] [--max-chars <字数>]');
  process.exit(2);
}

const htmlPath = resolve(input);
const outDir = outArg ? resolve(outArg) : join('/tmp/report-html-shots', basename(htmlPath, '.html'));
const width = Number(widthArg ?? 1280);
const chunk = 1000;

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (/^(shot-\d+|page-\d+-.+|dark-.+|(?:ja|en)-.+|wide-.+|seq-.+|embedded-\d+)\.png$/.test(f)) rmSync(join(outDir, f));

// 文字と背景のコントラスト比が足りない所を探す（ページの中で動かす）。
// 文字を直に持つ要素ごとに、文字の色と、後ろに重なる背景の色（透けている背景は重ねて計算する）を比べる。
// 図（SVG）の中、透明度を下げた所（まだの手順・マウスを乗せると出る「#」など）、背景が画像やグラデーションの所は調べない
function findLowContrast() {
  // 色を { r, g, b, a } にする。rgb() 以外の書き方（oklch() など。getComputedStyle はトークンの書き方のまま返す）は、
  // 透明度を外して 1px のキャンバスに塗り、読み戻す
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const parse = c => {
    const m = /^rgba?\(([^)]+)\)$/.exec(c);
    if (m) {
      const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r, g, b, a };
    }
    if (!c || c === 'transparent' || c === 'none') return null;
    const am = /\/\s*([\d.]+)(%?)\s*\)$/.exec(c);
    const a = am ? (am[2] ? am[1] / 100 : Number(am[1])) : 1;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000000';
    ctx.fillStyle = c.replace(/\s*\/\s*[\d.]+%?\s*\)$/, ')');
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f = v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const over = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1,
  });
  const rgb = ({ r, g, b }) => [r, g, b].map(Math.round);
  const found = new Map();
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg, script, style, template')) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!el.getClientRects().length) continue;
    let fg = parse(getComputedStyle(el).color);
    if (!fg) continue;
    const layers = [];
    let skip = false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (Number(cs.opacity) < 1 || cs.visibility === 'hidden' || cs.backgroundImage !== 'none') { skip = true; break; }
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) {
        layers.push(c);
        if (c.a >= 1) break;
      }
    }
    if (skip || !layers.length) continue;
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (const l of layers.reverse()) bg = over(l, bg);
    if (fg.a < 1) fg = over(fg, bg);
    const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    if (ratio >= (large ? 3 : 4.5)) continue;
    const key = `${rgb(fg)} / ${rgb(bg)}`;
    if (!found.has(key)) found.set(key, { fg: rgb(fg), bg: rgb(bg), ratio: ratio.toFixed(1), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 20) });
  }
  return [...found.values()];
}
// 色は、トークンと同じ OKLCH の書き方で知らせる
const lowContrast = async () => (await page.evaluate(findLowContrast)).map(v => `文字と背景 ${toOklch(v.fg)} / ${toOklch(v.bg)} が ${v.ratio}:1（「${v.text}」）`);
// グレイングラデーション（<style id="grain">）の題名の帯。背景が画像なので findLowContrast では調べない。
// 文字を消して写した画像で、文字の後ろで最も見分けにくい所とのコントラスト比を測る（bg-contrast.mjs）
async function grainBandContrast() {
  const n = await page.evaluate(() => (/@grain /.test(document.getElementById('grain')?.textContent ?? '')
    ? [...document.querySelectorAll('.title-band')].map((b, i) => { b.dataset.bgContrast = i; return i; }).length : 0));
  const out = [];
  for (let i = 0; i < n; i++) {
    for (const m of await contrastOverImage(page, `.title-band[data-bg-contrast="${i}"]`)) {
      if (m.ratio < 4.5) out.push(`題名の帯の文字のコントラスト比が ${m.ratio.toFixed(2)}:1（${toOklch(m.fg)} / 文字の後ろで最も見分けにくい所 ${toOklch(m.bg)}）。文字を短くして、帯の左の 6 割に収める:「${m.text}」`);
    }
  }
  await page.evaluate(() => document.querySelectorAll('[data-bg-contrast]').forEach(b => b.removeAttribute('data-bg-contrast')));
  return out;
}

// 本文の字数を数える（ページの中で動かす）。空白は数えない。
// 開閉の中（<summary> は数える）・付録・コード・図・目次・ボタン・もう一方の言語の所は数えない。
// 付録は、見出し（h1・h2）が「付録」か「A.1」のような番号で始まる所から、次の同じ階層の見出しまで。
// ページに分けた資料（<main class="main" data-pages>）は、ページ（main の直下の節）ごとに数える。日本語の資料でなければ null
function countBodyChars() {
  const lang = document.documentElement.dataset.lang || document.documentElement.lang || 'ja';
  if (!lang.startsWith('ja')) return null;
  const main = document.querySelector('main.main') || document.body;
  const paged = main.hasAttribute('data-pages');
  const isAppendix = h => /^\s*(付録|[A-Z]\.\d)/.test(h.textContent);
  const skip = 'pre, figure, svg, nav, button, script, style, .sidebar, .backlink, [aria-hidden="true"]';
  const counts = new Map();
  let inAppendix1 = false, inAppendix2 = false;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.ELEMENT_NODE) {
      if (n.tagName === 'H1') { inAppendix1 = isAppendix(n); inAppendix2 = false; }
      else if (n.tagName === 'H2') inAppendix2 = isAppendix(n);
      continue;
    }
    if (inAppendix1 || inAppendix2) continue;
    const el = n.parentElement;
    if (!el || el.closest(skip)) continue;
    if (el.closest('details') && !el.closest('summary')) continue;
    const other = el.closest('[data-i18n][lang]');
    if (other && !other.lang.startsWith(lang.slice(0, 2))) continue;
    const len = n.textContent.replace(/\s/g, '').length;
    if (!len) continue;
    const key = paged ? (el.closest('.main > .section')?.id ?? '') : '';
    counts.set(key, (counts.get(key) ?? 0) + len);
  }
  return [...counts].map(([id, chars]) => ({ id, chars }));
}

// SVG の中で、文字どうしが重なっている所を探す（ページの中で動かす）。同じ図の中の文字を 2 つずつ比べ、
// 縦に小さい方の高さの半分以上重なる（同じ行にある）のに、横にも重なっている組を出す。縦に少しだけ重なる組（上下に並べた行・
// グラフの目盛りと区分の名前の角）は、文字の箱の上下の余白が触れているだけなので数えない。
// ER 図の属性の行（.mono の型と名前）は、くっつくと 1 語に読めるので、すき間が字の大きさの半分より狭ければ出す。
// 隠れた文字・変形（transform）のある文字・図の中に入れ子にした SVG（AWS のアイコン）の中の文字は比べない
function findTextOverlaps() {
  const shown = el => {
    for (let e = el; e instanceof Element; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || (e !== el && e.hasAttribute('transform'))) return false;
    }
    return !el.hasAttribute('transform');
  };
  const out = [];
  for (const svg of document.querySelectorAll('svg')) {
    if (svg.ownerSVGElement || !svg.getClientRects().length) continue;
    const items = [...svg.querySelectorAll('text')].filter(t => t.ownerSVGElement === svg && t.textContent.trim() && shown(t))
      .map(t => ({ t, b: t.getBBox(), er: t.matches('g.entity .mono'), size: parseFloat(getComputedStyle(t).fontSize) }));
    for (const [i, p] of items.entries()) {
      for (const q of items.slice(i + 1)) {
        const oy = Math.min(p.b.y + p.b.height, q.b.y + q.b.height) - Math.max(p.b.y, q.b.y);
        if (oy < Math.min(p.b.height, q.b.height) / 2) continue;
        const gap = Math.max(p.b.x, q.b.x) - Math.min(p.b.x + p.b.width, q.b.x + q.b.width);
        const er = p.er && q.er;
        if (gap >= (er ? Math.min(p.size, q.size) / 2 : 0)) continue;
        if (p.t.textContent === q.t.textContent && Math.abs(p.b.x - q.b.x) < 1 && Math.abs(p.b.y - q.b.y) < 1) continue;
        out.push(er
          ? `ER 図の属性の型と名前がくっついている（すき間 ${gap.toFixed(1)}px。名前を短くする）: 「${p.t.textContent.trim()}」と「${q.t.textContent.trim()}」`
          : `SVG の文字どうしが重なっている: 「${p.t.textContent.trim().slice(0, 30)}」と「${q.t.textContent.trim().slice(0, 30)}」`);
      }
    }
  }
  return out;
}

// 決まった値（#e8f1fe・oklch(…) など）で色を書いた図の色を集める（ページの中で動かす）。やり取りの図（.seq）は CSS で色を付けるので除く。
// AWS の構成図（aws.mjs）に埋め込んだ AWS 公式のアイコン（.aws-icon）も、AWS の決まりで色を変えないので除く
function findFixedFigureColors() {
  const COLOR = /^(#[0-9a-f]{3,8}|(?:rgba?|oklch|oklab)\(.*\))$/i;
  const IN_STYLE = /(?:^|;)\s*(?:fill|stroke|stop-color|color|--bg|--fg|--line|--accent|--muted|--surface|--border)\s*:\s*(#[0-9a-f]{3,8}|(?:rgba?|oklch|oklab)\([^)]*\))/gi;
  const out = new Set();
  for (const el of document.querySelectorAll('.figure svg, .figure svg *')) {
    if (el.closest('.seq-svg, .aws-icon')) continue;
    for (const name of ['fill', 'stroke', 'stop-color', 'color']) {
      const v = el.getAttribute(name)?.trim();
      if (v && COLOR.test(v)) out.add(v.toLowerCase());
    }
    for (const m of (el.getAttribute('style') ?? '').matchAll(IN_STYLE)) out.add(m[1].toLowerCase());
  }
  return [...out];
}

// 日英を切り替える資料の書き方を調べる（ページの中で動かす）。日英の資料でなければ null
// - 同じ親の中で、日本語と英語の data-i18n の数が合うか（片方の言語だけの段落・表などを見つける）
// - 日英の両方で出る所（data-i18n の外）に、日本語の文字がないか（英語に切り替えても日本語のまま出る）
// - 英語の所（data-i18n lang="en"）に、日本語の文字が残っていないか
// コード・キー・図（SVG）の中と、lang="ja" を付けた要素の中は調べない（日本語を残すと決めた所）
function findI18nProblems() {
  const norm = l => (String(l).toLowerCase().startsWith('en') ? 'en' : 'ja');
  const items = [...document.querySelectorAll('[data-i18n]')];
  if (new Set(items.map(el => norm(el.lang))).size < 2) return null;
  const JA = /[\u3040-\u30ff\u3400-\u9fff]/;
  const short = t => t.trim().replace(/\s+/g, ' ').slice(0, 24);
  const out = [];
  const groups = new Map();
  for (const el of items) {
    const g = groups.get(el.parentElement) ?? { ja: 0, en: 0, sample: el };
    g[norm(el.lang)]++;
    groups.set(el.parentElement, g);
  }
  for (const g of groups.values()) {
    if (g.ja !== g.en) out.push(`日本語と英語の数が合わない（日本語 ${g.ja}・英語 ${g.en}）: 「${short(g.sample.textContent)}」`);
  }
  const IGNORE = 'script, style, template, code, pre, kbd, samp, svg, dialog';
  const shared = new Set();
  const leftover = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!JA.test(n.textContent) || !el || el.closest(IGNORE)) continue;
    const block = el.closest('[data-i18n]');
    const keptJa = el.closest('[lang]:not(html)');
    if (!block && !(keptJa && norm(keptJa.lang) === 'ja')) shared.add(short(n.textContent));
    if (block && norm(block.lang) === 'en' && !(keptJa && keptJa !== block && norm(keptJa.lang) === 'ja')) leftover.add(short(n.textContent));
  }
  for (const t of shared) out.push(`日英の両方で出る所（data-i18n の外）に日本語がある（英語でも日本語のまま出る）: 「${t}」`);
  for (const t of leftover) out.push(`英語の所に日本語がある（訳し忘れ。残すなら lang="ja" の要素で包む）: 「${t}」`);
  return out;
}

// 手元の Chrome → Edge → Playwright が入れた Chromium の順に試す
const browser = await launchBrowser(skillRoot);
const page = await browser.newPage({ viewport: { width, height: chunk } });

// 書体の配信元（browser.mjs の isFontRequest）。これ以外への通信は止め、記録だけする
const external = [];
await page.route(/^https?:\/\//, route => {
  const url = route.request().url();
  if (isFontRequest(url)) return route.continue();
  external.push(url);
  return route.abort();
});

// スクリプトのエラーは、読み込みの途中で起きたものも拾うよう、開く前から受け取る
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));

await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);

// ページに分けた資料なら、全ページを出してから資料全体を調べる。ページごとの見た目は、最後にページごとに開いて写す
const pageIds = await page.evaluate(() => [...document.querySelectorAll('.main.is-paged > .section[id]')].map(s => s.id));
if (pageIds.length) await page.evaluate(() => document.querySelectorAll('.main.is-paged > .section[hidden]').forEach(s => s.removeAttribute('hidden')));

// 実際に使われた書体を調べる（Chrome の開発者向けの機能で、文字ごとの書体を取る）
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOM.enable');
await cdp.send('CSS.enable');
const fontsUsed = {};
for (const [name, selector] of [
  ['本文', '.summary li'],
  ['見出し', 'h2'],
  ['表', 'table.data td'],
  ['手描きの図', '.figure svg text'],
  ['コード', 'code'],
]) {
  const fonts = await platformFonts(cdp, selector);
  if (fonts !== null) fontsUsed[name] = fonts;
}

const { problems, urls } = await page.evaluate(() => {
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

  // SVG の文字（いま出していない言語の図のように、隠れている図は除く）。
  // 図の中に入れ子にした SVG（AWS の構成図のアイコン）は座標の基準が違うので、その中の箱と文字は数えない
  for (const svg of document.querySelectorAll('svg')) {
    if (svg.ownerSVGElement || !svg.getClientRects().length) continue;
    const vb = svg.viewBox.baseVal;
    const own = sel => [...svg.querySelectorAll(sel)].filter(el => el.ownerSVGElement === svg);
    const rects = own('rect').map(r => r.getBBox());
    for (const t of own('text')) {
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

  // ファイルの中に書かれた外部への読み込み（書体の配信元かどうかは、ページの外で isFontRequest が決める）
  const urls = [];
  for (const el of document.querySelectorAll('[src], [href]')) {
    const v = el.getAttribute('src') || el.getAttribute('href');
    if (/^https?:\/\//.test(v) && el.tagName !== 'A') urls.push(v);
  }
  // <style> の @import も同じように扱う（書体を差し替えた <style id="fonts"> は、書体の CSS を @import で読む）
  for (const s of document.querySelectorAll('style')) {
    for (const m of s.textContent.matchAll(/@import\s+(?:url\(\s*)?['"]?(https?:[^'")\s;]+)/g)) urls.push(m[1]);
  }
  return { problems: out, urls };
});
for (const v of urls) if (!isFontRequest(v)) problems.push(`外部を読み込んでいる: ${v}`);
problems.push(...await page.evaluate(findTextOverlaps));

for (const url of external) problems.push(`外部へ通信しようとした（止めた）: ${url}`);
// 直さなくても終わるが、見直してほしいもの（終了コードは変えない）
const notices = [];

// コードの色（scripts/code-colors.mjs）。付け忘れと、言語やコードを直したあとの付け直し忘れ
const codes = await page.evaluate(() => [...document.querySelectorAll('pre > code[class*="language-"]')]
  .map(c => ({ cls: c.className, colored: c.getAttribute('data-colored'), text: c.textContent })));
for (const c of codes) {
  const lang = langOf(c.cls);
  const p = lang && colorProblem({ lang, colored: c.colored, text: c.text });
  if (p) problems.push(`${p}（node scripts/code-colors.mjs <HTML> を実行する）: 「${c.text.trim().replace(/\s+/g, ' ').slice(0, 30)}」`);
}

// 数式（scripts/math.mjs）。SVG にし忘れた数式
for (const p of mathProblems(readFileSync(htmlPath, 'utf8'))) problems.push(p);

// コードのコピー。コピーのボタンが付いていないコード（ページの最後のスクリプトを消したときなど）
// 選ぶコードは、template.html のコードのコピーのスクリプトと同じ（変えるときは両方を直す）
const copyButtons = await page.evaluate(() => ({
  codes: [...document.querySelectorAll('.main pre')].filter(pre => !pre.closest('figure, dialog, .seq')).length,
  buttons: document.querySelectorAll('.code-block > .code-copy').length,
}));
if (copyButtons.buttons < copyButtons.codes) {
  problems.push(`コピーのボタンが付いていないコードがある（コード ${copyButtons.codes} 個、ボタン ${copyButtons.buttons} 個。ページの最後のスクリプトを消していないかを見る）`);
}

// アイコン（scripts/icons.mjs）。入れ忘れなどは HTML の文字で、置き場所はページで調べる。置いてよいのは、要点・補足・注意などのラベルの頭だけ
for (const p of iconProblems(readFileSync(htmlPath, 'utf8'))) problems.push(`アイコン: ${p}（node scripts/icons.mjs <HTML> を実行する）`);
const iconPlaces = await page.evaluate(findIconPlacement, ['.summary-label > .icon', '.note-label > .icon']);
for (const t of iconPlaces.unpaired) problems.push(`アイコン: 文字と組になっていない（アイコンだけで意味を伝えない）: ${t}`);
for (const t of iconPlaces.inHeading) problems.push(`アイコン: 見出しの中にある（見出しの飾りにしない）: ${t}`);
for (const t of iconPlaces.outside) notices.push(`アイコン: 要点・補足・注意などのラベル（.summary-label・.note-label）の外にある。要る場面かを見直す: ${t}`);

// 見出しのリンク（「#」）。拡大表示は図を id ごと複製するので、それを試す前に調べる
// 選ぶ見出しは、template.html の見出しのリンクのスクリプトと同じ（変えるときは両方を直す）
const anchors = await page.evaluate(() => {
  const headings = [...document.querySelectorAll('.main :is(h1, h2, h3)')].filter(h => !h.closest('figure, dialog, .seq'));
  // 図（SVG）の中の id は、矢印の印など図の中だけで使う。同じ図を 2 回貼ると重なるが、リンクの移り先には関わらないので数えない
  const count = new Map();
  for (const el of document.querySelectorAll('[id]')) {
    if (!el.closest('svg')) count.set(el.id, (count.get(el.id) ?? 0) + 1);
  }
  return {
    noLink: headings.filter(h => !h.nextElementSibling?.classList.contains('heading-anchor')).length,
    autoId: headings.filter(h => h.hasAttribute('data-auto-id')).map(h => h.textContent.trim().replace(/\s+/g, ' ')),
    duplicated: [...count].filter(([, n]) => n > 1).map(([id]) => id),
  };
});
if (anchors.noLink) problems.push(`「#」のリンクが付いていない見出しがある（${anchors.noLink} 個。ページの最後のスクリプトが無いか、止まっている）`);
for (const t of anchors.autoId) problems.push(`見出しに id がない（URL が番号になる。英語の短い id を付ける）: 「${t}」`);
for (const id of anchors.duplicated) problems.push(`同じ id が 2 つ以上ある（リンクの移り先がずれる）: ${id}`);
// 数字（.kpi）とメーター（.meters の行）は、比べる相手と並べる（components.md の「コンポーネントの使い分け」）
const compares = await page.evaluate(() => {
  const label = el => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return {
    kpi: [...document.querySelectorAll('.kpi')].filter(k => !k.querySelector('.kpi-compare')?.textContent.trim()).map(label),
    meter: [...document.querySelectorAll('.meters > li')].filter(m => !m.querySelector('.meter-target')?.textContent.trim()).map(label),
    range: [...document.querySelectorAll('.meters > li')].filter(m => !getComputedStyle(m).getPropertyValue('--value').trim() || !getComputedStyle(m).getPropertyValue('--max').trim()).map(label),
    card: [...document.querySelectorAll('.card')].filter(c => c.querySelector('.kpi-value') && !c.querySelector('.kpi-compare')?.textContent.trim()).map(label),
    dots: [...document.querySelectorAll('table.dots')].filter(t => [...t.querySelectorAll('tbody td')].some(td => !td.getAttribute('aria-label')?.trim() && !td.textContent.trim())).map(label),
    breakdown: [...document.querySelectorAll('ul.breakdown > li')].filter(li => !getComputedStyle(li).getPropertyValue('--value').trim() || !li.querySelector('.breakdown-name')?.textContent.trim() || !li.querySelector('.breakdown-value')?.textContent.trim()).map(label),
  };
});
for (const t of compares.kpi) problems.push(`数字に比べる相手がない（.kpi-compare に前の値・目標などを書く）: 「${t}」`);
for (const t of compares.meter) problems.push(`メーターに比べる相手がない（.meter-target の中に上限・目標の名前と値を書き、--target に位置を書く）: 「${t}」`);
for (const t of compares.range) problems.push(`メーターの値か範囲がない（.meters の --max と、各行の --value を書く）: 「${t}」`);
for (const t of compares.card) problems.push(`カードの数字に比べる相手がない（.kpi-value の下の .kpi-compare に前の値・目標などを書く）: 「${t}」`);
for (const t of compares.dots) problems.push(`丸の行列に、意味を書いていない丸がある（td の aria-label に「済」「未」などを書く）: 「${t}」`);
for (const t of compares.breakdown) problems.push(`内訳の区分に、値か名前がない（li の --value と、.breakdown-name・.breakdown-value を書く）: 「${t}」`);
// 未決論点（.decisions）。答えを覚える・コピーするのに、問い（legend）と欄の name が要る（components.md の「未決論点」）
const decisions = await page.evaluate(() => {
  const label = el => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  const qs = [...document.querySelectorAll('.decisions fieldset.decision')];
  const owner = {};
  const shared = new Set();
  for (const q of qs) for (const r of q.querySelectorAll('input[type="radio"][name]')) {
    if (owner[r.name] && owner[r.name] !== q) shared.add(r.name);
    owner[r.name] = q;
  }
  return {
    noLegend: qs.filter(q => !q.querySelector(':scope > legend')?.textContent.trim()).map(label),
    noName: [...document.querySelectorAll('.decisions :is(input, textarea)')].filter(el => !el.name).map(el => label(el.closest('label') ?? el.closest('fieldset') ?? el)),
    shared: [...shared],
  };
});
for (const t of decisions.noLegend) problems.push(`未決論点の問いがない（fieldset.decision の最初に <legend> で問いを書く）: 「${t}」`);
for (const t of decisions.noName) problems.push(`未決論点の欄に name がない（答えを覚えられない。欄ごとに name を付ける）: 「${t}」`);
for (const n of decisions.shared) problems.push(`未決論点の 2 つ以上の問いで、ラジオボタンの name が同じ（1 つしか選べなくなる。問いごとに name を変える）: ${n}`);

// 目次の決まり（components.md の「目次の決まり」）。目次があるときだけ調べる
const toc = await page.evaluate(() => {
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar) return null;
  const sections = [...document.querySelectorAll('.main > .section[id]')];
  const idOf = h => { try { return decodeURIComponent(h.slice(1)); } catch (e) { return h.slice(1); } };
  // 項目が指す節の、本文の中での順番（見出しを指すリンクは除く）
  const order = [...sidebar.querySelectorAll('.nav-list a[href^="#"]')]
    .map(a => sections.findIndex(s => s.id === idOf(a.getAttribute('href'))))
    .filter(i => i >= 0);
  return {
    missing: sections.filter((s, i) => !order.includes(i)).map(s => s.id),
    outOfOrder: order.some((v, i) => i > 0 && v < order[i - 1]),
    badBadges: [...sidebar.querySelectorAll('.nav-list .badge')].map(b => b.textContent.trim()).filter(t => !/^P[0-9]$/.test(t)),
    labelLinks: [...sidebar.querySelectorAll('.nav-group-label a')].map(a => a.textContent.trim()),
  };
});
if (toc) {
  for (const id of toc.missing) problems.push(`目次にない節がある（本文の節は、目次にすべて並べる）: #${id}`);
  if (toc.outOfOrder) problems.push('目次の並びが、本文の節の並びと違う');
  for (const t of toc.badBadges) problems.push(`目次の印に、優先度（P0・P1・P2）でないものがある: 「${t}」`);
  for (const t of toc.labelLinks) problems.push(`目次のまとまりの名前がリンクになっている（節は項目にする）: 「${t}」`);
}

// 日英を切り替える資料の書き方
const i18nProblems = await page.evaluate(findI18nProblems);
const langs = i18nProblems ? ['ja', 'en'] : [];
const primaryLang = await page.evaluate(() => document.documentElement.dataset.lang || 'ja');
if (i18nProblems) problems.push(...i18nProblems);

// 本文の字数（目安は 5分で読める量。--max-chars で変える）
const bodyChars = maxChars ? await page.evaluate(countBodyChars) : null;
if (bodyChars) {
  for (const { id, chars } of bodyChars) {
    if (chars <= maxChars) continue;
    const where = id ? `ページ #${id} の` : '';
    problems.push(`${where}本文が ${chars.toLocaleString()}字あり、目安の ${maxChars.toLocaleString()}字を超える（約 ${Math.ceil(chars / 500)}分かかる）。` +
      '書かないものを消すか、詳細を開閉（<details>）か付録に移す。利用者が長さを決めたなら --max-chars で渡す');
  }
}

// 図の色と、文字と背景のコントラスト（明るい配色）
const fixedColors = await page.evaluate(findFixedFigureColors);
if (fixedColors.length) {
  problems.push(`決まった値で色を書いた図がある（ダークモードで色が変わらない。svg-guidelines.md の表のトークン var(--…) で書く。Mermaid の図は mermaid.mjs で描き直す）: ${fixedColors.slice(0, 8).join('・')}`);
}
for (const c of await lowContrast()) problems.push(`コントラストが足りない: ${c}`);
for (const c of await grainBandContrast()) problems.push(c);

// ページに分けた資料では、リンク先の id がないと、押してもページが切り替わらない
if (pageIds.length) {
  const broken = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')))]
    .filter(h => {
      if (h.length < 2) return false;
      try { return !document.getElementById(decodeURIComponent(h.slice(1))); } catch (e) { return true; }
    }));
  for (const h of broken) problems.push(`リンク先が見つからない（押してもページが切り替わらない）: ${h}`);
}

// 拡大表示を試す。見えている図だけ（日英の資料では、もう一方の言語でも開き直して試す）。tag は問題の頭に付ける言語の名前
async function testZoom(tag = '') {
  const figureCount = await page.locator('.figure:visible').count();
  const zoomButtons = page.locator('.zoom-open:visible');
  const zoomCount = await zoomButtons.count();
  if (zoomCount < figureCount) problems.push(`${tag}「拡大して見る」が付いていない図がある（図 ${figureCount} 個、ボタン ${zoomCount} 個）`);
  for (let i = 0; i < zoomCount; i++) {
    await zoomButtons.nth(i).click();
    const ok = await page.evaluate(() => {
      const d = document.querySelector('dialog.zoom');
      const el = d?.querySelector('.zoom-layer > svg:not(.is-hidden), .zoom-layer > img');
      return Boolean(d?.open && el && el.getBoundingClientRect().width > 0);
    });
    const caption = await page.evaluate(() => document.querySelector('.zoom-title')?.textContent);
    if (!ok) problems.push(`${tag}拡大表示が開かない: ${i + 1} 個目の図（${caption}）`);
    await page.keyboard.press('Escape');
    if (await page.evaluate(() => document.querySelector('dialog.zoom')?.open)) {
      problems.push(`${tag}拡大表示が閉じない: ${i + 1} 個目の図`);
      await page.evaluate(() => document.querySelector('dialog.zoom').close());
    }
  }
}
await testZoom();
for (const e of pageErrors) problems.push(`スクリプトのエラー: ${e}`);

// ページを先頭から 1000px ずつ写す。拡大表示を試したときにページが送られ、ボタンも選ばれたままなので、選択を外して先頭に戻してから写す
// ページは scroll-behavior: smooth なので、instant を指定しないと戻る途中で写してしまう
const shots = [];
async function shoot(name) {
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0, i = 1; y < height; y += chunk, i++) {
    const file = join(outDir, `${name}${String(i).padStart(2, '0')}.png`);
    await page.screenshot({ path: file, fullPage: true, clip: { x: 0, y, width, height: Math.min(chunk, height - y) } });
    shots.push(file);
  }
}
// ページに分けた資料は、下の「ページに分けた資料を試す」でページごとに写す
if (!pageIds.length) await shoot('shot-');

// 横に送って見る図は、送らないと見えない部分があるので、全体を別に写す（見えている図だけ）。写したあとは幅を戻す
const wideShots = [];
async function shootWide(prefix = '') {
  const wideIds = await page.evaluate(() => [...document.querySelectorAll('.figure-scroll')]
    .filter(d => d.scrollWidth > d.clientWidth + 1)
    .map(d => d.querySelector('svg')?.id)
    .filter(Boolean));
  // 拡大表示を試したあと、拡大の枠に同じ id の図の写しが残っていることがあるので、本文の中の図（.figure-scroll の中）だけを指す
  const inBody = i => `.figure-scroll > svg[id="${i}"]`;
  for (const id of wideIds) {
    const svgWidth = await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().width, inBody(id));
    await page.setViewportSize({ width: Math.ceil(svgWidth) + 80, height: chunk });
    await page.evaluate(sel => { document.querySelector(sel).parentElement.style.overflow = 'visible'; }, inBody(id));
    const file = join(outDir, `${prefix}wide-${id}.png`);
    await page.locator(inBody(id)).first().screenshot({ path: file });
    wideShots.push(file);
  }
  await page.setViewportSize({ width, height: chunk });
}
await shootWide();

// やり取りの図（.seq）は、はじめは 1 手目しか見えないので、場面ごとに「すべて表示」にして写す（見えている図だけ）。
// 図の文字が図の外にはみ出していないか・箱の名前が箱に収まっているかも確かめる
const seqShots = [];
async function testSeq(prefix = '', tag = '') {
const seqCount = await page.locator('.seq:visible').count();
for (let i = 0; i < seqCount; i++) {
  const seq = page.locator('.seq:visible').nth(i);
  if (!(await seq.evaluate(el => el.classList.contains('js-on')))) {
    problems.push(`${tag}やり取りの図が動かない: ${i + 1} 個目（ページの最後のスクリプトが無いか、止まっている）`);
    continue;
  }
  const tabCount = Math.max(1, await seq.locator('.seq-tab').count());
  for (let t = 0; t < tabCount; t++) {
    if (await seq.locator('.seq-tab').count()) await seq.locator('.seq-tab').nth(t).click();
    await seq.locator('[data-act="all"]').click();
    const over = await seq.evaluate(el => {
      const panel = [...el.querySelectorAll('.seq-panel')].find(p => !p.classList.contains('is-hidden'));
      const svg = panel?.querySelector('.seq-svg');
      if (!svg) return [];
      const w = svg.viewBox.baseVal.width, out = [];
      for (const t of svg.querySelectorAll('text')) {
        const b = t.getBBox();
        if (b.x < -1 || b.x + b.width > w + 1) out.push(`図の外にはみ出している「${t.textContent}」`);
        const box = t.previousElementSibling;
        if (t.classList.contains('seq-head-label') && box?.classList.contains('seq-head') && b.width > box.getBBox().width - 4) {
          out.push(`箱に収まらない「${t.textContent}」（as で短い名前にする）`);
        }
      }
      return out;
    });
    for (const o of over) problems.push(`${tag}やり取りの図 ${i + 1} 個目・場面 ${t + 1}: ${o}`);
    await page.waitForTimeout(700);
    const file = join(outDir, `${prefix}seq-${String(i + 1).padStart(2, '0')}-${t + 1}.png`);
    await seq.screenshot({ path: file });
    seqShots.push(file);
  }
}
}
await testSeq();

// 読んでいる見出しの強調。目次の見出しの一覧（.nav-sub）の最初のものから 2 つ目の見出しへ # で移り、
// 目次でその見出しに aria-current="location" が付くかを試す（# で移った見出しは、読み手が送り始めるまで強調される）。
// このあとは開き直して試すので、移った位置は戻さない
const spyHref = await page.evaluate(() => document.querySelector('.nav-sub li:nth-child(2) > a')?.getAttribute('href') ?? null);
if (spyHref) {
  await page.evaluate(href => { document.documentElement.style.scrollBehavior = 'auto'; location.hash = href; }, spyHref);
  await page.waitForTimeout(300);
  const spied = await page.evaluate(href => {
    const want = [...document.querySelectorAll('.nav-sub a')].find(a => a.getAttribute('href') === href);
    const ul = want.closest('.nav-sub');
    const now = document.querySelector('.nav-sub a[aria-current="location"]');
    const name = a => (a ? a.textContent.trim().replace(/\s+/g, ' ') : '（なし）');
    return { ok: now === want, shown: !ul.hidden, want: name(want), now: name(now) };
  }, spyHref);
  if (!spied.shown) problems.push(`目次: 見出し（${spyHref}）へ移っても、その節の見出しの一覧が出ない`);
  else if (!spied.ok) problems.push(`目次: 読んでいる見出しが強調されない（「${spied.want}」へ移ったが、強調は「${spied.now}」）`);
}

// ページに分けた資料を試す。開き直してから、# での切り替え・「戻る」・見出しの #・印刷を試し、最後にページごとに開いて写す
const pageShots = [];
if (pageIds.length) {
  const url = pathToFileURL(htmlPath).href;
  const shown = () => page.evaluate(() => [...document.querySelectorAll('.main.is-paged > .section[id]')]
    .filter(s => !s.hasAttribute('hidden')).map(s => `#${s.id}`).join('・') || 'なし');
  const waitShown = id => page.waitForFunction(i => !document.getElementById(i)?.hasAttribute('hidden'), id, { timeout: 2000 }).catch(() => {});
  await page.setViewportSize({ width, height: chunk });
  await page.goto('about:blank');
  await page.goto(url, { waitUntil: 'networkidle' });
  let now = await shown();
  if (now !== `#${pageIds[0]}`) problems.push(`ページに分けたとき: # なしで開いても、最初のページ（#${pageIds[0]}）だけにならない（出ているページ: ${now}）`);

  await page.emulateMedia({ media: 'print' });
  const unprinted = await page.evaluate(() => [...document.querySelectorAll('.main.is-paged > .section[id]')]
    .filter(s => s.getBoundingClientRect().height === 0).map(s => `#${s.id}`));
  await page.emulateMedia({ media: 'screen' });
  if (unprinted.length) problems.push(`ページに分けたとき: 印刷すると出ないページがある: ${unprinted.join('・')}`);

  await page.evaluate(id => { location.hash = id; }, pageIds[1]);
  await waitShown(pageIds[1]);
  now = await shown();
  if (now !== `#${pageIds[1]}`) problems.push(`ページに分けたとき: # を #${pageIds[1]} にしても、そのページに切り替わらない（出ているページ: ${now}）`);
  await page.goBack();
  await waitShown(pageIds[0]);
  now = await shown();
  if (now !== `#${pageIds[0]}`) problems.push(`ページに分けたとき: 「戻る」で前のページに戻らない（出ているページ: ${now}）`);

  // 見出しの #。最後のページの最後の h2 で試す（ページが短いと見出しは画面の上端まで来ないので、画面に出ていればよい）
  const h2 = await page.evaluate(last => [...document.getElementById(last).querySelectorAll('h2[id]')].pop()?.id, pageIds.at(-1));
  if (h2) {
    await page.evaluate(id => { location.hash = id; }, h2);
    await waitShown(pageIds.at(-1));
    await page.waitForTimeout(800);
    const r = await page.evaluate(id => {
      const el = document.getElementById(id);
      return { shown: !el.closest('.section').hasAttribute('hidden'), top: Math.round(el.getBoundingClientRect().top) };
    }, h2);
    if (!r.shown || r.top < 0 || r.top >= chunk) problems.push(`ページに分けたとき: #${h2} で開いても、その見出しが画面に出ない（見出しの上端 ${r.top}px）`);
  }

  // ページごとに開いて写す（開き直すのは、# で開いたときの見た目を写すため）
  for (const [i, id] of pageIds.entries()) {
    await page.goto('about:blank');
    await page.goto(`${url}#${encodeURIComponent(id)}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    now = await shown();
    if (now !== `#${id}`) problems.push(`ページに分けたとき: #${id} で開いても、そのページだけにならない（出ているページ: ${now}）`);
    const before = shots.length;
    await shoot(`page-${String(i + 1).padStart(2, '0')}-${id}-`);
    pageShots.push([id, shots.slice(before)]);
  }
}

// 日英を切り替える資料は、もう一方の言語でも開き直して、はみ出し・コントラスト・拡大表示・やり取りの図を調べ、画像も写す。
// 言語は URL の ?lang= で選ぶ（テンプレートの <head> のスクリプトが読む）
const langShots = [];
for (const lang of langs.filter(l => l !== primaryLang)) {
  const url = pathToFileURL(htmlPath).href;
  const tag = `${lang === 'en' ? '英語' : '日本語'}: `;
  const before = shots.length;
  await page.setViewportSize({ width, height: chunk });
  await page.goto('about:blank');
  await page.goto(`${url}?lang=${lang}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const shown = await page.evaluate(() => document.documentElement.dataset.lang);
  if (shown !== lang) problems.push(`${tag}?lang=${lang} で開いても、その言語にならない（出ている言語: ${shown}）`);
  if (pageIds.length) await page.evaluate(() => document.querySelectorAll('.main.is-paged > .section[hidden]').forEach(s => s.removeAttribute('hidden')));
  const layout = await page.evaluate(() => {
    const out = [];
    const docWidth = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('.table-wrap, .figure-scroll, pre, svg')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > docWidth + 1) out.push(`横にはみ出している: <${el.tagName.toLowerCase()}> 「${(el.textContent || '').trim().slice(0, 30)}」`);
    }
    for (const svg of document.querySelectorAll('svg')) {
      if (svg.ownerSVGElement || !svg.getClientRects().length) continue;
      const vb = svg.viewBox.baseVal;
      for (const t of [...svg.querySelectorAll('text')].filter(el => el.ownerSVGElement === svg)) {
        const b = t.getBBox();
        if (vb && vb.width && (b.x < vb.x || b.y < vb.y || b.x + b.width > vb.x + vb.width || b.y + b.height > vb.y + vb.height)) {
          out.push(`SVG の描画範囲から文字がはみ出している: 「${t.textContent}」`);
        }
      }
    }
    return out;
  });
  for (const l of layout) problems.push(`${tag}${l}`);
  for (const o of await page.evaluate(findTextOverlaps)) problems.push(`${tag}${o}`);
  for (const c of await lowContrast()) problems.push(`${tag}コントラストが足りない: ${c}`);
  await testZoom(tag);
  await testSeq(`${lang}-`, tag);
  if (pageIds.length) {
    for (const [i, id] of pageIds.entries()) {
      await page.goto('about:blank');
      await page.goto(`${url}?lang=${lang}#${encodeURIComponent(id)}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await shoot(`${lang}-page-${String(i + 1).padStart(2, '0')}-${id}-`);
    }
  } else {
    await page.goto('about:blank');
    await page.goto(`${url}?lang=${lang}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await shoot(`${lang}-shot-`);
    await shootWide(`${lang}-`);
  }
  langShots.push(...shots.splice(before));
}

// ダークモード（読み手の画面が暗い配色のとき）を試す。開き直してから、色が切り替わるか・コントラストを調べ、画像も写す。
// ページに分けた資料は、全ページを出して調べたあと、ページごとに開き直して写す
const darkShots = [];
{
  const url = pathToFileURL(htmlPath).href;
  const before = shots.length;
  await page.setViewportSize({ width, height: chunk });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('about:blank');
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  // 背景の色は、1px のキャンバスに塗って [r, g, b] で読む（トークンは oklch() で書いてあり、getComputedStyle もその書き方で返す）
  const bg = await page.evaluate(() => {
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
  if (['#fafafa', '#ffffff'].includes(rgbToHex(bg))) problems.push(`ダークモード: 画面が暗い配色でも、ページの背景が明るいまま（${toOklch(bg)}）。tokens-dark.css の写しがないか、古い template.html で作った資料`);
  if (pageIds.length) await page.evaluate(() => document.querySelectorAll('.main.is-paged > .section[hidden]').forEach(s => s.removeAttribute('hidden')));
  for (const c of await lowContrast()) problems.push(`ダークモード: コントラストが足りない: ${c}`);
  for (const c of await grainBandContrast()) problems.push(`ダークモード: ${c}`);
  if (pageIds.length) {
    for (const [i, id] of pageIds.entries()) {
      await page.goto('about:blank');
      await page.goto(`${url}#${encodeURIComponent(id)}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await shoot(`dark-page-${String(i + 1).padStart(2, '0')}-${id}-`);
    }
  } else {
    await shoot('dark-');
  }
  darkShots.push(...shots.splice(before));
  await page.emulateMedia({ colorScheme: 'light' });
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
if (pageShots.length) {
  console.log(`\nページごとの画像（${pageShots.length} ページ、${shots.length} 枚）:`);
  for (const [id, files] of pageShots) {
    console.log(`  #${id}`);
    for (const s of files) console.log(`    ${s}`);
  }
} else {
  console.log(`\n画像（${shots.length} 枚）:`);
  for (const s of shots) console.log(`  ${s}`);
}
if (langShots.length) {
  console.log(`\nもう一方の言語の画像（${langShots.length} 枚）:`);
  for (const s of langShots) console.log(`  ${s}`);
}
console.log(`\nダークモードの画像（${darkShots.length} 枚）:`);
for (const s of darkShots) console.log(`  ${s}`);
console.log(`\n埋め込んだとき（Orca など）の画像（${embedShots.length} 枚。2 枚目はスクロールしたあと）:`);
for (const s of embedShots) console.log(`  ${s}`);
if (seqShots.length) {
  console.log(`\nやり取りの図を、場面ごとに全部の手順を出して写したもの（${seqShots.length} 枚）:`);
  for (const s of seqShots) console.log(`  ${s}`);
}
if (wideShots.length) {
  console.log(`\n横に送って見る図の全体（${wideShots.length} 枚）:`);
  for (const s of wideShots) console.log(`  ${s}`);
}
if (bodyChars) {
  const total = bodyChars.reduce((a, b) => a + b.chars, 0);
  const perPage = bodyChars.length > 1 ? `（いちばん多いページは ${Math.max(...bodyChars.map(b => b.chars)).toLocaleString()}字）` : '';
  console.log(`\n本文の字数: ${total.toLocaleString()}字${perPage}。目安は ${maxChars.toLocaleString()}字（開閉の中・付録・コード・図は数えない）`);
}
if (notices.length) {
  console.log(`\n注意（直さなくても終わる。見直す）（${notices.length} 件）:`);
  for (const n of notices) console.log(`  - ${n}`);
}
if (problems.length) {
  console.log(`\n見つかった問題（${problems.length} 件）:`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log('\n機械的に見つかった問題はなし。画像を開いて目でも確かめること。');
