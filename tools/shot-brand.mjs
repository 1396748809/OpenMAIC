import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.argv[2] || 'http://127.0.0.1:3000';
const STAGE = 'stage-IXrUFDOvkdMf';
const OUT = 'D:/openmaic-service/out';
fs.mkdirSync(OUT, { recursive: true });

const code = fs.readFileSync('D:/OpenMAIC/.env.local', 'utf8').match(/^\s*ACCESS_CODE\s*=\s*(.+)$/m)[1].trim();
const ts = Date.now().toString();
const accessToken = `${ts}.${crypto.createHmac('sha256', code).update(ts).digest('hex')}`;

const SHELL = path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ headless: true, executablePath: SHELL });

function trace(page, tag) {
  page.on('pageerror', (e) => console.log(`[pageerror ${tag}]`, String(e).slice(0, 160)));
}

// 1. A visitor with no cookie.
const guest = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const home = await guest.newPage();
trace(home, 'home');
await home.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
await home.waitForTimeout(9000);
console.log('--- visitor, home page ---');
console.log('tab title   :', await home.title());
const homeText = await home.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
console.log('leaks 旧品牌 :', /OpenMAIC/i.test(homeText) ? 'YES' : 'no');
console.log('text (240)  :', homeText.slice(0, 240));
await home.screenshot({ path: path.join(OUT, 'brand-home.png') });

// 2. The owner opening the classroom a client receives.
const owner = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await owner.addCookies([{ name: 'openmaic_access', value: accessToken, domain: '127.0.0.1', path: '/' }]);
const room = await owner.newPage();
trace(room, 'classroom');
await room.goto(`${BASE}/classroom/${STAGE}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await room.waitForTimeout(12000);
console.log('--- classroom page ---');
console.log('tab title   :', await room.title());
const roomText = await room.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
console.log('leaks 旧品牌 :', /OpenMAIC/i.test(roomText) ? 'YES' : 'no');
await room.screenshot({ path: path.join(OUT, 'brand-classroom.png') });

await browser.close();
