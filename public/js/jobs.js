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
const isPayment = (f) => f.payment || f.key === 'pagado'; // columna "monto pagado"

// Estado de pago: compara lo pagado con el presupuesto
//  none: sin pagos | partial: pagó una parte | paid: pagó todo | open: hay pagos pero no hay presupuesto
export function paymentOf(budget, paid) {
  const b = Number(budget) || 0;
  const p = Number(paid) || 0;
  if (p <= 0) return { status: 'none', paid: 0, balance: b, excess: 0, pct: 0 };
  if (b <= 0) return { status: 'open', paid: p, balance: 0, excess: 0, pct: 0 };
  return {
    status: p >= b ? 'paid' : 'partial',
    paid: p, balance: Math.max(0, b - p), excess: Math.max(0, p - b), pct: Math.min(100, Math.round((p / b) * 100)),
  };
}
const PAY_LABEL = { none: 'Sin pagos', partial: 'Parcial', paid: 'Pagado', open: 'Con pagos' };
const num = (n) => Number(n).toLocaleString('es-AR');

// Devuelve el cuadrado (nombre, dirección, presupuesto) y el detalle completo
export function renderJob(j) {
  const [first, ...rest] = fields;
  const title = j.values[first.key] || 'Sin título';
  const rows = [], notes = [];
  let pct = null, address = '', money = '', client = '', moneyLabel = 'Presupuesto';
  let budget = '', paid = '';

  for (const f of rest) {
    const v = j.values[f.key];
    if (v === '' || v == null) continue;
    if (isPayment(f)) {
      paid = v; // se muestra en el bloque de pagos, no como un dato más
    } else if (f.percent) {
      pct = Math.max(0, Math.min(100, parseInt(v) || 0));
    } else if (f.input === 'textarea') {
      notes.push(`<p class="note"><small>${esc(f.label)}</small>${esc(v)}</p>`);
    } else {
      if (isAddress(f)) address = String(v);
      if (f.input === 'relation') client = String(v);
      if (isMoney(f)) { money = fmt(f, v); budget = v; }
      rows.push(`<div><dt>${esc(f.label)}</dt><dd>${esc(fmt(f, v))}</dd></div>`);
    }
  }
  const moneyField = rest.find(isMoney);
  if (moneyField) moneyLabel = moneyField.label;

  const stage = stageOf(pct);
  // Pagos: solo si la columna está configurada en fields.js
  const pay = rest.some(isPayment) ? paymentOf(budget, paid) : null;
  const payChip = pay ? `<span class="pay-chip" data-pay="${pay.status}">${PAY_LABEL[pay.status]}</span>` : '';
  const payBox = !pay ? '' : `<div class="pay-box" data-pay="${pay.status}">
      ${payChip}
      <p class="pay-sum">Pagado ${num(pay.paid)}${budget ? ` de ${num(budget)}` : ''}${pay.balance ? ` · Saldo ${num(pay.balance)}` : ''}${pay.excess ? ` · Pagado de más ${num(pay.excess)}` : ''}</p>
      ${pay.status === 'partial' || pay.status === 'paid' ? `<div class="bar pay-bar" role="progressbar" aria-valuenow="${pay.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Pagado"><i style="width:${pay.pct}%"></i></div>` : ''}
    </div>`;
  // El texto acompaña al color, para no depender solo del color
  const badge = `<span class="badge">${STAGE_LABEL[stage] ?? pct + '%'}</span>`;

  const tile = `<article class="job" data-stage="${stage}">
    <button type="button" class="tile" data-id="${esc(j.id)}" aria-haspopup="dialog">
      <span class="t-top"><span class="t-name">${esc(title)}</span>${badge}</span>
      ${client ? `<span class="t-client">${esc(client)}</span>` : ''}
      ${address ? `<span class="t-addr">${esc(address)}</span>` : ''}
      <span class="t-money"><span><small>${esc(moneyLabel)}</small><b>${money ? esc(money) : '—'}</b></span>${payChip}</span>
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
    ${payBox}
    ${rows.length ? `<dl class="rows">${rows.join('')}</dl>` : ''}${notes.join('')}
    <div class="actions"><button type="button" data-edit="${esc(j.id)}">Editar</button>${mapBtn}<a class="btn ghost" href="${esc(j.url)}" target="_blank" rel="noopener">Abrir en Notion</a></div>
  </div>`;

  return { tile, detail };
}

