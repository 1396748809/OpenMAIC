import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const STAGE = process.argv[2] || 'stage-IXrUFDOvkdMf';
const BASE = process.argv[3] || 'http://127.0.0.1:3000';
const OUT_DIR = 'D:/openmaic-service/out';

const env = fs.readFileSync('D:/OpenMAIC/.env.local', 'utf8');
const code = env.match(/^\s*ACCESS_CODE\s*=\s*(.+)$/m)[1].trim();

// The owner's own session, minted the same way the access-code route mints it.
const ts = Date.now().toString();
const accessToken = `${ts}.${crypto.createHmac('sha256', code).update(ts).digest('hex')}`;

fs.mkdirSync(OUT_DIR, { recursive: true });

// A browser already on this machine, when the revision Playwright expects has
// not been downloaded: another project's headless shell speaks the same
// protocol closely enough for a page render and one download.
const SHELL =
  process.env.PLAYWRIGHT_SHELL ||
  path.join(
    process.env.LOCALAPPDATA || '',
    'ms-playwright',
    'chromium_headless_shell-1255',
    'chrome-headless-shell-win64',
    'chrome-headless-shell.exe',
  );
const browser = await chromium.launch(
  fs.existsSync(SHELL) ? { headless: true, executablePath: SHELL } : { headless: true },
);
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
await context.addCookies([
  { name: 'openmaic_access', value: accessToken, domain: '127.0.0.1', path: '/' },
]);
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log('[page error]', msg.text().slice(0, 200));
});

console.log('opening', `${BASE}/classroom/${STAGE}`);
await page.goto(`${BASE}/classroom/${STAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 });

// Wait until the course itself has rendered: its first scene title shows up.
await page.waitForSelector('text=什么是插件化与热更新', { timeout: 120000 }).catch(() => {});
console.log('title:', (await page.title()).slice(0, 80));

// The export control, then the variant the product recommends.
// The export control is an icon button: its label lives in aria-label, not in
// any visible text. It opens a menu whose first item, "导出 PPTX", opens the
// two variants (with placeholders / slides only).
const exportButton = page.locator('[aria-label="导出 PPTX"]').first();
await exportButton.waitFor({ state: 'visible', timeout: 120000 });
console.log('export control visible');
await exportButton.click();

const pptxItem = page.locator('[role="menuitem"]', { hasText: '导出 PPTX' }).first();
await pptxItem.waitFor({ state: 'visible', timeout: 60000 });
console.log('menu open; choosing 导出 PPTX');
await pptxItem.click();

const withPlaceholders = page.getByText('含占位页（推荐）', { exact: false }).first();
await withPlaceholders.waitFor({ state: 'visible', timeout: 60000 });
console.log('choosing: 含占位页（推荐）');

const downloadPromise = page.waitForEvent('download', { timeout: 300000 });
await withPlaceholders.click();
const download = await downloadPromise;

const suggested = download.suggestedFilename() || `openmaic-${STAGE}.pptx`;
const target = path.join(OUT_DIR, suggested.replace(/[\\/:*?"<>|]/g, '_'));
await download.saveAs(target);
const size = fs.statSync(target).size;
const sha = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex').toUpperCase();
console.log('saved   :', target);
console.log('bytes   :', size);
console.log('sha256  :', sha);

await browser.close();
