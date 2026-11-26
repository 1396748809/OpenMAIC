/**
 * Share links: edge-safe pieces.
 *
 * A share link hands one course to one client for a bounded time without
 * handing over the workspace. The link is a signed token naming exactly one
 * stage; the visitor's session derived from it can read that stage and nothing
 * else. Nothing here imports `node:*`, so `middleware.ts` can use it.
 *
 * The signing secret is derived from `ACCESS_CODE`, so rotating the access code
 * invalidates every link that was ever handed out — the intended nuclear
 * option, and the reason no separate secret has to be tracked.
 */

/** Cookie that carries the viewer's share session. */
export const SHARE_COOKIE = 'openmaic_share';

/**
 * How long one share session lasts before the link has to be opened again.
 *
 * This is also the revocation window: a link withdrawn through the CLI stops
 * minting new sessions at once, but a session already open lives out this
 * lifetime. Set `SHARE_LINKS_OFF=1` to close every share session immediately.
 */
export const SHARE_SESSION_MAX_AGE_SECONDS = 60 * 30;

/** Header the middleware puts on a forwarded share request. */
export const SHARE_HEADER = 'x-openmaic-share';

export interface SharePayload {
  /** The one course this link opens. */
  stageId: string;
  /** Wall-clock expiry, epoch milliseconds. */
  expiresAt: number;
  /** Short id recorded in the ledger so a link can be withdrawn. */
  linkId: string;
}

/** The HMAC key material for share links, derived from the access code. */
export function shareSecret(accessCode: string): string {
  return `${accessCode}|openmaic-share-v1`;
}

/** base64url without `Buffer`, so an edge bundle can run this. */
export function encodeSharePayload(payload: SharePayload): string {
  const text = `${payload.stageId}|${payload.expiresAt}|${payload.linkId}`;
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Inverse of {@link encodeSharePayload}; null when the text is not one. */
export function decodeSharePayload(encoded: string): SharePayload | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const text = new TextDecoder().decode(
      Uint8Array.from(binary, (ch) => ch.charCodeAt(0)),
    );
    const parts = text.split('|');
    if (parts.length !== 3) return null;
    const [stageId, expiresAtText, linkId] = parts;
    const expiresAt = Number(expiresAtText);
    if (!/^stage-[A-Za-z0-9]+$/.test(stageId)) return null;
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= 0) return null;
    if (!/^[a-z0-9]{8,32}$/.test(linkId)) return null;
    return { stageId, expiresAt, linkId };
  } catch {
    return null;
  }
}

/** Whether a token signature is the canonical 64-character lowercase hex. */
export function isShareSignatureFormatValid(signature: string): boolean {
  return /^[0-9a-f]{64}$/.test(signature);
}
