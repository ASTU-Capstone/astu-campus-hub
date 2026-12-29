export async function apiRequest(path, options = {}) {

  const headers = {
    'X-ASTU-Session': 'cookie',
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const res = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('astu:check-session'));
    }
    throw error;
  }
  return data;
}
