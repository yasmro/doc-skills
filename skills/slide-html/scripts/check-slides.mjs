#!/usr/bin/env node
// 作ったスライドを手元の Chrome で開き、1枚ずつ画像にして、はみ出しなどを機械的に調べる。
//
// 使い方: node scripts/check-slides.mjs <file.html> [--out <フォルダ>] [--pdf <出力.pdf>] [--steps] [--max-kb <上限>]
//   - 1枚ずつ、ステップをすべて出した状態を 1920×1080 で写す（slide-01.png …）
//   - 全部を縮めて1枚に並べた sheet.png も作る。まずこれを Read で開き、気になるスライドを1枚ずつ開く
//   - --steps を付けると、ステップのあるスライドは途中の状態も写す（slide-04-s0.png …）
//   - --max-kb を付けると、ファイルの大きさがそれを超えたときに問題として出す（共有の仕方で決めた上限）
//   - --pdf を付けると、印刷の形（1枚を1ページ）で PDF にする。ページの数がスライドの数と合うかも調べる
//   - 次のものを見つけたら一覧にして出す（見つかったら終了コード 1）
//       * スライドの外や、下の余白（出典とページ番号の場所）にはみ出した要素
//       * 箱の中に収まらず、切れている文字やコード（pre・.col・.callout など）
//       * 28px（14pt）より小さい文字。36px（18pt）より小さい本文（出典・ページ番号・図の説明・ラベルは除く）。
//         配る資料（<main class="deck is-handout">）では、本文も 28px までを許す
//       * 4つ以上ある箇条書き（.points）、見出し（h2）のないスライド
//       * 読み込めなかった画像、スクリプトのエラー、外部への通信（書体の配信元は通す）
//       * AI が作りがちな形（ground-rules.md の「AI が作りがちな形を避ける」）: 見出しの頭の接頭辞（「論点4：」）・【】・
//         頭に 0 を付けた番号（01）・左の飾りの縦線・並んだ要素での同じラベルのくり返し・同じ役目の列の幅の違い・
//         上下に重ねた段の列の端のずれ・幅が 0 か短すぎる横棒グラフ・3 行以上ある出典の欄
//       * 言語を書いたのに、色を付けていないコード。言語やコードを直したあと、色を付け直していないコード（scripts/code-colors.mjs）
//       * 右上にコピーのボタンが付いていないコード
//       * データがあるのに描いていないグラフ。データを直したあと、描き直していないグラフ（scripts/chart.mjs）。出典（.source）のない、数を書いた図のスライド（関係や流れの図は除く）
//       * アイコン（scripts/icons.mjs）: 入れ忘れ・一覧にない名前・名前を直したあとの入れ直し忘れ・ライセンスの全文の入れ忘れ・
//         文字と組になっていないアイコン・見出しの中のアイコン
//       * 比べる相手（.kpi-compare）のない数字（.kpi とカードの中の .kpi-value）と、上限・目標の印（.meter-target）のないメーター（.meters）。意味（aria-label）のない丸（table.dots）と、値か名前のない内訳の区分（ul.breakdown）。値を「TBD」「要確認」だけで空けている所（〈n人〉のように、入る値の形を書く）。
//         値を〈…〉で空けたのに、数を書いた図を置いたスライド
//       * テーマ（グランドルールの色の決まり）: 文字と背景のコントラスト比が 4.5:1 に届かない組み合わせ（章の現在地のほかの章の題名も）、
//         原色に近い2色、テーマの2色と違う系統の色がスライドに使われている所、テーマの書体を読めていない所
//       * グレイングラデーション（apply-grain.mjs）・リキッドグラデーション（apply-liquid.mjs）の表紙と章の区切りで、文字の後ろの背景とのコントラスト比が 4.5:1 に届かない文字
//         （文字を消して写した画像の明るさで測る。bg-contrast.mjs）。背景の色は「テーマの2色と違う系統の色」に数えない
//   - 段組みの段（.col）・流れの手順（.flow > li）・補足の囲みのラベル（.note-label）の外にあるアイコンは、問題にはせず「注意」として出す（終了コードは変えない）
//   - 操作も試す: → で進むか、End で最後に行くか、O で一覧になるか、発表者の画面（?presenter）が出るか、
//     Orca のように埋め込んだときに 16:9 で収まるか（presenter.png・overview.png・embedded.png）
//   - 追加機能 controls（操作パネル）が入っていれば、ポインターを動かすと出るか、Next で進むかも試す（controls.png）
//   - 出力先フォルダの既定は /tmp/slide-html-shots/<HTML の名前>/
//
// 動かすには、このスキルのフォルダで `npm install`（playwright-core が入る）と、Chrome か Edge が要る（README.md の「セットアップ」）。
// どちらかが足りないときは、何をすればよいかを出して終了コード 3 で終わる（画像での確認はできていない）
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { isFontRequest, launchBrowser, platformFonts } from './browser.mjs';
import { colorProblem, langOf } from './code-colors.mjs';
import { chartProblems } from './chart.mjs';
import { findIconPlacement, iconProblems } from './icons.mjs';
import { mathProblems } from './math.mjs';
import { contrastOverImage } from './bg-contrast.mjs';
import { CONTRAST_PAIRS, NEUTRAL_CHROMA, THEME_VARS, contrast, hueDiff, hueOf, isPrimaryLike, toOklch } from './theme-lib.mjs';

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const outArg = opt('--out');
const pdfArg = opt('--pdf');
const withSteps = args.includes('--steps');
const maxKbArg = opt('--max-kb');
const input = args.find(a => !a.startsWith('--'));
if (!input) {
  console.error('使い方: node scripts/check-slides.mjs <file.html> [--out <フォルダ>] [--pdf <出力.pdf>] [--steps] [--max-kb <上限>]');
  process.exit(2);
}

