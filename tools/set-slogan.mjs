/**
 * Give `home.slogan` a line of our own.
 *
 * Upstream ships one English sentence under the wordmark in every locale, which
 * on a Chinese white-label page reads as leftover. This replaces it with a
 * functional line per language: what the product does, not what category the
 * project says it is in.
 */
import fs from 'node:fs';
import path from 'node:path';

const lines = {
  'zh-CN': '上传一份资料，生成能点、能问的课堂',
  'zh-TW': '上傳一份資料，生成能點、能問的課堂',
  'en-US': 'A classroom generated from your material — clickable, askable',
};

const dir = 'D:/OpenMAIC/lib/i18n/locales';
for (const name of fs.readdirSync(dir).filter((file) => file.endsWith('.json'))) {
  const code = name.replace(/\.json$/, '');
  const target = path.join(dir, name);
  const text = fs.readFileSync(target, 'utf8');
  if (!text.includes('"slogan"')) continue;
  const replacement = lines[code] ?? lines['en-US'];
  const next = text.replace(/("slogan"\s*:\s*)"[^"]*"/, `$1${JSON.stringify(replacement)}`);
  if (next === text) {
    console.log(`unchanged  ${code}`);
    continue;
  }
  // Parse before writing: a broken locale file breaks every page.
  JSON.parse(next);
  fs.writeFileSync(target, next, 'utf8');
  console.log(`changed    ${code}  -> ${replacement}`);
}
