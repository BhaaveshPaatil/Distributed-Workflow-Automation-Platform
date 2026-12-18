import { draftSchema, type Draft } from '@workflow/contracts';
import { configurationIssue } from '@workflow/engine';
export function canAutosave(draft: Draft) {
  return (
    draft.revision > 0 &&
    !!draft.graph &&
    draftSchema.safeParse(draft).success &&
    draft.graph.nodes.every((n) => !configurationIssue(n.data))
  );
}
export function deferSave(save: () => void) {
  const timer = setTimeout(save, 1500);
  return () => clearTimeout(timer);
}
