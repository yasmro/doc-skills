#!/usr/bin/env node
// スライドの HTML に、テーマ（themes/<名前>.css）を入れる。<style id="theme"> の中身だけを差し替える。
//
// 使い方: node scripts/apply-theme.mjs <スライドの HTML> <テーマの名前 か テーマのファイル>
//   例: node scripts/apply-theme.mjs ~/work/review.slides.html navy-gold
//   テーマの一覧: node scripts/apply-theme.mjs --list
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { refreshGrain } from './grain.mjs';
import { refreshLiquid } from './liquid.mjs';

const themesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes');
const [, , target, themeArg] = process.argv;

if (target === '--list') {
  for (const f of readdirSync(themesDir).filter(f => f.endsWith('.css')).sort()) {
    const head = readFileSync(join(themesDir, f), 'utf8').match(/\/\* @theme (\S+)\n\s*([^\n]*)/);
    console.log(`${f.replace(/\.css$/, '').padEnd(16)} ${head?.[2] ?? ''}`);
  }
  process.exit(0);
}
if (!target || !themeArg) {
  console.error('使い方: node scripts/apply-theme.mjs <スライドの HTML> <テーマの名前 か テーマのファイル>');
  console.error('テーマの一覧: node scripts/apply-theme.mjs --list');
  process.exit(2);
}

const themePath = existsSync(themeArg) ? resolve(themeArg) : join(themesDir, `${themeArg}.css`);
if (!existsSync(themePath)) {
  console.error(`テーマ「${themeArg}」がない。node scripts/apply-theme.mjs --list で一覧を見るか、make-theme.mjs で作る。`);
  process.exit(1);
}
// テーマの頭のコメントに「@extends <テーマ>」とあれば、そのテーマを先に入れ、このファイルをあとに入れる（rim は glass の上に光る縁を重ねる）
const readTheme = (path, seen = []) => {
  if (seen.includes(path)) throw new Error(`テーマの @extends が巡回している: ${[...seen, path].join(' → ')}`);
  const text = readFileSync(path, 'utf8').trim();
  const base = text.match(/^\/\*[\s\S]*?\*\//)?.[0].match(/@extends (\S+)/)?.[1];
  return base ? `${readTheme(join(themesDir, `${base}.css`), [...seen, path])}\n\n${text}` : text;
};
const theme = readTheme(themePath);
const html = readFileSync(target, 'utf8');
const re = /(<style id="theme">)[\s\S]*?(<\/style>)/;
if (!re.test(html)) {
  console.error(`${target} にテーマを入れる場所（<style id="theme">）がない。template.html から作り直したものか確かめること。`);
  process.exit(1);
}
// キーカラーから作ったグレイングラデーション（apply-grain.mjs の key）かリキッドグラデーション（apply-liquid.mjs の key）が入っていれば、
// 新しいテーマのキーカラーで作り直す
const grain = refreshGrain(html.replace(re, (_, a, b) => `${a}\n${theme}\n${b}`));
const liquid = refreshLiquid(grain.html);
const next = liquid.html;
if (next !== html) writeFileSync(target, next);
console.log(`テーマ ${themePath.split('/').pop()} を入れた: ${target}`);
if (grain.changed) console.log(`グレイングラデーション（key）を、キーカラー ${grain.key} で作り直した`);
if (liquid.changed) console.log(`リキッドグラデーション（key）を、キーカラー ${liquid.key} で作り直した`);
