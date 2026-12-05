import { Router } from 'express';
import { env } from '../config/env.js';
import { verifyGoogleToken } from '../auth/google.js';
import { COOKIE, cookieOptions, createToken, readCookie, readToken } from '../auth/session.js';
import { findAllowedUser } from '../notion/users.js';
import { HttpError } from '../middleware/errors.js';

const router = Router();

// Dato público que necesita el navegador para mostrar el botón de Google
router.get('/config', (_req, res) => res.json({ googleClientId: env.googleClientId }));

router.post('/google', async (req, res) => {
  const { credential } = req.body ?? {};
  if (typeof credential !== 'string') throw new HttpError(400, 'Falta la credencial de Google');

  const google = await verifyGoogleToken(credential);
  const user = await findAllowedUser(google.email);
  if (!user) {
    console.warn(`Acceso denegado: ${google.email}`);
    throw new HttpError(403, `La cuenta ${google.email} no está autorizada. Pedile acceso al administrador.`);
  }

  const name = user.name || google.name;
  res.cookie(COOKIE, createToken({ email: user.email, name }), cookieOptions(req));
  res.json({ email: user.email, name });
});

router.get('/me', async (req, res) => {
  const session = readToken(readCookie(req, COOKIE));
  const user = session && (await findAllowedUser(session.email));
  if (!user) throw new HttpError(401, 'Sin sesión');
  res.json({ email: user.email, name: user.name });
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE, { ...cookieOptions(req), maxAge: undefined });
  res.json({ ok: true });
});

export default router;
