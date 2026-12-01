import { COOKIE, readCookie, readToken } from '../auth/session.js';
import { findAllowedUser } from '../notion/users.js';
import { HttpError } from './errors.js';

// Exige sesión válida Y que el email siga autorizado en la BD de usuarios
export async function requireUser(req, _res, next) {
  const session = readToken(readCookie(req, COOKIE));
  if (!session) throw new HttpError(401, 'Iniciá sesión para continuar');

  const user = await findAllowedUser(session.email);
  if (!user) throw new HttpError(403, 'Tu acceso fue desactivado');

  req.user = user;
  next();
}
