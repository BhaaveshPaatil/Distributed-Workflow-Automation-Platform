import type { Result } from '@workflow/engine';
import { displayJson, type branchRoute } from './preview';
export function StepPreview({
  preview,
  route,
  sample,
  edited,
  setOverride,
  condition,
  telegram = false,
}: {
  preview: Result;
  route: ReturnType<typeof branchRoute>;
  sample: string;
  edited: boolean;
  setOverride: (value?: string) => void;
  condition: boolean;
  telegram?: boolean;
}) {
  return (
    <>
      {' '}
      <div className="map-preview">
        <div className="row">
          <strong>Live preview</strong>
          <span>Local only</span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          {route ? (
            <div className="branch-verdict" style={{ color: route.color }}>
              <b>{route.branch === 'true' ? 'True' : 'False'}</b> → {route.targets}
            </div>
          ) : preview.state === 'Succeeded' ? (
            <pre aria-label={telegram ? 'Simulated Telegram output' : 'Mapped output'}>
              {displayJson(preview.output)}
            </pre>
          ) : (
            <p className="preview-note">
              {preview.state === 'Skipped'
                ? 'This branch is inactive for this sample.'
                : preview.note}
            </p>
          )}
        </div>
      </div>
      <details className="map-sample" open={condition}>
        <summary>Sample input</summary>
        <label>
          Trigger JSON
          <textarea
            spellCheck={false}
            maxLength={16000}
            value={sample}
            onChange={(e) => setOverride(e.target.value)}
          />
        </label>
        <button type="button" disabled={!edited} onClick={() => setOverride(undefined)}>
          Reset to test input
        </button>
        <p>Edits stay in this panel. HTTP examples use local data.</p>
        {preview.input !== undefined && (
          <>
            <strong>Input to {condition ? 'Condition' : telegram ? 'Telegram' : 'Map'}</strong>
            <pre>{displayJson(preview.input)}</pre>
          </>
        )}
      </details>
    </>
  );
}
