#!/usr/bin/env node
/**
 * Hand one course to one client, for a bounded time.
 *
 *   node tools/share-link.mjs new --stage stage-XXXX --days 7 --client 张总
 *   node tools/share-link.mjs list
 *   node tools/share-link.mjs revoke <linkId>
 *
 * Run from the app directory (it reads `.env.local` there and records links in
 * `share-links.json` beside it). The signing code is the server's own module,
 * so a link minted here is exactly what `/s/<token>` verifies.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { encodeSharePayload, shareSecret } from '../lib/server/share-link-shared.ts';

const DEFAULT_BASE = 'https://openmaic.cdymail.top';
const LEDGER_FILE = 'share-links.json';
const SHARE_SESSION_MAX_AGE_SECONDS = 60 * 30;

/**
 * `<encoded>.<hex hmac>` over the encoded payload, keyed by the secret derived
 * from the access code. This is the same recipe as `createShareToken` in
 * `lib/server/share-link.ts`; the encoding and the key derivation are imported
 * from the shared module so only the HMAC call itself is repeated here (a .mjs
 * tool cannot import that module: its own import of the shared file carries a
 * bundler-style extensionless specifier that Node's ESM loader refuses).
 */
function createToken(payload, accessCode) {
  const encoded = encodeSharePayload(payload);
  const signature = crypto
    .createHmac('sha256', shareSecret(accessCode))
    .update(encoded)
    .digest('hex');
  return `${encoded}.${signature}`;
}

function ledgerPath() {
  return path.join(process.cwd(), LEDGER_FILE);
}

function readLedger() {
  try {
    const parsed = JSON.parse(fs.readFileSync(ledgerPath(), 'utf8'));
    return Array.isArray(parsed?.links) ? parsed.links : [];
  } catch {
    return [];
  }
}

function writeLedger(links) {
  const target = ledgerPath();
  fs.writeFileSync(`${target}.tmp`, `${JSON.stringify({ links }, null, 2)}\n`, 'utf8');
  fs.renameSync(`${target}.tmp`, target);
}

function readAccessCode() {
  const envPath = path.join(process.cwd(), '.env.local');
  const text = fs.readFileSync(envPath, 'utf8');
  const match = text.match(/^\s*ACCESS_CODE\s*=\s*(.+)$/m);
  const value = match?.[1]?.trim().replace(/^["']|["']$/g, '');
  if (!value) {
    console.error('ACCESS_CODE is not set in .env.local — share links are off.');
    process.exit(1);
  }
  return value;
}

function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else {
      out[key] = 'true';
    }
  }
  return out;
}

function when(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const [command, ...rest] = process.argv.slice(2);
const opts = flags(rest);

if (command === 'new') {
  const stageId = opts.stage;
  if (!stageId || !/^stage-[A-Za-z0-9]+$/.test(stageId)) {
    console.error('usage: node tools/share-link.mjs new --stage stage-XXXX [--days 7] [--client NAME] [--base URL]');
    process.exit(1);
  }
  const days = Number(opts.days ?? 7);
  if (!Number.isFinite(days) || days <= 0 || days > 365) {
    console.error('--days must be between 0 and 365');
    process.exit(1);
  }
  const base = (opts.base ?? DEFAULT_BASE).replace(/\/+$/, '');
  const now = Date.now();
  const payload = {
    stageId,
    expiresAt: now + Math.round(days * 24 * 60 * 60 * 1000),
    linkId: crypto.randomBytes(6).toString('hex'),
  };
  const token = createToken(payload, readAccessCode());

  const links = readLedger();
  links.push({
    linkId: payload.linkId,
    stageId,
    client: String(opts.client ?? ''),
    createdAt: now,
    expiresAt: payload.expiresAt,
    revoked: false,
  });
  writeLedger(links);

  console.log('linkId   =', payload.linkId);
  console.log('stage    =', stageId);
  if (opts.client) console.log('client   =', opts.client);
  console.log('expires  =', when(payload.expiresAt), '(local)');
  console.log('url      =', `${base}/s/${token}`);
  console.log('');
  console.log('Each visit mints a session good for', SHARE_SESSION_MAX_AGE_SECONDS / 60, 'minutes.');
  console.log('Revoke:  node tools/share-link.mjs revoke', payload.linkId);
} else if (command === 'list') {
  const links = readLedger();
  if (links.length === 0) {
    console.log('no links issued yet');
    process.exit(0);
  }
  const now = Date.now();
  for (const link of links) {
    const state = link.revoked ? 'revoked' : link.expiresAt <= now ? 'expired' : 'live';
    console.log(
      `${link.linkId}  ${state.padEnd(7)}  ${when(link.expiresAt)}  ${link.stageId}  ${link.client || '-'}`,
    );
  }
} else if (command === 'revoke') {
  const linkId = rest[0];
  if (!linkId) {
    console.error('usage: node tools/share-link.mjs revoke <linkId>');
    process.exit(1);
  }
  const links = readLedger();
  const link = links.find((entry) => entry.linkId === linkId);
  if (!link) {
    console.error(`no such link: ${linkId}`);
    process.exit(1);
  }
  link.revoked = true;
  writeLedger(links);
  console.log(`revoked ${linkId} (${link.stageId})`);
  console.log('New visits are refused now; a session already open ends within',
    SHARE_SESSION_MAX_AGE_SECONDS / 60, 'minutes. For an instant stop set SHARE_LINKS_OFF=1.');
} else {
  console.error('usage: node tools/share-link.mjs <new|list|revoke> [options]');
  process.exit(1);
}
