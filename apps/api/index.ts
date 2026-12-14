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
class RelayController {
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
