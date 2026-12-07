import { api } from './api.js';
import { getClientNames } from './clients.js';
import { getOptionNames } from './form.js';
import { $, esc } from './util.js';

// Valor inicial de cada campo, tal como se muestra al editar
function initial(f, job) {
  const v = job.values[f.key] ?? '';
  if (f.input === 'checkbox') return v === 'Sí';
  if (f.percent) return v === '' ? '' : String(parseInt(v) || 0);
  if (f.payment || f.key === 'pagado') return v === '' ? '0' : String(v);
  if (f.input === 'date') return String(v).slice(0, 10);
  return String(v);
}

function fieldHtml(f, value, locked) {
  const label = esc(f.label);
  const req = f.required ? 'required' : '';
  const dis = locked ? 'disabled title="Tiene más de un cliente: editalo en Notion"' : '';
  const val = esc(value);
  switch (f.input) {
    case 'textarea':
      return `<label>${label}<textarea name="${f.key}" rows="3" maxlength="2000" ${req}>${val}</textarea></label>`;
    case 'select':
      return `<label>${label}<select name="${f.key}" ${req}>${f.required ? '' : '<option value="">(vacío)</option>'}${
        f.options.map((o) => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    case 'combobox':
    case 'relation': {
      const names = f.input === 'relation' ? getClientNames() : getOptionNames(f.key);
      return `<label>${label}<input name="${f.key}" list="edl-${f.key}" autocomplete="off" maxlength="200" value="${val}" ${req} ${dis}><datalist id="edl-${f.key}">${
        names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></label>`;
    }
    case 'checkbox':
      return `<label class="check"><input type="checkbox" name="${f.key}" ${value ? 'checked' : ''}> ${label}</label>`;
    case 'number': {
      const lim = `min="${f.min ?? 0}" ${f.max !== undefined ? `max="${f.max}"` : ''}`;
      return `<label>${label}<input name="${f.key}" type="number" step="any" inputmode="decimal" ${lim} value="${val}" ${req}></label>`;
    }
    default:
      return `<label>${label}<input name="${f.key}" type="${f.input}" maxlength="2000" value="${val}" ${req}></label>`;
  }
}

// Muestra el formulario de edición dentro del diálogo.
// Solo se envían los campos que cambiaron: vaciar un campo lo borra; poner 0 guarda 0.
export function startEdit(job, fields, { onCancel, onSaved }) {
  const orig = {};
  const html = fields.map((f) => {
    orig[f.key] = initial(f, job);
    const locked = f.input === 'relation' && (job.relations?.[f.key]?.length ?? 0) > 1;
    return fieldHtml(f, orig[f.key], locked);
  });

  $('#detail-body').innerHTML = `<form class="dlg edit-form" data-stage="none">
    <h3>Editar trabajo</h3>
    <p class="dlg-sub">Solo se guarda lo que cambies. Si vaciás un campo, se borra su dato.</p>
    ${html.join('')}
    <div class="actions">
      <button type="submit">Guardar cambios</button>
      <button type="button" class="ghost" data-cancel>Cancelar</button>
    </div>
    <p class="err" role="alert"></p>
  </form>`;

  const form = $('#detail-body').querySelector('form');
  const msg = form.querySelector('.err');
  form.querySelector('[data-cancel]').addEventListener('click', onCancel);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const changes = {};
    for (const f of fields) {
      const el = form.elements[f.key];
      if (!el || el.disabled) continue;
      const cur = f.input === 'checkbox' ? el.checked : el.value.trim();
      const before = f.input === 'checkbox' ? orig[f.key] : String(orig[f.key]).trim();
      if (cur !== before) changes[f.key] = cur;
    }
    if (!Object.keys(changes).length) { msg.textContent = 'No hay cambios para guardar.'; return; }

    const btn = e.submitter;
    btn.disabled = true; msg.textContent = '';
    try {
      await api(`/jobs/${encodeURIComponent(job.id)}`, { method: 'PATCH', body: JSON.stringify({ values: changes }) });
      onSaved();
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  });
}
