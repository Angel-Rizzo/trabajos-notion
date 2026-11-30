import express from 'express';
import { FIELDS } from './config.js';

const { NOTION_TOKEN, NOTION_DATABASE_ID, APP_PASSWORD, PORT = 3000 } = process.env;
const NOTION = 'https://api.notion.com/v1';
const headers = {
  Authorization: `Bearer ${NOTION_TOKEN}`,
  'Notion-Version': '2022-06-28',
  'Content-Type': 'application/json',
};

const app = express();
app.use(express.json());
app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.use(express.static('public'));

// Clave compartida simple para el equipo
app.use('/api', (req, res, next) => {
  if (APP_PASSWORD && req.get('x-app-password') !== APP_PASSWORD)
    return res.status(401).json({ error: 'Clave incorrecta' });
  next();
});

const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().toLowerCase().replace(/\s+/g, ' ');

// Opciones actuales de cada select tipo combobox, leídas de Notion
async function getOptions() {
  const r = await fetch(`${NOTION}/databases/${NOTION_DATABASE_ID}`, { headers });
  const data = await r.json();
  if (!r.ok) throw new Error(data.message);
  const out = {};
  for (const f of FIELDS.filter(f => f.input === 'combobox'))
    out[f.key] = (data.properties[f.notion]?.select?.options || []).map(o => o.name);
  return out;
}

const toNotion = (type, v) => {
  switch (type) {
    case 'title': return { title: [{ text: { content: String(v) } }] };
    case 'rich_text': return { rich_text: [{ text: { content: String(v) } }] };
    case 'select': return { select: { name: String(v).replace(/,/g, ' -').trim().slice(0, 100) } };
    case 'status': return { status: { name: v } };
    case 'multi_select': return { multi_select: [].concat(v).map(name => ({ name })) };
    case 'date': return { date: { start: v } };
    case 'number': return { number: Number(v) };
    case 'checkbox': return { checkbox: !!v };
    case 'url': return { url: v };
    case 'email': return { email: v };
    case 'phone_number': return { phone_number: v };
  }
};

const fromNotion = (p) => {
  if (!p) return '';
  const plain = (a) => (a || []).map(t => t.plain_text).join('');
  switch (p.type) {
    case 'title': return plain(p.title);
    case 'rich_text': return plain(p.rich_text);
    case 'select': return p.select?.name ?? '';
    case 'status': return p.status?.name ?? '';
    case 'multi_select': return p.multi_select.map(o => o.name).join(', ');
    case 'date': return p.date?.start ?? '';
    case 'number': return p.number ?? '';
    case 'checkbox': return p.checkbox ? 'Sí' : 'No';
    default: return p[p.type] ?? '';
  }
};

app.get('/api/config', (_req, res) =>
  res.json(FIELDS.map(({ notion, type, ...f }) => f)));

app.get('/api/options', async (_req, res) => {
  try { res.json(await getOptions()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/jobs', async (_req, res) => {
  const r = await fetch(`${NOTION}/databases/${NOTION_DATABASE_ID}/query`, {
    method: 'POST', headers,
    body: JSON.stringify({ page_size: 20, sorts: [{ timestamp: 'created_time', direction: 'descending' }] }),
  });
  const data = await r.json();
  if (!r.ok) return res.status(r.status).json({ error: data.message });
  res.json(data.results.map(pg => ({
    id: pg.id, url: pg.url,
    values: Object.fromEntries(FIELDS.map(f => {
      const v = fromNotion(pg.properties[f.notion]);
      return [f.key, f.percent && v !== '' ? `${Math.round(v * 100)}%` : v];
    })),
  })));
});

app.post('/api/jobs', async (req, res) => {
  const properties = {};
  let options = null;
  for (const f of FIELDS) {
    const v = req.body[f.key];
    if (f.required && !String(v ?? '').trim())
      return res.status(400).json({ error: `Falta completar "${f.label}"` });
    // Vacío o 0: no se envía, así no pisa lo que ya hay en Notion
    if (v === undefined || v === null || String(v).trim() === '') continue;
    if (f.type === 'number' && Number(v) === 0) continue;
    if (f.type === 'checkbox' && !v) continue;
    if (f.input === 'combobox') {
      options ??= await getOptions().catch(() => ({}));
      // Si ya existe (sin importar mayúsculas ni tildes) usa esa; si no, Notion crea la nueva
      const existing = (options[f.key] || []).find(o => norm(o) === norm(v));
      properties[f.notion] = toNotion(f.type, existing ?? v);
      continue;
    }
    if (f.percent) {
      const n = Number(v);
      if (!(n >= 0 && n <= 100))
        return res.status(400).json({ error: `"${f.label}" debe estar entre 0 y 100` });
      properties[f.notion] = { number: n / 100 };
      continue;
    }
    properties[f.notion] = toNotion(f.type, v);
  }
  const r = await fetch(`${NOTION}/pages`, {
    method: 'POST', headers,
    body: JSON.stringify({ parent: { database_id: NOTION_DATABASE_ID }, properties }),
  });
  const data = await r.json();
  if (!r.ok) return res.status(r.status).json({ error: data.message });
  res.json({ id: data.id, url: data.url });
});

app.listen(PORT, () => console.log(`App en http://localhost:${PORT}`));
