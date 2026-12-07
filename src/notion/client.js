import { env } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';

const BASE = 'https://api.notion.com/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Llama a la API de Notion. Reintenta una vez si hay límite de solicitudes (429).
export async function notion(path, { method = 'GET', body } = {}, retry = true) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${env.notionToken}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 429 && retry) {
    const wait = Math.min(Number(res.headers.get('retry-after')) || 1, 5);
    await sleep(wait * 1000);
    return notion(path, { method, body }, false);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Los errores de Notion son útiles para el equipo (nombre de propiedad mal, etc.)
    const status = res.status === 404 ? 404 : res.status >= 500 ? 502 : 400;
    throw new HttpError(status, data.message || 'Error al hablar con Notion');
  }
  return data;
}
