import { env } from '../config/env.js';
import { FIELDS, CREATED_BY } from '../config/fields.js';
import { HttpError } from '../middleware/errors.js';
import { notion } from './client.js';
import { findOrCreateClient, getClients } from './clients.js';
import { fromNotion, toNotion, norm } from './mappers.js';

const isPay = (f) => f.payment || f.key === 'pagado'; // monto pagado: vacío se guarda como 0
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
    relations: Object.fromEntries(
      FIELDS.filter((f) => f.type === 'relation')
        .map((f) => [f.key, (pg.properties[f.notion]?.relation || []).map((r) => r.id)]),
    ),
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

// Cómo se deja vacía cada propiedad de Notion (solo al editar)
const CLEAR = {
  rich_text: { rich_text: [] }, select: { select: null }, status: { status: null },
  multi_select: { multi_select: [] }, date: { date: null }, number: { number: null },
  url: { url: null }, email: { email: null }, phone_number: { phone_number: null },
  relation: { relation: [] },
};

// Valida y arma las propiedades.
//  - Al CREAR: vacío o 0 => no se envía (no pisa lo que hay en Notion).
//  - Al EDITAR (partial): solo se procesan los campos enviados; vacío => se borra el dato
//    y 0 => se guarda 0. Los campos que no se envían no se tocan.
async function buildProperties(values, partial = false) {
  const properties = {};
  let options = null;
  let pendingClient = null;

  for (const f of FIELDS) {
    if (partial && !(f.key in values)) continue;
    const raw = values[f.key];
    const v = typeof raw === 'string' ? raw.trim() : raw;
    const empty = v === undefined || v === null || v === '';

    if (f.required && empty) throw new HttpError(400, `Falta completar "${f.label}"`);
    if (empty) {
      if (isPay(f)) { properties[f.notion] = { number: 0 }; continue; }
      if (!partial) continue;
      if (f.type === 'title') throw new HttpError(400, `"${f.label}" no puede quedar vacío`);
      if (f.type === 'checkbox') { properties[f.notion] = { checkbox: false }; continue; }
      if (!CLEAR[f.type]) throw new HttpError(400, `No se puede vaciar "${f.label}"`);
      properties[f.notion] = CLEAR[f.type];
      continue;
    }

    if (['text', 'textarea', 'combobox', 'url'].includes(f.input) && String(v).length > MAX_TEXT)
      throw new HttpError(400, `"${f.label}" es demasiado largo (máximo ${MAX_TEXT} caracteres)`);

    if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new HttpError(400, `"${f.label}" debe ser un número`);
      if (n < 0) throw new HttpError(400, `"${f.label}" no puede ser negativo`);
      if (f.percent && n > 100) throw new HttpError(400, `"${f.label}" debe estar entre 0 y 100`);
      if (n === 0 && !partial && !isPay(f)) continue;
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

    if (f.type === 'checkbox' && !v && !partial) continue;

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

const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const sameId = (a, b) => String(a).replace(/-/g, '').toLowerCase() === String(b).replace(/-/g, '').toLowerCase();

// Edita un trabajo existente. Solo cambia los campos que llegan en "values".
export async function updateJob(id, values) {
  if (!UUID.test(id)) throw new HttpError(400, 'Trabajo inválido');
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new HttpError(400, 'Datos inválidos');

  // Solo se pueden editar páginas de la BD de trabajos (no cualquier página de Notion)
  const page = await notion(`/pages/${id}`);
  if (page.archived || !sameId(page.parent?.database_id ?? '', env.jobsDb))
    throw new HttpError(404, 'Trabajo no encontrado');

  const properties = await buildProperties(values, true);
  if (!Object.keys(properties).length) throw new HttpError(400, 'No hay cambios para guardar');

  await notion(`/pages/${id}`, { method: 'PATCH', body: { properties } });
  return { id };
}
