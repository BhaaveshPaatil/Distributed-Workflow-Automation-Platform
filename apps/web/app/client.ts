let scope = 'local-preview';
export function setScope(value: string) {
  scope = value;
}
export async function request<T>(body: unknown): Promise<T> {
  const res = await fetch('/api/workspace', {
    method: 'POST',
    headers: { 'x-relay-workspace': scope, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}

export async function account<T>(body: unknown): Promise<T> {
  const res = await fetch('/api/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}
