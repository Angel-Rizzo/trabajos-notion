const REQUIRED = [
  'NOTION_TOKEN',
  'NOTION_DATABASE_ID',
  'NOTION_USERS_DATABASE_ID',
  'GOOGLE_CLIENT_ID',
  'SESSION_SECRET',
];

const missing = REQUIRED.filter((k) => !process.env[k]?.trim());
if (missing.length) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}`);
  console.error('Revisá tu archivo .env (o las variables del servicio en Render).');
  process.exit(1);
}
if (process.env.SESSION_SECRET.length < 32) {
  console.error('SESSION_SECRET debe tener al menos 32 caracteres.');
  process.exit(1);
}

export const env = {
  notionToken: process.env.NOTION_TOKEN.trim(),
  jobsDb: process.env.NOTION_DATABASE_ID.trim(),
  usersDb: process.env.NOTION_USERS_DATABASE_ID.trim(),
  googleClientId: process.env.GOOGLE_CLIENT_ID.trim(),
  sessionSecret: process.env.SESSION_SECRET,
  port: Number(process.env.PORT) || 3000,
};
