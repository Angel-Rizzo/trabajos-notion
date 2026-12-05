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
    default: throw new Error(`Tipo de propiedad no soportado: ${type}`);
  }
}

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
    default: return p[p.type] ?? '';
  }
}
