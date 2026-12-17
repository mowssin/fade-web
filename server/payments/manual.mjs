import { fail } from './util.mjs';

export default {
  id: 'manual',
  label: 'PIX manual (comprovante)',
  method: 'instructions',
  enabled: cfg => cfg.enabled && !!(cfg.pixKey || cfg.instructions),
  async create(order, cfg) {
    return {
      payment: {
        type: 'instructions',
        title: 'Pagamento manual',
        instructions: cfg.instructions || 'Pague com PIX usando a chave abaixo e envie o comprovante com o código do pedido.',
        pixKey: cfg.pixKey || undefined,
        holder: cfg.holder || undefined,
        reference: order.id,
      },
      ref: { manual: true },
    };
  },
  async confirm() {
    return { status: 'pending' };
  },
  async webhook() {
    throw fail(404, 'Este provedor não envia webhooks.');
  },
};
