import { api } from './api.js';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error('No se pudo cargar el inicio de sesión de Google'));
    document.head.append(s);
  });
}

export async function renderGoogleButton(container, { onSuccess, onError }) {
  try {
    const { googleClientId } = await api('/auth/config');
    await loadScript('https://accounts.google.com/gsi/client');
    google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async ({ credential }) => {
        try {
          onSuccess(await api('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }));
        } catch (e) { onError(e.message); }
      },
    });
    container.innerHTML = '';
    google.accounts.id.renderButton(container, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'es' });
  } catch (e) { onError(e.message); }
}

export const logout = () => api('/auth/logout', { method: 'POST' });
