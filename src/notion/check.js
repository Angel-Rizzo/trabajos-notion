import { env } from '../config/env.js';
import { FIELDS, USERS } from '../config/fields.js';
import { notion } from './client.js';
import { relatedDatabaseId } from './clients.js';

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Compara fields.js con las propiedades reales de Notion y avisa en la consola
function compare(label, props, wanted) {
  const names = Object.keys(props);
  const out = [];
  for (const w of wanted) {
    const prop = props[w.name];
    if (!prop) {
      const near = names.find((n) => same(n, w.name));
      out.push(near
        ? `${label}: "${w.name}" no existe, pero hay una parecida: ${JSON.stringify(near)}. Copiá ese nombre exacto (revisá espacios o mayúsculas).`
        : `${label}: no existe la propiedad "${w.name}". Las que hay son: ${names.map((n) => JSON.stringify(n)).join(', ')}`);
      continue;
    }
    if (w.type && prop.type !== w.type)
      out.push(`${label}: "${w.name}" es de tipo ${prop.type} en Notion y en fields.js dice ${w.type}.`);
    if (w.percent && prop.type === 'number' && prop.number?.format !== 'percent')
      out.push(`${label}: "${w.name}" es un número sin formato de porcentaje (formato: ${prop.number?.format}). En Notion debería ser Número con formato Porcentaje.`);
  }
  return out;
}

export async function checkConfig() {
  try {
    const [jobs, users] = await Promise.all([
      notion(`/databases/${env.jobsDb}`),
      notion(`/databases/${env.usersDb}`),
    ]);
    const problems = [
      ...compare('BD de trabajos', jobs.properties,
        FIELDS.map((f) => ({ name: f.notion, type: f.type, percent: f.percent }))),
      ...compare('BD de usuarios', users.properties, [
        { name: USERS.emailProp }, { name: USERS.nameProp },
      ]),
    ];
    if (FIELDS.some((f) => f.type === 'relation')) {
      try {
        await notion(`/databases/${await relatedDatabaseId()}`);
      } catch {
        problems.push('No se puede leer la BD relacionada de Cliente (Clientes). Conectale la integración desde el menú "..." > Conexiones.');
      }
    }
    if (problems.length) {
      console.warn('\n⚠ Revisá la configuración de campos:');
      problems.forEach((p) => console.warn(`  - ${p}`));
      console.warn('');
    } else {
      console.log('Campos de Notion verificados: todo coincide.');
    }
  } catch (err) {
    console.warn(`No se pudo verificar la configuración con Notion: ${err.message}`);
  }
}
