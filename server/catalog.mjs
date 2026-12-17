import catalog from '../catalog.config.json' with { type: 'json' };

export const products = (catalog.products || []).map(product => ({
  ...product,
  priceCents: Math.round(product.priceCents),
  oldPriceCents: product.oldPriceCents != null ? Math.round(product.oldPriceCents) : null,
}));

const byId = new Map(products.map(product => [product.id, product]));

export function findProduct(id) {
  return typeof id === 'string' ? byId.get(id) : undefined;
}

export function money(cents) {
  return (cents / 100).toFixed(2).replace('.', ',');
}
