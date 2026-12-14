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
export const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('load'), seed: z.array(draftSchema).max(500) }),
  z.object({ action: z.literal('save'), draft: draftSchema }),
  z.object({
    action: z.literal('run'),
    id,
    graph: schema,
    raw: z.string().max(16000),
    requestId: z.uuid(),
  }),
  z.object({ action: z.literal('history'), id, offset: z.number().int().min(0).max(1000000) }),
]);
export type HistoryItem = {
  id: string;
  created: string;
  state: string;
  name: string;
  version: string;
  graph: Graph;
  steps: { node: string; state: string; branch: string | null; simulated: boolean }[];
};
