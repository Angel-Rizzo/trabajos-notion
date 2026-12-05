import { env } from '../config/env.js';
import { USERS } from '../config/fields.js';
import { notion } from './client.js';
import { fromNotion } from './mappers.js';

const TTL_MS = 60_000; // cuánto tarda en notarse un alta o baja en la BD de usuarios
let cache = { at: 0, map: new Map() };

async function loadUsers() {
  const map = new Map();
  let cursor;
  do {
    const page = await notion(`/databases/${env.usersDb}/query`, {
      method: 'POST',
      body: { page_size: 100, ...(cursor && { start_cursor: cursor }) },
    });
    for (const row of page.results) {
      const p = row.properties;
      const email = String(fromNotion(p[USERS.emailProp])).trim().toLowerCase();
      if (!email) continue;
      // Si la propiedad "Activo" existe, tiene que estar tildada
      const hasActive = USERS.activeProp && p[USERS.activeProp];
      if (hasActive && !p[USERS.activeProp].checkbox) continue;
      map.set(email, { email, name: fromNotion(p[USERS.nameProp]) });
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return map;
}

// Devuelve el usuario autorizado o null
export async function findAllowedUser(email) {
  if (Date.now() - cache.at > TTL_MS) {
    try {
      cache = { at: Date.now(), map: await loadUsers() };
    } catch (err) {
      // Si Notion falla, no abrimos el acceso: se usa la última lista conocida (o vacía)
      console.error('No se pudo leer la BD de usuarios:', err.message);
      if (!cache.at) throw err;
    }
  }
  return cache.map.get(String(email).trim().toLowerCase()) ?? null;
}
