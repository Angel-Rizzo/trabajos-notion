import { env } from '../config/env.js';
import { FIELDS } from '../config/fields.js';
import { HttpError } from '../middleware/errors.js';
import { notion } from './client.js';
import { fromNotion, norm, toNotion } from './mappers.js';

const TTL_MS = 60_000; // los clientes nuevos de Notion se ven en la app en ~1 minuto
let cache = { at: 0, list: [], dbId: null };
const byName = (a, b) => a.name.localeCompare(b.name, 'es');

// BD relacionada: se descubre sola a partir de la propiedad "Cliente" de la BD de trabajos
export async function relatedDatabaseId() {
  const rf = FIELDS.find((f) => f.type === 'relation');
  if (!rf) return null;
  const db = await notion(`/databases/${env.jobsDb}`);
  const id = db.properties[rf.notion]?.relation?.database_id;
  if (!id) throw new HttpError(400, `"${rf.notion}" no es una relación con otra base de datos`);
  return id;
}

async function loadClients() {
  const dbId = await relatedDatabaseId();
  if (!dbId) return { list: [], dbId: null };
  const list = [];
  let cursor;
  do {
    const page = await notion(`/databases/${dbId}/query`, {
      method: 'POST',
      body: { page_size: 100, ...(cursor && { start_cursor: cursor }) },
    });
    for (const row of page.results) {
      const title = Object.values(row.properties).find((p) => p.type === 'title');
      const name = title ? String(fromNotion(title)).trim() : '';
      list.push({ id: row.id, name: name || 'Sin nombre' });
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return { list: list.sort(byName), dbId };
}

export async function getClients() {
  if (Date.now() - cache.at > TTL_MS) cache = { at: Date.now(), ...(await loadClients()) };
  return cache.list;
}

async function findOrCreate(name) {
  const clean = String(name).trim().replace(/\s+/g, ' ');
  const found = (await getClients()).find((c) => norm(c.name) === norm(clean));
  if (found) return found;

  // No existe: se crea en la BD Clientes (usa su columna de título, sea cual sea su nombre)
  const schema = await notion(`/databases/${cache.dbId}`);
  const titleProp = Object.entries(schema.properties).find(([, p]) => p.type === 'title')?.[0];
  if (!titleProp) throw new HttpError(400, 'La BD de clientes no tiene una columna de título');
  const page = await notion('/pages', {
    method: 'POST',
    body: { parent: { database_id: cache.dbId }, properties: { [titleProp]: toNotion('title', clean) } },
  });
  const created = { id: page.id, name: clean };
  cache.list = [...cache.list, created].sort(byName);
  return created;
}

// En fila: dos pedidos simultáneos con el mismo cliente nuevo no lo crean dos veces
let queue = Promise.resolve();
export function findOrCreateClient(name) {
  const run = queue.then(() => findOrCreate(name));
  queue = run.catch(() => {});
  return run;
}
