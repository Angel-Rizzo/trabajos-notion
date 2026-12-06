import { api } from './api.js';
import { esc } from './util.js';

let list = [];
export const getClientNames = () => list.map((c) => c.name);

// Carga los clientes y rellena el filtro (<select data-clients>) y las sugerencias del formulario
export async function loadClients() {
  try { list = await api('/clients'); } catch { list = []; /* sin acceso a Clientes */ }

  for (const sel of document.querySelectorAll('select[data-clients]')) {
    const keep = sel.value;
    const blank = sel.querySelector('option[value=""]')?.outerHTML ?? '';
    sel.innerHTML = blank + list.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    sel.value = keep;
  }
  for (const dl of document.querySelectorAll('datalist[data-clients]')) {
    dl.innerHTML = list.map((c) => `<option value="${esc(c.name)}">`).join('');
  }
}
