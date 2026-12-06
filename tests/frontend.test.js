import './helpers/setup.js';
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS = path.join(ROOT, 'public', 'js');
const archivos = readdirSync(JS).filter((f) => f.endsWith('.js'));
const leer = (f) => readFileSync(path.join(JS, f), 'utf8');
// Sin comentarios de línea (así un "algo()" en un comentario no cuenta como uso)
const sinComentarios = (s) => s.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/\s.*$/gm, '');
const EXPORT = /export\s+(?:async\s+)?(?:function|const|let|class)\s+([\w$]+)/g;
const IMPORT = /import\s*\{([^}]+)\}\s*from\s*'\.\/([\w]+\.js)'/g;

describe('módulos del navegador (public/js)', () => {
  const exportsDe = Object.fromEntries(archivos.map((f) => [f, new Set([...leer(f).matchAll(EXPORT)].map((m) => m[1]))]));

  it('todo lo que se importa existe en el otro archivo', () => {
    for (const f of archivos) {
      for (const [, lista, desde] of leer(f).matchAll(IMPORT)) {
        assert.ok(existsSync(path.join(JS, desde)), `${f} importa ${desde}, que no existe`);
        for (const n of lista.split(',').map((x) => x.trim()).filter(Boolean))
          assert.ok(exportsDe[desde]?.has(n), `${f} importa "${n}", pero ${desde} no lo exporta`);
      }
    }
  });

  it('todo lo que un archivo usa de otro está importado', () => {
    for (const f of archivos) {
      const src = sinComentarios(leer(f));
      const importados = new Set([...src.matchAll(IMPORT)].flatMap((m) => m[1].split(',').map((x) => x.trim())));
      const cuerpo = src.replace(IMPORT, '');
      for (const [otro, nombres] of Object.entries(exportsDe)) {
        if (otro === f) continue;
        for (const n of nombres) {
          const propio = new RegExp(`(?:function|const|let|class)\\s+${n.replace('$', '\\$')}\\b`).test(cuerpo);
          const uso = new RegExp(`(?<![\\w$.])${n.replace('$', '\\$')}\\s*\\(`).test(cuerpo);
          assert.ok(!uso || propio || importados.has(n), `${f} usa "${n}" (de ${otro}) pero no lo importa`);
        }
      }
    }
  });

  it('index.html apunta a archivos que existen', () => {
    const html = readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const locales = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(locales.length > 0);
    for (const ruta of locales) assert.ok(existsSync(path.join(ROOT, 'public', ruta)), `falta public${ruta}`);
  });
});

describe('módulos del servidor (src)', () => {
  it('todos se cargan sin errores (imports y exports consistentes)', async () => {
    const dir = path.join(ROOT, 'src');
    const todos = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'server.js');
    for (const f of todos) await import(pathToFileURL(path.join(dir, f)).href);
  });
});

describe('tarjetas (renderJob)', async () => {
  // El navegador no existe en las pruebas: se simula lo mínimo
  globalThis.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { renderJob, setJobFields } = await import(pathToFileURL(path.join(JS, 'jobs.js')).href);
  setJobFields([
    { key: 'nombre', label: 'Nombre', input: 'text' },
    { key: 'cliente', label: 'Cliente', input: 'relation' },
    { key: 'direccion', label: 'Dirección', input: 'combobox' },
    { key: 'presupuesto', label: 'Presupuesto', input: 'number' },
    { key: 'estado', label: 'Estado (%)', input: 'number', percent: true },
    { key: 'comentarios', label: 'Comentarios', input: 'textarea' },
  ]);
  const job = (values) => renderJob({ id: 'j1', url: 'https://notion.so/j1', relations: {}, values: { nombre: 'Techo', ...values } });
  const etapa = (estado) => job({ estado }).tile.match(/data-stage="(\w+)"/)[1];

  it('color y etiqueta según el avance', () => {
    assert.equal(etapa(''), 'todo');
    assert.equal(etapa('0%'), 'todo');
    assert.equal(etapa('1%'), 'doing');
    assert.equal(etapa('60%'), 'doing');
    assert.equal(etapa('99%'), 'doing');
    assert.equal(etapa('100%'), 'done');
    assert.match(job({ estado: '' }).tile, /Sin empezar/);
    assert.match(job({ estado: '100%' }).tile, /Terminado/);
    assert.match(job({ estado: '60%' }).tile, />60%</);
  });

  it('el cuadrado muestra nombre, cliente, dirección y presupuesto', () => {
    const { tile } = job({ cliente: 'Ana Gómez', direccion: 'Alsina 1', presupuesto: 150000 });
    for (const texto of ['Techo', 'Ana Gómez', 'Alsina 1', '150.000']) assert.ok(tile.includes(texto), texto);
  });

  it('el botón del mapa agrega la ciudad solo si falta', () => {
    const url = (d) => decodeURIComponent(job({ direccion: d }).detail.match(/query=([^"]+)"/)[1]);
    assert.equal(url('Av. Colón 123'), 'Av. Colón 123, Bahía Blanca, Buenos Aires, Argentina');
    assert.equal(url('Alsina 50, BAHÍA BLANCA'), 'Alsina 50, BAHÍA BLANCA');
    assert.doesNotMatch(job({ direccion: '' }).detail, /Abrir en el mapa/);
  });

  it('escapa el HTML de los datos', () => {
    const { tile, detail } = job({ nombre: '<img src=x onerror=alert(1)>', comentarios: '<b>hola</b>' });
    assert.doesNotMatch(tile, /<img/);
    assert.doesNotMatch(detail, /<b>hola/);
  });

  it('una tarjeta sin datos queda limpia', () => {
    const { tile } = job({});
    assert.match(tile, /<b>—<\/b>/);
    assert.doesNotMatch(tile, /t-addr|t-client/);
  });
});
