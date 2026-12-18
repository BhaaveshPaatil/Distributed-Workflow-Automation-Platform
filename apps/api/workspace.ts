import { findTelegramChat } from '@workflow/nodes';
import { command } from '@workflow/contracts';
import {
  lookupTelegram,
  runTelegram,
  telegramDestination,
  queueTelegram,
  resolveTelegram,
  credentialAvailable,
  credentialList,
  storeCredential,
  revokeCredential,
  pool,
  configureHook,
  dashboard,
  statuses,
  publishDraft,
  publications,
  version,
  cancel,
  review,
  monitor,
  schedule,
  nextInstant,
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
    if (
      body.action === 'run' &&
      body.scenario === 'telegramLost' &&
      (!identity || !body.graph.nodes.some((n) => n.data.step === 'Telegram'))
    )
      return fail('Choose a Telegram workflow in a private workspace.', 400);
    switch (body.action) {
      case 'runTelegram':
        if (!identity) return fail('Sign in first.', 403);
        try {
          return (await runTelegram(workspace, body))
            ? Response.json({ ok: true })
            : fail(
                'Check the saved draft and chat. Stop any existing schedule before replacing it.',
                409,
              );
        } catch {
          return fail('Check the message mapping and schedule settings.', 400);
        }
      case 'telegramDestination':
      case 'saveTelegramDestination': {
        if (!identity) return fail('Sign in to connect Telegram.', 403);
        const destination = await telegramDestination(
          workspace,
          body.id,
          body.node,
          body.credential,
          body.action === 'saveTelegramDestination' ? body : undefined,
        );
        return destination
          ? Response.json(destination)
          : fail('Select an active bot in the Telegram step and save the draft.', 409);
      }
      case 'findTelegramChat': {
        if (!identity) return fail('Sign in to find a chat.', 403);
        try {
          const result = await lookupTelegram(workspace, body.id, body.revision, (key) =>
            findTelegramChat(key, body.code),
          );
          return 'error' in result ? fail(result.error, 422) : Response.json(result);
        } catch {
          return fail('Bot unavailable. Reopen the send review and check Credentials.', 409);
        }
      }
      case 'scheduleTelegram':
        if (!identity) return fail('Sign in to schedule Telegram.', 403);
        try {
          return (await queueTelegram(workspace, body))
            ? Response.json({ ok: true })
            : fail(
                'Check your saved draft, bot and five-minute test window. Disable any existing schedule first.',
                409,
              );
        } catch {
          return fail(
            'Use a saved Manual → Map → Telegram workflow with a message field and a valid schedule.',
            400,
          );
        }
      case 'sendTelegram':
        if (!identity) return fail('Sign in to send a Telegram message.', 403);
        return (await queueTelegram(workspace, body))
          ? Response.json({ queued: true }, { status: 202 })
          : fail('Already submitted or unavailable. Check run history and the selected bot.', 409);
      case 'resolveTelegram':
        if (!identity) return fail('Sign in to review delivery.', 403);
        return (await resolveTelegram(workspace, body.requestId, body.node, body.decision))
          ? Response.json({ ok: true })
          : fail(
              'Review unavailable. Refresh history and check the credential or retry window.',
              409,
            );
      case 'credentials':
      case 'createCredential':
      case 'replaceCredential':
      case 'revokeCredential': {
        if (!identity) return fail('Sign in to manage credentials.', 403);
        try {
          if (body.action === 'credentials')
            return Response.json(await credentialList(pool(), workspace));
          if (body.action !== 'revokeCredential' && body.label.includes(body.secret))
            return fail('Choose a public name that does not include the key.', 400);
          const saved =
            body.action === 'revokeCredential'
              ? await revokeCredential(pool(), workspace, body.id, body.revision)
              : await storeCredential(
                  pool(),
                  workspace,
                  body.label,
                  body.secret,
                  body.provider,
                  body.action === 'replaceCredential' ? body : undefined,
                );
          return saved
            ? Response.json({ ok: true })
            : fail('Credential changed or unavailable. Reopen credentials.', 409);
        } catch (e) {
          if (e && typeof e === 'object' && 'code' in e && e.code === '23505')
            return fail('Choose another name for this key.', 409);
          return fail('Credential storage unavailable. Check the database and local key.', 503);
        }
      }
      case 'enableHook':
      case 'disableHook': {
        if (!identity) return fail('Sign in to manage webhooks.', 403);
        const value = await configureHook(
          workspace,
          body.id,
          body.version,
          body.action === 'disableHook' ? body.endpoint : undefined,
        );
        return value
          ? Response.json(value)
          : fail('Check the published trigger and refresh Versions.', 409);
      }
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
        if (body.from && body.until && Date.parse(body.from) >= Date.parse(body.until))
          return fail('Invalid date range', 400);
        return Response.json(await monitor(workspace, body.filter, body.offset, body));
      case 'cancel':
        return Response.json({ changed: await cancel(workspace, body.requestId) });
      case 'review':
        return Response.json({ changed: await review(workspace, body.requestId) });
      case 'disable':
        await disable(workspace, body.id);
        return Response.json({ ok: true });
      case 'previewSchedule': {
        try {
          let cursor = new Date();
          const times = Array.from({ length: 3 }, () => {
            cursor = nextInstant(body.cron, body.zone, cursor);
            return cursor.toISOString();
          });
          return Response.json({ times });
        } catch {
          return fail('Check the schedule and time zone.', 400);
        }
      }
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
        const refs = new Set(
          body.draft.graph?.nodes.flatMap((n) =>
            n.data.telegram?.credentialId ? [n.data.telegram.credentialId] : [],
          ),
        );
        for (const ref of refs)
          if (!(await credentialAvailable(workspace, ref)))
            return fail('Choose an active workspace credential or use the demo bot.', 400);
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
