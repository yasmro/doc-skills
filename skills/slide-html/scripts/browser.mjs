// このファイルは shared/scripts/browser.mjs の写し。直すときは shared の方を直し、リポジトリの直下で npm run build を実行する
// 画像で確かめるスクリプト（report-html の check.mjs・slide-html の check-slides.mjs）が共通で使うモジュール
//   - launchBrowser: 手元の Chrome → Edge → Playwright の Chromium の順に起動する。パッケージやブラウザがなければ、案内を出して終了コード 3 で終わる
//   - isFontRequest: 外から読み込んでよい書体のファイルか（それ以外への通信は止める）
//   - platformFonts: 要素の文字が、実際にどの書体で表示されたか（Chrome の開発者向けの機能で取る）

// 書体の配信元。Google Fonts・rsms.me（Inter）・Adobe Fonts（use.typekit.net と p.typekit.net）は全部を通す。
// jsDelivr は何でも配るので、書体のファイル（Inter の予備の配信元）と、Gen Interface JP の書体の CSS だけを通す
const FONT_HOSTS = ['rsms.me', 'fonts.googleapis.com', 'fonts.gstatic.com', 'use.typekit.net', 'p.typekit.net'];
export function isFontRequest(url) {
  const u = new URL(url);
  if (FONT_HOSTS.includes(u.hostname)) return true;
  // Gen Interface JP（npm の gen-interface-jp）は、書体の CSS も jsDelivr から配る
  if (u.hostname === 'cdn.jsdelivr.net' && /^\/npm\/gen-interface-jp@[^/]+\/cdn\/[^/]+\.css$/.test(u.pathname)) return true;
  return u.hostname === 'cdn.jsdelivr.net' && /\.(woff2?|ttf|otf)$/i.test(u.pathname);
}

export async function launchBrowser(skillRoot) {
  let chromium;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch {
    console.error(`ブラウザを動かすパッケージ（playwright-core）が入っていない。次を実行してから、もう一度実行すること:\n  cd "${skillRoot}" && npm install`);
    console.error('入れられないときは、この確認は飛ばし、出力した HTML を自分のブラウザで開いて目で確かめるよう利用者に頼むこと。');
    process.exit(3);
  }
  for (const opts of [{ channel: 'chrome' }, { channel: 'msedge' }, {}]) {
    try {
      return await chromium.launch({ ...opts, headless: true });
    } catch {}
  }
  console.error('Chrome・Edge・Playwright の Chromium のどれも見つからない。次のどれかをしてから、もう一度実行すること:');
  console.error('  - Google Chrome を入れる');
  console.error(`  - cd "${skillRoot}" && npx playwright-core install chromium （Chromium を入れる。約 150MB）`);
  console.error('どれもできないときは、この確認は飛ばし、出力した HTML を自分のブラウザで開いて目で確かめるよう利用者に頼むこと。');
  process.exit(3);
}

// selector に合う最初の要素の文字の書体を、「名前（Web）」「名前（手元）」の並びで返す。要素がなければ null
export async function platformFonts(cdp, selector) {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) return null;
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  return fonts.length ? fonts.map(f => `${f.familyName}${f.isCustomFont ? '（Web）' : '（手元）'}`).join('、') : null;
}
