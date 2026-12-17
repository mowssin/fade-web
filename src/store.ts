import { shop, catalogProducts, toProduct, type Category, type Product } from './data';

export type Item = { id: string; category: Category; product: Product; cents: number };
export type ComparisonRow = { label: string; included: boolean[] };
export type ComparisonGroupData = { title: string; rows: ComparisonRow[] };

// Ranks go from basic to premium, as in the comparison layout.
const ordered = [
  ...catalogProducts.filter(p => p.category === 'ranks').reverse(),
  ...catalogProducts.filter(p => p.category !== 'ranks'),
];
export const catalog: Item[] = ordered.map(p => ({ id: p.id, category: p.category, product: toProduct(p), cents: p.priceCents }));

export const productById = (id: string): Item | undefined => catalog.find(item => item.id === id);

const row = (label: string, ...included: boolean[]): ComparisonRow => ({ label, included });
const all = (label: string, count: number) => row(label, ...Array<boolean>(count).fill(true));
export const compareGroups: Record<Category, ComparisonGroupData[]> = {
  ranks: [
    { title: 'Especial', rows: [row('Rank permanente', true, true, true, false), row('Assinatura por tempo determinado', false, false, false, true)] },
    { title: 'Destaque', rows: [row('Prioridade na fila', false, false, true, false), row('Skin customizada', false, true, true, true), row('Voar no Lobby', false, true, true, true), row('Criar salas e eventos', false, false, true, true), row('Acesso a todos os kits', false, false, true, true), row('Cosméticos e medalhas exclusivos', false, false, true, true), row('Cores do Menu Chaos durante a assinatura', false, false, false, true)] },
    { title: 'Chat e clãs', rows: [all('Nick na cor do cargo', 4), all('Criar clãs', 4), row('Tag VIP no chat', true, false, false, false), row('Tag Blade no chat', false, true, false, false), row('Tag Early exclusiva no chat', false, false, true, false), row('Tag Chaos no chat', false, false, false, true)] }
  ],
  chaos: [
    { title: 'Duração do plano', rows: [row('1 mês', true, false, false, false), row('3 meses', false, true, false, false), row('6 meses', false, false, true, false), row('12 meses', false, false, false, true)] },
    { title: 'Benefícios exclusivos', rows: (shop.chaos[0][5] ?? []).map(b => all(b, 4)) }
  ],
  tags: [
    { title: 'Benefícios', rows: [all('Tag de clã permanente', 5), ...shop.tags.map((p, index) => row(`Tag ${p[0]}`, ...shop.tags.map((_, i) => i === index)))] }
  ]
};

export function addItem(ids: string[], item: Item): string[] {
  if (ids.includes(item.id)) return ids;
  return [...ids.filter(id => item.category !== 'chaos' || !id.startsWith('chaos-')), item.id];
}
export function cartTotal(items: Item[]): number {
  return items.reduce((total, item) => total + item.cents, 0);
}
