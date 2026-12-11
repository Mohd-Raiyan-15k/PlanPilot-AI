const BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

export const auth = {
  get token() { return localStorage.getItem("token"); },
  set(token) { localStorage.setItem("token", token); },
  clear() { localStorage.removeItem("token"); },
};

export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && auth.token) { auth.clear(); window.location.reload(); }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data && (data.detail || Object.values(data).flat().join(" "));
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data;
}
