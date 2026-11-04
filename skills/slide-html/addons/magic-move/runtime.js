// Magic Move の追加機能の、スライドの中で動く部分。addons/magic-move/build.mjs が、
// @shikijs/magic-move の描く部分（MagicMoveRenderer）のあとに続けて埋め込む。
// 組み立てのときに計算しておいた語の対応（.magic-move-data）を使い、ステップに合わせてコードを動かす。
(() => {
  // build.mjs が小さくした計算の結果を、描く部分が読める形に戻す
  function inflate(raw) {
    const lists = raw.lists.map(list => ({
      tokens: list.map(([content, key, color, htmlStyle]) => {
        const t = { content, key: `t${key}` };
        if (color >= 0) t.color = raw.colors[color];
        if (htmlStyle) t.htmlStyle = htmlStyle;
        return t;
      }),
    }));
    const pair = ([a, b]) => ({ from: lists[a], to: lists[b] });
    return { duration: raw.duration, states: raw.states.map(i => lists[i]), fwd: raw.fwd.map(pair), back: raw.back.map(pair) };
  }

  const blocks = [...document.querySelectorAll('.magic-move')].map(el => {
    const data = inflate(JSON.parse(el.querySelector('.magic-move-data').textContent));
    const view = document.createElement('pre');
    view.className = 'code magic-move-view';
    view.setAttribute('aria-hidden', 'true'); // 読み上げは、元のコード（最後の状態）を使う
    el.append(view);
    el.classList.add('is-ready');
    const renderer = new MagicMoveRenderer(view, { duration: data.duration, containerStyle: false });
    renderer.replace(data.states[0]);
    return { el, data, renderer, state: 0 };
  });
  if (!blocks.length) return;

  function show(b, target, animate) {
    if (target === b.state) return;
    const { fwd, back, states } = b.data;
    b.renderer.options.globalScale = window.slideDeck?.scale ?? 1;
    if (animate && target === b.state + 1) {
      b.renderer.replace(fwd[b.state].from);
      b.renderer.render(fwd[b.state].to);
    } else if (animate && target === b.state - 1) {
      b.renderer.replace(back[target].from);
      b.renderer.render(back[target].to);
    } else {
      b.renderer.replace(states[target]);
    }
    b.state = target;
  }

  // スライドのステップの数と、コードの状態の番号を合わせる（ステップ 0 が最初のコード）
  function update(slide, step, animate) {
    for (const b of blocks) {
      if (!slide.contains(b.el)) continue;
      const offset = Number(b.el.dataset.from || 0); // このステップから動き始める
      show(b, Math.min(Math.max(step - offset, 0), b.data.states.length - 1), animate);
    }
  }
  document.addEventListener('slide-html:change', e => update(e.detail.slide, e.detail.step, e.detail.animate));
  // 一覧と印刷では、最後の状態を出す
  const showLast = () => blocks.forEach(b => show(b, b.data.states.length - 1, false));
  addEventListener('beforeprint', showLast);
  new MutationObserver(() => { if (document.body.classList.contains('is-overview')) showLast(); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // このスクリプトより先に、最初のスライドが描かれている
  const d = window.slideDeck;
  if (d) update(document.querySelectorAll('.deck > .slide')[d.index], d.step, false);
})();
