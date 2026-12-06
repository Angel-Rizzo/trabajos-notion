import './helpers/setup.js';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { installFakeNotion } from './helpers/fakeNotion.js';
import { app } from '../src/app.js';
import { createToken } from '../src/auth/session.js';

// Servidor real en un puerto libre; Notion simulado
installFakeNotion({
  users: [
    { email: 'ana@empresa.com', name: 'Ana', active: true },
    { email: 'baja@empresa.com', name: 'Baja', active: false },
  ],
});

let server, base;
before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const como = (email) => ({ cookie: `session=${createToken({ email, name: 'X' })}` });
const json = { 'Content-Type': 'application/json' };

describe('acceso a la API', () => {
  it('sin sesión: 401', async () => {
    for (const ruta of ['/api/jobs', '/api/clients', '/api/options', '/api/config']) {
      const res = await fetch(base + ruta);
      assert.equal(res.status, 401, ruta);
    }
  });

  it('con una sesión alterada: 401', async () => {
    const token = createToken({ email: 'ana@empresa.com', name: 'Ana' });
    const res = await fetch(base + '/api/jobs', { headers: { cookie: `session=${token.slice(0, -2)}xx` } });
    assert.equal(res.status, 401);
  });

  it('con sesión de un usuario dado de baja: 403', async () => {
    const res = await fetch(base + '/api/jobs', { headers: como('baja@empresa.com') });
    assert.equal(res.status, 403);
  });

  it('con sesión de un email que ya no está en la lista: 403', async () => {
    const res = await fetch(base + '/api/jobs', { headers: como('intruso@mail.com') });
    assert.equal(res.status, 403);
  });

  it('con sesión válida: 200', async () => {
    const res = await fetch(base + '/api/jobs', { headers: como('ana@empresa.com') });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(await res.json()));
  });

  it('editar con un id inválido: 400 con mensaje', async () => {
    const res = await fetch(base + '/api/jobs/no-es-un-id', {
      method: 'PATCH', headers: { ...json, ...como('ana@empresa.com') }, body: JSON.stringify({ values: { nombre: 'x' } }),
    });
    assert.equal(res.status, 400);
    assert.ok((await res.json()).error);
  });

  it('una ruta inexistente: 404 en JSON', async () => {
    const res = await fetch(base + '/api/no-existe', { headers: como('ana@empresa.com') });
    assert.equal(res.status, 404);
    assert.ok((await res.json()).error);
  });

  it('la configuración no revela los nombres internos de Notion', async () => {
    const res = await fetch(base + '/api/config', { headers: como('ana@empresa.com') });
    for (const campo of await res.json()) {
      assert.equal('notion' in campo, false);
      assert.equal('type' in campo, false);
    }
  });
});

describe('inicio de sesión', () => {
  it('sin credencial de Google: 400', async () => {
    const res = await fetch(base + '/api/auth/google', { method: 'POST', headers: json, body: '{}' });
    assert.equal(res.status, 400);
  });

  it('/me sin sesión: 401; con sesión válida: 200', async () => {
    assert.equal((await fetch(base + '/api/auth/me')).status, 401);
    const res = await fetch(base + '/api/auth/me', { headers: como('ana@empresa.com') });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).email, 'ana@empresa.com');
  });

  it('cerrar sesión borra la cookie', async () => {
    const res = await fetch(base + '/api/auth/logout', { method: 'POST', headers: json, body: '{}' });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie') ?? '', /^session=;/);
  });
});

describe('páginas estáticas', () => {
  it('la página principal carga y /favicon.ico no da error', async () => {
    const home = await fetch(base + '/');
    assert.equal(home.status, 200);
    assert.match(await home.text(), /<title>/);
    assert.equal((await fetch(base + '/favicon.ico')).status, 204);
  });
});