// Guarda los trabajos mostrados (en el orden de la lista) y devuelve el HTML de los cuadrados
export function registerJobs(jobs) {
  store.clear();
  byId.clear();
  return jobs.map((j) => { const r = renderJob(j); store.set(j.id, r.detail); byId.set(j.id, j); return r.tile; }).join('');
}

export async function loadJobs() {
  try {
    const cliente = $('#filter-client')?.value || '';
    const jobs = await api('/jobs' + (cliente ? `?cliente=${encodeURIComponent(cliente)}` : ''));
    $('#list').innerHTML = jobs.length
      ? registerJobs(jobs)
      : `<p>${cliente ? 'Ese cliente todavía no tiene trabajos.' : 'Todavía no hay trabajos. Registrá el primero arriba.'}</p>`;
    if (!jobs.length) { store.clear(); byId.clear(); }
  } catch (e) { $('#list').textContent = e.message; }
}

// ---- Detalle con flechas para ir al trabajo anterior o siguiente ----
let currentId = null;

export function showJob(id) {
  const ids = [...store.keys()]; // mismo orden que la lista (y respeta el filtro por cliente)
  const i = ids.indexOf(id);
  if (i < 0) return;
  currentId = id;
  const nav = `<nav class="dlg-nav" aria-label="Navegar entre trabajos">
    <button type="button" class="nav-btn" data-nav="-1" ${i === 0 ? 'disabled' : ''}>‹ Anterior</button>
    <span class="dlg-count" aria-live="polite">${i + 1} de ${ids.length}</span>
    <button type="button" class="nav-btn" data-nav="1" ${i === ids.length - 1 ? 'disabled' : ''}>Siguiente ›</button>
  </nav>`;
  $('#detail-body').innerHTML = nav + store.get(id);
  const dlg = $('#detail');
  if (dlg) dlg.scrollTop = 0;
}

export function stepJob(dir) {
  const ids = [...store.keys()];
  const i = ids.indexOf(currentId) + dir;
  if (i >= 0 && i < ids.length) showJob(ids[i]);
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
          onCancel: () => showJob(job.id),
          onSaved: () => { dlg.close(); loadJobs(); loadClients(); loadOptions(); },
        });
      } catch (err) {
        // Si algo falla, que se vea en pantalla y en la consola (F12) en vez de no hacer nada
        console.error('No se pudo abrir la edición:', err);
        editBtn.insertAdjacentHTML('afterend', `<p class="err" role="alert">No se pudo abrir la edición: ${esc(err.message)}</p>`);
      }
      return;
    }
    const navBtn = e.target.closest?.('[data-nav]');
    if (navBtn) { stepJob(Number(navBtn.dataset.nav)); return; }

    const tile = e.target.closest?.('.tile');
    if (tile && store.has(tile.dataset.id)) {
      showJob(tile.dataset.id);
      dlg.showModal();
    } else if (e.target.closest?.('[data-close]') || e.target === dlg) {
      dlg.close();
    }
  });

  // Flechas del teclado (solo en la vista de detalle, no mientras se escribe o se edita)
  document.addEventListener('keydown', (e) => {
    const dlg = $('#detail');
    if (!dlg?.open || !dlg.querySelector('.dlg-nav')) return;
    if (e.target.closest?.('input, textarea, select')) return;
    if (e.key === 'ArrowLeft') { stepJob(-1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { stepJob(1); e.preventDefault(); }
  });

  // Deslizar el dedo hacia los costados en el celular
  const dlgEl = $('#detail');
  if (dlgEl) {
    let x0 = null, y0 = null;
    dlgEl.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    dlgEl.addEventListener('touchend', (e) => {
      if (x0 === null || !dlgEl.querySelector('.dlg-nav')) { x0 = null; return; }
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dy) < 40) stepJob(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
}
