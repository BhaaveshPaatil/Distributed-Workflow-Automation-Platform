export { telegramAt, telegramTemplate } from './telegram-template.ts';
import { z } from 'zod';
const step = z.enum([
  'Manual',
  'Webhook',
  'Schedule',
  'Condition',
  'Map',
  'HTTP',
  'Telegram',
  'Email',
  'Database',
  'Slack',
  'Sheets',
  'Gmail',
  'Notion',
  'Stripe',
]);
export type Step = z.infer<typeof step>;
type HandlerKind = 'trigger' | 'condition' | 'map' | 'http' | 'telegram' | 'preview';
function define(
  kind: HandlerKind,
  output: 'input' | 'field' | 'response',
  retry: 'pure' | 'approved-read' | 'simulation',
) {
  return Object.freeze({
    version: 1 as const,
    kind,
    output,
    retry,
    credentials: kind === 'telegram' ? ('optional-reference' as const) : ('none' as const),
  });
}
const preview = define('preview', 'input', 'simulation');
const trigger = define('trigger', 'input', 'pure');
export const registry = Object.freeze({
  Manual: trigger,
  Webhook: trigger,
  Schedule: trigger,
  Condition: define('condition', 'input', 'pure'),
  Map: define('map', 'field', 'pure'),
  Telegram: define('telegram', 'response', 'simulation'),
  HTTP: define('http', 'response', 'approved-read'),
  Email: preview,
  Database: preview,
  Slack: preview,
  Sheets: preview,
  Gmail: preview,
  Notion: preview,
  Stripe: preview,
} satisfies Record<Step, ReturnType<typeof define>>);
export function resolveHandler(name: Step, version: number = 1) {
  if (!Object.hasOwn(registry, name) || registry[name].version !== version)
    throw Error('Unsupported step or handler version');
  return registry[name];
}
const id = z.string().min(1).max(128);
export const telegramSettings = z.strictObject({
  mode: z.literal('simulation'),
  chat: z.enum(['Demo chat', 'Team updates']),
  source: z.enum(['auto', 'text', 'message']),
  credentialId: z.uuid().optional(),
});
export type TelegramSettings = z.infer<typeof telegramSettings>;
export const defaultTelegram: TelegramSettings = {
  mode: 'simulation',
  chat: 'Demo chat',
  source: 'auto',
};
export const httpSettings = z.strictObject({
  mode: z.enum(['preview', 'fixture', 'public']),
  method: z.enum(['GET', 'POST']),
  url: z.string().max(512),
  timeoutMs: z.number().int().min(250).max(5000),
  fixture: z.enum(['order', 'slow', 'redirect', 'oversize', 'error']),
  language: z.enum(['en', 'hi', 'fr']),
});
export type HttpSettings = z.infer<typeof httpSettings>;
export type HttpOutcome =
  { ok: true; status: number; body: unknown } | { ok: false; error: string };
