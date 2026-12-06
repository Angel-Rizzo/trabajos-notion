import { api, setSessionLostHandler } from './api.js';
import { logout, renderGoogleButton } from './auth.js';
import { loadClients } from './clients.js';
import { initForm, loadOptions } from './form.js';
import { loadJobs, setJobFields } from './jobs.js';
import { $ } from './util.js';

let fields = null;

function show(view) {
  $('#boot').hidden = true;
  $('#login-view').hidden = view !== 'login';
  $('#app-view').hidden = view !== 'app';
}

async function enterApp(user) {
  $('#user-name').textContent = user.name || user.email;
  $('#msg').textContent = '';
  show('app');
  fields ??= await api('/config');
  setJobFields(fields);
  initForm(fields, { onSaved: () => { loadJobs(); loadClients(); } });
  $('.filters').hidden = !fields.some((f) => f.input === 'relation');
  loadClients();
  loadOptions();
  loadJobs();
}

function enterLogin(message = '') {
  show('login');
  $('#login-msg').textContent = message;
  renderGoogleButton($('#g-btn'), {
    onSuccess: enterApp,
    onError: (m) => { $('#login-msg').textContent = m; },
  });
}

$('#logout').addEventListener('click', async () => {
  try { await logout(); } catch {}
  enterLogin();
});

$('#filter-client').addEventListener('change', loadJobs);

setSessionLostHandler((m) => enterLogin(m || 'Tu sesión terminó. Iniciá sesión de nuevo.'));

api('/auth/me').then(enterApp).catch(() => enterLogin());
