import type { IncomingMessage } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { account } from './account.ts';
import { workspaceCommand } from './workspace.ts';

const fail = (status: number, error: string) => Response.json({ error }, { status });

export function privateWeb(
  secret: string,
  run: (scope: string) => Promise<void>,
  readiness?: () => Promise<Response>,
) {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error('Invalid web service key');
  return async (req: IncomingMessage) => {
    const key = Buffer.from(req.headers.authorization ?? '');
    const expected = Buffer.from('Bearer ' + secret);
    if (key.length !== expected.length || !timingSafeEqual(key, expected))
      return fail(403, 'Private API');
    if (req.url === '/api/ready') return readiness ? readiness() : fail(503, 'Worker unavailable');
    if (req.headers['content-type'] !== 'application/json') return fail(415, 'Expected JSON');
    const auth = req.url === '/api/account';
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > (auth ? 4096 : 2000000)) return fail(413, 'Request too large');
      chunks.push(chunk);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return fail(400, 'Invalid JSON');
    }
    const token =
      req.headers.cookie?.match(/(?:^|; *)relay_session=([a-f0-9]{64})(?:;|$)/)?.[1] ?? '';
    if (auth) return account(input, token);
    const scope = String(req.headers['x-relay-workspace'] ?? '');
    if (!scope) return fail(400, 'Missing workspace');
    if (
      [
        'enableHook',
        'schedule',
        'scheduleTelegram',
        'runTelegram',
        'sendTelegram',
        'findTelegramChat',
        'saveTelegramDestination',
        'createCredential',
        'replaceCredential',
      ].includes(input?.action)
    )
      return fail(403, 'Live integrations and scheduling are disabled in private staging.');
    const result = await workspaceCommand(input, token, scope);
    if (result.status === 202 && (input.action === 'run' || input.action === 'testVersion')) {
      // The request is already durable. A failed wake must never create another run.
      // A serverless invocation can be frozen as soon as the response is sent.
      await run(scope).catch(() => console.warn('Cloud worker wake failed'));
    }
    return result;
  };
}
