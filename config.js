// MAPEO DE CAMPOS: acá definís qué campos tiene el formulario y a qué
// propiedad de Notion corresponde cada uno.
//  - key:     id interno en la app
//  - label:   etiqueta en el formulario
//  - input:   text | textarea | select | date | number | checkbox | url
//  - notion:  nombre EXACTO de la propiedad en tu BD de Notion
//  - type:    tipo de esa propiedad en Notion: title | rich_text | select |
//             status | date | number | checkbox | url | email | phone_number
//  - options: opciones (solo para select)
// Las propiedades de Notion que no aparezcan acá no se tocan (fórmulas,
// relaciones, etc.). Los campos que quieras quitar del formulario, borralos.
export const FIELDS = [
  { key: 'nombre',      label: 'Nombre',            input: 'text',     required: true, notion: 'Nombre',           type: 'title' },
  { key: 'direccion',   label: 'Dirección',         input: 'combobox',     required: true, notion: 'Dirección',        type: 'select' },
  { key: 'presupuesto', label: 'Presupuesto',       input: 'number',   notion: 'Presupuesto',      type: 'number' },
  { key: 'fecha_cita',  label: 'Fecha de cita',     input: 'date',     notion: 'Fecha de cita',    type: 'date' },
  // Porcentaje: en la app se carga de 0 a 100; en Notion (propiedad Número con formato Porcentaje) se guarda como 0 a 1.
  { key: 'estado',      label: 'Estado del trabajo (%)', input: 'number', notion: 'Estado del trabajo', type: 'number',
    percent: true, min: 0, max: 100 },
  { key: 'comentarios', label: 'Comentarios',       input: 'textarea', notion: 'Comentarios',      type: 'rich_text' },
];
