/**
 * Apply the brand to the remaining literals.
 *
 * Run from the app directory: `node tools/apply-brand.mjs [--name 名字]`.
 *
 * It is idempotent: each replacement is skipped when the new text is already
 * there, so a second run changes nothing. What it touches, and why:
 *   - the home page logo and the project workspace mark (paths come from the
 *     brand module, so a new asset is an env change);
 *   - a shared PNG's filename, which a client sees in their download folder;
 *   - the generator line of an exported offline HTML file;
 *   - every translation that names the product, rewritten to `{{brand}}` (the
 *     name is injected once in `lib/i18n/config.ts`).
 * `openmaic.yml` keeps its name everywhere: that is a real configuration file,
 * not the product.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dryRun = process.argv.includes('--dry-run');

function editFile(relative, transform) {
  const target = path.join(root, relative);
  const before = fs.readFileSync(target, 'utf8');
  const after = transform(before);
  if (after === before) {
    console.log(`unchanged  ${relative}`);
    return false;
  }
  if (!dryRun) fs.writeFileSync(target, after, 'utf8');
  console.log(`${dryRun ? 'would change' : 'changed    '} ${relative}`);
  return true;
}

/**
 * Put the branding import after the file's first complete single-line import.
 *
 * `'use client'` and a file-heading comment can both come first, so the match
 * is anchored per line (`m`) and requires the line to start with `import` and
 * end with `;` — which no `import {` continuation line does.
 */
function addImport(text, specifier) {
  const line = `import { ${specifier} } from '@/lib/branding';`;
  if (text.includes("from '@/lib/branding'")) return text;
  const anchor = /^import[^\n]*from[^\n]*;[ \t]*$/m;
  if (!anchor.test(text)) {
    throw new Error('no single-line import to anchor the branding import to');
  }
  return text.replace(anchor, (match) => `${match}\n${line}`);
}

// 1. The home page logo, its alt text, and the footer line.
editFile('app/classic-home.tsx', (text) => {
  let next = addImport(text, 'BRAND_LOGO_HORIZONTAL, BRAND_NAME');
  next = next.replace('src="/logo-horizontal.png"', 'src={BRAND_LOGO_HORIZONTAL}');
  next = next.replace('alt="OpenMAIC"', 'alt={BRAND_NAME}');
  next = next.replace(
    '        OpenMAIC Open Source Project\n',
    '        {BRAND_NAME}\n',
  );
  return next;
});

// 2. The project workspace mark.
editFile('components/scene-renderers/pbl/v2/workspace.tsx', (text) => {
  let next = addImport(text, 'BRAND_LOGO_MARK, BRAND_NAME');
  next = next.replace('src="/openmaic-mark.png"', 'src={BRAND_LOGO_MARK}');
  next = next.replace('alt="OpenMAIC"', 'alt={BRAND_NAME}');
  return next;
});

// 3. The filename a shared report lands under.
editFile('components/scene-renderers/pbl/v3/report-share-dialog.tsx', (text) => {
  let next = addImport(text, 'BRAND_NAME');
  next = next.replace('download={`OpenMAIC-${theme}.png`}', 'download={`${BRAND_NAME}-${theme}.png`}');
  return next;
});

// 4. The generator line in an exported offline page.
editFile('lib/export/standalone-html/assemble.ts', (text) => {
  let next = addImport(text, 'BRAND_NAME');
  next = next.replace(
    "'<meta name=\"generator\" content=\"OpenMAIC\">',",
    "'<meta name=\"generator\" content=\"' + escapeHtmlText(BRAND_NAME) + '\">',",
  );
  return next;
});

// 5. Every translation that names the product. `openmaic.yml` is lowercase and
//    must survive, so the match is case-sensitive on the product name only.
const localeDir = path.join(root, 'lib/i18n/locales');
let localeFiles = 0;
let localeStrings = 0;
for (const name of fs.readdirSync(localeDir).filter((f) => f.endsWith('.json'))) {
  const target = path.join(localeDir, name);
  const before = fs.readFileSync(target, 'utf8');
  const after = before.replaceAll('OpenMAIC', '{{brand}}');
  if (after !== before) {
    const count = before.split('OpenMAIC').length - 1;
    localeStrings += count;
    localeFiles += 1;
    if (!dryRun) fs.writeFileSync(target, after, 'utf8');
    console.log(`${dryRun ? 'would change' : 'changed    '} lib/i18n/locales/${name}  (${count} strings)`);
  }
}
console.log(`locales: ${localeStrings} strings in ${localeFiles} files`);
