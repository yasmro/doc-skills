// 追加機能 controls（操作パネル）の、スライドの中で動く部分。addons/controls/build.mjs が、
// スライドを動かすスクリプトのあと（</body> の前）に埋め込む。
//   - ポインターを動かすか、画面に触れると出る。3秒そのままにすると消える。開いた直後は出さない
//     （check-slides.mjs が開いた直後に撮る画像に、パネルを写さないため）
//   - スライドを動かすスクリプトは書き換えない。ボタンは、キーを押したときと同じ合図（keydown）を送る
//   - 発表者の画面と、その中の表示（?embed）では作らない。印刷・PDF では、CSS で消す
(() => {
  const d = window.slideDeck;
  const isArtifact = document.documentElement.classList.contains('is-artifact');
  if (!d || document.documentElement.classList.contains('is-frame') || document.body.classList.contains('is-presenter')) return;

  // アイコンは、24×24 の枠に線で描く
  const ICON = {
    prev: 'M14.5 6.5 9 12l5.5 5.5',
    next: 'M9.5 6.5 15 12l-5.5 5.5',
    overview: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z',
    presenter: 'M3.5 5h17v11h-17zM12 16v3.5M8 19.5h8',
    print: 'M7 8.5V4h10v4.5M7 17H4.5V8.5h15V17H17M7 13.5h10V20H7z',
    fullscreen: 'M4.5 9.5v-5h5M14.5 4.5h5v5M19.5 14.5v5h-5M9.5 19.5h-5v-5',
    fullscreenExit: 'M9.5 4.5v5h-5M19.5 9.5h-5v-5M14.5 19.5v-5h5M4.5 14.5h5v5',
  };
  const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;
  const iconButton = (act, label) => `<button type="button" class="deck-controls-icon" data-act="${act}">${svg(act)}<span class="deck-controls-label">${label}</span></button>`;

  // Artifact の中では、別の窓と印刷が使えないので、発表者の画面と印刷のボタンは出さない。
  // 全画面が使えない画面（スマートフォンなど）では、全画面のボタンを出さない
  const bar = document.createElement('nav');
  bar.className = 'deck-controls';
  bar.setAttribute('aria-label', 'スライドの操作');
  bar.dataset.idle = '';
  bar.innerHTML = `
    <button type="button" class="deck-controls-prev" data-act="prev">${svg('prev')}<span>Prev</span></button>
    <button type="button" class="deck-controls-next" data-act="next"><span>Next</span>${svg('next')}</button>
    <span class="deck-controls-divider"></span>
    <span class="deck-controls-count" role="img"><span class="deck-controls-now"></span><span>/ ${d.total}</span></span>
    <span class="deck-controls-divider"></span>
    <div class="deck-controls-hints">
      ${iconButton('overview', '一覧（O）')}
      ${isArtifact ? '' : iconButton('presenter', '発表者の画面（P）') + iconButton('print', '印刷・PDF')}
      ${document.fullscreenEnabled ? iconButton('fullscreen', '全画面（F）') : ''}
      <span class="deck-controls-tip" aria-hidden="true"><span></span></span>
    </div>`;
  document.body.append(bar);
  const $ = sel => bar.querySelector(sel);

  // ---- ボタン: キーを押したときと同じ合図を、スライドを動かすスクリプトに送る ----
  const key = k => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  const acts = {
    prev: () => key('ArrowLeft'), next: () => key('ArrowRight'), overview: () => key('o'),
    presenter: () => key('p'), print: () => print(), fullscreen: () => key('f'),
  };
  bar.addEventListener('click', e => { const b = e.target.closest('button[data-act]'); if (b) acts[b.dataset.act](); });
  // ポインターで押したボタンには、フォーカスを移さない。移すと、そのあとキーでスライドを送ったときに
  // ボタンにフォーカスの枠が出て、パネルが消えなくなる。Tab キーでは、ボタンに移れる
  bar.addEventListener('mousedown', e => e.preventDefault());

  // ---- ページ番号と、前へ・次へが押せるか ----
  const places = Math.max(2, String(d.total).length);
  $('.deck-controls-now').innerHTML = `<span class="deck-controls-digit"><span>${[...'0123456789'].join('\n')}</span></span>`.repeat(places);
  const digits = [...bar.querySelectorAll('.deck-controls-digit > span')];
  function update() {
    [...String(d.index + 1).padStart(places, '0')].forEach((c, k) => digits[k].style.setProperty('--d', c));
    $('.deck-controls-count').setAttribute('aria-label', `${d.index + 1} / ${d.total}`);
    $('[data-act="prev"]').disabled = d.index === 0 && d.step === 0;
    $('[data-act="next"]').disabled = d.index === d.total - 1 && d.step === d.steps[d.index];
  }
  document.addEventListener('slide-html:change', update);
  update();

  // 今のページ番号の色は、テーマのキーカラーの文字（--primary-text）。いちばん暗い背景（黒）の上に置いたパネル
  // （style.css の背景の白 80% で、明るさ 0.604）とのコントラスト比が 4.5:1 に届かないテーマでは、濃いほうの色にする。
  // 色は 1px のキャンバスに塗ってから RGB で読む。テーマが oklch などで書いてあると、getComputedStyle は
  // rgb() ではなくその書き方のまま返すため
  const now = $('.deck-controls-now');
  const rgb = (() => {
    try {
      const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = getComputedStyle(now).color;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    } catch { return null; }
  })();
  const luminance = rgb && rgb
    .reduce((sum, v, i) => { const c = v / 255; return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); }, 0);
  if (rgb && (0.604 + 0.05) / (luminance + 0.05) < 4.5) now.style.color = 'var(--primary-dark, var(--controls-ink))';

  // ---- ボタンの説明（吹き出し）----
  const tip = $('.deck-controls-tip');
  let tipFor = null;
  function showTip(b) {
    const label = b.querySelector('.deck-controls-label');
    const r = b.getBoundingClientRect();
    // 出ていないところから出すときは、前の位置から動かさない
    if (!tipFor) tip.style.transition = 'none';
    tip.firstElementChild.textContent = label.textContent;
    tip.style.left = `${r.left + r.width / 2 - tip.parentElement.getBoundingClientRect().left}px`;
    tip.style.width = `${label.offsetWidth}px`;
    if (!tipFor) { tip.offsetWidth; tip.style.transition = ''; }
    tipFor = b;
    tip.classList.add('is-on');
  }
  function hideTip() { tipFor = null; tip.classList.remove('is-on'); }
  bar.querySelectorAll('.deck-controls-icon').forEach(b => {
    b.addEventListener('pointerenter', () => showTip(b));
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) showTip(b); });
  });
  $('.deck-controls-hints').addEventListener('pointerleave', hideTip);
  $('.deck-controls-hints').addEventListener('focusout', hideTip);

  // ---- 一覧と全画面の、今の状態をボタンに出す ----
  const overview = $('[data-act="overview"]');
  const showOverview = () => overview.setAttribute('aria-pressed', document.body.classList.contains('is-overview'));
  new MutationObserver(showOverview).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  showOverview();
  document.addEventListener('fullscreenchange', () => {
    const b = $('[data-act="fullscreen"]');
    if (!b) return;
    const on = !!document.fullscreenElement;
    b.querySelector('path').setAttribute('d', on ? ICON.fullscreenExit : ICON.fullscreen);
    b.querySelector('.deck-controls-label').textContent = on ? '全画面を終了（F）' : '全画面（F）';
    if (tipFor === b) showTip(b);
  });

  // ---- 3秒そのままにすると消す。ポインターが上にある間は消さない ----
  const canHover = matchMedia('(hover: hover)');
  let timer;
  function wake() {
    delete bar.dataset.idle;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (canHover.matches && bar.matches(':hover')) return;
      bar.dataset.idle = '';
      hideTip();
    }, 3000);
  }
  addEventListener('pointermove', wake, true);
  addEventListener('pointerdown', wake, true);
  bar.addEventListener('pointerleave', wake);
})();
