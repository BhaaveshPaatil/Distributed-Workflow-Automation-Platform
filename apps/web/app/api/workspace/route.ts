import { command } from '@workflow/contracts';
import { history, load, record, save } from '@workflow/database';
import { run } from '@workflow/engine';
const workspace = 'local-preview';
const fail = (error: string, status: number) => Response.json({ error }, { status });
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (
    !host ||
    !/^((127\.0\.0\.1)|localhost):\d+$/.test(host) ||
    origin !== 'http://' + host ||
    request.headers.get('content-type') !== 'application/json'
  )
    return fail('Local access only', 403);
  if (Number(request.headers.get('content-length') ?? Infinity) > 2000000)
    return fail('Request too large', 413);
  const parsed = command.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Invalid request: ' + parsed.error.issues[0]?.message, 400);
  const body = parsed.data;
  try {
    switch (body.action) {
      case 'load':
        return Response.json(await load(workspace, body.seed));
      case 'history':
        return Response.json(await history(workspace, body.id, body.offset));
      case 'save': {
        const revision = await save(workspace, body.draft);
        return revision
          ? Response.json({ revision })
          : fail('Draft changed elsewhere. Reload before saving.', 409);
      }
      case 'run': {
        let results;
        try {
          results = run(body.graph, body.raw);
        } catch (e) {
          return fail(e instanceof Error ? e.message : 'Invalid workflow', 400);
        }
        await record(workspace, body.id, body.requestId, body.graph, results);
        return Response.json(results);
      }
    }
  } catch {
    return fail('Database unavailable or write rejected. Check PostgreSQL and reload.', 503);
  }
}
