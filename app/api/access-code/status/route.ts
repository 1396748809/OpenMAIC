import { cookies } from 'next/headers';
import { apiSuccess } from '@/lib/server/api-response';
import { verifyAccessToken } from '@/lib/server/access-token';
import { verifyShareToken } from '@/lib/server/share-link';
import { SHARE_COOKIE } from '@/lib/server/share-link-shared';

export async function GET() {
  const accessCode = process.env.ACCESS_CODE;
  const enabled = !!accessCode;

  let authenticated = false;
  if (enabled) {
    const cookieStore = await cookies();
    const token = cookieStore.get('openmaic_access')?.value;
    authenticated = !!token && verifyAccessToken(token, accessCode);

    // A share session is not the access code and must not be treated as one
    // anywhere else, but for the gate's one question — "may this visitor see a
    // classroom instead of the code prompt?" — it counts. The middleware is
    // what holds such a session to one course, read-only.
    if (!authenticated) {
      const shareToken = cookieStore.get(SHARE_COOKIE)?.value;
      const share = shareToken ? verifyShareToken(shareToken, accessCode) : null;
      authenticated = !!share && share.expiresAt > Date.now();
    }
  }

  return apiSuccess({ enabled, authenticated });
}
