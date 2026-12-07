import { api } from './api.js';
import { getClientNames } from './clients.js';
import { $, esc, norm } from './util.js';

let fields = [];
let opts = {};
let bound = false;
let onSaved = () => {};

export const getOptionNames = (key) => opts[key] || [];

export function setOpen(open) {
  $('#form').hidden = !open;
  $('#toggle').setAttribute('aria-expanded', open);
  try { localStorage.setItem('panelOpen', open ? '1' : '0'); } catch {}
}

function fieldHtml(f) {
  const req = f.required ? 'required' : '';
  switch (f.input) {
    case 'textarea':
      return `<label>${esc(f.label)}<textarea name="${f.key}" rows="3" maxlength="2000" ${req}></textarea></label>`;
    case 'select':
      return `<label>${esc(f.label)}<select name="${f.key}" ${req}>${
        (f.required ? '' : '<option value="">(sin cambio)</option>') + f.options.map((o) => `<option>${esc(o)}</option>`).join('')
      }</select></label>`;
    case 'combobox':
      return `<label>${esc(f.label)}<input name="${f.key}" list="dl-${f.key}" autocomplete="off" maxlength="2000" ${req}><datalist id="dl-${f.key}"></datalist><small class="hint" id="hint-${f.key}"></small></label>`;
    case 'relation':
      return `<label>${esc(f.label)}<input name="${f.key}" list="dl-${f.key}" autocomplete="off" maxlength="200" ${req}><datalist id="dl-${f.key}" data-clients></datalist><small class="hint" id="hint-${f.key}"></small></label>`;
    case 'checkbox':
      return `<label class="check"><input type="checkbox" name="${f.key}"> ${esc(f.label)}</label>`;
    case 'number': {
      const lim = `${f.min !== undefined ? `min="${f.min}"` : 'min="0"'} ${f.max !== undefined ? `max="${f.max}"` : ''}`;
      return `<label>${esc(f.label)}<input name="${f.key}" type="number" step="any" inputmode="decimal" ${lim} ${f.payment || f.key === 'pagado' ? 'value="0"' : ''} ${req}></label>`;
    }
    default:
      return `<label>${esc(f.label)}<input name="${f.key}" type="${f.input}" ${f.input === 'text' ? 'maxlength="2000"' : ''} ${req}></label>`;
  }
}

function updateHint(f) {
  const v = $('#form').elements[f.key].value;
  const hint = $('#hint-' + f.key);
  if (!v.trim()) { hint.textContent = ''; return; }
  const names = f.input === 'relation' ? getClientNames() : opts[f.key] || [];
  const found = names.some((o) => norm(o) === norm(v));
  hint.textContent = f.input === 'relation'
    ? (found ? 'Cliente existente.' : 'Cliente nuevo: se va a crear al guardar.')
    : (found ? 'Ya existe en Notion.' : 'Nueva: se va a crear al guardar.');
}

export async function loadOptions() {
  try { opts = await api('/options'); } catch { opts = {}; }
  for (const f of fields.filter((f) => f.input === 'combobox')) {
    $('#dl-' + f.key).innerHTML = (opts[f.key] || []).map((o) => `<option value="${esc(o)}">`).join('');
    updateHint(f);
  }
}

function bindOnce() {
  if (bound) return;
  bound = true;

  $('#toggle').addEventListener('click', () => setOpen($('#form').hidden));

  $('#form').addEventListener('input', (e) => {
    const f = fields.find((f) => f.key === e.target.name && ['combobox', 'relation'].includes(f.input));
    if (f) updateHint(f);
  });

  $('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter, msg = $('#msg');
    const body = {};
    for (const f of fields) {
      const el = e.target.elements[f.key];
      body[f.key] = f.input === 'checkbox' ? el.checked : el.value;
    }
    btn.disabled = true; msg.className = ''; msg.textContent = 'Guardando…';
    try {
      await api('/jobs', { method: 'POST', body: JSON.stringify(body) });
      msg.className = 'ok'; msg.textContent = 'Trabajo guardado.';
      e.target.reset(); setOpen(false); loadOptions(); onSaved();
    } catch (err) { msg.className = 'err'; msg.textContent = err.message; }
    btn.disabled = false;
  });
}

export function initForm(fieldList, { onSaved: cb }) {
  fields = fieldList;
  onSaved = cb;
  $('#form').innerHTML = fields.map(fieldHtml).join('') + '<button type="submit">Guardar en Notion</button>';
  bindOnce();
  let saved = null; try { saved = localStorage.getItem('panelOpen'); } catch {}
  setOpen(saved !== '0');
}
