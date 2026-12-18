import { NextResponse } from 'next/server';
import { previewCookie, previewSession } from './staging';

export function proxy(request: Request) {
  if (process.env.VERCEL !== '1' && !process.env.RELAY_WEB_KEY) return;
  if (previewSession(request)) return;
  const cookie = previewCookie(request);
  if (!cookie)
    return new Response('Private Relay preview', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="Relay preview"', 'Cache-Control': 'no-store' },
    });
  const response = NextResponse.next();
  response.cookies.set(cookie);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
