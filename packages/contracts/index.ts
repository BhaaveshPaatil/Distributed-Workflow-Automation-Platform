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