export function orderFixture(
  method: string | undefined,
  language: string | undefined,
  received: unknown,
) {
  return { order: { total: 75 }, message: 'Order received', method, language, received };
}
export const defaultHttp: HttpSettings = {
  mode: 'fixture',
  method: 'GET',
  url: '',
  timeoutMs: 3000,
  fixture: 'order',
  language: 'en',
};
export function readUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.href !== value ||
      !url.hostname.includes('.') ||
      !/[a-z]$/.test(url.hostname) ||
      url.hostname.endsWith('.local') ||
      url.hostname.endsWith('.localhost') ||
      url.hostname.endsWith('.internal')
    )
      return null;
    return url;
  } catch {
    return null;
  }
}
const mapping = z.strictObject({
  key: z.string().max(48),
  sourceId: id.optional(),
  path: z.string().max(128),
});
export type Mapping = z.infer<typeof mapping>;
export const nodeData = z
  .object({
    handlerVersion: z.number().int().positive().optional(),
    step,
    http: httpSettings.optional(),
    telegram: telegramSettings.optional(),
    label: z.string().trim().min(1, 'Enter a label for each step').max(48),
    trigger: z.boolean(),
    sourceId: id.optional(),
    fields: z.array(mapping).min(1).max(12).optional(),
    path: z.string().max(128).optional(),
    operator: z.enum(['boolean', 'equals', 'greater', 'less']).optional(),
    compare: z.string().max(128).optional(),
  })
  .superRefine((data, ctx) => {
    const handler = registry[data.step];
    if ((data.sourceId !== undefined || data.fields) && handler.kind !== 'map')
      ctx.addIssue({ code: 'custom', message: 'Only Map accepts source references' });
    if (data.fields && (data.sourceId !== undefined || data.path !== undefined))
      ctx.addIssue({ code: 'custom', message: 'Choose one mapping mode' });
    if (data.handlerVersion !== undefined && data.handlerVersion !== handler.version)
      ctx.addIssue({ code: 'custom', message: 'Unsupported handler version' });
    // Older demo workflows started with a simulated provider event.
    const legacyEvent =
      data.trigger && !data.http && ['HTTP', 'Gmail', 'Stripe'].includes(data.step);
    if (!legacyEvent && data.trigger !== (handler.kind === 'trigger'))
      ctx.addIssue({ code: 'custom', message: 'Invalid trigger type' });
    if (data.telegram && handler.kind !== 'telegram')
      ctx.addIssue({ code: 'custom', message: 'Unexpected Telegram configuration' });
    if (data.http && handler.kind !== 'http')
      ctx.addIssue({ code: 'custom', message: 'Unexpected HTTP configuration' });
    if (data.path !== undefined && handler.kind !== 'map' && handler.kind !== 'condition')
      ctx.addIssue({ code: 'custom', message: 'Unexpected field path' });
    if ((data.operator !== undefined || data.compare !== undefined) && handler.kind !== 'condition')
      ctx.addIssue({ code: 'custom', message: 'Unexpected comparison' });
  })
  .overwrite((data) => ({ ...data, handlerVersion: data.handlerVersion ?? 1 }));
const block = z.object({
  id,
  position: z.object({ x: z.number(), y: z.number() }),
  data: nodeData,
});

const link = z.object({ id, source: id, target: id, sourceHandle: z.string().nullable() });
export const schema = z.object({
  version: z.literal(1),
  nodes: z.array(block).max(50),
  edges: z.array(link).max(200),
});
export type Graph = z.infer<typeof schema>;
export type Block = z.infer<typeof block>;
export type Link = z.infer<typeof link>;

export const draftSchema = z.object({
  id,
  name: z.string().trim().min(1).max(160),
  steps: z.array(step).min(1).max(50),
  graph: schema.optional(),
  star: z.boolean(),
  trash: z.boolean().optional(),
  color: z.number().int().min(0).max(5),
  time: z.number().int().nonnegative(),
  revision: z.number().int().nonnegative().default(0),
});
export type Draft = z.infer<typeof draftSchema>;
const scenario = z.enum(['normal', 'slow', 'recover', 'exhaust', 'telegramLost']);
export type Scenario = z.infer<typeof scenario>;
export type Publication = {
  webhook: boolean;
  endpoint: string | null;
  id: string;
  name: string;
  publication: number;
  revision: number;
  published: string;
  count: number;
};
export type DailyRuns = {
  day: string;
  total: number;
  ok: number;
  failed: number;
  cancelled: number;
  active: number;
};
export type Dashboard = {
  days: DailyRuns[];
  recent: {
    id: string;
    name: string;
    created: string;
    state: string;
    origin: string;
    publication: number | null;
    reason: string | null;
  }[];
};
export type WorkflowStatus = {
  id: string;
  publication: number | null;
  scheduled: boolean;
  state: string | null;
};
const filters = {
  query: z.string().trim().max(160).optional(),
  workflow: id.optional(),
  status: z.enum(['Created', 'Running', 'Succeeded', 'Failed', 'TimedOut', 'Cancelled']).optional(),
  from: z.iso.datetime().optional(),
  until: z.iso.datetime().optional(),
};
export type RunFilters = z.infer<z.ZodObject<typeof filters>>;
export type Attempt = {
  worker: string | null;
  number: number;
  state: string;
  started: string;
  ended: string | null;
};
const keyLabel = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-zA-Z0-9 _.-]+$/);
export const telegramTokenPattern = /^[1-9][0-9]{4,15}:[A-Za-z0-9_-]{30,64}$/;
export const credentialSecret = z
  .string()
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(1, 'Paste the key before saving.')
      .max(4096, 'This key exceeds 4096 characters.')
      .regex(/^[!-~]+$/, 'The key contains spaces or unsupported characters. Paste the key only.'),
  );
