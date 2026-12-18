import { createServer, request as localRequest, type IncomingMessage } from 'node:http';
import { request as secureRequest } from 'node:https';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { randomUUID } from 'node:crypto';
import {
  telegramTokenPattern,
  orderFixture,
  nodeData,
  resolveHandler,
  httpSettings,
  readUrl,
  type HttpSettings,
  type HttpOutcome,
} from '@workflow/contracts';

const limit = 65536;
const blocked = new BlockList();
for (const cidr of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.31.196.0/24',
  '192.52.193.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '192.175.48.0/24',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
  '168.63.129.16/32',
]) {
  const [ip, bits] = cidr.split('/');
  blocked.addSubnet(ip!, Number(bits));
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
for (const [ip, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
  ['2620:4f:8000::', 48],
] as const)
  blocked.addSubnet(ip, bits, 'ipv6');
export function publicAddress(ip: string) {
  if (isIP(ip) === 4) return !blocked.check(ip);
  return (
    isIP(ip) === 6 && !ip.includes('%') && globalV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6')
  );
}
export function target(value: string, approved: string[], addresses: string[]) {
  const url = readUrl(value);
  if (!url || !approved.includes(value) || !addresses.length || !addresses.every(publicAddress))
    return null;
  return {
    hostname: addresses[0]!,
    servername: url.hostname,
    port: 443,
    path: url.pathname,
    method: 'GET',
  };
}
const failure = (error: string): HttpOutcome => ({ ok: false, error });
async function response(res: IncomingMessage): Promise<HttpOutcome> {
  try {
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400) return failure('HTTP redirects are disabled');
    if (status < 200 || status >= 300) return failure('HTTP status ' + status);
    if (
      res.headers['content-encoding'] ||
      !/^application\/(?:[\w.+-]+\+)?json(?:;|$)/i.test(res.headers['content-type'] ?? '')
    )
      return failure('Expected uncompressed JSON');
    if (Number(res.headers['content-length']) > limit)
      return failure('HTTP response exceeds 64 KiB');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res) {
      size += chunk.length;
      if (size > limit) return failure('HTTP response exceeds 64 KiB');
      chunks.push(chunk);
    }
    const body: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)),
    );
    return { ok: true, status, body };
  } catch {
    return failure('Incomplete or invalid JSON response');
  } finally {
    res.destroy();
  }
}

