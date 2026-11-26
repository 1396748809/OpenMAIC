/**
 * Edge-compatible share-link verifier.
 *
 * Uses only the Web Crypto API (no `node:crypto`) so `middleware.ts` can import
 * it, mirroring `access-token-edge.ts`. The signature covers the encoded
 * payload, and the payload itself names the one course the link opens.
 */
import {
  decodeSharePayload,
  isShareSignatureFormatValid,
  shareSecret,
  type SharePayload,
} from './share-link-shared';

function encode(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function bufToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verify a share token and return its payload, or null when the signature does
 * not hold. Expiry is the caller's business: an expired token still verifies,
 * so the caller can tell "expired" from "forged".
 */
export async function verifyShareTokenEdge(
  token: string,
  accessCode: string,
): Promise<SharePayload | null> {
  const dotIndex = token.indexOf('.');
  if (dotIndex === -1) return null;

  const encoded = token.substring(0, dotIndex);
  const signature = token.substring(dotIndex + 1);
  if (!isShareSignatureFormatValid(signature)) return null;

  const payload = decodeSharePayload(encoded);
  if (!payload) return null;

  const key = await crypto.subtle.importKey(
    'raw',
    encode(shareSecret(accessCode)).buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expected = bufToHex(
    await crypto.subtle.sign('HMAC', key, encode(encoded).buffer as ArrayBuffer),
  );

  if (signature.length !== expected.length) return null;
  let mismatch = 0;
  for (let i = 0; i < signature.length; i++) {
    mismatch |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0 ? payload : null;
}
