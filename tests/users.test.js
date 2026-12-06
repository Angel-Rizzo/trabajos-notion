import './helpers/setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeNotion } from './helpers/fakeNotion.js';
import { findAllowedUser } from '../src/notion/users.js';

installFakeNotion({
  users: [
    { email: 'Ana@Empresa.com', name: 'Ana', active: true },
    { email: 'luis@empresa.com', name: 'Luis', active: false },
  ],
});

describe('lista de usuarios autorizados', () => {
  it('deja pasar a un usuario activo, sin importar mayúsculas', async () => {
    const user = await findAllowedUser('  ana@empresa.COM ');
    assert.equal(user.name, 'Ana');
    assert.equal(user.email, 'ana@empresa.com');
  });
  it('rechaza a un usuario con Activo destildado', async () => {
    assert.equal(await findAllowedUser('luis@empresa.com'), null);
  });
  it('rechaza a un email que no está en la lista', async () => {
    assert.equal(await findAllowedUser('intruso@mail.com'), null);
  });
});
