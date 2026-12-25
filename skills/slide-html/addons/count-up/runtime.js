// 追加機能 count-up（数字の数え上がりと、線が描かれる動き）の、スライドの中で動く部分。addons/count-up/build.mjs が、
// スライドを動かすスクリプトのあと（</body> の前）に埋め込む。
//   - スライドを開くたびに、1回だけ動いて止まる。同じスライドの中でステップを進めても、動かし直さない。
//     ステップで出す所（[data-step]）の中のものは、出たときに動かす
//   - 動かすもの: 数字（.kpi-value）は 0 から数え上げる。折れ線グラフ（.figure.chart）の線は、左から描く。
//     進み具合の線（ol.progress）・内訳の横棒（ul.breakdown）・メーターの塗り（ul.meters）は、style.css が左から伸ばす（ここでは class を付けるだけ）
//   - スライドの中身は書き換えない。数字は、動いている間だけ文字を替え、終わったら元の文字に戻す
//   - 動きを減らす設定（prefers-reduced-motion）・一覧・印刷・PDF・発表者の画面では動かさず、はじめから書いたとおりの値を出す
(() => {
  const d = window.slideDeck;
  if (!d || document.documentElement.classList.contains('is-frame') || document.body.classList.contains('is-presenter')) return;

  const DELAY = 250;   // スライドが切り替わる動きが落ち着くまで待つ
  const COUNT = 900;   // 数字を数え上げる時間
  const DRAW = 1100;   // グラフの線を描く時間
  const ease = t => 1 - (1 - t) ** 3;
  const slides = [...document.querySelectorAll('.deck > .slide')];
  const TARGETS = '.kpi-value, .figure.chart svg, ol.progress, ul.breakdown, ul.meters';

  // ---- 数字。先頭の文字（「1,284」「$61」「3.75」）と、小さく出す小数（small.kpi-decimal の「.9」）を読む ----
  function readNumber(el) {
    const node = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && /\d/.test(n.textContent));
    const m = node?.textContent.match(/^(\D*?)(\d[\d,]*)(?:\.(\d+))?(\D*)$/);
    if (!m) return null; // 数として読めない書き方（「3〜5」など）は、動かさない
    const small = el.querySelector(':scope > small.kpi-decimal');
    const smallFrac = small?.textContent.match(/^\.(\d+)$/)?.[1];
    if (small && !smallFrac) return null;
    const frac = m[3] ?? smallFrac ?? '';
    const target = Number(`${m[2].replace(/,/g, '')}.${frac || 0}`);
    if (!Number.isFinite(target)) return null;
    return {
      node, small, target, digits: frac.length, grouped: m[2].includes(','), inNode: m[3] != null,
      prefix: m[1], suffix: m[4], finalNode: node.textContent, finalSmall: small?.textContent,
    };
  }
  function writeNumber(n, value) {
    const [int, frac] = value.toFixed(n.digits).split('.');
    const shown = n.grouped ? int.replace(/\B(?=(\d{3})+$)/g, ',') : int;
    n.node.textContent = n.prefix + shown + (n.inNode ? `.${frac}` : '') + n.suffix;
    if (n.small) n.small.textContent = `.${frac}`;
  }

  // ---- 動いているものの一覧。止めるときは、書いたとおりの値に戻す ----
  const running = new Set();
  function countUp(el) {
    const n = readNumber(el);
    if (!n) return;
    writeNumber(n, 0);
    const job = { stop() { cancelAnimationFrame(job.raf); clearTimeout(job.timer); n.node.textContent = n.finalNode; if (n.small) n.small.textContent = n.finalSmall; running.delete(job); } };
    running.add(job);
    job.timer = setTimeout(() => {
      const start = performance.now();
      const tick = now => {
        const t = Math.min((now - start) / COUNT, 1);
        if (t >= 1) return job.stop();
        writeNumber(n, n.target * ease(t));
        job.raf = requestAnimationFrame(tick);
      };
      job.raf = requestAnimationFrame(tick);
    }, DELAY);
  }
  function drawLines(svg) {
    for (const line of svg.querySelectorAll('path, polyline')) {
      const cs = getComputedStyle(line);
      // 塗りのない実線だけ（系列の線）。点線と、塗った形（棒・点）は動かさない
      if (cs.fill !== 'none' || cs.strokeDasharray !== 'none' || !line.getTotalLength) continue;
      const len = line.getTotalLength();
      if (!(len > 0)) continue;
      const anim = line.animate(
        [{ strokeDasharray: `${len}`, strokeDashoffset: len }, { strokeDasharray: `${len}`, strokeDashoffset: 0 }],
        { duration: DRAW, delay: DELAY, easing: 'cubic-bezier(0.3, 0.6, 0.2, 1)', fill: 'backwards' });
      const job = { stop() { anim.cancel(); running.delete(job); } };
      running.add(job);
      anim.finished.then(() => running.delete(job), () => {});
    }
  }
  function grow(el) {
    [...el.children].forEach((li, i) => li.style.setProperty('--count-up-i', i));
    el.classList.remove('is-counting');
    void el.offsetWidth; // class を付け直して、CSS の動きを頭から始める
    el.classList.add('is-counting');
  }
  const stopAll = () => {
    [...running].forEach(job => job.stop());
    document.querySelectorAll('.is-counting').forEach(el => el.classList.remove('is-counting'));
  };

  // ---- スライドを開いたとき・ステップで出たときに、まだ動かしていないものを動かす ----
  let lastIndex = -1;
  let played = new Set();
  function update(slide, index, animate) {
    if (index !== lastIndex) { stopAll(); played = new Set(); lastIndex = index; }
    if (!animate || document.body.classList.contains('is-overview') || matchMedia('print').matches) return;
    for (const el of slide.querySelectorAll(TARGETS)) {
      if (played.has(el) || el.closest('[data-step]:not(.is-shown)')) continue;
      played.add(el);
      if (el.matches('.kpi-value')) countUp(el);
      else if (el.matches('svg')) drawLines(el);
      else grow(el);
    }
  }
  document.addEventListener('slide-html:change', e => update(e.detail.slide, e.detail.index, e.detail.animate));

  // 一覧と印刷では、動きを止めて、書いたとおりの値を出す
  addEventListener('beforeprint', stopAll);
  new MutationObserver(() => { if (document.body.classList.contains('is-overview')) stopAll(); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // このスクリプトより先に、最初のスライドが描かれている。開いたスライドも動かす
  update(slides[d.index], d.index, !matchMedia('(prefers-reduced-motion: reduce)').matches);
})();
