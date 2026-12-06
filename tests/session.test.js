import './helpers/setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createToken, readCookie, readToken } from '../src/auth/session.js';

describe('sesión firmada', () => {
  it('un token válido se lee bien', () => {
    const data = readToken(createToken({ email: 'a@b.com', name: 'Ana' }));
    assert.equal(data.email, 'a@b.com');
    assert.equal(data.name, 'Ana');
  });

  it('un token alterado se rechaza', () => {
    const token = createToken({ email: 'a@b.com', name: 'Ana' });
    assert.equal(readToken(token.slice(0, -2) + 'xx'), null);
    const [payload, sig] = token.split('.');
    const otro = Buffer.from(JSON.stringify({ email: 'otro@b.com', exp: 9e12 })).toString('base64url');
    assert.equal(readToken(`${otro}.${sig}`), null);
    assert.equal(readToken(payload), null); // sin firma
  });

  it('basura, vacío y null se rechazan', () => {
    for (const x of ['', 'abc', 'a.b', null, undefined]) assert.equal(readToken(x), null);
  });

  it('un token vencido se rechaza', () => {
    const token = createToken({ email: 'a@b.com', name: 'Ana' });
    const real = Date.now;
    Date.now = () => real() + 8 * 24 * 3600 * 1000; // 8 días después (la sesión dura 7)
    try { assert.equal(readToken(token), null); } finally { Date.now = real; }
  });

  it('lee una cookie dentro de varias', () => {
    const req = { headers: { cookie: 'a=1; session=valor%20x; b=2' } };
    assert.equal(readCookie(req, 'session'), 'valor x');
    assert.equal(readCookie(req, 'falta'), null);
    assert.equal(readCookie({ headers: {} }, 'session'), null);
  });
});
