/**
 * Share links: the Node side — minting, verifying, and the withdrawal ledger.
 *
 * The ledger is a small JSON file beside the app (`share-links.json`). It is
 * read on every visit to `/s/<token>` and never on a forwarded request, so the
 * middleware stays stateless and edge-safe; that means a withdrawal takes
 * effect on the next time the link is opened, while a session already open
 * lives out `SHARE_SESSION_MAX_AGE_SECONDS`. To close everything at once, set
 * `SHARE_LINKS_OFF=1`.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  decodeSharePayload,
  encodeSharePayload,
  isShareSignatureFormatValid,
  shareSecret,
  type SharePayload,
} from './share-link-shared';

/** Where issued links are recorded, relative to the app directory. */
export const SHARE_LEDGER_FILE = 'share-links.json';

export interface ShareLinkRecord {
  linkId: string;
  stageId: string;
  /** Who the link was made for — a note for the operator, nothing more. */
  client: string;
  createdAt: number;
  expiresAt: number;
  revoked: boolean;
}

function ledgerPath(): string {
  return path.join(process.cwd(), SHARE_LEDGER_FILE);
}

export function readShareLedger(): ShareLinkRecord[] {
  try {
    const raw = fs.readFileSync(ledgerPath(), 'utf8');
    const parsed = JSON.parse(raw);
    const links = Array.isArray(parsed?.links) ? parsed.links : [];
    return links.filter(
      (entry: unknown): entry is ShareLinkRecord =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as ShareLinkRecord).linkId === 'string' &&
        typeof (entry as ShareLinkRecord).stageId === 'string',
    );
  } catch {
    return [];
  }
}

export function writeShareLedger(links: ShareLinkRecord[]): void {
  const target = ledgerPath();
  const temp = `${target}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify({ links }, null, 2)}\n`, 'utf8');
  fs.renameSync(temp, target);
}

/** Whether a link was withdrawn through the CLI. */
export function isShareLinkRevoked(linkId: string): boolean {
  return readShareLedger().some((entry) => entry.linkId === linkId && entry.revoked);
}

/** Mint `<encoded>.<signature>` for one course. */
export function createShareToken(payload: SharePayload, accessCode: string): string {
  const encoded = encodeSharePayload(payload);
  const signature = createHmac('sha256', shareSecret(accessCode))
    .update(encoded)
    .digest('hex');
  return `${encoded}.${signature}`;
}

/**
 * Verify a share token. Returns null for a forged or malformed token; an
 * expired token still returns its payload so the caller can say so plainly.
 */
export function verifyShareToken(token: string, accessCode: string): SharePayload | null {
  const dotIndex = token.indexOf('.');
  if (dotIndex === -1) return null;
  const encoded = token.substring(0, dotIndex);
  const signature = token.substring(dotIndex + 1);
  if (!isShareSignatureFormatValid(signature)) return null;

  const payload = decodeSharePayload(encoded);
  if (!payload) return null;

  const expected = createHmac('sha256', shareSecret(accessCode))
    .update(encoded)
    .digest('hex');
  const a = Buffer.from(signature, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length) return null;
  return timingSafeEqual(a, b) ? payload : null;
}
