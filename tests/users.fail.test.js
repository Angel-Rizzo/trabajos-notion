import './helpers/setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeNotion } from './helpers/fakeNotion.js';
import { findAllowedUser } from '../src/notion/users.js';

describe('si Notion falla', () => {
  it('no abre el acceso: da error en lugar de dejar entrar', async () => {
    installFakeNotion({ fail: true, users: [{ email: 'ana@empresa.com', name: 'Ana', active: true }] });
    await assert.rejects(() => findAllowedUser('ana@empresa.com'));
  });
});