// Only this worker-created socket can be used in fixture mode.
async function fixture(
  config: HttpSettings,
  body: string,
  signal: AbortSignal,
): Promise<HttpOutcome> {
  const path = '/' + randomUUID();
  const server = createServer(async (req, res) => {
    if (req.url !== path) {
      res.writeHead(404).end();
      return;
    }
    let content: unknown = null;
    try {
      const parts: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16000) {
          res.writeHead(413).end();
          return;
        }
        parts.push(chunk);
      }
      if (size) content = JSON.parse(Buffer.concat(parts).toString());
    } catch {
      res.writeHead(400).end();
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    switch (config.fixture) {
      case 'slow':
        return;
      case 'redirect':
        res.writeHead(302, { location: '/elsewhere' }).end();
        return;
      case 'oversize':
        res.write('"');
        res.end('a'.repeat(limit) + '"');
        return;
      case 'error':
        res.writeHead(503).end('{}');
        return;
      default:
        res.end(JSON.stringify(orderFixture(req.method, req.headers['accept-language'], content)));
    }
  });
  try {
    const port = await new Promise<number>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (!addr || typeof addr === 'string') return reject(Error());
        resolve(addr.port);
      });
    });
    signal.throwIfAborted();
    return await new Promise<HttpOutcome>((resolve, reject) => {
      const req = localRequest(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: config.method,
          agent: false,
          signal,
          headers: { 'Accept-Language': config.language, 'Content-Type': 'application/json' },
        },
        (res) => resolve(response(res)),
      );
      req.on('error', reject);
      req.end(body);
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

export async function executeHttp(
  settings: unknown,
  input: unknown,
  authorized: () => Promise<boolean>,
  privateWorkspace: boolean,
): Promise<HttpOutcome> {
  const parsed = httpSettings.safeParse(settings);
  if (!parsed.success || parsed.data.mode === 'preview')
    return failure('Invalid HTTP configuration');
  const config = parsed.data;
  const controller = new AbortController();
  const { signal } = controller;
  let checking = false;
  const guard = setInterval(async () => {
    if (checking) return;
    checking = true;
    try {
      if (!(await authorized())) controller.abort();
    } catch {
      controller.abort();
    } finally {
      checking = false;
    }
  }, 400);
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  const aborted = new Promise<HttpOutcome>((resolve) =>
    signal.addEventListener(
      'abort',
      () => resolve(failure('HTTP deadline exceeded or run stopped')),
      { once: true },
    ),
  );
  async function perform(): Promise<HttpOutcome> {
    if (!(await authorized())) return failure('Step no longer authorized');
    signal.throwIfAborted();
    if (config.mode === 'fixture') {
      const body = config.method === 'POST' ? JSON.stringify(input) : '';
      if (Buffer.byteLength(body) > 16000) return failure('HTTP input exceeds 16000 bytes');
      return fixture(config, body, signal);
    }
    const approved = (process.env.RELAY_HTTP_READ_URLS ?? '').split(',').map((s) => s.trim());
    const url = readUrl(config.url);
    if (!privateWorkspace || !url || config.method !== 'GET' || !approved.includes(config.url))
      return failure('HTTPS URL is not approved for read-only access');
    const addresses = await lookup(url.hostname, { all: true, verbatim: true });
    const pinned = target(
      config.url,
      approved,
      addresses.map((x) => x.address),
    );
    if (!pinned) return failure('HTTP destination blocked');
    if (!(await authorized())) return failure('Step no longer authorized');
    signal.throwIfAborted();
    return new Promise<HttpOutcome>((resolve, reject) => {
      const req = secureRequest(
        {
          ...pinned,
          signal,
          agent: false,
          rejectUnauthorized: true,
          maxHeaderSize: 8192,
          headers: {
            Host: url.hostname,
            Accept: 'application/json',
            'Accept-Language': config.language,
            'Accept-Encoding': 'identity',
          },
        },
        (res) => resolve(response(res)),
      );
      req.on('error', reject);
      req.end();
    });
  }
  try {
    return await Promise.race([perform(), aborted]);
  } catch {
    return failure('HTTP connection failed');
  } finally {
    clearTimeout(timer);
    clearInterval(guard);
  }
}

const handlers = { http: executeHttp };
export async function executeIntegration(
  raw: unknown,
  input: unknown,
  authorized: () => Promise<boolean>,
  privateWorkspace: boolean,
): Promise<HttpOutcome | undefined> {
  const parsed = nodeData.safeParse(raw);
  if (!parsed.success) return failure('Invalid node configuration or handler version');
  const data = parsed.data;
  const handler = resolveHandler(data.step, data.handlerVersion);
  if (handler.kind !== 'http' || !data.http || data.http.mode === 'preview') return undefined;
  return handlers[handler.kind](data.http, input, authorized, privateWorkspace);
}

type Receipt = 'sent' | 'rejected' | 'limited' | 'uncertain';
async function telegramPost(path: string, body: string, signal: AbortSignal) {
  const host = 'api.telegram.org';
  const records = await lookup(host, { all: true });
  if (!records.length || !records.every((r) => publicAddress(r.address)))
    throw Error('Blocked destination');
  signal.throwIfAborted();
  return new Promise<{ code: number; data: unknown }>((resolve, reject) => {
    const req = secureRequest(
      {
        hostname: records[0]!.address,
        servername: host,
        port: 443,
        path,
        method: 'POST',
        signal,
        agent: false,
        maxHeaderSize: 8192,
        headers: {
          Host: host,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('error', reject);
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 65536) {
            res.destroy();
            reject(Error('Response too large'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          try {
            resolve({
              code: res.statusCode ?? 0,
              data: JSON.parse(Buffer.concat(chunks).toString()),
            });
          } catch {
            reject(Error('Invalid response'));
          }
        });
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}
export async function sendTelegram(
  key: Buffer,
  chat: string,
  text: string,
  post = telegramPost,
): Promise<Receipt> {
  const token = key.toString();
  if (
    !telegramTokenPattern.test(token) ||
    !/^([1-9][0-9]{0,15})$/.test(chat) ||
    Number(chat) >= 2 ** 52 ||
    !text.trim() ||
    text.length > 4096 ||
    text.includes(token)
  )
    return 'rejected';
  const signal = AbortSignal.timeout(8000);
  try {
    const { code, data } = await Promise.race([
      post(
        '/bot' + token + '/sendMessage',
        JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }),
        signal,
      ),
      new Promise<never>((_, reject) =>
        signal.addEventListener('abort', () => reject(Error('Timeout')), { once: true }),
      ),
    ]);
    const reply = data as {
      ok?: boolean;
      error_code?: number;
      result?: { message_id?: number; chat?: { id?: number } };
    };
    if (
      code === 200 &&
      reply.ok === true &&
      Number.isSafeInteger(reply.result?.message_id) &&
      Number(reply.result?.message_id) > 0 &&
      reply.result?.chat?.id === Number(chat)
    )
      return 'sent';
    if (reply.ok === false && reply.error_code === code && [400, 401, 403, 404, 429].includes(code))
      return code === 429 ? 'limited' : 'rejected';
  } catch {
    return 'uncertain';
  }
  return 'uncertain';
}

export async function findTelegramChat(
  key: Buffer,
  code: string,
  post = telegramPost,
): Promise<{ chat: string } | { error: string }> {
  const token = key.toString();
  if (!telegramTokenPattern.test(token)) return { error: 'Check the saved BotFather token.' };
  const signal = AbortSignal.timeout(8000);
  try {
    const response = await Promise.race([
      post('/bot' + token + '/getUpdates', JSON.stringify({ limit: 20, timeout: 0 }), signal),
      new Promise<never>((_, reject) =>
        signal.addEventListener('abort', () => reject(Error('Timeout')), { once: true }),
      ),
    ]);
    if (response.code === 409)
      return { error: 'Another connection is using this bot. Enter the private chat ID manually.' };
    if (response.code === 401 || response.code === 404)
      return { error: 'Telegram rejected this token. Replace it in Credentials.' };
    if (response.code === 429) return { error: 'Telegram is busy. Wait before trying again.' };
    const data = response.data as { ok?: boolean; result?: unknown };
    if (response.code !== 200 || data.ok !== true || !Array.isArray(data.result)) throw Error();
    const matches = new Set<string>();
    for (const update of data.result) {
      const m = update?.message;
      const id = m?.chat?.id;
      if (
        m?.text === code &&
        m.chat?.type === 'private' &&
        m.from?.id === id &&
        m.from?.is_bot === false &&
        Number.isSafeInteger(id) &&
        id > 0 &&
        id < 2 ** 52 &&
        !m.forward_origin
      )
        matches.add(String(id));
    }
    if (matches.size === 1) return { chat: [...matches][0]! };
    return {
      error: matches.size
        ? 'Multiple matches. Cancel and reopen to get a new code.'
        : 'No match in the first 20 pending updates. Send the code directly to the bot, then try again or enter the ID manually.',
    };
  } catch {
    return { error: 'Could not read Telegram updates. Retry later or enter the chat ID manually.' };
  }
}