const htmlPath = resolve(input);
const htmlText = readFileSync(htmlPath, 'utf8');
const fileKb = Buffer.byteLength(htmlText) / 1024;
const url = pathToFileURL(htmlPath).href;
const outDir = outArg ? resolve(outArg) : join('/tmp/slide-html-shots', basename(htmlPath, '.html'));
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (/\.(png|pdf)$/.test(f) || f.endsWith('.tmp.html')) rmSync(join(outDir, f));

const browser = await launchBrowser(skillRoot);

const problems = [];
// 直さなくても終わるが、見直してほしいもの（終了コードは変えない）
const notices = [];
const external = new Set();
const pageErrors = [];

// 動きを止めて写す（prefers-reduced-motion で、ステップとスライドの切り替えの動きがなくなる）
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
await context.route(/^https?:\/\//, route => {
  const u = route.request().url();
  if (isFontRequest(u)) return route.continue(); // 書体の配信元（browser.mjs）。これ以外への通信は止め、記録だけする
  external.add(u);
  return route.abort();
});
const page = await context.newPage();
page.on('pageerror', e => pageErrors.push(e.message));
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
// どんな書き方の色でも [r, g, b] にする（キャンバスに塗って読み戻す）。透けている色と、ブラウザが読めない書き方は null
// （読めない書き方を黒と読み違えないよう、先にふだん使わない色を入れておき、替わらなければ読めなかったとみなす）
await page.evaluate(() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  window.__toRgb = str => {
    if (!str || str === 'none' || str === 'transparent') return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#010203';
    ctx.fillStyle = str;
    if (ctx.fillStyle === '#010203' && !/^#010203$/i.test(str.trim())) return null;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return d[3] < 250 ? null : [d[0], d[1], d[2]];
  };
});

const info = await page.evaluate(() => window.slideDeck && { total: window.slideDeck.total, steps: window.slideDeck.steps });
if (!info) {
  console.error('スライドを動かすスクリプト（window.slideDeck）が見つからない。template.html の最後の <script> を消していないか確かめること。');
  await browser.close();
  process.exit(1);
}
const { total, steps } = info;

