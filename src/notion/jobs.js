import { env } from '../config/env.js';
import { FIELDS, CREATED_BY } from '../config/fields.js';
import { HttpError } from '../middleware/errors.js';
import { notion } from './client.js';
import { findOrCreateClient, getClients } from './clients.js';
import { fromNotion, toNotion, norm } from './mappers.js';

const MAX_TEXT = 2000; // límite de Notion por bloque de texto

// Opciones actuales de cada select tipo combobox
export async function getOptions() {
  const db = await notion(`/databases/${env.jobsDb}`);
  const out = {};
  for (const f of FIELDS.filter((f) => f.input === 'combobox')) {
    out[f.key] = (db.properties[f.notion]?.select?.options || []).map((o) => o.name);
  }
  return out;
}

export async function listJobs(clienteId) {
  const rf = FIELDS.find((f) => f.type === 'relation');
  const body = { page_size: 100, sorts: [{ timestamp: 'created_time', direction: 'descending' }] };
  if (clienteId) {
    if (!rf || !/^[0-9a-f-]{32,36}$/i.test(clienteId)) throw new HttpError(400, 'Cliente inválido');
    body.filter = { property: rf.notion, relation: { contains: clienteId } };
  }
  const [data, clients] = await Promise.all([
    notion(`/databases/${env.jobsDb}/query`, { method: 'POST', body }),
    rf ? getClients().catch(() => []) : [],
  ]);
  const nameById = new Map(clients.map((c) => [c.id, c.name]));

  return data.results.map((pg) => ({
    id: pg.id,
    url: pg.url,
    values: Object.fromEntries(
      FIELDS.map((f) => {
        const p = pg.properties[f.notion];
        if (f.type === 'relation')
          return [f.key, (p?.relation || []).map((r) => nameById.get(r.id) ?? '').filter(Boolean).join(', ')];
        const v = fromNotion(p);
        return [f.key, f.percent && v !== '' ? `${Math.round(v * 100)}%` : v];
      }),
    ),
  }));
}

// Valida y arma las propiedades. Vacío o 0 => no se envía (no pisa lo que hay en Notion).
async function buildProperties(values) {
  const properties = {};
  let options = null;
  let pendingClient = null;

  for (const f of FIELDS) {
    const raw = values[f.key];
    const v = typeof raw === 'string' ? raw.trim() : raw;
    const empty = v === undefined || v === null || v === '';

    if (f.required && empty) throw new HttpError(400, `Falta completar "${f.label}"`);
    if (empty) continue;

    if (['text', 'textarea', 'combobox', 'url'].includes(f.input) && String(v).length > MAX_TEXT)
      throw new HttpError(400, `"${f.label}" es demasiado largo (máximo ${MAX_TEXT} caracteres)`);

    if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new HttpError(400, `"${f.label}" debe ser un número`);
      if (n < 0) throw new HttpError(400, `"${f.label}" no puede ser negativo`);
      if (f.percent && n > 100) throw new HttpError(400, `"${f.label}" debe estar entre 0 y 100`);
      if (n === 0) continue;
      properties[f.notion] = { number: f.percent ? n / 100 : n };
      continue;
    }

    if (f.type === 'relation') {
      if (String(v).length > 200) throw new HttpError(400, `"${f.label}" es demasiado largo (máximo 200 caracteres)`);
      pendingClient = { f, name: String(v) }; // se resuelve al final, cuando el resto ya está validado
      continue;
    }

    if (f.type === 'date' && Number.isNaN(Date.parse(v)))
      throw new HttpError(400, `"${f.label}" no es una fecha válida`);

    if (f.type === 'checkbox' && !v) continue;

    if (f.input === 'combobox') {
      options ??= await getOptions().catch(() => ({}));
      // Si ya existe (sin importar mayúsculas ni tildes) usa esa; si no, Notion crea la nueva
      const existing = (options[f.key] || []).find((o) => norm(o) === norm(v));
      properties[f.notion] = toNotion(f.type, existing ?? v);
      continue;
    }

    properties[f.notion] = toNotion(f.type, v);
  }

  // Cliente: si existe lo usa; si no, lo crea en la BD Clientes (recién acá, para no dejar
  // clientes sueltos si otro campo estaba mal)
  if (pendingClient) {
    const client = await findOrCreateClient(pendingClient.name);
    properties[pendingClient.f.notion] = toNotion('relation', client.id);
  }
  return properties;
}

export async function createJob(values, user) {
  const properties = await buildProperties(values);
  if (CREATED_BY) {
    properties[CREATED_BY.notion] = toNotion(CREATED_BY.type, `${user.name || user.email} <${user.email}>`);
  }
  const page = await notion('/pages', {
    method: 'POST',
    body: { parent: { database_id: env.jobsDb }, properties },
  });
  return { id: page.id, url: page.url };
}
