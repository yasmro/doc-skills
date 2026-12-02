// このファイルは shared/scripts/bg-contrast.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 背景が画像やグラデーションの所（グレイングラデーションの表紙・章の区切り・題名の帯）で、文字と、その後ろの背景のコントラスト比を測る。
// report-html の check.mjs と、slide-html の check-slides.mjs が使う。背景の色を CSS から読めないので、画像に写して測る。
//   1. 箱の中の、文字を直に持つ要素ごとに、文字の色と、文字が実際にある範囲（行ごとの箱）を取り、文字を透明にする
//   2. 箱を画像に写す（文字のない、背景だけの画像）
//   3. 画像を 4px 四方ごとの平均に縮め（粒子の質感の細かい明暗をならす）、中心が文字の範囲に入る所のうち、文字の色から最も遠い明るさの所を、
//      背景の色とみなす（白い文字なら最も明るい所、黒い文字なら最も暗い所）
//   バッジやコードのように、文字のすぐ後ろに塗りつぶしの背景（透けていない background-color）があるものは、画像ではなく、その背景の色で測る
//   4. 文字を元に戻す
import { contrast, luminance } from './theme-lib.mjs';

// 戻り値: [{ text, fg: [r, g, b], bg: [r, g, b], ratio }]。箱がなければ空
export async function contrastOverImage(page, boxSelector, { block = 4 } = {}) {
  const found = await page.evaluate(sel => {
    const box = document.querySelector(sel);
    if (!box) return null;
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    // 色を [r, g, b, a] にする（oklch() などの書き方も、キャンバスに塗って読む）
    const rgba = c => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const b = box.getBoundingClientRect();
    const items = [];
    for (const el of [box, ...box.querySelectorAll('*')]) {
      if (el.closest('svg, script, style, template')) continue;
      const texts = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
      if (!texts.length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      // 透明度は、箱までの親の opacity を掛け合わせる
      let opacity = 1;
      for (let e = el; e && e !== box.parentElement; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      if (opacity === 0) continue;
      const rects = [];
      for (const t of texts) {
        const range = document.createRange();
        range.selectNodeContents(t);
        for (const r of range.getClientRects()) if (r.width && r.height) rects.push([r.left - b.left, r.top - b.top, r.width, r.height]);
      }
      if (!rects.length) continue;
      const [r, g, bl, a] = rgba(cs.color);
      // 文字のすぐ後ろの塗りつぶしの背景（箱より内側の要素のもの）
      let solid = null;
      for (let e = el; e && e !== box; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor);
        if (c[3] >= 0.99) { solid = c.slice(0, 3); break; }
      }
      items.push({ text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 24), fg: [r, g, bl], alpha: a * opacity, rects, solid });
    }
    const hide = document.createElement('style');
    hide.id = '__bg-contrast-hide';
    hide.textContent = `${sel}, ${sel} * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }`;
    document.head.append(hide);
    return { box: { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height }, items };
  }, boxSelector);
  if (!found || !found.items.length) return [];
  await page.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))));
  const png = await page.screenshot({ clip: found.box, fullPage: true });
  const measured = await page.evaluate(async ([src, items, block]) => {
    document.getElementById('__bg-contrast-hide')?.remove();
    const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = src; });
    const w = Math.max(1, Math.round(img.width / block)), h = Math.max(1, Math.round(img.height / block));
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const lum = (r, g, b) => [r, g, b].reduce((s, v, i) => { const c = v / 255; return s + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); }, 0);
    return items.map(it => {
      let hi = null, lo = null;
      if (it.solid) return { ...it, hi: it.solid, lo: it.solid };
      for (const [x, y, rw, rh] of it.rects) {
        // 中心が文字の範囲に入る所だけを使う（隣のバッジやコードの背景を拾わないため）
        for (let cy = Math.max(0, Math.ceil(y / block - 0.5)); cy < Math.min(h, Math.ceil((y + rh) / block - 0.5)); cy++) {
          for (let cx = Math.max(0, Math.ceil(x / block - 0.5)); cx < Math.min(w, Math.ceil((x + rw) / block - 0.5)); cx++) {
            const k = (cy * w + cx) * 4, c = [d[k], d[k + 1], d[k + 2]], l = lum(...c);
            if (!hi || l > hi.l) hi = { c, l };
            if (!lo || l < lo.l) lo = { c, l };
          }
        }
      }
      return { ...it, hi: hi?.c, lo: lo?.c };
    });
  }, [`data:image/png;base64,${png.toString('base64')}`, found.items, block]);
  return measured.filter(m => m.hi).map(m => {
    // 文字が背景より明るければ、背景の最も明るい所で測る（暗ければ、最も暗い所）
    const light = luminance(m.fg) > (luminance(m.hi) + luminance(m.lo)) / 2;
    const bg = light ? m.hi : m.lo;
    // 透けている文字は、背景の色と混ぜた色で測る
    const fg = m.fg.map((v, i) => Math.round(v * m.alpha + bg[i] * (1 - m.alpha)));
    return { text: m.text, fg, bg, ratio: contrast(fg, bg) };
  });
}
