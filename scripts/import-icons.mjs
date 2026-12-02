#!/usr/bin/env node
// Material Symbols（Google のアイコン。Apache License 2.0）のうち、資料でよく使うものだけを取り出し、shared/scripts/icons-data.mjs に書き出す。
// icons.mjs（HTML にアイコンを入れる）と chart.mjs（図のノードにアイコンを置く）は、このファイルからアイコンを読む。
// 形は Outlined・太さ 300・塗りなし（デジタル庁のアイコンの手引きが、Web で足りないアイコンに勧める形）。
//
// 使い方（リポジトリの直下で）:
//   1. 空のフォルダで npm pack @material-symbols/svg-300 を実行し、できた .tgz を展開する（package/ ができる）
//      （このパッケージは Google ではなく有志が作っている。Google は npm での配布をやめている）
//   2. node scripts/import-icons.mjs <展開した package フォルダ>
//   3. npm run build で、各スキルに写す
// 使うアイコンを足すときは、下の ICONS に Material Symbols の名前を足して、もう一度実行する。
// 名前は https://fonts.google.com/icons で探せる（Material Symbols・Outlined の名前。空白は _ にする）。
//
// 取り出すときは、<path> の d だけを使う。<path> 以外の要素・属性があれば、取り出さずに止める
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [dir] = process.argv.slice(2);
if (!dir) {
  console.error('使い方: node scripts/import-icons.mjs <展開した @material-symbols/svg-300 の package フォルダ>');
  process.exit(2);
}
const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
if (pkg.name !== '@material-symbols/svg-300') {
  console.error(`@material-symbols/svg-300 のフォルダではない（package.json の name が ${pkg.name}）`);
  process.exit(1);
}

// 使うアイコン。分け方は一覧のページ（examples/icons.html）の見出しになる
const ICONS = {
  '補足と注意': ['info', 'warning', 'error', 'help', 'check_circle', 'cancel', 'lightbulb', 'priority_high', 'report', 'block'],
  '人と組織': ['person', 'group', 'groups', 'diversity_3', 'person_add', 'manage_accounts', 'how_to_reg', 'support_agent', 'engineering', 'badge',
    'corporate_fare', 'apartment', 'domain', 'store', 'factory', 'account_balance', 'handshake', 'school'],
  '機器とシステム': ['computer', 'desktop_windows', 'laptop_mac', 'mobile', 'tablet_mac', 'dns', 'storage', 'database', 'cloud', 'cloud_upload',
    'cloud_download', 'backup', 'router', 'wifi', 'lan', 'terminal', 'code', 'data_object', 'api', 'memory', 'deployed_code', 'print', 'qr_code',
    'sensors', 'smart_toy', 'bug_report', 'apps'],
  '書類とデータ': ['description', 'article', 'draft', 'folder', 'inventory_2', 'receipt_long', 'assignment', 'library_books', 'menu_book',
    'note_alt', 'edit_note', 'fact_check', 'checklist', 'rule', 'approval', 'table_chart', 'bar_chart', 'pie_chart', 'monitoring',
    'analytics', 'query_stats', 'dashboard', 'timeline'],
  '連絡': ['mail', 'chat', 'forum', 'call', 'notifications', 'campaign', 'send', 'share', 'link', 'feedback', 'contact_support', 'help_center', 'quiz'],
  '時間': ['schedule', 'calendar_month', 'event', 'timer', 'hourglass', 'update', 'history'],
  'お金': ['payments', 'currency_yen', 'savings', 'account_balance_wallet', 'credit_card', 'request_quote', 'shopping_cart', 'sell',
    'trending_up', 'trending_down', 'trending_flat'],
  '守り': ['lock', 'lock_open', 'key', 'shield', 'security', 'verified_user', 'admin_panel_settings', 'fingerprint', 'visibility', 'login', 'logout'],
  '操作と作業': ['search', 'filter_alt', 'settings', 'build', 'construction', 'edit', 'add', 'delete', 'upload', 'download', 'sync', 'sync_alt',
    'autorenew', 'swap_horiz', 'compare_arrows', 'check', 'close', 'done_all', 'task_alt', 'verified', 'published_with_changes'],
  '考えと目標': ['psychology', 'science', 'flag', 'target', 'speed', 'bolt', 'rocket_launch', 'star', 'thumb_up', 'eco', 'recycling',
    'extension', 'hub', 'account_tree', 'schema', 'category', 'label', 'workspaces'],
  '場所と移動': ['home', 'meeting_room', 'door_front', 'location_on', 'map', 'public', 'language', 'local_shipping', 'flight', 'train'],
  '健康と暮らし': ['health_and_safety', 'medical_services', 'accessibility_new'],
};

const names = Object.values(ICONS).flat();
const dup = names.filter((n, i) => names.indexOf(n) !== i);
if (dup.length) {
  console.error(`ICONS に同じ名前が 2 度ある: ${[...new Set(dup)].join('・')}`);
  process.exit(1);
}

const out = {};
for (const [group, list] of Object.entries(ICONS)) {
  for (const name of list) {
    const path = join(dir, 'outlined', `${name}.svg`);
    if (!existsSync(path)) {
      console.error(`アイコンが見つからない: outlined/${name}.svg（名前が違うか、パッケージの版で名前が変わった可能性がある）`);
      process.exit(1);
    }
    const src = readFileSync(path, 'utf8').trim();
    const m = src.match(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="48" height="48" viewBox="0 -960 960 960">((?:<path d="[^"]+"\/>)+)<\/svg>$/);
    if (!m) {
      console.error(`アイコンの形が、思っていたもの（48px・viewBox 0 -960 960 960・<path d> だけ）と違う: outlined/${name}.svg`);
      process.exit(1);
    }
    out[name] = { group, d: [...m[1].matchAll(/<path d="([^"]+)"\/>/g)].map(p => p[1]).join(' ') };
  }
}

const license = readFileSync(join(dir, 'LICENSE'), 'utf8').trim();
if (!/^Apache License\s+Version 2\.0/.test(license.replace(/^\s+/, ''))) {
  console.error('LICENSE が Apache License 2.0 ではない。取り出す前に、ライセンスを確かめる');
  process.exit(1);
}

const body = `// Material Symbols（Outlined・太さ 300・塗りなし）から、資料でよく使うものだけを取り出したもの。
// 取り出し元: npm の ${pkg.name}@${pkg.version}（https://fonts.google.com/icons と同じアイコン。Google LLC・Apache License 2.0）
// 足すときは scripts/import-icons.mjs の ICONS に足して、もう一度取り出す（このファイルは手で直さない）
// 形: { 名前: { group: 一覧のページの見出し, d: <path> の d（viewBox は 0 -960 960 960） } }
export const ICONS_SOURCE = '${pkg.name}@${pkg.version}';
export const ICONS_VIEWBOX = '0 -960 960 960';
export const ICONS = ${JSON.stringify(out, null, 0).replace(/\},"/g, '},\n  "')};
// アイコンを入れた HTML に、コメントで 1 回だけ入れるライセンスの全文（Apache License 2.0 の 4 (a)「写しを渡す」）
export const ICONS_LICENSE = ${JSON.stringify(license)};
`;
writeFileSync(join(root, 'shared/scripts/icons-data.mjs'), body);
console.log(`shared/scripts/icons-data.mjs に ${names.length} 個のアイコンを書き出した（${(body.length / 1024).toFixed(0)}KB）`);
