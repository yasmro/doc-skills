#!/usr/bin/env node
// このファイルは shared/scripts/apply-liquid.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// スライドの HTML の表紙と章の区切りに、リキッドグラデーション（暗い背景に、色の光が霧のようににじんで広がる背景）を入れる。
// グレイングラデーション（apply-grain.mjs）と同じ <style id="grain"> の中身を替えるので、スライドに入るのはどちらか 1 つ。色の作り方は liquid.mjs。
// slide-html だけで使う（report-html の題名の帯には入れない）
//
// 使い方: node scripts/apply-liquid.mjs <スライドの HTML> <key か リキッドグラデーションの名前 か none> [--rise か --fall]
//   例: node scripts/apply-liquid.mjs ~/work/review.slides.html key          … 資料のキーカラーから作る（形は rise）
//       node scripts/apply-liquid.mjs ~/work/review.slides.html key --fall   … 形を fall にする
//       node scripts/apply-liquid.mjs ~/work/review.slides.html aurora       … 用意した組を使う（形は、その組の形）
//       node scripts/apply-liquid.mjs ~/work/review.slides.html none         … 外す
//   形: rise は、上が暗く、下から色が立ちのぼる（光は右寄りの弧の縁で終わる）。fall は、右上が明るく、左下へ暗く沈む。
//   どちらも背景は暗く、文字は白。スライドを開くと、光が一度だけ流れて止まる（動きを減らす設定・PDF・印刷・一覧では、止まったあとの形）
//   一覧: node scripts/apply-liquid.mjs --list
//   key で入れたものは、あとで apply-colors.mjs・apply-theme.mjs でキーカラーを替えると、新しいキーカラーで作り直される
import { readFileSync, writeFileSync } from 'fs';
import { hueFamilies, keyColorOf } from './grain.mjs';
import { PRESETS, ROLES, SHAPES, keySet, putLiquid } from './liquid.mjs';

const args = process.argv.slice(2);
const shapeArg = SHAPES.find(s => args.includes(`--${s}`));
const [target, nameArg] = args.filter(a => !SHAPES.some(s => a === `--${s}`));
if (target === '--list') {
  console.log(`${'key'.padEnd(10)} 標準。資料のキーカラーから作る（形は rise。--fall で fall）`);
  for (const [name, p] of Object.entries(PRESETS)) {
    const n = hueFamilies(p.colors);
    console.log(`${name.padEnd(10)} ${p.shape}  ${p.about}${n > 1 ? `（色相が ${n} 系統）` : ''}`);
  }
  console.log(`${'none'.padEnd(10)} 外す`);
  process.exit(0);
}
if (!target || !nameArg) {
  console.error('使い方: node scripts/apply-liquid.mjs <スライドの HTML> <key か リキッドグラデーションの名前 か none> [--rise か --fall]');
  console.error('一覧: node scripts/apply-liquid.mjs --list');
  process.exit(2);
}

const html = readFileSync(target, 'utf8');
if (!/<style id="theme">/.test(html)) {
  console.error(`${target} はスライドではない（<style id="theme"> がない）。リキッドグラデーションは、slide-html の表紙と章の区切りにだけ入れる。`);
  console.error('report-html の題名の帯には、グレイングラデーション（apply-grain.mjs）を使う。');
  process.exit(1);
}
let p = null;
if (nameArg === 'key') {
  const key = keyColorOf(html);
  if (!key) {
    console.error(`${target} のキーカラー（--primary）が見つからない。template.html から作ったものか確かめること。`);
    process.exit(1);
  }
  p = keySet(key, shapeArg ?? 'rise');
} else if (nameArg !== 'none') {
  p = PRESETS[nameArg];
  if (!p) {
    console.error(`リキッドグラデーション「${nameArg}」がない。node scripts/apply-liquid.mjs --list で一覧を見る。`);
    process.exit(1);
  }
  if (shapeArg) p = { ...p, shape: shapeArg };
}

const next = putLiquid(html, p ? nameArg : null, p);
if (next !== html) writeFileSync(target, next);
if (!p) {
  console.log(`リキッドグラデーションを外した: ${target}`);
  process.exit(0);
}
console.log(`リキッドグラデーション ${nameArg}（${p.about}。形は ${p.shape}）を入れた: ${target}`);
console.log(p.colors.map((c, i) => `  ${ROLES[i]}: ${c}`).join('\n'));

const notices = [];
const families = hueFamilies(p.colors);
if (families > 1) notices.push(`色相が ${families} 系統ある。グランドルールの「色は黒と2色だけ」の例外になる（表紙と章の区切りの背景だけ）。利用者に伝える`);
if (notices.length) {
  console.log('\n気をつけること:');
  for (const n of notices) console.log(`  - ${n}`);
}
console.log(`\n文字の後ろのコントラスト比は、check-slides.mjs が、文字を消して写した画像の明るさで確かめる。`);
