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

function card(j) {
  const [first, ...rest] = fields;
  const rows = [], notes = [];
  let bar = '';
  for (const f of rest) {
    const v = j.values[f.key];
    if (v === '' || v == null) continue;
    if (f.percent) {
      const n = Math.max(0, Math.min(100, parseInt(v) || 0));
      bar = `<div class="bar" role="progressbar" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(f.label)}"><i style="width:${n}%"></i></div><div class="bar-label">${esc(f.label)}: ${n}%</div>`;
    } else if (f.input === 'textarea') {
      notes.push(`<p class="note"><small>${esc(f.label)}</small>${esc(v)}</p>`);
    } else {
      rows.push(`<div><dt>${esc(f.label)}</dt><dd>${esc(fmt(f, v))}</dd></div>`);
    }
  }
  return `<article class="job">
    <div class="job-head"><h3>${esc(j.values[first.key]) || 'Sin título'}</h3><a href="${esc(j.url)}" target="_blank" rel="noopener">Abrir en Notion</a></div>
    ${bar}${rows.length ? `<dl class="rows">${rows.join('')}</dl>` : ''}${notes.join('')}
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
