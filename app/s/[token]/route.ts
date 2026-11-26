/**
 * GET /s/<token> — open a course through a share link.
 *
 * The token names one course and one expiry. A valid, unrevoked, unexpired
 * token mints a share session cookie and sends the visitor to that course; from
 * there the middleware holds the session to that one course, read-only. Every
 * refusal is a plain page, never a redirect to the access-code gate: a client
 * holding a dead link should be told the link is dead, not asked for a
 * password they were never given.
 */
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { cookiesAreSecure } from '@/lib/server/cookie-secure';
import { isShareLinkRevoked, verifyShareToken } from '@/lib/server/share-link';
import { SHARE_COOKIE, SHARE_SESSION_MAX_AGE_SECONDS } from '@/lib/server/share-link-shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ token: string }> };

function refuse(message: string, status: number): NextResponse {
  const html = `<!doctype html><meta charset="utf-8"><title>${message}</title>
<div style="font:16px/1.7 system-ui,-apple-system,'Segoe UI',sans-serif;max-width:34rem;margin:18vh auto;padding:0 1.5rem;color:#222">
<p style="font-size:1.35rem;font-weight:600;margin:0 0 .75rem">${message}</p>
<p style="color:#666;margin:0">如果这是别人发给你的链接，请联系发件人索取新链接。</p>
</div>`;
  return new NextResponse(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function GET(request: NextRequest, { params }: Params) {
  const accessCode = process.env.ACCESS_CODE;
  if (!accessCode) return refuse('分享链接未启用', 404);

  const { token } = await params;
  const payload = verifyShareToken(token, accessCode);
  if (!payload) return refuse('这个链接无效', 404);

  const now = Date.now();
  if (payload.expiresAt <= now) return refuse('这个链接已过期', 410);
  if (isShareLinkRevoked(payload.linkId)) return refuse('这个链接已被收回', 410);

  const response = NextResponse.redirect(
    new URL(`/classroom/${payload.stageId}`, request.url),
  );
  // A session lives at most half an hour, and never past the link itself: the
  // link is the thing the holder can be told about, so it stays authoritative.
  const maxAge = Math.min(
    SHARE_SESSION_MAX_AGE_SECONDS,
    Math.max(1, Math.floor((payload.expiresAt - now) / 1000)),
  );
  response.cookies.set(SHARE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge,
    secure: cookiesAreSecure(),
  });
  return response;
}
