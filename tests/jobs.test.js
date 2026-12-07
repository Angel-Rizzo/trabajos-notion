import './helpers/setup.js';
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeNotion } from './helpers/fakeNotion.js';
import { ANA, JOBS_DB, JOB_ID, OTHER_ID } from './helpers/ids.js';
import { FIELDS } from '../src/config/fields.js';
import { createJob, listJobs, updateJob } from '../src/notion/jobs.js';

// Nombre de la propiedad de Notion según la clave del campo (usa TU fields.js)
const P = (key) => FIELDS.find((f) => f.key === key)?.notion;
const sin = (key) => (P(key) ? false : `tu fields.js no tiene el campo "${key}"`);
const base = { nombre: 'Techo', direccion: 'Alsina 1' };
const rechazado = (fn, status) => assert.rejects(fn, (e) => e.status === status);

let fake;
beforeEach(() => {
  fake = installFakeNotion();
  fake.pages[JOB_ID] = { parent: { database_id: JOBS_DB }, archived: false };
});
const lastPatch = () => fake.patches().at(-1).body.properties;
const lastCreate = () => fake.jobCreates().at(-1).body.properties;

describe('crear un trabajo', () => {
  it('exige nombre y dirección', async () => {
    await rechazado(() => createJob({ direccion: 'x' }, {}), 400);
    await rechazado(() => createJob({ nombre: 'x' }, {}), 400);
  });

  it('vacío y 0 no se envían (no pisan lo que hay en Notion), salvo el monto pagado que arranca en 0', async () => {
    await createJob({ ...base, presupuesto: '0', estado: '0', comentarios: '', cliente: '' }, {});
    assert.deepEqual(Object.keys(lastCreate()).sort(), [P('nombre'), P('direccion'), ...(P('pagado') ? [P('pagado')] : [])].sort());
  });

  it('rechaza datos inválidos', { skip: sin('presupuesto') || sin('estado') || sin('fecha_cita') }, async () => {
    await rechazado(() => createJob({ ...base, presupuesto: '-5' }, {}), 400);
    await rechazado(() => createJob({ ...base, presupuesto: 'abc' }, {}), 400);
    await rechazado(() => createJob({ ...base, estado: '150' }, {}), 400);
    await rechazado(() => createJob({ ...base, fecha_cita: 'no-es-fecha' }, {}), 400);
    await rechazado(() => createJob({ ...base, comentarios: 'x'.repeat(2001) }, {}), 400);
    assert.equal(fake.jobCreates().length, 0);
  });

  it('monto pagado: si no se carga, se guarda 0; un monto válido se guarda; negativo se rechaza', { skip: sin('pagado') }, async () => {
    await createJob({ ...base }, {});
    assert.deepEqual(lastCreate()[P('pagado')], { number: 0 });
    await createJob({ ...base, pagado: '' }, {});
    assert.deepEqual(lastCreate()[P('pagado')], { number: 0 });
    await createJob({ ...base, pagado: '50000' }, {});
    assert.deepEqual(lastCreate()[P('pagado')], { number: 50000 });
    await rechazado(() => createJob({ ...base, pagado: '-1' }, {}), 400);
  });

  it('el porcentaje se guarda como fracción (70 -> 0.7)', { skip: sin('estado') }, async () => {
    await createJob({ ...base, estado: '70' }, {});
    assert.equal(lastCreate()[P('estado')].number, 0.7);
  });

  it('dirección existente (sin importar mayúsculas, tildes ni espacios repetidos) reutiliza la opción', async () => {
    await createJob({ nombre: 'A', direccion: 'av. colon  123' }, {});
    assert.equal(lastCreate()[P('direccion')].select.name, 'Av. Colón 123');
  });

  it('dirección nueva se crea tal cual, sin comas', async () => {
    await createJob({ nombre: 'A', direccion: 'Belgrano 5, Punta Alta' }, {});
    assert.equal(lastCreate()[P('direccion')].select.name, 'Belgrano 5 - Punta Alta');
  });
});

describe('cliente al crear', { skip: sin('cliente') }, () => {
  it('usa uno existente aunque se escriba distinto, sin crear otro', async () => {
    await createJob({ ...base, cliente: '  ana   GOMEZ ' }, {});
    assert.equal(fake.clientCreates().length, 0);
    assert.equal(lastCreate()[P('cliente')].relation[0].id, ANA);
  });

  it('si no existe, lo crea en Clientes y vincula el trabajo', async () => {
    await createJob({ ...base, cliente: 'Carlos Díaz' }, {});
    assert.equal(fake.clientCreates().length, 1);
    assert.equal(Object.values(fake.clientCreates()[0].body.properties)[0].title[0].text.content, 'Carlos Díaz');
    assert.equal(lastCreate()[P('cliente')].relation[0].id, fake.clients.find((c) => c.name === 'Carlos Díaz').id);
  });

  it('si otro campo falla, no deja un cliente suelto', async () => {
    await rechazado(() => createJob({ ...base, presupuesto: '-1', cliente: 'Fantasma SA' }, {}), 400);
    assert.equal(fake.clientCreates().length, 0);
  });

  it('dos pedidos simultáneos con el mismo cliente nuevo lo crean una sola vez', async () => {
    await Promise.all([
      createJob({ ...base, cliente: 'Laura Ruiz' }, {}),
      createJob({ ...base, cliente: 'laura ruiz' }, {}),
    ]);
    assert.equal(fake.clientCreates().length, 1);
  });
});

