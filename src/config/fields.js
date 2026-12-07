// ─────────────────────────────────────────────────────────────
// MAPEO DE CAMPOS (BD de trabajos)
//  key      id interno      label  etiqueta     input  text|textarea|select|combobox|date|number|checkbox|url
//  notion   nombre EXACTO de la propiedad en Notion (ver: npm run props)
//  type     tipo en Notion: title|rich_text|select|status|date|number|checkbox|url|email|phone_number
// IMPORTANTE: si ya ajustaste los nombres en tu config.js anterior,
// copiá ese arreglo FIELDS acá.
// ─────────────────────────────────────────────────────────────
export const FIELDS = [
  { key: 'nombre',      label: 'Nombre',            input: 'text',     required: true, notion: 'Nombre',      type: 'title' },
  // relation: el cliente vive en otra BD de Notion (Clientes). Se elige de una lista.
  { key: 'cliente',     label: 'Cliente',           input: 'relation', notion: 'Cliente',     type: 'relation' },
  // combobox: lista con las opciones existentes de Notion; si escribís una nueva, se crea.
  { key: 'direccion',   label: 'Dirección',         input: 'combobox', required: true, notion: 'Dirección',   type: 'select' },
  { key: 'presupuesto', label: 'Presupuesto',       input: 'number',   notion: 'Presupuesto',   type: 'number' },
  { key: 'fecha_cita',  label: 'Fecha de cita',     input: 'date',     notion: 'Fecha de cita', type: 'date' },
  // percent: se carga de 0 a 100 y en Notion (Número con formato Porcentaje) se guarda de 0 a 1.
  { key: 'estado',      label: 'Estado del trabajo (%)', input: 'number', notion: 'Estado de trabajo', type: 'number',
    percent: true, min: 0, max: 100 },
  { key: 'comentarios', label: 'Comentarios',       input: 'textarea', notion: 'Comentarios',   type: 'rich_text' },
  { key: 'pagado', label: 'Monto pagado', input: 'number', notion: 'Abonado', type: 'number', payment: true },
];

// Propiedad de Notion donde se guarda quién cargó el trabajo.
// null = desactivado. Para activarlo: { notion: 'CARGADO POR', type: 'rich_text' }
export const CREATED_BY = null;

// ─────────────────────────────────────────────────────────────
// BD de USUARIOS AUTORIZADOS (nombres exactos de sus propiedades)
//  activeProp: casilla "Activo". Si la propiedad no existe, se ignora.
// ─────────────────────────────────────────────────────────────
export const USERS = {
  emailProp: 'Email',
  nameProp: 'Nombre',
  activeProp: 'Activo',
};