export function normalizeTelegramToken(value: string) {
  return value.replace(/[\s\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069]/gu, '');
}
const credentialInput = z.preprocess((input) => {
  if (
    typeof input === 'object' &&
    input !== null &&
    'provider' in input &&
    input.provider === 'telegram' &&
    'secret' in input &&
    typeof input.secret === 'string'
  ) {
    const clean = normalizeTelegramToken(input.secret);
    if (telegramTokenPattern.test(clean)) return { ...input, secret: clean };
  }
  return input;
}, z.unknown());
const credentialRef = { id: z.uuid(), revision: z.number().int().positive() };
const provider = z.enum(['general', 'telegram']).default('general');
export type CredentialInfo = {
  provider: 'general' | 'telegram';
  usage: string[];

  id: string;
  label: string;
  revision: number;
  updated: string;
  revoked: boolean;
};
export const manualTelegram = z.strictObject({
  action: z.literal('sendTelegram'),
  confirm: z.literal(true),
  requestId: z.uuid(),
  node: id,
  credential: z.uuid(),
  revision: z.number().int().positive(),
  chat: z
    .string()
    .regex(/^[1-9][0-9]{0,15}$/)
    .refine((v) => Number(v) < 2 ** 52),
  text: z.string().min(1).max(4096),
});
export const scheduleTelegram = manualTelegram.extend({
  action: z.literal('scheduleTelegram'),
  cron: z.string().max(80),
  zone: z.string().min(1).max(80),
});
export const directTelegram = manualTelegram.extend({
  action: z.literal('runTelegram'),
  id,
  workflowRevision: z.number().int().positive(),
  schedule: z
    .strictObject({
      calendar: z.literal(true).optional(),
      cron: scheduleTelegram.shape.cron,
      zone: scheduleTelegram.shape.zone,
    })
    .optional(),
});
export type DirectTelegram = z.infer<typeof directTelegram>;
export type AutoTelegram = z.infer<typeof scheduleTelegram>;
export type ManualTelegram = z.infer<typeof manualTelegram>;
export type TelegramStatus = 'queued' | 'sent' | 'rejected' | 'uncertain' | 'expired' | 'limited';
export const command = credentialInput.pipe(
  z.discriminatedUnion('action', [
    z.strictObject({
      action: z.literal('telegramDestination'),
      id,
      node: id,
      credential: z.uuid(),
    }),
    z.strictObject({
      action: z.literal('saveTelegramDestination'),
      id,
      node: id,
      credential: z.uuid(),
      revision: z.number().int().positive(),
      chat: manualTelegram.shape.chat.nullable(),
    }),
    directTelegram,
    manualTelegram,
    scheduleTelegram,
    z.strictObject({
      action: z.literal('findTelegramChat'),
      ...credentialRef,
      code: z.string().regex(/^relay-[a-f0-9]{12}$/),
    }),
    z.strictObject({ action: z.literal('credentials') }),
    z.strictObject({
      action: z.literal('createCredential'),
      provider,
      label: keyLabel,
      secret: credentialSecret,
    }),
    z.strictObject({
      action: z.literal('replaceCredential'),
      provider,
      ...credentialRef,
      label: keyLabel,
      secret: credentialSecret,
    }),
    z.strictObject({ action: z.literal('revokeCredential'), ...credentialRef }),
    z.object({
      action: z.literal('previewSchedule'),
      cron: z.string().max(80),
      zone: z.string().min(1).max(80),
    }),
    z.strictObject({ action: z.literal('enableHook'), id, version: z.uuid() }),
    z.strictObject({ action: z.literal('disableHook'), id, version: z.uuid(), endpoint: z.uuid() }),
    z.object({ action: z.literal('dashboard'), days: z.union([z.literal(7), z.literal(30)]) }),
    z.object({ action: z.literal('statuses') }),
    z.object({ action: z.literal('publish'), id, revision: z.number().int().positive() }),
    z.object({
      action: z.literal('versions'),
      id,
      offset: z.number().int().nonnegative().max(100000).default(0),
    }),
    z.object({ action: z.literal('version'), id, version: z.uuid() }),
    z.object({
      action: z.literal('testVersion'),
      id,
      version: z.uuid(),
      requestId: z.uuid(),
      raw: z.string().max(16000),
    }),
    z.object({ action: z.literal('load'), seed: z.array(draftSchema).max(500) }),
    z.object({ action: z.literal('save'), draft: draftSchema }),
    z.object({
      action: z.literal('run'),
      scenario: scenario.default('normal'),
      timeout: z.number().int().min(1).max(600).default(60),
      id,
      graph: schema,
      raw: z.string().max(16000),
      requestId: z.uuid(),
    }),
    z.object({
      action: z.literal('monitor'),
      ...filters,
      offset: z.number().int().min(0).max(100000).default(0),
      filter: z.enum(['All', 'Active', 'Failed', 'Dead letters']).default('All'),
    }),
    z.object({ action: z.literal('cancel'), requestId: z.uuid() }),
    z.object({ action: z.literal('review'), requestId: z.uuid() }),
    z.object({
      action: z.literal('schedule'),
      id,
      cron: z.string().max(80),
      zone: z.string().max(80),
      graph: schema,
      revision: z.number().int().positive(),
    }),
    z.object({ action: z.literal('disable'), id }),
    z.object({ action: z.literal('workers') }),
    z.object({ action: z.literal('progress'), requestId: z.uuid() }),
    z.strictObject({
      action: z.literal('resolveTelegram'),
      requestId: z.uuid(),
      node: id,
      decision: z.enum(['confirm', 'retry']),
    }),
    z.object({ action: z.literal('history'), id, offset: z.number().int().min(0).max(1000000) }),
  ]),
);
export type DeliveryReview = {
  decision: 'confirm' | 'retry' | null;
  recorded: string | null;
  canRetry: boolean;
};
export type HistoryItem = {
  duration: number | null;
  reason: string | null;
  publication: number | null;
  id: string;
  created: string;
  state: string;
  name: string;
  version: string;
  graph: Graph;
  steps: {
    attempts: number;
    manual?: TelegramStatus | null;
    delivery?: DeliveryReview | null;
    log: Attempt[];
    node: string;
    state: string;
    branch: string | null;
    simulated: boolean;
  }[];
};

