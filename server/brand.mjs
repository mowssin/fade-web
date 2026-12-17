import brand from '../brand.config.json' with { type: 'json' };

const roles = brand.roles || {};
for (const key of ['admin', 'membro']) {
  if (!roles[key]) throw new Error(`brand.config.json precisa definir o cargo "${key}".`);
}
for (const [key, role] of Object.entries(roles)) {
  if (!role || typeof role.label !== 'string' || typeof role.tone !== 'string' || typeof role.dark !== 'string') {
    throw new Error(`brand.config.json: cargo "${key}" inválido (use label, tone e dark).`);
  }
}

export default brand;
