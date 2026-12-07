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
  const { paymentOf, registerJobs, renderJob, setJobFields, showJob, stepJob } = await import(pathToFileURL(path.join(JS, 'jobs.js')).href);
  const CAMPOS_COMPLETOS = [
    { key: 'nombre', label: 'Nombre', input: 'text' },
    { key: 'cliente', label: 'Cliente', input: 'relation' },
    { key: 'direccion', label: 'Dirección', input: 'combobox' },
    { key: 'presupuesto', label: 'Presupuesto', input: 'number' },
    { key: 'pagado', label: 'Monto pagado', input: 'number', payment: true },
    { key: 'estado', label: 'Estado (%)', input: 'number', percent: true },
    { key: 'comentarios', label: 'Comentarios', input: 'textarea' },
  ];
  setJobFields(CAMPOS_COMPLETOS);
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

  it('estado de pago: compara lo pagado con el presupuesto', () => {
    assert.equal(paymentOf(150000, '').status, 'none');
    assert.equal(paymentOf(150000, 0).status, 'none');
    assert.equal(paymentOf('', '').status, 'none');
    const parcial = paymentOf(150000, 100000);
    assert.equal(parcial.status, 'partial');
    assert.equal(parcial.balance, 50000);
    assert.equal(parcial.pct, 67);
    assert.equal(paymentOf(150000, 150000).status, 'paid');
    const demas = paymentOf(150000, 170000);
    assert.equal(demas.status, 'paid');
    assert.equal(demas.excess, 20000);
    assert.equal(demas.balance, 0);
    assert.equal(paymentOf('', 5000).status, 'open'); // hay pagos pero no hay presupuesto
  });

  it('la tarjeta muestra la etiqueta de pago', () => {
    const chip = (v) => job(v).tile.match(/class="pay-chip" data-pay="(\w+)">([^<]+)</)?.slice(1).join('|');
    assert.equal(chip({ presupuesto: 150000 }), 'none|Sin pagos');
    assert.equal(chip({ presupuesto: 150000, pagado: 100000 }), 'partial|Parcial');
    assert.equal(chip({ presupuesto: 150000, pagado: 150000 }), 'paid|Pagado');
  });

  it('el detalle muestra pagado, presupuesto y saldo (y no repite el monto como otro dato)', () => {
    const { detail } = job({ presupuesto: 150000, pagado: 100000 });
    assert.match(detail, /Pagado 100\.000 de 150\.000 · Saldo 50\.000/);
    assert.doesNotMatch(detail, /<dt>Monto pagado<\/dt>/);
    assert.match(job({ presupuesto: 150000, pagado: 170000 }).detail, /Pagado de más 20\.000/);
    assert.match(job({ presupuesto: 150000 }).detail, /Pagado 0 de 150\.000 · Saldo 150\.000/);
    assert.match(job({}).detail, /Pagado 0</);
  });

  it('sin columna de pago configurada, no aparece nada de pagos', () => {
    const campos = [
      { key: 'nombre', label: 'Nombre', input: 'text' },
      { key: 'presupuesto', label: 'Presupuesto', input: 'number' },
    ];
    setJobFields(campos);
    try {
      const { tile, detail } = job({ presupuesto: 150000 });
      assert.doesNotMatch(tile + detail, /pay-chip|pay-box/);
    } finally {
      setJobFields(CAMPOS_COMPLETOS);
    }
  });

  describe('flechas para pasar de un trabajo a otro', () => {
    // Un detalle falso donde se vuelca lo que se muestra
    let cuerpo = '';
    const dlg = { scrollTop: 5 };
    globalThis.document.querySelector = (s) => (s === '#detail-body' ? { set innerHTML(v) { cuerpo = v; } } : s === '#detail' ? dlg : null);
    const trabajos = ['a', 'b', 'c'].map((id) => ({ id, url: 'u', relations: {}, values: { nombre: 'Trabajo ' + id } }));
    registerJobs(trabajos);

    it('muestra la posición y habilita las flechas según corresponda', () => {
      showJob('a');
      assert.match(cuerpo, /1 de 3/);
      assert.match(cuerpo, /data-nav="-1" disabled/);
      assert.doesNotMatch(cuerpo, /data-nav="1" disabled/);
      showJob('b');
      assert.match(cuerpo, /2 de 3/);
      assert.doesNotMatch(cuerpo, /disabled/);
      showJob('c');
      assert.match(cuerpo, /3 de 3/);
      assert.match(cuerpo, /data-nav="1" disabled/);
    });

    it('siguiente y anterior recorren la lista en orden, sin pasarse de los extremos', () => {
      showJob('a');
      stepJob(-1);
      assert.match(cuerpo, /Trabajo a/);
      stepJob(1);
      assert.match(cuerpo, /Trabajo b/);
      stepJob(1);
      assert.match(cuerpo, /Trabajo c/);
      stepJob(1);
      assert.match(cuerpo, /Trabajo c/);
      stepJob(-1);
      assert.match(cuerpo, /Trabajo b/);
    });

    it('al cambiar de trabajo, el detalle vuelve arriba', () => {
      dlg.scrollTop = 200;
      showJob('b');
      assert.equal(dlg.scrollTop, 0);
    });

    it('un id que no está en la lista no cambia nada', () => {
      showJob('b');
      const antes = cuerpo;
      showJob('no-existe');
      assert.equal(cuerpo, antes);
    });
  });
});
