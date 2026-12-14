import { z } from 'zod';
const step = z.enum([
  'Manual',
  'Webhook',
  'Schedule',
  'Condition',
  'Map',
  'HTTP',
  'Email',
  'Database',
  'Slack',
  'Sheets',
  'Gmail',
  'Notion',
  'Stripe',
]);
const id = z.string().min(1).max(128);
const block = z.object({
  id,
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    step,
    label: z.string().trim().min(1, 'Enter a label for each step').max(48),
    trigger: z.boolean(),
    path: z.string().max(128).optional(),
    operator: z.enum(['boolean', 'equals', 'greater', 'less']).optional(),
    compare: z.string().max(128).optional(),
  }),
});
const link = z.object({ id, source: id, target: id, sourceHandle: z.string().nullable() });
export const schema = z.object({
  version: z.literal(1),
  nodes: z.array(block).max(50),
  edges: z.array(link).max(200),
});
export type Graph = z.infer<typeof schema>;
export type Step = z.infer<typeof step>;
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
const scenario = z.enum(['normal', 'slow', 'recover', 'exhaust']);
export type Scenario = z.infer<typeof scenario>;
export type Publication = {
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
export const command = z.discriminatedUnion('action', [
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
  z.object({ action: z.literal('history'), id, offset: z.number().int().min(0).max(1000000) }),
]);
export type HistoryItem = {
  publication: number | null;
  id: string;
  created: string;
  state: string;
  name: string;
  version: string;
  graph: Graph;
  steps: {
    attempts: number;
    log: {
      worker: string | null;
      number: number;
      state: string;
      started: string;
      ended: string | null;
    }[];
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
    deadline: string;
    origin: string;
    reason: string | null;
    reviewed: string | null;
    dead: boolean;
    steps: { node: string; label: string; state: string; token: number; retry_at: string | null }[];
  }[];
  schedules: { workflow: string; name: string; cron: string; zone: string; next_at: string }[];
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
export const accountCommand = z.discriminatedUnion('action', [
  ...settingsCommand.options,
  z.object({
    action: z.literal('reset'),
    code: z.string().regex(/^[a-f0-9]{64}$/),
    password: z.string().min(12).max(128),
  }),
  z.object({ action: z.literal('who') }),
  z.object({ action: z.literal('logout') }),
  z.object({
    action: z.literal('register'),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(12).max(128),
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
