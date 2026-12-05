import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';

const client = new OAuth2Client();

// Verifica el token que entrega "Iniciar sesión con Google"
export async function verifyGoogleToken(idToken) {
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: env.googleClientId });
    const p = ticket.getPayload();
    if (!p?.email || !p.email_verified) throw new Error('Email no verificado');
    return { email: p.email.toLowerCase(), name: p.name || '' };
  } catch {
    throw new HttpError(401, 'No se pudo verificar tu cuenta de Google');
  }
}
