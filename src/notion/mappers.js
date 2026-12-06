// Normaliza texto para comparar sin importar mayúsculas, tildes ni espacios repetidos
export const norm = (s) =>
  String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

export function toNotion(type, v) {
  switch (type) {
    case 'title': return { title: [{ text: { content: String(v) } }] };
    case 'rich_text': return { rich_text: [{ text: { content: String(v) } }] };
    // Notion no admite comas en las opciones de un select
    case 'select': return { select: { name: String(v).replace(/,/g, ' -').trim().slice(0, 100) } };
    case 'status': return { status: { name: v } };
    case 'multi_select': return { multi_select: [].concat(v).map((name) => ({ name })) };
    case 'date': return { date: { start: v } };
    case 'number': return { number: Number(v) };
    case 'checkbox': return { checkbox: !!v };
    case 'url': return { url: v };
    case 'email': return { email: v };
    case 'phone_number': return { phone_number: v };
    case 'relation': return { relation: [{ id: v }] };
    default: throw new Error(`Tipo de propiedad no soportado: ${type}`);
  }
}

// Valor simple de una fórmula o rollup (texto, número, booleano o fecha)
const scalar = (o) => {
  const v = o[o.type];
  if (v == null) return '';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'object') return v.start ?? '';
  return v;
};

export function fromNotion(p) {
  if (!p) return '';
  const plain = (a) => (a || []).map((t) => t.plain_text).join('');
  switch (p.type) {
    case 'title': return plain(p.title);
    case 'rich_text': return plain(p.rich_text);
    case 'select': return p.select?.name ?? '';
    case 'status': return p.status?.name ?? '';
    case 'multi_select': return p.multi_select.map((o) => o.name).join(', ');
    case 'date': return p.date?.start ?? '';
    case 'number': return p.number ?? '';
    case 'checkbox': return p.checkbox ? 'Sí' : 'No';
    case 'relation': return p.relation.map((r) => r.id).join(',');
    case 'formula': return scalar(p.formula);
    case 'rollup':
      return p.rollup.type === 'array'
        ? p.rollup.array.map(fromNotion).filter((x) => x !== '').join(', ')
        : scalar(p.rollup);
    case 'people': return p.people.map((u) => u.name || '').filter(Boolean).join(', ');
    case 'files': return p.files.map((f) => f.name).join(', ');
    case 'unique_id': return `${p.unique_id.prefix ? p.unique_id.prefix + '-' : ''}${p.unique_id.number}`;
    default: {
      // email, url, phone_number, created_time... Si no es un valor simple, queda vacío (nunca "[object Object]")
      const v = p[p.type];
      return v == null || typeof v === 'object' ? '' : v;
    }
  }
}
