import 'reflect-metadata';
import { Controller, Module, Post, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { accountCommand } from '@workflow/contracts';
import { settings, authenticate, logout, session, resetPassword } from '@workflow/database';
import { workspaceCommand } from './workspace.ts';

const fail = (error: string, status: number) => Response.json({ error }, { status });
async function account(input: unknown, old: string) {
  const result = accountCommand.safeParse(input);
  if (!result.success) return fail('Check your details and password length.', 400);
  const data = result.data;
  if (data.action === 'who')
    return Response.json((await session(old)) ?? { email: null, workspace: 'local-preview' });
  if (
    data.action === 'settings' ||
    data.action === 'profile' ||
    data.action === 'grant' ||
    data.action === 'revoke'
  ) {
    if (!old) return fail('Sign in first.', 401);
    const value = await settings(old, data);
    return value
      ? Response.json(value)
      : fail('Check workspace ownership and member ID. Reload if your session changed.', 403);
  }
  let token = '';
  if (data.action === 'reset') {
    if (!(await resetPassword(data.code, data.password)))
      return fail('Invalid or expired code.', 400);
  } else if (data.action === 'logout') await logout(old);
  else {
    const issued = await authenticate(data.action, data.email, data.password, old);
    if (!issued)
      return fail('Unable to sign in or register. Check your details or try again later.', 401);
    token = issued;
  }
  return Response.json(
    { ok: true },
    {
      headers: {
        'set-cookie':
          'relay_session=' +
          token +
          '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
          (token ? 43200 : 0),
      },
    },
  );
}
import { receiveHook } from '@workflow/database';
let windowStart = Date.now(),
  received = 0;
class RelayController {
  async webhook(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const reject = (status: number) => {
      res.statusCode = status;
      res.end(JSON.stringify({ error: 'Webhook request rejected' }));
    };
    const headers = req.headers;
    const endpoint = req.url?.match(
      /^\/api\/webhooks\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/,
    )?.[1];
    if (!endpoint || headers.host !== '127.0.0.1:3100' || headers.origin) return reject(403);
    if (Date.now() - windowStart >= 60000) {
      received = 0;
      windowStart = Date.now();
    }
    if (++received > 240) return reject(429);
    if (
      headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json' ||
      headers['content-encoding']
    )
      return reject(415);
    if (Number(headers['content-length'] ?? 0) > 16000) return reject(413);
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16000) return reject(413);
        chunks.push(chunk);
      }
    } catch {
      return reject(400);
    }
    try {
      const r = await receiveHook(
        endpoint,
        String(headers['x-relay-timestamp'] ?? ''),
        String(headers['x-relay-event'] ?? ''),
        String(headers['x-relay-signature'] ?? ''),
        Buffer.concat(chunks),
      );
      if (!('run' in r)) return reject(r.status);
      res.statusCode = r.status;
      res.end(JSON.stringify({ requestId: r.run, duplicate: r.duplicate }));
    } catch {
      return reject(503);
    }
  }

  async dispatch(req: IncomingMessage, res: ServerResponse) {
    const headers = req.headers;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const reject = (status: number, error: string) => {
      res.statusCode = status;
      res.end(JSON.stringify({ error }));
    };
    if (
      headers.host !== '127.0.0.1:3100' ||
      !['http://127.0.0.1:3000', 'http://localhost:3000'].includes(headers.origin ?? '') ||
      headers['content-type'] !== 'application/json'
    )
      return reject(403, 'Local access only');
    const auth = req.url === '/api/account';
    const limit = auth ? 4096 : 2000000;
    if (Number(headers['content-length'] ?? Infinity) > limit)
      return reject(413, 'Request too large');
    let input: unknown;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) return reject(413, 'Request too large');
        chunks.push(chunk);
      }
      input = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return reject(400, 'Invalid JSON');
    }
    try {
      const token =
        headers.cookie?.match(/(?:^|; *)relay_session=([a-f0-9]{64})(?:;|$)/)?.[1] ?? '';
      const result = auth
        ? await account(input, token)
        : await workspaceCommand(
            input,
            token,
            String(headers['x-relay-workspace'] ?? 'local-preview'),
          );
      res.statusCode = result.status;
      const cookie = result.headers.get('set-cookie');
      if (cookie) res.setHeader('Set-Cookie', cookie);
      res.end(await result.text());
    } catch {
      reject(503, 'Local storage unavailable.');
    }
  }
}
// Apply Nest decorators directly so Node can run TypeScript without a transpiler.
const proto = RelayController.prototype;
Req()(proto, 'webhook', 0);
Res()(proto, 'webhook', 1);
Post('webhooks/:endpoint')(proto, 'webhook', Object.getOwnPropertyDescriptor(proto, 'webhook')!);
Req()(proto, 'dispatch', 0);
Res()(proto, 'dispatch', 1);
Post(['account', 'workspace'])(
  proto,
  'dispatch',
  Object.getOwnPropertyDescriptor(proto, 'dispatch')!,
);
Controller('api')(RelayController);
class ApiModule {}
Module({ controllers: [RelayController] })(ApiModule);
const app = await NestFactory.create(ApiModule, { bodyParser: false, logger: ['error', 'warn'] });
await app.listen(3100, '127.0.0.1');
console.log('Relay API listening on 127.0.0.1:3100');