export type Monitor = {
  total: number;
  active: number;
  failed: number;
  unreviewed: number;
  limit: number;
  rows: {
    id: string;
    name: string;
    state: string;
    created: string;
    duration: number | null;
    publication: number | null;
    deadline: string;
    origin: string;
    reason: string | null;
    reviewed: string | null;
    dead: boolean;
    steps: {
      branch: string | null;
      simulated: boolean;
      manual?: TelegramStatus | null;
      delivery?: DeliveryReview | null;
      log: Attempt[];
      node: string;
      label: string;
      state: string;
      token: number;
      retry_at: string | null;
    }[];
  }[];
  schedules: {
    automatic?: boolean;
    workflow: string;
    name: string;
    cron: string;
    zone: string;
    next_at: string;
  }[];
};
export type Settings = {
  id: string;
  display: string;
  name: string;
  members: { id: string; display: string }[];
  shared: { workspace: string; name: string; workflows: { name: string; steps: string[] }[] }[];
};
const label = z.string().trim().min(1).max(60);
export const settingsCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('settings'), workspace: z.uuid() }),
  z.strictObject({
    action: z.literal('profile'),
    workspace: z.uuid(),
    display: label,
    name: label,
  }),
  z.strictObject({ action: z.literal('grant'), workspace: z.uuid(), member: z.uuid() }),
  z.strictObject({ action: z.literal('revoke'), workspace: z.uuid(), member: z.uuid() }),
]);
export type SettingsCommand = z.infer<typeof settingsCommand>;
export const minimumPasswordLength = 6;
export const newPassword = z.string().min(minimumPasswordLength).max(128);
export const accountCommand = z.discriminatedUnion('action', [
  ...settingsCommand.options,
  z.object({
    action: z.literal('reset'),
    code: z.string().regex(/^[a-f0-9]{64}$/),
    password: newPassword,
  }),
  z.object({ action: z.literal('who') }),
  z.object({ action: z.literal('logout') }),
  z.object({
    action: z.literal('register'),
    email: z.string().trim().toLowerCase().email().max(254),
    password: newPassword,
  }),
  z.object({
    action: z.literal('login'),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(128),
  }),
]);

export const apiSchemas = () => ({
  account: z.toJSONSchema(accountCommand, { io: 'input' }),
  workspace: z.toJSONSchema(command, { io: 'input' }),
});
