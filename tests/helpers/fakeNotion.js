// Notion simulado: reemplaza fetch para que las pruebas nunca toquen tu Notion real.
// Las llamadas a localhost (las pruebas de la API) pasan por el fetch verdadero.
import { FIELDS, USERS } from '../../src/config/fields.js';
import { ANA, BETO, CLIENTS_DB, JOBS_DB, USERS_DB } from './ids.js';

const realFetch = globalThis.fetch;
const NOTION = 'https://api.notion.com/v1';
const CLIENT_TITLE = 'Nombre del cliente'; // el nombre de la columna título no importa

export function installFakeNotion(overrides = {}) {
  const state = {
    calls: [],
    fail: false,
    addressOptions: ['Av. Colón 123'],
    clients: [{ id: ANA, name: 'Ana Gómez' }, { id: BETO, name: 'Beto Ruiz' }],
    users: [],  // { email, name, active }
    jobs: [],   // filas crudas tal como las devuelve Notion
    pages: {},  // id -> { parent: { database_id }, archived }
    ...overrides,
  };
  let seq = 0;

  const reply = (status, json) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => json });
  const title = (name) => ({ type: 'title', title: [{ plain_text: name }] });

  const schemaProp = (f) => {
    const p = { type: f.type };
    if (f.type === 'number') p.number = { format: f.percent ? 'percent' : 'number' };
    if (f.type === 'select') p.select = { options: state.addressOptions.map((name) => ({ name })) };
    if (f.type === 'relation') p.relation = { database_id: CLIENTS_DB };
    return p;
  };

  globalThis.fetch = async (url, init = {}) => {
    if (!String(url).startsWith(NOTION)) return realFetch(url, init);
    const path = String(url).slice(NOTION.length);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    state.calls.push({ method, path, body });
    if (state.fail) return reply(500, { message: 'Notion caído' });

    if (method === 'GET' && path === `/databases/${JOBS_DB}`)
      return reply(200, { properties: Object.fromEntries(FIELDS.map((f) => [f.notion, schemaProp(f)])) });
    if (method === 'GET' && path === `/databases/${CLIENTS_DB}`)
      return reply(200, { properties: { [CLIENT_TITLE]: { type: 'title' } } });
    if (method === 'POST' && path === `/databases/${CLIENTS_DB}/query`)
      return reply(200, { has_more: false, results: state.clients.map((c) => ({ id: c.id, properties: { [CLIENT_TITLE]: title(c.name) } })) });
    if (method === 'POST' && path === `/databases/${USERS_DB}/query`)
      return reply(200, { has_more: false, results: state.users.map((u) => ({
        id: u.email,
        properties: {
          [USERS.emailProp]: { type: 'email', email: u.email },
          [USERS.nameProp]: title(u.name),
          [USERS.activeProp]: { type: 'checkbox', checkbox: u.active },
        },
      })) });
    if (method === 'POST' && path === `/databases/${JOBS_DB}/query`)
      return reply(200, { has_more: false, results: state.jobs });

    const page = path.match(/^\/pages\/([^/]+)$/);
    if (page && method === 'GET')
      return state.pages[page[1]] ? reply(200, state.pages[page[1]]) : reply(404, { message: 'No existe' });
    if (page && method === 'PATCH') return reply(200, { id: page[1] });
    if (path === '/pages' && method === 'POST') {
      const id = `pagina-${++seq}`;
      if (body.parent.database_id === CLIENTS_DB) {
        const content = Object.values(body.properties)[0].title[0].text.content;
        state.clients.push({ id, name: content });
      }
      return reply(200, { id, url: `https://notion.so/${id}` });
    }
    throw new Error(`El Notion simulado no conoce: ${method} ${path}`);
  };

  const pagesPosted = (db) => state.calls.filter((c) => c.method === 'POST' && c.path === '/pages' && c.body.parent.database_id === db);
  state.jobCreates = () => pagesPosted(JOBS_DB);
  state.clientCreates = () => pagesPosted(CLIENTS_DB);
  state.patches = () => state.calls.filter((c) => c.method === 'PATCH');
  state.jobQueries = () => state.calls.filter((c) => c.method === 'POST' && c.path === `/databases/${JOBS_DB}/query`);
  return state;
}

export const restoreFetch = () => { globalThis.fetch = realFetch; };
