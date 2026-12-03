#!/usr/bin/env node
// このファイルは shared/scripts/make-palette.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 好きな 1 色から、カラーパレット（palettes/<名前>.json）を作る。会社の色などをキーカラーにしたいときに使う。
// 明るい配色と暗い配色の段階（50〜1000）を計算し、コントラスト比を確かめる。計算の仕方は palette.mjs の fromKey。
//
// 使い方:
//   node scripts/make-palette.mjs --name <名前> --key <色> [--about "<説明>"] [--out <ファイル>] [--force]
//   例: node scripts/make-palette.mjs --name brand --key "oklch(48.35% 0.0669 177.29)" --about "会社の色（深緑）"
//       node scripts/make-palette.mjs --name brand --key "#2e6b5e"（16 進数でもよい。作る色は OKLCH で書く）
//
//   --name   英小文字・数字・ハイフン。用意したカラーパレット（apply-colors.mjs --list）と同じ名前は使えない
//   --key    キーカラーにしたい色（oklch(L% C H) か #rrggbb）。文字に薄すぎる色は、4.5:1 に届くまで暗くして使う（そのことを知らせる）。
//            sRGB の色域の外の oklch() は、色相と明るさを保って彩度を下げて使う（そのことを知らせる）
//   --out    既定は、このスキルの palettes/<名前>.json。既にあれば上書きしない（--force で上書き）
//
// 作ったカラーパレットは、node scripts/apply-colors.mjs <資料の HTML> <名前> で入れる。
// もう一方のスキル（report-html と slide-html）でも使うときは、apply-colors.mjs にファイルのパスを渡すか、同じコマンドでもう一度作る。
// コントラスト比が 4.5:1 に届かない組み合わせがあれば、一覧にして終了コード 1 で終わる（ファイルは書かない）
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { PRESETS, STEPS, contrastPairs, fromKey } from './palette.mjs';
import { isColor } from './theme-lib.mjs';

const palettesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'palettes');
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const name = opt('name');
const key = opt('key');
if (!name || !key) {
  console.error('使い方: node scripts/make-palette.mjs --name <名前> --key <色> [--about "<説明>"] [--out <ファイル>] [--force]');
  process.exit(2);
}
if (!/^[a-z0-9-]+$/.test(name)) { console.error('名前は、英小文字・数字・ハイフンだけにする（例: brand）'); process.exit(2); }
if (name === 'default' || PRESETS[name]) { console.error(`「${name}」は用意したカラーパレットと同じ名前なので使えない。別の名前にする`); process.exit(2); }
if (!isColor(key)) { console.error(`--key は oklch(L% C H) か #rrggbb の形で書く（${key}）`); process.exit(2); }
const out = resolve(opt('out') ?? join(palettesDir, `${name}.json`));

const { palette, notes, warnings } = fromKey(key);
palette.about = opt('about') ?? `${key.toLowerCase()} から作ったカラーパレット`;

console.log('作った色（明るい配色 / 暗い配色）:');
for (const s of STEPS) console.log(`  ${s.padStart(4)}: ${palette.light[s]} / ${palette.dark[s]}`);
console.log('\nコントラスト比（4.5:1 以上が必要）:');
const pairs = contrastPairs(palette);
for (const c of pairs) console.log(`  ${c.ratio >= 4.5 ? '○' : '×'} ${c.label}: ${c.fg} / ${c.bg} = ${c.ratio.toFixed(2)}:1`);
if (warnings.length) {
  console.log('\n気をつけること:');
  for (const w of warnings) console.log(`  - ${w}`);
}
if (notes.length) {
  console.log('\n自動で決めたこと:');
  for (const n of notes) console.log(`  - ${n}`);
}
const failed = pairs.filter(c => c.ratio < 4.5);
if (failed.length) {
  console.error('\nコントラスト比が足りない組み合わせがあるので、カラーパレットのファイルは書かなかった。--key の色を変えること。');
  process.exit(1);
}
if (existsSync(out) && !args.includes('--force')) {
  console.error(`\n${out} は既にある。上書きするときは --force を付ける。`);
  process.exit(1);
}
const made = `make-palette.mjs ${args.filter(a => a !== '--force').map(a => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ name, about: palette.about, key: key.toLowerCase(), made, light: palette.light, dark: palette.dark }, null, 2)}\n`);
console.log(`\nカラーパレットを書いた: ${out}`);
console.log(`資料に入れる: node scripts/apply-colors.mjs <資料の HTML> ${out === resolve(join(palettesDir, `${name}.json`)) ? name : out}`);
