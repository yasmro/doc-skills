#!/usr/bin/env node
// このファイルは shared/scripts/math.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// HTML の中の LaTeX の数式（class="math" の要素）を、SVG にして埋め込む。
//
// 使い方（スキルのフォルダで）:
//   node scripts/math.mjs <HTML>          … 数式を SVG にする。数式を直したら、もう一度実行する（前の SVG は捨てて描き直す）
//   node scripts/math.mjs <HTML> --check  … 書き換えずに、描き直しが要るかだけを調べる（要れば終了コード 1）
//
// HTML の中の書き方（Markdown の $…$ と $$…$$ を、次のように HTML にする。< > & は &lt; &gt; &amp; で書く）:
//   行の中の数式 $E=mc^2$     → <span class="math">E=mc^2</span>
//   独立した行の数式 $$…$$    → <div class="math">\int_0^\pi f\,dx=\pi</div>
//   - 中身は LaTeX だけ。$ で囲まない。MathJax の TeX の全パッケージ（amsmath・cases・boldsymbol・mhchem など）が使える。physics・noundefined・noerrors は外してある（physics は \div などの意味を変える。あとの 2つは誤りを隠す）
//   - 書き換えたあとの要素には、元の LaTeX が data-tex に残る。数式を直すときは、中身ではなく data-tex を直す
//   - コードの中の $ や、数式でない金額の $ は、class="math" を付けないので触らない
//
// 数式は、書体のファイルを使わず、字の形を SVG の線（path）にして埋め込む（MathJax の SVG 出力。fontCache: local）。
// そのため、1ファイルの HTML でも、Artifact でも、印刷や PDF でも、同じ形で出る。色は文字の色（currentColor）を受け継ぐので、
// ダークモードでも読める。大きさは周りの文字に合わせて変わる（単位が ex）。ページにスクリプトは足さない。
// 動かすには、スキルのフォルダで `npm install`（mathjax-full が入る）が要る。入っていなければ、何をすればよいかを出して終了コード 3 で終わる。
// 読めない LaTeX（知らない命令など）があれば、その数式を挙げて、何も書き換えずに終了コード 2 で終わる。
import { readFileSync, realpathSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// class に math がある <span>・<div>。中身（<svg> を含む）に同じタグは入らないので、閉じタグまでで切る
const MATH_RE = /<(span|div)\b([^>]*\bclass\s*=\s*(?:"[^"]*\bmath\b[^"]*"|'[^']*\bmath\b[^']*')[^>]*)>([\s\S]*?)<\/\1>/gi;

const attrValue = (attrs, name) => {
  const m = attrs.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[1] ?? m[2]) : undefined;
};
const withoutAttr = (attrs, name) =>
  attrs.replace(new RegExp(`\\s+${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`, 'i'), '');
const escAttr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// check.mjs と check-slides.mjs が使う。数式の要素のうち、SVG にしていないもの（描き忘れ）を挙げる。MathJax は読み込まない
export function mathProblems(html) {
  const out = [];
  for (const m of html.matchAll(MATH_RE)) {
    if (attrValue(m[2], 'data-tex') === undefined || !m[3].includes('<svg')) {
      out.push(`数式を SVG にしていない（node scripts/math.mjs <HTML> を実行する）: 「${m[3].trim().replace(/\s+/g, ' ').slice(0, 30)}」`);
    }
  }
  return out;
}

async function load(name, skillRoot) {
  try {
    return await import(name);
  } catch {
    console.error(`数式を描くパッケージ（${name}）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
    process.exit(3);
  }
}

async function makeRenderer(skillRoot) {
  const { mathjax } = await load('mathjax-full/js/mathjax.js', skillRoot);
  const { TeX } = await load('mathjax-full/js/input/tex.js', skillRoot);
  const { SVG } = await load('mathjax-full/js/output/svg.js', skillRoot);
  const { liteAdaptor } = await load('mathjax-full/js/adaptors/liteAdaptor.js', skillRoot);
  const { RegisterHTMLHandler } = await load('mathjax-full/js/handlers/html.js', skillRoot);
  const { AllPackages } = await load('mathjax-full/js/input/tex/AllPackages.js', skillRoot);
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  // noundefined・noerrors は、知らない命令や誤りを、エラーにせず赤い文字で出す。誤りに気づけなくなるので外す
  const packages = AllPackages.filter(p => !['physics', 'noundefined', 'noerrors'].includes(p));
  // 数式ごとの id（MJX-1-… など）は、変換のたびに数が進む。ページの中で重ならないよう、1つの document で順に変換する
  const doc = mathjax.document('', {
    InputJax: new TeX({ packages, formatError: (_jax, err) => { throw err; } }),
    OutputJax: new SVG({ fontCache: 'local' }),
  });
  return (tex, display) => {
    const node = doc.convert(tex, { display });
    const svg = adaptor.tags(node, 'svg')[0];
    const html = adaptor.outerHTML(svg);
    // 知らない命令（\foo など）は、例外にならず、エラーの印（merror）が付いた SVG になる。それも読めない数式として扱う
    if (html.includes('data-mml-node="merror"')) {
      const title = html.match(/<title[^>]*>([^<]*)<\/title>/)?.[1];
      throw new Error(title ? `MathJax のエラー: ${title}` : '知らない命令か、書き方の誤りがある');
    }
    return html;
  };
}

async function main() {
  const { decode } = await load('entities', skillRoot());
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const file = args.find(a => !a.startsWith('--'));
  if (!file) {
    console.error('使い方: node scripts/math.mjs <HTML> [--check]');
    process.exit(64);
  }
  const html = readFileSync(file, 'utf8');
  // 数式がなければ、MathJax を読み込まずに終える（読み込みに数秒かかる）
  if (!/class\s*=\s*["'][^"']*\bmath\b/i.test(html)) {
    console.log(`${file}: 数式はない`);
    return;
  }
  const render = await makeRenderer(skillRoot());
  const errors = [];
  let count = 0;
  const out = html.replace(MATH_RE, (whole, tag, attrs, inner) => {
    const rendered = attrValue(attrs, 'data-tex');
    const tex = (rendered !== undefined ? decode(rendered) : decode(inner)).trim();
    const display = tag.toLowerCase() === 'div';
    if (!tex) { errors.push('中身が空の数式がある'); return whole; }
    let svg;
    try {
      svg = render(tex, display);
    } catch (e) {
      errors.push(`${tex}\n    ${String(e.message ?? e).split('\n')[0]}`);
      return whole;
    }
    count++;
    // 読み上げには、元の LaTeX を使う。MathJax の SVG は role="img" だけで名前がないため
    svg = svg.replace('<svg ', `<svg aria-label="${escAttr(tex)}" `);
    const newAttrs = withoutAttr(attrs, 'data-tex') + ` data-tex="${escAttr(tex)}"`;
    return `<${tag}${newAttrs}>${svg}</${tag}>`;
  });
  if (errors.length) {
    console.error(`${file}: 読めない数式が${errors.length}件ある。直してから、もう一度実行すること。`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(2);
  }
  if (checkOnly) {
    if (out !== html) {
      console.error(`${file}: 数式の SVG が古いか、まだ付いていない。node scripts/math.mjs で描き直すこと`);
      process.exit(1);
    }
    console.log(`${file}: 数式 ${count}件は最新`);
    return;
  }
  if (out !== html) writeFileSync(file, out);
  console.log(`${file}: 数式 ${count}件を${out !== html ? '描いた' : '確かめた（変更なし）'}`);
}

function skillRoot() {
  return join(dirname(fileURLToPath(import.meta.url)), '..');
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main();
