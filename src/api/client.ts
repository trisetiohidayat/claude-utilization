const BASE = '/api';

export async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json() as { error?: string } & T;
  if (!res.ok || (data as { error?: string }).error) {
    throw new Error((data as { error?: string }).error || `${path} ${res.status}`);
  }
  return data;
}
