import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT = 'D:/OpenMAIC/public/brand';
const svg = fs.readFileSync(path.join(OUT, 'mark.svg'), 'utf8');

const SHELL = path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ headless: true, executablePath: SHELL });

for (const size of [512, 256]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    { waitUntil: 'load' },
  );
  const target = path.join(OUT, size === 512 ? 'mark.png' : 'mark-256.png');
  await page.screenshot({ path: target, omitBackground: true });
  const stat = fs.statSync(target);
  console.log(`${size}px -> ${target}  ${stat.size} B`);
  await page.close();
}

await browser.close();
