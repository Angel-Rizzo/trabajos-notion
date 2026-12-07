// Variables de entorno falsas. Hay que importar este archivo ANTES que cualquier módulo de src/
import { CLIENTS_DB, JOBS_DB, USERS_DB } from './ids.js';

process.env.NOTION_TOKEN = 'token-de-prueba';
process.env.NOTION_DATABASE_ID = JOBS_DB;
process.env.NOTION_USERS_DATABASE_ID = USERS_DB;
process.env.GOOGLE_CLIENT_ID = 'cliente-de-prueba.apps.googleusercontent.com';
process.env.SESSION_SECRET = 'x'.repeat(48);
void CLIENTS_DB;
