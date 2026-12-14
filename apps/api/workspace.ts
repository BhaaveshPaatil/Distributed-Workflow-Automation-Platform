import { command } from '@workflow/contracts';
import {
  dashboard,
  statuses,
  publishDraft,
  publications,
  version,
  cancel,
  review,
  monitor,
  schedule,
  disable,
  history,
  load,
  workers,
  enqueue,
  progress,
  save,
} from '@workflow/database';
import { prepare } from '@workflow/engine';

import { session } from '@workflow/database';
const fail = (error: string, status: number) => Response.json({ error }, { status });
export async function workspaceCommand(input: unknown, token: string, expected: string) {
  const parsed = command.safeParse(input);
  if (!parsed.success) return fail('Invalid request: ' + parsed.error.issues[0]?.message, 400);
  const body = parsed.data;
  try {
    const identity = await session(token);
    const workspace = identity?.workspace ?? 'local-preview';
    if ((expected ?? 'local-preview') !== workspace)
      return fail('Workspace changed. Reload to continue.', 409);
    switch (body.action) {
      case 'dashboard':
        return Response.json(await dashboard(workspace, body.days));
      case 'statuses':
        return Response.json(await statuses(workspace));
      case 'versions':
        return Response.json(await publications(workspace, body.id, body.offset));
      case 'publish': {
        try {
          const result = await publishDraft(workspace, body.id, body.revision);
          return result
            ? Response.json(result)
            : fail('Save the latest draft before publishing.', 409);
        } catch (e) {
          if (e instanceof Error && !('code' in e))
            return fail('Check the workflow connections before publishing.', 400);
          throw e;
        }
      }
      case 'version':
      case 'testVersion': {
        const item = await version(workspace, body.id, body.version);
        if (!item) return fail('Unknown version', 404);
        if (body.action === 'version') return Response.json(item);
        try {
          prepare(item.graph, body.raw);
        } catch {
          return fail('Check the input JSON.', 400);
        }
        await enqueue(
          workspace,
          body.id,
          body.requestId,
          item.graph,
          body.raw,
          'normal',
          60,
          undefined,
          body.version,
        );
        return Response.json({ requestId: body.requestId }, { status: 202 });
      }
      case 'monitor':
        return Response.json(await monitor(workspace, body.filter, body.offset));
      case 'cancel':
        return Response.json({ changed: await cancel(workspace, body.requestId) });
      case 'review':
        return Response.json({ changed: await review(workspace, body.requestId) });
      case 'disable':
        await disable(workspace, body.id);
        return Response.json({ ok: true });
      case 'schedule':
        try {
          return Response.json({
            next: await schedule(
              workspace,
              body.id,
              body.graph,
              body.cron,
              body.zone,
              body.revision,
            ),
          });
        } catch {
          return fail(
            'Check the cron, time zone and saved workflow. Both condition outputs must be connected.',
            400,
          );
        }
      case 'load':
        return Response.json(await load(workspace, body.seed));
      case 'workers':
        return Response.json(await workers('local-preview'));
      case 'progress':
        return Response.json(
          (await progress(workspace, body.requestId)) ?? { error: 'Unknown run' },
        );
      case 'history':
        return Response.json(await history(workspace, body.id, body.offset));
      case 'save': {
        const revision = await save(workspace, body.draft);
        return revision
          ? Response.json({ revision })
          : fail('Draft changed elsewhere. Reload before saving.', 409);
      }
      case 'run': {
        try {
          prepare(body.graph, body.raw);
        } catch (e) {
          return fail(e instanceof Error ? e.message : 'Invalid workflow', 400);
        }
        await enqueue(
          workspace,
          body.id,
          body.requestId,
          body.graph,
          body.raw,
          body.scenario,
          body.timeout,
        );
        return Response.json({ requestId: body.requestId }, { status: 202 });
      }
    }
  } catch {
    return fail('Database unavailable or write rejected. Check PostgreSQL and reload.', 503);
  }
}
