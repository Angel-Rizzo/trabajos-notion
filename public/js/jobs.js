import { api } from './api.js';
import { loadClients } from './clients.js';
import { startEdit } from './edit.js';
import { loadOptions } from './form.js';
import { $, esc, norm } from './util.js';

let fields = [];
const store = new Map(); // id -> HTML del detalle (se muestra en el diálogo)
const byId = new Map();  // id -> trabajo completo (para editarlo)
export const setJobFields = (f) => { fields = f; };

function fmt(f, v) {
  if (f.input === 'date') {
    const d = new Date(v.includes('T') ? v : v + 'T00:00:00');
    return isNaN(d) ? v : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (f.input === 'number' && !f.percent && v !== '' && !isNaN(v)) return Number(v).toLocaleString('es-AR');
  return v;
}

// Etapa según el avance: sin empezar (rojo), en progreso (amarillo), terminado (verde)
const stageOf = (n) => (n === null || n <= 0 ? 'todo' : n >= 100 ? 'done' : 'doing');
const STAGE_LABEL = { todo: 'Sin empezar', doing: null, done: 'Terminado' };
// Ciudad que se agrega a la búsqueda si la dirección no la menciona
const CITY = 'Bahía Blanca, Buenos Aires, Argentina';
const CITY_KEY = 'bahia blanca';
const mapUrl = (addr) => {
  const query = norm(addr).includes(CITY_KEY) ? addr : `${addr}, ${CITY}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
};
const isAddress = (f) => f.map || f.key === 'direccion';
const isMoney = (f) => f.key === 'presupuesto';

// Devuelve el cuadrado (nombre, dirección, presupuesto) y el detalle completo
export function renderJob(j) {
  const [first, ...rest] = fields;
  const title = j.values[first.key] || 'Sin título';
  const rows = [], notes = [];
  let pct = null, address = '', money = '', client = '', moneyLabel = 'Presupuesto';

  for (const f of rest) {
    const v = j.values[f.key];
    if (v === '' || v == null) continue;
    if (f.percent) {
      pct = Math.max(0, Math.min(100, parseInt(v) || 0));
    } else if (f.input === 'textarea') {
      notes.push(`<p class="note"><small>${esc(f.label)}</small>${esc(v)}</p>`);
    } else {
      if (isAddress(f)) address = String(v);
      if (f.input === 'relation') client = String(v);
      if (isMoney(f)) money = fmt(f, v);
      rows.push(`<div><dt>${esc(f.label)}</dt><dd>${esc(fmt(f, v))}</dd></div>`);
    }
  }
  const moneyField = rest.find(isMoney);
  if (moneyField) moneyLabel = moneyField.label;

  const stage = stageOf(pct);
  // El texto acompaña al color, para no depender solo del color
  const badge = `<span class="badge">${STAGE_LABEL[stage] ?? pct + '%'}</span>`;

  const tile = `<article class="job" data-stage="${stage}">
    <button type="button" class="tile" data-id="${esc(j.id)}" aria-haspopup="dialog">
      <span class="t-top"><span class="t-name">${esc(title)}</span>${badge}</span>
      ${client ? `<span class="t-client">${esc(client)}</span>` : ''}
      ${address ? `<span class="t-addr">${esc(address)}</span>` : ''}
      <span class="t-money"><small>${esc(moneyLabel)}</small><b>${money ? esc(money) : '—'}</b></span>
    </button>
  </article>`;

  const bar = pct === null ? '' : `<div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance"><i style="width:${pct}%"></i></div><div class="bar-label">Avance: ${pct}%</div>`;
  const mapBtn = address ? `<a class="btn" href="${mapUrl(address)}" target="_blank" rel="noopener">Abrir en el mapa</a>` : '';
  const detail = `<div class="dlg" data-stage="${stage}">
    <header class="dlg-head">
      <div><h3>${esc(title)}</h3>${address ? `<p class="dlg-sub">${esc(address)}</p>` : ''}</div>
      <button type="button" class="ghost" data-close>Cerrar</button>
    </header>
    ${bar}
    ${rows.length ? `<dl class="rows">${rows.join('')}</dl>` : ''}${notes.join('')}
    <div class="actions"><button type="button" data-edit="${esc(j.id)}">Editar</button>${mapBtn}<a class="btn ghost" href="${esc(j.url)}" target="_blank" rel="noopener">Abrir en Notion</a></div>
  </div>`;

  return { tile, detail };
}

export async function loadJobs() {
  try {
    const cliente = $('#filter-client')?.value || '';
    const jobs = await api('/jobs' + (cliente ? `?cliente=${encodeURIComponent(cliente)}` : ''));
    store.clear();
    byId.clear();
    $('#list').innerHTML = jobs.length
      ? jobs.map((j) => { const r = renderJob(j); store.set(j.id, r.detail); byId.set(j.id, j); return r.tile; }).join('')
      : `<p>${cliente ? 'Ese cliente todavía no tiene trabajos.' : 'Todavía no hay trabajos. Registrá el primero arriba.'}</p>`;
  } catch (e) { $('#list').textContent = e.message; }
}

// Abrir y cerrar el detalle (un solo listener para toda la página)
if (typeof document.addEventListener === 'function') {
  document.addEventListener('click', (e) => {
    const dlg = $('#detail');
    const editBtn = e.target.closest?.('[data-edit]');
    if (editBtn && byId.has(editBtn.dataset.edit)) {
      const job = byId.get(editBtn.dataset.edit);
      try {
        startEdit(job, fields, {
          onCancel: () => { $('#detail-body').innerHTML = store.get(job.id); },
          onSaved: () => { dlg.close(); loadJobs(); loadClients(); loadOptions(); },
        });
      } catch (err) {
        // Si algo falla, que se vea en pantalla y en la consola (F12) en vez de no hacer nada
        console.error('No se pudo abrir la edición:', err);
        editBtn.insertAdjacentHTML('afterend', `<p class="err" role="alert">No se pudo abrir la edición: ${esc(err.message)}</p>`);
      }
      return;
    }
    const tile = e.target.closest?.('.tile');
    if (tile && store.has(tile.dataset.id)) {
      $('#detail-body').innerHTML = store.get(tile.dataset.id);
      dlg.showModal();
    } else if (e.target.closest?.('[data-close]') || e.target === dlg) {
      dlg.close();
    }
  });
}
