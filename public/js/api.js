let onSessionLost = () => {};
export const setSessionLostHandler = (fn) => { onSessionLost = fn; };

export async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    ...opts,
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Sesión vencida o acceso retirado (las rutas de login manejan sus propios errores)
    if ((res.status === 401 || res.status === 403) && !path.startsWith('/auth/')) onSessionLost(data.error);
    throw new Error(data.error || 'Error inesperado');
  }
  return data;
}