// ---- テーマ（グランドルールの色の決まり） ----
const theme = await page.evaluate(names => {
  const cs = getComputedStyle(document.documentElement);
  const vars = Object.fromEntries(names.map(n => [n, window.__toRgb(cs.getPropertyValue(n).trim())]));
  // 表紙の背景の色。画像（url(…)。soft-shadow の表紙の絵など）の中に書いた色は、背景の色ではないので除く
  const cover = cs.getPropertyValue('--cover-bg').replace(/url\((["'])[\s\S]*?\1\)|url\([^)]*\)/g, '');
  // color-mix() は、中の色のかっこを 1 段まで含めて取る（glass の光のにじみは、キーカラーを透明と混ぜた色。透けているので数えない）
  const coverColors = (cover.match(/color-mix\((?:[^()]|\([^()]*\))*\)|#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|oklch\([^)]*\)/gi) || []).map(window.__toRgb).filter(Boolean);
  const name = document.getElementById('theme')?.textContent.match(/@theme (\S+)/)?.[1] ?? null;
  const colors = document.getElementById('colors')?.textContent.match(/@colors (\S+)/)?.[1] ?? null;
  const grain = document.getElementById('grain')?.textContent.match(/@(?:grain|liquid) (\S+)/)?.[1] ?? null;
  return { vars, coverColors, name, colors, grain };
}, THEME_VARS);
// 色は、テーマのファイルと同じ OKLCH の書き方で知らせる
const tv = Object.fromEntries(Object.entries(theme.vars).map(([k, v]) => [k, v && toOklch(v)]));
const missing = THEME_VARS.filter(n => !tv[n]);
if (!theme.name || missing.length) {
  problems.push(`テーマ: 入っていないか、足りない値がある（${missing.join('、') || '<style id="theme"> が空'}）。node scripts/apply-theme.mjs <HTML> <テーマ> で入れる`);
} else {
  for (const [label, fg, bg] of CONTRAST_PAIRS) {
    const r = contrast(tv[fg], tv[bg]);
    if (r < 4.5) problems.push(`テーマ: ${label}のコントラスト比が ${r.toFixed(2)}:1（${fg} ${tv[fg]} / ${bg} ${tv[bg]}）。4.5:1 以上にする`);
  }
  // グレイングラデーションの表紙は、玉の明るい色が文字の後ろに来ないように置いてある。CSS の色ではなく、スライドごとに画像の明るさで測る（下のスライドの検査）
  for (const c of theme.grain ? [] : theme.coverColors) {
    for (const fg of ['--cover-ink', '--cover-kicker']) {
      const r = contrast(tv[fg], c);
      if (r < 4.5) problems.push(`テーマ: 表紙の文字（${fg}）のコントラスト比が ${r.toFixed(2)}:1（${tv[fg]} / ${toOklch(c)}）`);
    }
  }
  for (const k of ['--primary', '--secondary']) if (isPrimaryLike(tv[k])) problems.push(`テーマ: ${k} の ${tv[k]} が原色に近い（How to Design Presentation「原色は控える」）`);
  // 章の現在地（.section-tabs）の、ほかの章の題名。グレイングラデーションの章の区切りは、下のスライドの検査で画像の明るさで測る
  const tabColor = theme.grain ? null : await page.evaluate(() => {
    const li = document.querySelector('.slide-section .section-tabs > li:not([aria-current])');
    return li && window.__toRgb(getComputedStyle(li).color);
  });
  if (tabColor) {
    const r = contrast(toOklch(tabColor), tv['--section-bg']);
    if (r < 4.5) problems.push(`テーマ: 章の現在地のほかの章の題名のコントラスト比が ${r.toFixed(2)}:1（${toOklch(tabColor)} / --section-bg ${tv['--section-bg']}）。テーマに --section-ink-sub を決める`);
  }
}
// テーマの色の系統（色相）。黒と背景に色みがあれば、それも含める
const themeHues = Object.values(tv).filter(Boolean).map(h => hueOf(h)).filter(([, C]) => C >= NEUTRAL_CHROMA).map(([, , H]) => H);
const offColors = new Map();
const pad = n => String(n).padStart(2, '0');

// 実際に使われた書体（Chrome の開発者向けの機能で、文字ごとの書体を取る）
const cdp = await context.newCDPSession(page);
await cdp.send('DOM.enable');
await cdp.send('CSS.enable');
const fontsUsed = {};
async function fontOf(name, selector) {
  if (fontsUsed[name]) return;
  const fonts = await platformFonts(cdp, selector);
  if (fonts) fontsUsed[name] = fonts;
}

const go = (i, s) => page.evaluate(([i, s]) => new Promise(res => {
  window.slideDeck.go(i, s);
  requestAnimationFrame(() => requestAnimationFrame(res));
}), [i, s]);

const shots = [];
const stats = [];
for (let i = 0; i < total; i++) {
  if (withSteps && steps[i] > 0) {
    for (let s = 0; s < steps[i]; s++) {
      await go(i, s);
      await page.screenshot({ path: join(outDir, `slide-${pad(i + 1)}-s${s}.png`) });
    }
  }
  await go(i, steps[i]);
  const file = join(outDir, `slide-${pad(i + 1)}.png`);
  await page.screenshot({ path: file });
  shots.push(file);
  // グレイングラデーション・リキッドグラデーションの表紙と章の区切り。文字を消して写した画像で、文字の後ろで最も見分けにくい所とのコントラスト比を測る（bg-contrast.mjs）
  if (theme.grain && await page.evaluate(() => document.querySelector('.slide.is-current').matches('.slide-cover, .slide-section'))) {
    for (const m of await contrastOverImage(page, '.slide.is-current')) {
      if (m.ratio < 4.5) problems.push(`スライド ${i + 1}: 背景のグラデーションの上の文字のコントラスト比が ${m.ratio.toFixed(2)}:1（${toOklch(m.fg)} / 文字の後ろで最も見分けにくい所 ${toOklch(m.bg)}）。文字を短くして、左の幅（--grain-measure）に収める:「${m.text}」`);
    }
  }
  await fontOf('見出し', '.slide.is-current h2, .slide.is-current h1');
  await fontOf('本文', '.slide.is-current .points li, .slide.is-current .lead, .slide.is-current .col p');
  await fontOf('コード', '.slide.is-current pre.code .line');

  const r = await page.evaluate(grain => {
    const out = [];
    const slide = document.querySelector('.slide.is-current');
    // 〈n人〉のように、値の形を書いて空けた所。中が空の「〈　〉」（C の補足資料の注記の「〈　〉の値は…」）は数えない
    const HOLD_RE = /〈[^〈〉\s　][^〈〉]{0,15}〉/;
    // 配る資料（配布・オンライン）では、本文も 28px（14pt）までを許す（ground-rules.md の「文字」）
    const handout = !!document.querySelector('.deck.is-handout');
    const bodyMin = handout ? 28 : 36;
    const sr = slide.getBoundingClientRect();
    const scale = sr.width / 1920;
    const label = el => {
      const cls = el.classList?.length ? `.${[...el.classList].join('.')}` : '';
      const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      return `<${el.tagName.toLowerCase()}${cls}>「${text}」`;
    };
    // 飾りと、画面に出さない材料（Magic Move の元のコード。最後の状態は読み上げ用に見た目だけ隠してある）と、コードのコピーのボタンは除く
    const isDecor = el => el.closest('.source, .slide-number, .notes, .deck-progress, .cover-meta, .magic-move-step, .code-copy');
    // スライドの外・下の余白へのはみ出し。下の余白（120px）のうち、上の 24px までは許す
    const limitBottom = sr.top + (1080 - 96) * scale;
    for (const el of slide.querySelectorAll('*')) {
      if (isDecor(el) || el.closest('svg')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (b.left < sr.left - 1 || b.right > sr.right + 1 || b.top < sr.top - 1) out.push(`スライドの外にはみ出している: ${label(el)}`);
      else if (b.bottom > limitBottom + 1 && !el.closest('.slide-section, .slide-cover')) out.push(`下の余白（出典とページ番号の場所）にはみ出している: ${label(el)}`);
    }
    // 箱の中で切れている中身（overflow: hidden で隠れている）
    for (const el of slide.querySelectorAll('pre.code, .col, .callout, .flow > li, .browser-body, .figure, .body, .cols, td, th, .bars')) {
      if (el.scrollWidth > el.clientWidth + 2) out.push(`中身が横に収まっていない（${el.scrollWidth - el.clientWidth}px）: ${label(el)}`);
      if (el.scrollHeight > el.clientHeight + 2 && getComputedStyle(el).overflowY !== 'visible') out.push(`中身が縦に収まっていない（${el.scrollHeight - el.clientHeight}px）: ${label(el)}`);
    }
    // 章の区切りの大きな番号（::after）は、わざと下へはみ出させた飾りなので除く
    if (!slide.classList.contains('slide-section') && slide.scrollHeight > slide.clientHeight + 2) out.push(`スライドの中身が縦に収まっていない（${slide.scrollHeight - slide.clientHeight}px）`);
    // 文字の大きさ（画面の見本 .browser の中は除く）
    const small = new Set();
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    let chars = 0;
    let shownText = ''; // スライドに見えている文字（メモ・グラフのデータ・図の中は除く）。〈…〉を数えるのに使う
    while (walker.nextNode()) {
      const t = walker.currentNode;
      const el = t.parentElement;
      if (!t.textContent.trim() || el.closest('.notes, .browser, svg, script, style, .code-copy')) continue;
      if (el.checkVisibility && !el.checkVisibility()) continue; // 隠してある元の文（Magic Move の材料など）は数えない
      shownText += t.textContent;
      if (!el.closest('pre, .source, .slide-number')) chars += t.textContent.replace(/\s/g, '').length;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      const minor = el.closest('.source, .slide-number, figcaption, .label, .kicker, .meter-target, .card-meta');
      if (fs < 28) small.add(`28px（14pt）より小さい文字（${fs}px）: ${label(el)}`);
      else if (fs < bodyMin && !minor) small.add(`本文が 36px（18pt）より小さい（${fs}px）。配る資料なら <main class="deck is-handout"> にする: ${label(el)}`);
    }
    // 図（SVG）の中の文字は、縮めて貼ったあとの、画面での大きさで調べる
    for (const t of slide.querySelectorAll('svg text')) {
      const h = t.getBoundingClientRect().height / scale;
      if (h && h < 28 * 1.1) small.add(`図の中の文字が小さい（画面で約 ${Math.round(h / 1.2)}px）: 「${t.textContent.trim().slice(0, 20)}」。縦向きの図にする・箱を減らす・.flow を使う`);
    }
    out.push(...small);
    for (const ul of slide.querySelectorAll('.points')) if (ul.children.length > 3) out.push(`箇条書きが ${ul.children.length} 項目ある（3つまで。分けるか、言いたいことを絞る）`);
    const kind = ['slide-cover', 'slide-section', 'slide-statement'].find(c => slide.classList.contains(c));
    if (!kind && !slide.querySelector('h2')) out.push('見出し（h2）がない');
    for (const img of slide.querySelectorAll('img')) if (!img.complete || img.naturalWidth === 0) out.push(`画像を読み込めない: ${label(img)}`);

    // AI が作りがちな形（ground-rules.md の「AI が作りがちな形を避ける」）。コード・図・画面の見本・飾りは除く
    const ai = new Set();
    const skip = el => isDecor(el) || el.closest('pre, svg, .browser-body, .magic-move');
    // 見えるか。親が隠れているときも見えないとみなす
    const shown = el => (el.checkVisibility ? el.checkVisibility() : getComputedStyle(el).display !== 'none');
    const items = [...slide.querySelectorAll('*')].filter(el => !skip(el) && shown(el));
    // 「論点4：」「STEP 1：」のような接頭辞。「：」の後ろが数字のもの（9:30 などの時刻）は除く
    const TAG_RE = /^([^\s：:]{1,12}(?:\s[^\s：:]{1,4})?)[：:](?![0-9０-９])/;
    for (const h of slide.querySelectorAll('h1, h2')) {
      const tag = h.textContent.trim().match(TAG_RE);
      if (tag) ai.add(`見出しの頭に接頭辞「${tag[0]}」がある（接頭辞を付けず、それだけで中身がわかる文にする）`);
    }
    // 頭に 0 を付けた番号（01・STEP 01・01.）。日付（2026-01-05）・時刻（09:30）・小数・4 桁以上の数は除く
    const ZERO_RE = /(?:^|[^\d.,:/-])0[1-9](?=$|[.\s　)）])/;
    // 内側の影のうち、左だけに引いた線（x が 3px 以上で、y とぼかしが 0）
    const insetLeftBar = boxShadow => boxShadow.split(/,(?![^(]*\))/).some(sh => {
      if (!/\binset\b/.test(sh)) return false;
      const [x, y, blur] = sh.replace(/[a-z-]+\([^)]*\)|#[\da-f]+|\binset\b/gi, ' ').trim().split(/\s+/).map(parseFloat);
      return x >= 3 && y === 0 && blur === 0;
    });
    for (const el of items) {
      const cs = getComputedStyle(el);
      const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
      if (/[【】]/.test(own)) ai.add(`【】を使っている（見出しにも強調にも使わない）: ${label(el)}`);
      if (ZERO_RE.test(own)) ai.add(`番号の頭に 0 を付けている（01 ではなく 1 にする）: ${label(el)}`);
      const zeroCounter = ['::before', '::after'].some(p => getComputedStyle(el, p).content.includes('decimal-leading-zero'))
        || (cs.display === 'list-item' && cs.listStyleType.includes('leading-zero'));
      if (zeroCounter) ai.add(`番号の頭に 0 を付けている（CSS の decimal-leading-zero）: ${label(el)}`);
      // 左に引いた太い線。枠線（ほかの辺より 3 倍以上太い）・内側の影・::before と ::after の細長い塗りを見る。
      // 強調している行の線（コードの行の強調）は pre の中なので、ここには来ない。メーターの上限・目標の印（.meter-target）は、名前を添えた目盛りの線なので除く
      const width = side => (cs[`border${side}Style`] === 'none' ? 0 : parseFloat(cs[`border${side}Width`]));
      const borderBar = width('Left') >= 3 && width('Left') >= 3 * Math.max(width('Top'), width('Right'), width('Bottom'));
      const pseudoBar = ['::before', '::after'].some(p => {
        const ps = getComputedStyle(el, p);
        if (ps.content === 'none' || ps.content === 'normal' || ps.position !== 'absolute') return false;
        const w = parseFloat(ps.width), h = parseFloat(ps.height);
        const painted = ps.backgroundColor !== 'rgba(0, 0, 0, 0)' || ps.backgroundImage !== 'none';
        return painted && w >= 3 && w <= 16 && h >= 4 * w && parseFloat(ps.left) <= 8;
      });
      if (!el.matches('.meter-target') && (borderBar || insetLeftBar(cs.boxShadow) || pseudoBar)) {
        ai.add(`左に飾りの縦線がある（見た人が説明なしで意味を読み取れない線は引かない）: ${label(el)}`);
      }
    }
    // ラベルの候補。要素の先頭にあるラベルと太字（.label・.kicker・dt・strong・b）と、小見出し（h3〜h5）の文字。
    // 「リスク：形骸化」のように「：」があれば、その前まで。文の途中の太字は数えない
    const LABEL_RE = /^([^：:]{1,12})[：:](?![0-9０-９])/;
    const leading = el => {
      for (const n of el.parentElement.childNodes) {
        if (n === el) return true;
        if (n.nodeType === 1 || n.textContent.trim()) return false;
      }
      return false;
    };
    const labelsOf = k => {
      const found = new Set();
      for (const el of k.querySelectorAll('.label, .kicker, dt, strong, b, h3, h4, h5, p, li')) {
        const text = el.textContent.trim().replace(/\s+/g, ' ');
        const prefix = text.match(LABEL_RE)?.[1];
        if (prefix) found.add(prefix);
        else if (text && (/^H[3-5]$/.test(el.tagName) || (el.matches('.label, .kicker, dt, strong, b') && leading(el)))) found.add(text);
      }
      return found;
    };
    // 並んだ要素（同じ親の、同じタグと最初の class が同じ子）。ラベルのくり返しと、横に並んだ列の幅を見る。
    // 表の行とセルは、同じラベルがくり返されてよいので除く
    const rows = [];
    const BOXES = new Set(['block', 'flex', 'grid', 'list-item', 'flow-root']);
    for (const parent of [slide, ...items]) {
      const groups = new Map();
      for (const k of parent.children) {
        if (skip(k) || !shown(k) || /^(TR|TD|TH|THEAD|TBODY|TFOOT|COL|COLGROUP)$/.test(k.tagName)) continue;
        const key = `${k.tagName}.${k.classList[0] ?? ''}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(k);
      }
      for (const group of groups.values()) {
        if (group.length < 2) continue;
        const seen = new Map();
        for (const k of group) for (const key of labelsOf(k)) seen.set(key, (seen.get(key) ?? 0) + 1);
        for (const [key, n] of seen) if (n > 1) ai.add(`並んだ要素で、同じラベル「${key}」を ${n} 回くり返している（共通のラベルは、左に 1 回だけ出す）: ${label(parent)}`);
        // 列: grid の子か、flex で幅を分け合う子（flex-grow が 0 より大きいか、flex-basis を決めたもの）。
        // 中身の幅で大きさが決まるラベルなどは、列とみなさない
        const pd = getComputedStyle(parent).display;
        const cols = group.filter(k => {
          const ks = getComputedStyle(k);
          if (!BOXES.has(ks.display) || ks.position === 'absolute' || ks.position === 'fixed') return false;
          if (pd.includes('grid')) return true;
          return pd.includes('flex') && (parseFloat(ks.flexGrow) > 0 || ks.flexBasis !== 'auto');
        });
        const rects = cols.map(k => k.getBoundingClientRect());
        if (rects.length < 2 || rects.some(b => Math.abs(b.top - rects[0].top) > 4)) continue;
        const ws = rects.map(b => b.width / scale);
        if (Math.max(...ws) - Math.min(...ws) > 8) ai.add(`同じ役目の列の幅がそろっていない（${ws.map(w => Math.round(w)).join('・')}px）: ${label(parent)}`);
        const box = { top: Math.min(...rects.map(b => b.top)), bottom: Math.max(...rects.map(b => b.bottom)), left: Math.min(...rects.map(b => b.left)), right: Math.max(...rects.map(b => b.right)) };
        rows.push({ parent, box, rects: [...rects].sort((a, b) => a.left - b.left) });
      }
    }
    // 上下に重ねた段の列の端。列の数が同じで、縦に並び、横の範囲が重なる段どうしだけを比べる（入れ子の段は比べない）
    for (let a = 0; a < rows.length; a++) {
      for (let b = a + 1; b < rows.length; b++) {
        const [x, y] = [rows[a], rows[b]];
        if (x.rects.length !== y.rects.length || x.parent.contains(y.parent) || y.parent.contains(x.parent)) continue;
        const stacked = x.box.bottom <= y.box.top + 1 || y.box.bottom <= x.box.top + 1;
        const overlapX = Math.min(x.box.right, y.box.right) > Math.max(x.box.left, y.box.left);
        if (!stacked || !overlapX) continue;
        const off = x.rects.some((r, i) => Math.abs(r.left - y.rects[i].left) / scale > 4 || Math.abs(r.right - y.rects[i].right) / scale > 4);
        if (off) ai.add(`上下の段で、列の端がそろっていない（${x.rects.length} 列の段が 2 つ。同じ並びの続きなら端をそろえる。別の話なら、上下に並べずにスライドを分ける）: ${label(x.parent)} と ${label(y.parent)}`);
      }
    }
    // 横棒グラフ。幅が 0 の棒（--max・--value の書き忘れ）と、狭い場所に置いて短くなった棒
    for (const bars of slide.querySelectorAll('.bars')) {
      const ws = [...bars.querySelectorAll('.bars-bar')].map(b => b.getBoundingClientRect().width / scale);
      if (ws.some(w => w < 1)) ai.add(`横棒グラフに幅が 0 の棒がある（.bars の --max と、各行の --value を書く）: ${label(bars)}`);
      else if (ws.length && Math.max(...ws) < 400) ai.add(`横棒グラフの置き場所が狭く、いちばん長い棒が ${Math.round(Math.max(...ws))}px しかない（段組みの中に置かず、スライドの幅で使う）: ${label(bars)}`);
    }
    // 数字（.kpi）は、比べる相手（.kpi-compare）と並べる
    for (const k of slide.querySelectorAll('.kpi')) {
      if (!k.querySelector('.kpi-compare')?.textContent.trim()) ai.add(`数字に比べる相手がない（.kpi-compare に前の値・目標などを書く）: ${label(k)}`);
    }
    // カード（.card）の中の数字も、比べる相手と並べる。丸の行列（table.dots）の丸には意味を、内訳（ul.breakdown）の区分には値と名前を書く
    for (const c of slide.querySelectorAll('.card')) {
      if (c.querySelector('.kpi-value') && !c.querySelector('.kpi-compare')?.textContent.trim()) ai.add(`カードの数字に比べる相手がない（.kpi-value の下の .kpi-compare に前の値・目標などを書く）: ${label(c)}`);
    }
    for (const t of slide.querySelectorAll('table.dots')) {
      if ([...t.querySelectorAll('tbody td')].some(td => !td.getAttribute('aria-label')?.trim() && !td.textContent.trim())) ai.add(`丸の行列に、意味を書いていない丸がある（td の aria-label に「済」「未」などを書く）: ${label(t)}`);
    }
    for (const li of slide.querySelectorAll('ul.breakdown > li')) {
      if (!getComputedStyle(li).getPropertyValue('--value').trim() || !li.querySelector('.breakdown-name')?.textContent.trim() || !li.querySelector('.breakdown-value')?.textContent.trim()) ai.add(`内訳の区分に、値か名前がない（li の --value と、.breakdown-name・.breakdown-value を書く）: ${label(li)}`);
    }
    // メーター（.meters）の行は、比べる相手（上限・目標の印 .meter-target とその名前）と並べる。範囲（--max）のない帯は幅が決まらない
    for (const m of slide.querySelectorAll('.meters > li')) {
      if (!m.querySelector('.meter-target')?.textContent.trim()) ai.add(`メーターに比べる相手がない（.meter-target に上限・目標の名前と値を書き、--target に位置を書く）: ${label(m)}`);
      const bar = m.querySelector('.meter-bar');
      const w = bar && parseFloat(getComputedStyle(bar, '::before').width);
      if (!bar || !(w >= 0) || !getComputedStyle(m).getPropertyValue('--value').trim()) ai.add(`メーターの値か範囲がない（.meters の --max と、各行の --value を書く）: ${label(m)}`);
    }
    // わからない値は、入る値の形（〈n人〉〈年月〉）で空ける。「TBD」「要確認」だけで空けない（numbers.md）
    for (const el of items) {
      const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
      if (/\bTBD\b|要確認|【要|^\s*[?？]{1,3}\s*$/.test(own)) ai.add(`値を「TBD」「要確認」で空けている（〈n人〉のように、入る値の形を書く）: ${label(el)}`);
    }
    // 数を書いた図（chart.mjs が data-numeric を付ける。数を描くグラフと、金額などを書いたビジネスモデル）。
    // 図の種類の印（data-kind）のない、前の chart.mjs で描いた図も、数を書いた図として確かめる
    const numericChart = slide.querySelector('svg.chart[data-numeric], svg.chart:not([data-kind])');
    if (numericChart && !slide.querySelector('.source')?.textContent.trim()) out.push('数を書いた図（グラフ・金額のあるビジネスモデルなど）があるのに、出典（.source）がない。数値の出所を書く（見本なら「見本のための仮の値」）');
    // 値を〈…〉で空けたスライドには、値をにおわせるグラフを置かない。表で枠を作る（appendix.md）
    if (numericChart && HOLD_RE.test(shownText)) out.push('値を〈…〉で空けたスライドに、数を書いた図（グラフなど）がある。値が入るまでは表で枠を作り、図にする予定は出典の欄に書く');
    // 出典の欄の行の数。免責のような長い注釈は書かない
    for (const s of slide.querySelectorAll('.source')) {
      const cs = getComputedStyle(s);
      const lines = Math.round(s.getBoundingClientRect().height / scale / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4));
      if (lines > 2) ai.add(`出典の欄が ${lines} 行ある（2 行まで。免責のような長い注釈は書かない）`);
    }
    out.push(...ai);
    // 言語を書いたコード。色の付け忘れ・付け直し忘れは、ページの外で code-colors.mjs の colorProblem が調べる
    const codes = [...slide.querySelectorAll('pre > code[class*="language-"]')]
      .map(c => ({ cls: c.className, colored: c.getAttribute('data-colored'), text: c.textContent }));
    // コードのコピーのボタン。付いていないコード（ページの最後のスクリプトを消したときなど）。
    // 選ぶコードは、template.html のコードのコピーのスクリプトと同じ（変えるときは両方を直す）
    const noCopy = [...slide.querySelectorAll('pre.code:not(.magic-move-view)')].filter(p => !p.querySelector(':scope > .code-copy')).length;
    if (noCopy) out.push(`コピーのボタンが付いていないコードがある（${noCopy} 個。ページの最後のスクリプトを消していないかを見る）`);
    // 使われた色（画面の見本 .browser-body の中と画像は除く）
    const colors = [];
    const seen = new Set();
    const addColor = (str, el) => {
      const rgb = window.__toRgb(str);
      if (!rgb) return;
      const key = rgb.join(',');
      if (seen.has(key)) return;
      seen.add(key);
      colors.push({ rgb, where: label(el) });
    };
    for (const el of [slide, ...slide.querySelectorAll('*')]) {
      if (el.closest('.browser-body, .notes') || el.tagName === 'IMG') continue;
      // 注意・エラー・成功・情報の囲みの色（黄・赤・緑・薄い青）は、グランドルールの「黒と2色」の例外にする（意味が説明なしで伝わる色のため）
      if (el.closest('.note.note-warning, .note.note-error, .note.note-success, .note.note-info')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (hasText) addColor(cs.color, el);
      addColor(cs.backgroundColor, el);
      // グレイングラデーション・リキッドグラデーションの表紙と章の区切りの背景は、グランドルールの「黒と2色」の例外にする
      // （apply-grain.mjs・apply-liquid.mjs が、色相の数を知らせる）
      const grainBg = grain && el === slide && slide.matches('.slide-cover, .slide-section');
      if (!grainBg) for (const g of cs.backgroundImage.match(/(?:rgba?|color|oklab|oklch)\([^)]*\)/g) || []) addColor(g, el);
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(cs[`border${side}Width`]) > 0) addColor(cs[`border${side}Color`], el);
      if (el.closest('svg')) { addColor(cs.fill, el); addColor(cs.stroke, el); }
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (ps.content === 'none' || ps.content === 'normal') continue;
        addColor(ps.backgroundColor, el);
        if (ps.content !== '""') addColor(ps.color, el);
      }
    }
    const holds = (shownText.match(new RegExp(HOLD_RE.source, 'g')) || []).length;
    return { out, chars, colors, codes, holds };
  }, theme.grain);
  for (const c of r.colors) {
    const [, C, H] = hueOf(c.rgb);
    if (C < NEUTRAL_CHROMA) continue;
    if (themeHues.some(t => hueDiff(t, H) <= 25)) continue;
    const color = toOklch(c.rgb);
    if (!offColors.has(color)) offColors.set(color, `スライド ${i + 1} の ${c.where}`);
  }
  for (const p of r.out) problems.push(`スライド ${i + 1}: ${p}`);
  for (const c of r.codes) {
    const lang = langOf(c.cls);
    const p = lang && colorProblem({ lang, colored: c.colored, text: c.text });
    if (p) problems.push(`スライド ${i + 1}: ${p}（node scripts/code-colors.mjs <HTML> を実行する）: 「${c.text.trim().replace(/\s+/g, ' ').slice(0, 24)}」`);
  }
  stats.push({ i: i + 1, chars: r.chars, steps: steps[i], holds: r.holds });
}

// 数式（scripts/math.mjs）。SVG にし忘れた数式
for (const p of mathProblems(htmlText)) problems.push(p);

// アイコンの置き場所。置いてよいのは、段組みの段と流れの手順の見出しの上と、補足の囲みのラベルの頭だけ（図のノードのアイコンは chart.mjs が名前と組にして置く）
const iconPlaces = await page.evaluate(findIconPlacement, ['.col > .icon', '.flow > li > .icon', '.note-label > .icon']);
for (const t of iconPlaces.unpaired) problems.push(`アイコン: 文字と組になっていない（アイコンだけで意味を伝えない）: ${t}`);
for (const t of iconPlaces.inHeading) problems.push(`アイコン: 見出しの中にある（見出しの飾りにしない）: ${t}`);
for (const t of iconPlaces.outside) notices.push(`アイコン: 段組みの段（.col）・流れの手順（.flow > li）・補足の囲みのラベル（.note-label）の外にある。要る場面かを見直す: ${t}`);

for (const [color, where] of offColors) problems.push(`色: テーマの2色と違う系統の色 ${color} が使われている（${where}）。色は黒とテーマの2色だけにする（How to Design Presentation）`);
for (const [part, fonts] of Object.entries(fontsUsed)) {
  if (part !== 'コード' && /Hiragino|ヒラギノ/.test(fonts)) problems.push(`書体: ${part}がヒラギノで表示されている（${fonts}）。テーマの書体を読み込めていない可能性がある`);
}

// 全部を縮めて1枚に並べる（4列）
const sheetHtml = join(outDir, 'sheet.tmp.html');
writeFileSync(sheetHtml, `<!doctype html><body style="margin:0;padding:16px;background:#333;display:grid;grid-template-columns:repeat(4,1fr);gap:16px;font:16px sans-serif;color:#fff">${
  shots.map((s, k) => `<figure style="margin:0"><img src="${pathToFileURL(s).href}" style="width:100%;display:block"><figcaption>${k + 1}</figcaption></figure>`).join('')}</body>`);
{
  const sp = await browser.newPage({ viewport: { width: 2000, height: 800 } });
  await sp.goto(pathToFileURL(sheetHtml).href, { waitUntil: 'load' });
  await sp.screenshot({ path: join(outDir, 'sheet.png'), fullPage: true });
  await sp.close();
}
rmSync(sheetHtml);

// キーでの操作（スライドが2枚以上あるときだけ）
if (total > 1) {
await go(0, 0);
await page.keyboard.press('ArrowRight');
const afterRight = await page.evaluate(() => location.hash);
const expectRight = steps[0] > 0 ? '#1.1' : '#2';
if (afterRight !== expectRight) problems.push(`操作: → を押しても進まない（${afterRight}。期待は ${expectRight}）`);
await page.keyboard.press('End');
const afterEnd = await page.evaluate(() => location.hash);
if (!afterEnd.startsWith(`#${total}`)) problems.push(`操作: End で最後のスライドに行かない（${afterEnd}）`);
}
await page.keyboard.press('Home');
await page.keyboard.press('o');
if (!(await page.evaluate(() => document.body.classList.contains('is-overview')))) problems.push('操作: O で一覧にならない');
await page.screenshot({ path: join(outDir, 'overview.png'), fullPage: true });
await page.keyboard.press('Escape');

// PDF（印刷の形）
let pdfPages;
if (pdfArg) {
  const pdfPath = resolve(pdfArg);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true });
  await page.emulateMedia({ media: 'screen' });
  pdfPages = (readFileSync(pdfPath, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (pdfPages !== total) problems.push(`PDF のページの数（${pdfPages}）がスライドの数（${total}）と合わない`);
}

// 追加機能 controls（操作パネル）が入っているとき。ポインターを動かすと出るか、Next で進むかを試す。
// ポインターを動かすとパネルが3秒出て、あとの画像に写るので、この画面（page）を使う確認の最後に置く
const hasControls = htmlText.includes('<!-- @addon controls begin -->');
if (hasControls) {
  await go(0, 0);
  const shown = () => page.evaluate(() => {
    const el = document.querySelector('.deck-controls');
    return el ? getComputedStyle(el).opacity === '1' : null;
  });
  const before = await shown();
  if (before === null) problems.push('操作パネル: 追加機能 controls は入っているが、パネルが作られていない');
  else {
    if (before) problems.push('操作パネル: ポインターを動かす前から出ている（1枚ずつの画像に写る）');
    await page.mouse.move(960, 540);
    if (!(await shown())) problems.push('操作パネル: ポインターを動かしても出ない');
    else if (total > 1) {
      await page.click('.deck-controls [data-act="next"]');
      const afterNext = await page.evaluate(() => location.hash);
      const expectNext = steps[0] > 0 ? '#1.1' : '#2';
      if (afterNext !== expectNext) problems.push(`操作パネル: Next を押しても進まない（${afterNext}。期待は ${expectNext}）`);
    }
    await page.screenshot({ path: join(outDir, 'controls.png') });
  }
}

// 発表者の画面（スライドが2枚以上あるときだけ）
if (total > 1) {
  const pp = await context.newPage();
  pp.on('pageerror', e => pageErrors.push(`発表者の画面: ${e.message}`));
  await pp.setViewportSize({ width: 1400, height: 860 });
  const target = steps.findIndex((n, k) => k > 0 && n > 0);
  const ti = target > 0 ? target : 1;
  await pp.goto(`${url}?presenter#${ti + 1}.0`, { waitUntil: 'networkidle' });
  await pp.waitForTimeout(800);
  const r = await pp.evaluate(() => {
    const frames = [...document.querySelectorAll('.presenter iframe')];
    return { frames: frames.length, notes: document.querySelector('.presenter-notes')?.textContent.trim() ?? null };
  });
  if (r.frames !== 2) problems.push('発表者の画面: 今と次のスライドの表示が出ない');
  const fr = pp.frames().filter(f => f !== pp.mainFrame());
  for (const f of fr) {
    const ok = await f.evaluate(() => Boolean(document.querySelector('.slide.is-current'))).catch(() => false);
    if (!ok) problems.push(`発表者の画面: 中のスライドが表示されない（${f.url()}）`);
  }
  await pp.keyboard.press('ArrowRight');
  await pp.waitForTimeout(400);
  const moved = await pp.evaluate(() => location.hash);
  if (moved === `#${ti + 1}.0` || moved === `#${ti + 1}`) problems.push('発表者の画面: → を押しても進まない');
  await pp.screenshot({ path: join(outDir, 'presenter.png') });
  await pp.close();
}

// Orca のチャットのように、幅だけ決まった枠に埋め込んだとき
{
  const wrapper = join(outDir, 'embedded.tmp.html');
  writeFileSync(wrapper, `<!doctype html><body style="margin:0;background:#ddd"><iframe id="f" src="${url}" style="border:0;width:800px;height:450px;display:block"></iframe></body>`);
  const ep = await context.newPage();
  await ep.setViewportSize({ width: 800, height: 450 });
  await ep.goto(pathToFileURL(wrapper).href, { waitUntil: 'networkidle' });
  const frame = ep.frames().find(f => f !== ep.mainFrame());
  const r = await frame.evaluate(() => {
    const s = document.querySelector('.slide.is-current').getBoundingClientRect();
    return { embedded: document.documentElement.classList.contains('is-embedded'), w: Math.round(s.width), h: Math.round(s.height), top: Math.round(s.top), left: Math.round(s.left) };
  });
  if (!r.embedded) problems.push('埋め込んだとき: 埋め込みの判定（.is-embedded）が付かない');
  if (Math.abs(r.w - 800) > 2 || Math.abs(r.h - 450) > 2 || Math.abs(r.top) > 2 || Math.abs(r.left) > 2) {
    problems.push(`埋め込んだとき: スライドが枠（800×450）に合っていない（${r.w}×${r.h}、位置 ${r.left},${r.top}）`);
  }
  await ep.screenshot({ path: join(outDir, 'embedded.png') });
  await ep.close();
  rmSync(wrapper);
}

await browser.close();

if (maxKbArg && fileKb > Number(maxKbArg)) problems.push(`ファイルの大きさが ${fileKb.toFixed(1)}KB で、上限の ${maxKbArg}KB を超えている。追加機能・画像を減らすこと`);
for (const u of external) problems.push(`外部へ通信しようとした（止めた）: ${u}`);
for (const e of pageErrors) problems.push(`スクリプトのエラー: ${e}`);
for (const p of chartProblems(htmlText)) problems.push(`グラフ: ${p}（node scripts/chart.mjs <HTML> を実行する）`);
for (const p of iconProblems(htmlText)) problems.push(`アイコン: ${p}（node scripts/icons.mjs <HTML> を実行する）`);

const addons = [...htmlText.matchAll(/<!-- @addon (\S+) begin -->/g)].map(m => m[1]);
console.log(`テーマ: ${theme.name ?? '（なし）'}`);
console.log(`キーカラー: ${theme.colors ?? 'テーマのまま'}`);
console.log(`追加機能: ${addons.join('、') || 'なし'}`);
console.log(`ファイルの大きさ: ${fileKb.toFixed(1)}KB（書体は開いたときに Web から読むので含まない）`);
console.log('使われた書体:');
for (const [name, fonts] of Object.entries(fontsUsed)) console.log(`  ${name}: ${fonts}`);
console.log(`\nスライド ${total} 枚（文字数は、コード・出典・ページ番号を除いた数。ステップは押す回数）:`);
for (const s of stats) console.log(`  ${pad(s.i)}  文字 ${String(s.chars).padStart(3)}  ステップ ${s.steps}${s.holds ? `  〈…〉${s.holds}` : ''}`);
const holdTotal = stats.reduce((a, s) => a + s.holds, 0);
if (holdTotal) console.log(`〈…〉で空けた値: ${holdTotal} か所。値が入ったら書き換えるよう、報告に一覧を書く（numbers.md）`);
console.log(`\n一覧の画像（まずこれを見る）: ${join(outDir, 'sheet.png')}`);
console.log(`1枚ずつの画像: ${join(outDir, 'slide-01.png')} 〜 slide-${pad(total)}.png`);
console.log(`操作の画像: overview.png（一覧）・presenter.png（発表者の画面）・embedded.png（埋め込み）${hasControls ? '・controls.png（操作パネル）' : ''}`);
if (pdfArg) console.log(`PDF: ${resolve(pdfArg)}（${pdfPages} ページ）`);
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