describe('editar un trabajo', () => {
  it('solo envía el campo que cambió', { skip: sin('presupuesto') }, async () => {
    await updateJob(JOB_ID, { presupuesto: '200000' });
    assert.deepEqual(lastPatch(), { [P('presupuesto')]: { number: 200000 } });
  });

  it('monto pagado: se puede corregir; si se vacía, vale 0 (nunca queda vacío)', { skip: sin('pagado') }, async () => {
    await updateJob(JOB_ID, { pagado: '30000' });
    assert.deepEqual(lastPatch(), { [P('pagado')]: { number: 30000 } });
    await updateJob(JOB_ID, { pagado: '' });
    assert.deepEqual(lastPatch(), { [P('pagado')]: { number: 0 } });
  });

  it('el avance puede volver a 0', { skip: sin('estado') }, async () => {
    await updateJob(JOB_ID, { estado: '0' });
    assert.deepEqual(lastPatch(), { [P('estado')]: { number: 0 } });
  });

  it('vaciar un campo borra su dato', { skip: sin('presupuesto') || sin('comentarios') || sin('fecha_cita') }, async () => {
    await updateJob(JOB_ID, { presupuesto: '', comentarios: '', fecha_cita: '' });
    assert.deepEqual(lastPatch(), {
      [P('presupuesto')]: { number: null },
      [P('comentarios')]: { rich_text: [] },
      [P('fecha_cita')]: { date: null },
    });
  });

  it('nombre y dirección no pueden quedar vacíos', async () => {
    await rechazado(() => updateJob(JOB_ID, { nombre: '' }), 400);
    await rechazado(() => updateJob(JOB_ID, { direccion: '' }), 400);
  });

  it('rechaza un avance mayor a 100', { skip: sin('estado') }, async () => {
    await rechazado(() => updateJob(JOB_ID, { estado: '150' }), 400);
  });

  it('sin cambios o con claves desconocidas: rechazado', async () => {
    await rechazado(() => updateJob(JOB_ID, {}), 400);
    await rechazado(() => updateJob(JOB_ID, { inventado: 'x' }), 400);
    await rechazado(() => updateJob(JOB_ID, null), 400);
  });

  it('rechaza ids inválidos', async () => {
    await rechazado(() => updateJob('no-es-un-id', { nombre: 'x' }), 400);
  });

  it('no deja editar páginas de otra base de datos', async () => {
    fake.pages[OTHER_ID] = { parent: { database_id: 'otra-bd' }, archived: false };
    await rechazado(() => updateJob(OTHER_ID, { nombre: 'x' }), 404);
    assert.equal(fake.patches().length, 0);
  });

  it('no edita trabajos archivados ni páginas inexistentes', async () => {
    fake.pages[JOB_ID].archived = true;
    await rechazado(() => updateJob(JOB_ID, { nombre: 'x' }), 404);
    await rechazado(() => updateJob('99999999-9999-9999-9999-999999999999', { nombre: 'x' }), 404);
  });

  it('cliente: vacío lo quita; uno nuevo se crea y se vincula', { skip: sin('cliente') }, async () => {
    await updateJob(JOB_ID, { cliente: '' });
    assert.deepEqual(lastPatch(), { [P('cliente')]: { relation: [] } });
    await updateJob(JOB_ID, { cliente: 'Marta Sosa' });
    assert.equal(fake.clientCreates().length, 1);
    assert.equal(lastPatch()[P('cliente')].relation.length, 1);
  });

  it('si otro campo falla, no se crea un cliente suelto', { skip: sin('cliente') || sin('estado') }, async () => {
    await rechazado(() => updateJob(JOB_ID, { cliente: 'Otro Cliente', estado: '999' }), 400);
    assert.equal(fake.clientCreates().length, 0);
  });
});

describe('listar trabajos', { skip: sin('cliente') || sin('estado') }, () => {
  const fila = {
    id: 'j1', url: 'https://notion.so/j1',
    properties: {
      [P('nombre')]: { type: 'title', title: [{ plain_text: 'Techo' }] },
      [P('estado')]: { type: 'number', number: 0.6 },
      [P('cliente')]: { type: 'relation', relation: [{ id: ANA }] },
    },
  };

  it('muestra el nombre del cliente, el porcentaje y los ids de relación', async () => {
    fake.jobs = [fila];
    const [job] = await listJobs();
    assert.equal(job.values.cliente, 'Ana Gómez');
    assert.equal(job.values.estado, '60%');
    assert.deepEqual(job.relations.cliente, [ANA]);
    assert.equal(fake.jobQueries().at(-1).body.filter, undefined);
  });

  it('filtra por cliente enviando la relación a Notion', async () => {
    await listJobs(ANA);
    const { filter } = fake.jobQueries().at(-1).body;
    assert.equal(filter.property, P('cliente'));
    assert.equal(filter.relation.contains, ANA);
  });

  it('rechaza un id de cliente inválido', async () => {
    await rechazado(() => listJobs('x; drop'), 400);
  });
});
