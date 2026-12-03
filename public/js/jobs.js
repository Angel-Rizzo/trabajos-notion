import { api } from './api.js';
import { $, esc } from './util.js';

let fields = [];
export const setJobFields = (f) => { fields = f; };

function fmt(f, v) {
  if (f.input === 'date') {
    const d = new Date(v.includes('T') ? v : v + 'T00:00:00');
    return isNaN(d) ? v : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (f.input === 'number' && !f.percent && v !== '' && !isNaN(v)) return Number(v).toLocaleString('es-AR');
  return v;
}

// Etapa según el avance, para el color de la tarjeta
const stageOf = (n) => (n === null ? 'none' : n >= 100 ? 'done' : n >= 50 ? 'mid' : n > 0 ? 'low' : 'none');
const mapUrl = (addr) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;

export function card(j) {
  const [first, ...rest] = fields;
  const rows = [], notes = [];
  let pct = null, address = '';

  for (const f of rest) {
    const v = j.values[f.key];
    if (v === '' || v == null) continue;
    if (f.percent) {
      pct = Math.max(0, Math.min(100, parseInt(v) || 0));
    } else if (f.input === 'textarea') {
      notes.push(`<p class="note"><small>${esc(f.label)}</small>${esc(v)}</p>`);
    } else {
      // El campo de dirección alimenta el botón del mapa (f.map o la clave "direccion")
      if (f.map || f.key === 'direccion') address = String(v);
      rows.push(`<div><dt>${esc(f.label)}</dt><dd>${esc(fmt(f, v))}</dd></div>`);
    }
  }

  const stage = stageOf(pct);
  const badge = pct === null ? '' : `<span class="badge">${pct}%</span>`;
  const bar = pct === null ? '' : `<div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance"><i style="width:${pct}%"></i></div>`;
  const mapBtn = address ? `<a class="btn" href="${mapUrl(address)}" target="_blank" rel="noopener">Abrir en el mapa</a>` : '';

  return `<article class="job" data-stage="${stage}">
    <details>
      <summary>
        <div class="sum-main">
          <h3>${esc(j.values[first.key]) || 'Sin título'}</h3>
          ${address ? `<p class="sum-sub">${esc(address)}</p>` : ''}
        </div>
        ${badge}<span class="chev" aria-hidden="true">▾</span>
        ${bar}
      </summary>
      <div class="detail">
        ${rows.length ? `<dl class="rows">${rows.join('')}</dl>` : ''}${notes.join('')}
        <div class="actions">${mapBtn}<a class="btn ghost" href="${esc(j.url)}" target="_blank" rel="noopener">Abrir en Notion</a></div>
      </div>
    </details>
  </article>`;
}

export async function loadJobs() {
  try {
    const jobs = await api('/jobs');
    $('#list').innerHTML = jobs.length
      ? jobs.map(card).join('')
      : '<p>Todavía no hay trabajos. Registrá el primero arriba.</p>';
  } catch (e) { $('#list').textContent = e.message; }
}
