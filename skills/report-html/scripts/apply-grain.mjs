#!/usr/bin/env node
// このファイルは shared/scripts/apply-grain.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 資料の HTML に、グレイングラデーション（暗い背景に、ぼかした光の玉と粒子の質感を重ねた背景）を入れる。
// <style id="grain"> の中身だけを替える（色の値と、文字の幅・題名の帯の形の決まり）。色の作り方は grain.mjs。
// report-html と slide-html の両方で使う。<style id="theme"> がある HTML はスライドとみなし、表紙と章の区切りの背景を替える。
// ほかは、題名の帯（<header class="title-band">）の背景を替える
//
// 使い方: node scripts/apply-grain.mjs <資料の HTML> <key か グレイングラデーションの名前 か none> [--dark]
//   例: node scripts/apply-grain.mjs ~/work/review.slides.html key          … 資料のキーカラーから作る（淡い背景）
//       node scripts/apply-grain.mjs ~/work/review.slides.html ruby         … 用意した組を使う
//       node scripts/apply-grain.mjs ~/work/review.slides.html ruby --dark  … 暗い背景にする
//       node scripts/apply-grain.mjs ~/work/review.slides.html none         … 外す
//   背景の明るさ: 標準は淡い背景（白に近い背景に色の玉、文字は黒）。--dark で暗い背景（暗い背景に光の玉、文字は白）。
//   report-html の淡い背景は、明るい配色のときだけ淡く、暗い配色では暗い背景になる。--dark なら、どちらの配色でも暗い
//   一覧: node scripts/apply-grain.mjs --list
//   key で入れたものは、あとで apply-colors.mjs・apply-theme.mjs でキーカラーを替えると、新しいキーカラーで作り直される
import { readFileSync, writeFileSync } from 'fs';
import { PRESETS, ROLES, fromKey, hueFamilies, keyColorOf, putGrain } from './grain.mjs';

const args = process.argv.slice(2);
const tone = args.includes('--dark') ? 'dark' : 'light';
const [target, nameArg] = args.filter(a => a !== '--dark');
if (target === '--list') {
  console.log(`${'key'.padEnd(10)} 標準。資料のキーカラーから作る（色相はキーカラーの 1 系統）`);
  for (const [name, p] of Object.entries(PRESETS)) {
    const n = hueFamilies(p.colors);
    console.log(`${name.padEnd(10)} ${p.about}${n > 1 ? `（色相が ${n} 系統）` : ''}`);
  }
  console.log(`${'none'.padEnd(10)} 外す`);
  process.exit(0);
}
if (!target || !nameArg) {
  console.error('使い方: node scripts/apply-grain.mjs <資料の HTML> <key か グレイングラデーションの名前 か none> [--dark]');
  console.error('一覧: node scripts/apply-grain.mjs --list');
  process.exit(2);
}

const html = readFileSync(target, 'utf8');
const isSlide = /<style id="theme">/.test(html);
let p = null;
if (nameArg === 'key') {
  const key = keyColorOf(html);
  if (!key) {
    console.error(`${target} のキーカラー（${isSlide ? '--primary' : '--key-900'}）が見つからない。template.html から作ったものか確かめること。`);
    process.exit(1);
  }
  p = { about: `キーカラー ${key} から作った`, colors: fromKey(key) };
} else if (nameArg !== 'none') {
  p = PRESETS[nameArg];
  if (!p) {
    console.error(`グレイングラデーション「${nameArg}」がない。node scripts/apply-grain.mjs --list で一覧を見る。`);
    process.exit(1);
  }
}

const next = putGrain(html, p ? nameArg : null, p, tone);
if (next !== html) writeFileSync(target, next);
if (!p) {
  console.log(`グレイングラデーションを外した: ${target}`);
  process.exit(0);
}
console.log(`グレイングラデーション ${nameArg}（${p.about}。${tone === 'light' ? '淡い背景' : '暗い背景'}）を入れた: ${target}`);
console.log(p.colors.map((c, i) => `  ${ROLES[i]}: ${c}`).join('\n'));

const notices = [];
const families = hueFamilies(p.colors);
if (families > 1) notices.push(`色相が ${families} 系統ある。グランドルールの「色は黒と2色だけ」の例外になる（${isSlide ? '表紙と章の区切り' : '題名の帯'}の背景だけ）。利用者に伝える`);
if (!isSlide && !/class="title-band"/.test(html)) notices.push('資料に題名の帯（<header class="title-band">）がない。最初の節の h1.page-title と .meta を、これで囲む（`styling.md` の「題名の帯とグレイングラデーション」）');
if (notices.length) {
  console.log('\n気をつけること:');
  for (const n of notices) console.log(`  - ${n}`);
}
console.log(`\n文字の後ろのコントラスト比は、${isSlide ? 'check-slides.mjs' : 'check.mjs'} が、文字を消して写した画像の明るさで確かめる。`);
