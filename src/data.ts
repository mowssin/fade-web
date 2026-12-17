import catalog from '../catalog.config.json';
import { brandName } from './brand';

export type Category = 'ranks' | 'chaos' | 'tags';
export type Notice = 'leaderboard' | 'buy' | 'help' | 'discord' | 'twitter' | 'contact';
export type Mode = [name: string, image: string, summary: string, details: string];
export type Product = [name: string, price: string, tone: string, dark: string, duration?: string, benefits?: string[], oldPrice?: string];
export type CatalogProduct = { id: string; category: Category; name: string; priceCents: number; tone: string; dark: string; duration?: string; benefits?: string[]; oldPriceCents?: number };

export const modes: Mode[] = [
  ['HungerGames', 'soup', 'Sobrevivência PvP: explore o mapa, colete itens e lute até ser o último de pé.', 'No Minecraft, o HungerGames é um modo de sobrevivência PvP inspirado nos filmes: todos começam praticamente sem itens, exploram o mapa e abrem baús espalhados para conseguir armas, comida e armadura. Quem sobrevive às lutas e fica por último é o vencedor!'],
  ['Duels', 'armor', 'Duelos rápidos e diretos contra outros jogadores, em partidas curtas de pura habilidade.', 'Duelos rápidos, geralmente 1v1, contra outros jogadores. Sem enrolação: kit pronto, partida curta e vitória para quem tiver melhor mira, reflexo e combo. Perfeito para treinar e desafiar amigos!'],
  ['Academy', 'anvil', 'Treine, pratique seus combos e melhore seu PvP antes de entrar nas partidas.', 'O lugar para treinar e melhorar: pratique seu PvP, aprenda combos, acerte mais o knockback e evolua no seu ritmo, sem a pressão das partidas. Depois de treinar, é só entrar nos duelos!']
];

const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
export const catalogProducts = catalog.products as CatalogProduct[];
export const toProduct = (p: CatalogProduct): Product => [p.name, money(p.priceCents), p.tone, p.dark, p.duration, p.benefits, p.oldPriceCents != null ? money(p.oldPriceCents) : undefined];
export const shop: Record<Category, Product[]> = {
  ranks: catalogProducts.filter(p => p.category === 'ranks').map(toProduct),
  chaos: catalogProducts.filter(p => p.category === 'chaos').map(toProduct),
  tags: catalogProducts.filter(p => p.category === 'tags').map(toProduct),
};

export const modals = (name = brandName()): Record<Notice, [string, string]> => ({
  leaderboard: ['Leaderboard em progresso!', `O ranking dos jogadores do ${name} está sendo preparado. Em breve você poderá ver os melhores colocados aqui!`],
  buy: ['Loja em progresso!', 'As compras ainda não estão liberadas. Em breve teremos novidades!'],
  help: ['Precisa de ajuda?', 'Fale com a gente pelo Discord ou pelo e-mail de contato. Os links oficiais podem ser configurados no painel administrativo.'],
  discord: ['Discord', 'O convite do Discord será configurado antes da publicação.'],
  twitter: ['Twitter / X', 'O perfil oficial será configurado antes da publicação.'],
  contact: ['Contato', 'O e-mail de atendimento será configurado antes da publicação.']
});

export const icons = { forum: 'M1 2h14v10H6l-5 3V2zm2 2v7l2-1h8V4z', home: 'M2 7 8 2l6 5v7h-4v-4H6v4H2z', bag: 'M3 5h10l1 10H2z M5 5V3a3 3 0 0 1 6 0v2', team: 'M4 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M0 14v-2q0-4 4-4t4 4v2z M11 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4 M9 9q6-3 6 5H9z', trophy: 'M4 2h8v2h3v3q0 4-5 4l-1 2h3v2H4v-2h3l-1-2Q1 11 1 7V4h3zm0 4H3q0 3 2 3zm8 0-1 3q2 0 2-3z', help: 'M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0 M7 10V8q3-1 3-3 0-2-2-2T6 5H4q0-4 4-4t4 4q0 3-3 4v1zm0 2h2v2H7z', discord: 'M3 3 6 2l1 2h2l1-2 3 1q3 4 3 10l-4 2-1-2H5l-1 2-4-2Q0 7 3 3 M5 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3 M11 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3', x: 'M1 1h4l4 5 5-5h2l-6 7 6 7h-4l-5-6-5 6H0l6-7z', mail: 'M1 2h14v12H1zm2 2 5 5 5-5zm0 2v6h10V6l-5 5z' };

export type IconName = keyof typeof icons;
