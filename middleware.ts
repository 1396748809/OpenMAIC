import { NextRequest, NextResponse } from 'next/server';

import { isAgentRuntimeConfigured, isWorkbenchEnabled } from '@/lib/config/feature-flags';
import { verifyAccessTokenEdge } from '@/lib/server/access-token-edge';
import {
  anonymousOwnerForNavigation,
  type NavigationIdentity,
} from '@/lib/server/identity/navigation';
import { verifyShareTokenEdge } from '@/lib/server/share-link-edge';
import { SHARE_COOKIE, SHARE_HEADER } from '@/lib/server/share-link-shared';

/** Headers the forwarded request should carry, on top of its own. */
type ExtraHeaders = Record<string, string>;

/**
 * Let the request through, carrying the anonymous owner a page request
 * establishes: the cookie is set on the page response, and the forwarded
 * request carries it too, so the page and every request it sends resolve one
 * owner (see `lib/server/identity/navigation.ts`).
 */
function next(
  request: NextRequest,
  identity: NavigationIdentity | undefined,
  extra: ExtraHeaders = {},
): NextResponse {
  const headers = new Headers(request.headers);
  for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  if (!identity) return NextResponse.next({ request: { headers } });
  headers.set('cookie', identity.requestCookie);
  const response = NextResponse.next({ request: { headers } });
  response.headers.append('set-cookie', identity.setCookie);
  return response;
}

/** A refusal a share viewer can read, in the same shape as the API's. */
function refuse(message: string, status: number, api: boolean): NextResponse {
  if (api) {
    return NextResponse.json(
      { success: false, errorCode: 'INVALID_REQUEST', error: message },
      { status },
    );
  }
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

/**
 * A share session: one course, read-only, for as long as the link says.
 *
 * Returns the response to use, or `null` when this branch does not decide the
 * request (no session, or one that does not verify — a broken session falls
 * back to the ordinary gate rather than being trusted).
 */
async function shareResponse(
  request: NextRequest,
  identity: NavigationIdentity | undefined,
  accessCode: string,
): Promise<NextResponse | null> {
  const token = request.cookies.get(SHARE_COOKIE)?.value;
  if (!token) return null;

  const share = await verifyShareTokenEdge(token, accessCode);
  if (!share) return null;

  const { pathname } = request.nextUrl;
  const api = pathname.startsWith('/api/');

  // The operator's instant switch: every share session closes at once, without
  // waiting for any one link to expire.
  if (process.env.SHARE_LINKS_OFF === '1') {
    return refuse('分享链接已停用', 403, api);
  }
  if (share.expiresAt <= Date.now()) {
    return refuse('这个链接已过期', 410, api);
  }

  // A share viewer looks; writing stays with the owner.
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return refuse('共享链接只能查看', 403, api);
  }

  // Scope: any course id the request mentions must be the one this link names.
  // Runtime session keys percent-encode a stage id inside one segment, so the
  // decoded form is checked as well. The id needs six characters after the
  // prefix, which keeps route words like `/api/stage-meta/` from reading as a
  // course id of their own.
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // A malformed escape stays as it is: it cannot name another course.
  }
  const mentioned = decoded.match(/stage-[A-Za-z0-9]{6,}/g) ?? [];
  if (mentioned.some((id) => id !== share.stageId)) {
    return refuse('这个链接只能看一节课程', 403, api);
  }

  // Pages: the classroom this link opens is the only page a share viewer gets.
  if (!api && !pathname.startsWith('/classroom/')) {
    return NextResponse.redirect(new URL(`/classroom/${share.stageId}`, request.url));
  }

  return next(request, identity, {
    [SHARE_HEADER]: '1',
    [`${SHARE_HEADER}-stage`]: share.stageId,
  });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // This machine-only route verifies its own signed gateway request in Node.
  if (pathname === '/api/sandbox/preview/resolve') return NextResponse.next();

  // Return an actual server-side 404 when either half of the workbench is off.
  // Edge middleware cannot reliably inspect server-only deployment variables,
  // so it enforces the public gate and leaves the complete runtime/database
  // check to Node. A Node-hosted middleware uses the same gate as startup.
  const canInspectServerRuntime = process.env.NEXT_RUNTIME !== 'edge';
  const workbenchEnabled =
    isWorkbenchEnabled() && (!canInspectServerRuntime || isAgentRuntimeConfigured());
  if (!workbenchEnabled && (pathname === '/workbench' || pathname.startsWith('/workbench/'))) {
    return new NextResponse('Not found', { status: 404 });
  }

  // One anonymous owner per browser, established on the page response before
  // any API request can mint its own.
  const identity = anonymousOwnerForNavigation({
    method: request.method,
    headers: request.headers,
    pathname,
  });

  const accessCode = process.env.ACCESS_CODE;
  if (!accessCode) {
    return next(request, identity);
  }

  // Whitelist: access-code endpoints, health check
  if (pathname.startsWith('/api/access-code/') || pathname === '/api/health') {
    return next(request, identity);
  }

  // Check cookie: validate the HMAC signature, not just its existence
  const cookie = request.cookies.get('openmaic_access');
  if (cookie?.value && (await verifyAccessTokenEdge(cookie.value, accessCode))) {
    return next(request, identity);
  }

  // A share session is narrower than an access session and never becomes one:
  // one course, read-only, until the link expires.
  const shared = await shareResponse(request, identity, accessCode);
  if (shared) return shared;

  // API requests without valid cookie -> 401
  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { success: false, errorCode: 'INVALID_REQUEST', error: 'Access code required' },
      { status: 401 },
    );
  }

  // Page requests -> let through, frontend shows modal
  return next(request, identity);
}

export const config = {
  // The duplex machine route authenticates its signed descriptor itself. Middleware
  // forwarding buffers POST bodies and would deadlock a bidirectional stream.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|logos/|api/sandbox/preview/tunnel$).*)'],
};
