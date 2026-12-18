import { stagingAccess } from './staging';

export function proxy(request: Request) {
  if (process.env.VERCEL !== '1' && !process.env.RELAY_WEB_KEY) return;
  if (!stagingAccess(request))
    return new Response('Private Relay preview', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="Relay preview"', 'Cache-Control': 'no-store' },
    });
}
