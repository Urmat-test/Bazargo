export async function api(path, options = {}) {
  const token = localStorage.getItem('bazargo-token');
  const headers = { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) };
  const response = await fetch(`/api${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({ message: 'Серверден жооп келген жок' }));
  if (!response.ok) throw new Error(data.message || 'Ката кетти');
  return data;
}
