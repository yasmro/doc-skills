#!/usr/bin/env node
// 資料の HTML に、「図解多め」（zukai.md）で使うツールチップと、実画面に番号を重ねる見た目を入れる。
// <style id="zukai"> と <script id="zukai-script"> だけを足す。もう一度実行すると入れ直し、none で外す
//
// 使い方: node scripts/apply-zukai.mjs <資料の HTML> [none]
import { readFileSync, writeFileSync } from 'fs';

const [target, mode] = process.argv.slice(2);
if (!target || (mode && mode !== 'none')) {
  console.error('使い方: node scripts/apply-zukai.mjs <資料の HTML> [none]');
  process.exit(2);
}

const style = `<style id="zukai">
[data-tip] { cursor: help; }
svg [data-tip]:hover :is(rect, circle), svg [data-tip]:focus-visible :is(rect, circle) { stroke-width: 3; }
.shotbox { margin: var(--sp-2) 0; padding: var(--sp-3); background: var(--surface); border: 1px solid var(--gray-200); border-radius: 8px; }
.shot { position: relative; }
.shot img { display: block; width: 100%; height: auto; border: 1px solid var(--gray-200); }
.pin { position: absolute; transform: translate(-85%, -85%); width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: var(--key-900); color: var(--surface); border: 2px solid var(--surface); font-size: 14px; font-weight: 700; }
.tipbox { position: fixed; z-index: 50; margin: 0; max-width: 280px; padding: var(--sp-1) var(--sp-2); border-radius: 8px; background: var(--gray-900); color: var(--surface); font-size: 14px; pointer-events: none; }
.tipbox[hidden] { display: none; }
</style>
`;
const script = `<script id="zukai-script">
(() => {
  const box = document.createElement('div');
  box.className = 'tipbox'; box.id = 'zukai-tip'; box.setAttribute('role', 'tooltip'); box.hidden = true;
  let owner = null;
  const hide = () => { box.hidden = true; if (owner) owner.removeAttribute('aria-describedby'); owner = null; };
  const show = (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) return;
    hide();
    // 拡大表示（<dialog>）の中では、dialog の中に置かないと後ろに隠れる
    (t.closest('dialog') || document.body).appendChild(box);
    box.textContent = t.getAttribute('data-tip'); box.hidden = false;
    owner = t; t.setAttribute('aria-describedby', box.id);
    const r = t.getBoundingClientRect();
    box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left + r.width / 2 - box.offsetWidth / 2)) + 'px';
    box.style.top = (r.top > box.offsetHeight + 16 ? r.top - box.offsetHeight - 8 : r.bottom + 8) + 'px';
  };
  for (const el of document.querySelectorAll('[data-tip]')) el.setAttribute('tabindex', '0');
  for (const name of ['mouseover', 'focusin', 'click']) document.addEventListener(name, show);
  for (const name of ['mouseout', 'focusout']) document.addEventListener(name, hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, true);
})();
</script>
`;

const before = readFileSync(target, 'utf8');
let html = before.replace(/<style id="zukai">[\s\S]*?<\/style>\n/, '').replace(/<script id="zukai-script">[\s\S]*?<\/script>\n/, '');
if (mode !== 'none') {
  for (const [tag, block] of [['</head>', style], ['</body>', script]]) {
    const at = html.lastIndexOf(tag);
    if (at < 0) {
      console.error(`${target} に ${tag} がない。template.html から作ったものか確かめること。`);
      process.exit(1);
    }
    html = html.slice(0, at) + block + html.slice(at);
  }
}
if (html !== before) writeFileSync(target, html);
console.log(`図解多めのツールチップと番号の見た目を${mode === 'none' ? '外した' : '入れた'}: ${target}`);
