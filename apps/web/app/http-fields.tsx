import { defaultHttp, type HttpSettings } from '@workflow/contracts';
export default function HttpFields({
  settings,
  change,
}: {
  settings: HttpSettings | undefined;
  change: (value: HttpSettings, field: string) => void;
}) {
  const value: HttpSettings = settings ?? { ...defaultHttp, mode: 'preview' };
  function set(patch: Partial<HttpSettings>) {
    change({ ...value, ...patch }, Object.keys(patch)[0]!);
  }
  return (
    <>
      <label>
        Destination
        <select
          value={value.mode}
          onChange={(e) =>
            set({ mode: e.target.value as HttpSettings['mode'], method: 'GET', url: '' })
          }
        >
          <option value="preview">Simulation</option>
          <option value="fixture">Local test server</option>
          <option value="public">Approved HTTPS URL</option>
        </select>
      </label>
      {value.mode === 'preview' ? (
        <p>No request is sent. Input passes through unchanged.</p>
      ) : (
        <>
          <label>
            Method
            <select
              disabled={value.mode === 'public'}
              value={value.method}
              onChange={(e) => set({ method: e.target.value as HttpSettings['method'] })}
            >
              <option>GET</option>
              <option>POST</option>
            </select>
          </label>
          {value.mode === 'fixture' ? (
            <label>
              Local response
              <select
                value={value.fixture}
                onChange={(e) => set({ fixture: e.target.value as HttpSettings['fixture'] })}
              >
                <option value="order">Sample order</option>
                <option value="error">Service unavailable</option>
                <option value="slow">Timeout</option>
                <option value="redirect">Redirect</option>
                <option value="oversize">Oversized response</option>
              </select>
            </label>
          ) : (
            <>
              <label>
                HTTPS URL
                <input
                  type="url"
                  maxLength={512}
                  placeholder="https://api.example.org/orders"
                  autoComplete="off"
                  value={value.url}
                  onChange={(e) => set({ url: e.target.value })}
                />
              </label>
              <p>
                Only approved read-only URLs work in private workspaces. URLs are saved in history.
                Never enter keys or personal data.
              </p>
            </>
          )}
          <label>
            Accept-Language
            <select
              value={value.language}
              onChange={(e) => set({ language: e.target.value as HttpSettings['language'] })}
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="fr">French</option>
            </select>
          </label>
          <label>
            Timeout
            <select
              value={value.timeoutMs}
              onChange={(e) => set({ timeoutMs: Number(e.target.value) })}
            >
              {[250, 500, 1000, 2000, 3000, 5000].map((ms) => (
                <option key={ms} value={ms}>
                  {ms} ms
                </option>
              ))}
            </select>
          </label>
          <p>
            {value.method === 'POST'
              ? 'The test server echoes the previous step’s JSON in body.received.'
              : 'GET sends no workflow data.'}{' '}
            Map the response using body.order.total or status.
          </p>
        </>
      )}
    </>
  );
}
