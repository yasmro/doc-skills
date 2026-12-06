// Magic Move の追加機能の、スライドの中で動く部分。addons/magic-move/build.mjs が、
// @shikijs/magic-move の描く部分（MagicMoveRenderer）のあとに続けて埋め込む。
// 組み立てのときに計算しておいた語の対応（.magic-move-data）を使い、ステップに合わせてコードを動かす。
(() => {
  // build.mjs が小さくした計算の結果を、描く部分が読める形に戻す
  function inflate(raw) {
    const lists = raw.lists.map(list => ({
      tokens: list.map(([content, key, cls]) => {
        const t = { content, key: `t${key}` };
        // 色と太さは、template.html の .t-* の CSS が付ける
        if (cls >= 0) t.htmlClass = raw.classes[cls];
        return t;
      }),
    }));
    const pair = ([a, b]) => ({ from: lists[a], to: lists[b] });
    return { duration: raw.duration, states: raw.states.map(i => lists[i]), fwd: raw.fwd.map(pair), back: raw.back.map(pair) };
  }

  const blocks = [];
  for (const el of document.querySelectorAll('.magic-move')) {
    // 組み立てたあとに足したコンポーネントにはデータがない。そのコンポーネントだけ飛ばし、ほかのコンポーネントは動かす（CSS が最後の状態のコードを見せる）
    const dataEl = el.querySelector(':scope > .magic-move-data');
    if (!dataEl) {
      console.warn('Magic Move: 組み立てていないコンポーネントがある。node addons/magic-move/build.mjs をもう一度実行すること', el);
      continue;
    }
    const data = inflate(JSON.parse(dataEl.textContent));
    // 最後の状態のコードに印を付ける（CSS が、見た目だけ隠して読み上げに残す）
    const steps = el.querySelectorAll(':scope > .magic-move-step');
    steps[steps.length - 1]?.classList.add('is-final');
    const view = document.createElement('pre');
    view.className = 'code magic-move-view';
    view.setAttribute('aria-hidden', 'true'); // 読み上げは、最後の状態の元のコードを使う
    el.append(view);
    el.classList.add('is-ready');
    const renderer = new MagicMoveRenderer(view, { duration: data.duration, containerStyle: false });
    renderer.replace(data.states[0]);
    blocks.push({ el, data, renderer, state: 0 });
  }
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

  // スライドのステップと、コードの状態の番号を合わせる（ステップ 0 が最初のコード）。
  // 動かすのは同じスライドの中でステップが進んだ・戻ったときだけ。スライドを替えたときは、動かさずに合わせる
  let lastIndex = -1;
  function update(slide, index, step, animate) {
    for (const b of blocks) {
      if (!slide.contains(b.el)) continue;
      const offset = Number(b.el.dataset.from || 0); // このステップから動き始める
      show(b, Math.min(Math.max(step - offset, 0), b.data.states.length - 1), animate && index === lastIndex);
    }
    lastIndex = index;
  }
  document.addEventListener('slide-html:change', e => update(e.detail.slide, e.detail.index, e.detail.step, e.detail.animate));

  // 一覧と印刷では、全部のコンポーネントで最後の状態を出す。戻ったら、今のスライドとステップに合わせ直す
  const showLast = () => blocks.forEach(b => show(b, b.data.states.length - 1, false));
  const restore = () => {
    const d = window.slideDeck;
    if (!d) return;
    const slide = document.querySelectorAll('.deck > .slide')[d.index];
    for (const b of blocks) {
      if (slide.contains(b.el)) update(slide, d.index, d.step, false);
      else show(b, 0, false); // ほかのスライドは、最初の状態に戻しておく（入るときに合わせ直す）
    }
  };
  addEventListener('beforeprint', showLast);
  addEventListener('afterprint', restore);
  let overview = false;
  new MutationObserver(() => {
    const now = document.body.classList.contains('is-overview');
    if (now === overview) return;
    overview = now;
    now ? showLast() : restore();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // このスクリプトより先に、最初のスライドが描かれている
  restore();
})();
