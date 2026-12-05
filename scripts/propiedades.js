// Muestra propiedades reales de tus BD de Notion (nombre exacto y tipo).
// Uso: npm run props
const { NOTION_TOKEN, NOTION_DATABASE_ID, NOTION_USERS_DATABASE_ID } = process.env;

async function show(title, id) {
  if (!id) return console.log(`\n${title}: falta el ID en .env`);
  const r = await fetch(`https://api.notion.com/v1/databases/${id}`, {
    headers: { Authorization: `Bearer ${NOTION_TOKEN}`, 'Notion-Version': '2022-06-28' },
  });
  const d = await r.json();
  if (!r.ok) return console.error(`\n${title}: ${d.message}`);
  console.log(`\n${title}:\n`);
  for (const [name, p] of Object.entries(d.properties)) {
    const extra = p.type === 'number' ? ` (formato: ${p.number.format})` : '';
    console.log(`  "${name}"  ->  ${p.type}${extra}`);
  }
}

await show('BD de trabajos', NOTION_DATABASE_ID);
await show('BD de usuarios autorizados', NOTION_USERS_DATABASE_ID);
console.log('');
