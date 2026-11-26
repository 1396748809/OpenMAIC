import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT = 'D:/openmaic-service/out';
const code = fs.readFileSync('D:/OpenMAIC/.env.local', 'utf8').match(/^\s*ACCESS_CODE\s*=\s*(.+)$/m)[1].trim();
const ts = Date.now().toString();
const token = `${ts}.${crypto.createHmac('sha256', code).update(ts).digest('hex')}`;

const SHELL = path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ headless: true, executablePath: SHELL });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: 'openmaic_access', value: token, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForTimeout(10000);
await page.screenshot({ path: path.join(OUT, 'brand-home-signed-in.png') });
console.log('title :', await page.title());
console.log('logo  :', await page.evaluate(() => {
  const img = document.querySelector('.home-brand img');
  return img ? `${img.getAttribute('src')} alt=${img.getAttribute('alt')} natural=${img.naturalWidth}x${img.naturalHeight}` : 'not found';
}));
console.log('shot  :', path.join(OUT, 'brand-home-signed-in.png'));
await browser.close();
