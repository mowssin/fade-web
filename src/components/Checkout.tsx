import { useEffect, useRef, useState, type FormEvent } from 'react';
import { catalog, cartTotal, type Item } from '../store';
import { PlayerHead, type User } from './Auth';
import { Divider, Heading, Pixel, toneStyle } from './Visual';

type Provider = { id: string; label: string; method: string };
type CheckoutConfig = { enabled: boolean; currency: string; providers: Provider[] };
type OrderPayment = {
  type: string;
  url?: string;
  copyPaste?: string;
  qrImage?: string;
  expiresAt?: string;
  title?: string;
  instructions?: string;
  pixKey?: string;
  holder?: string;
  reference?: string;
};
type Order = {
  id: string;
  status: 'pending' | 'paid' | 'failed' | 'cancelled';
  provider: string;
  amountCents: number;
  currency: string;
  items: { name: string; priceCents: number }[];
  nickname: string;
  payment: OrderPayment | null;
  createdAt: string;
  paidAt: string | null;
};

const guestRecipientKey = 'fade.store.recipient.v1';
const validNick = (value: string) => /^[A-Za-z0-9_]{3,16}$/.test(value);
const STATUS_LABEL: Record<Order['status'], string> = {
  pending: 'Aguardando pagamento',
  paid: 'Pagamento confirmado',
  failed: 'Pagamento não concluído',
  cancelled: 'Pedido cancelado',
};

function readStorage(key: string): string {
  try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
}

function readCart(key: string): string[] {
  try {
    const value: unknown = JSON.parse(readStorage(key) || '[]');
    return Array.isArray(value)
      ? [...new Set(value.filter((id): id is string => typeof id === 'string' && catalog.some(item => item.id === id)))]
      : [];
  } catch {
    return [];
  }
}

function money(cents: number, currency: string): string {
  try {
    return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: currency || 'BRL' });
  } catch {
    return `${currency || 'BRL'} ${(cents / 100).toFixed(2)}`;
  }
}

function formatDate(value?: string): string {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return value;
  }
}

async function checkoutApi<T>(path: string, data?: object): Promise<T> {
  const r = await fetch(`/api/checkout${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const value = await r.json().catch(() => null);
  if (!r.ok || !value) throw Error(value?.error || 'Não foi possível concluir a solicitação.');
  return value;
}

function PaymentDetails({ order, onCopy }: { order: Order; onCopy: (value: string, label: string) => void }) {
  const payment = order.payment;
  if (!payment) return null;
  if (payment.type === 'redirect') {
    return (
      <div className="checkout-payment-block">
        <p>Conclua o pagamento na página segura do provedor.</p>
        {payment.url && <a className="button red" href={payment.url}>Ir para o pagamento</a>}
        <p className="checkout-muted">Após pagar, você voltará automaticamente para esta página.</p>
      </div>
    );
  }
  if (payment.type === 'pix') {
    return (
      <div className="checkout-payment-block">
        <h3><Pixel>Pague com PIX</Pixel></h3>
        {payment.qrImage && <img className="checkout-qr" src={payment.qrImage} alt="QR Code PIX" />}
        {payment.copyPaste && (
          <label className="checkout-copy">
            <span>PIX copia e cola</span>
            <textarea readOnly value={payment.copyPaste} rows={3} onFocus={event => event.currentTarget.select()} />
            <button className="button" type="button" onClick={() => onCopy(payment.copyPaste || '', 'Código PIX copiado!')}>Copiar código</button>
          </label>
        )}
        {payment.url && <a className="button" href={payment.url} target="_blank" rel="noopener noreferrer">Abrir página do pagamento</a>}
        {payment.expiresAt && <p className="checkout-muted">Válido até {formatDate(payment.expiresAt)}.</p>}
      </div>
    );
  }
  if (payment.type === 'instructions') {
    return (
      <div className="checkout-payment-block">
        <h3><Pixel>{payment.title || 'Pagamento manual'}</Pixel></h3>
        {payment.instructions && <p>{payment.instructions}</p>}
        {payment.pixKey && (
          <label className="checkout-copy">
            <span>Chave PIX{payment.holder ? ` (${payment.holder})` : ''}</span>
            <code>{payment.pixKey}</code>
            <button className="button" type="button" onClick={() => onCopy(payment.pixKey || '', 'Chave PIX copiada!')}>Copiar chave</button>
          </label>
        )}
        {payment.reference && <p className="checkout-muted">Informe o código do pedido <code>{payment.reference}</code> no comprovante.</p>}
      </div>
    );
  }
  return null;
}

export function Checkout({ user, checking, navigate }: { user: User | null; checking: boolean; navigate: (page: 'loja' | 'inicio') => void }) {
  const [config, setConfig] = useState<CheckoutConfig | null>(null);
  const [configError, setConfigError] = useState('');
  const [orderError, setOrderError] = useState('');
  const initialOrder = useRef(new URLSearchParams(location.search).get('order') || '').current;
  const [order, setOrder] = useState<Order | null>(null);
  const [loadingOrder, setLoadingOrder] = useState(!!initialOrder);
  const [guest] = useState(() => { const value = readStorage(guestRecipientKey); return validNick(value) ? value : ''; });
  const [ids, setIds] = useState<string[]>([]);
  const [provider, setProvider] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const clearedOrder = useRef('');

  const recipient = user?.nickname || guest;
  const cartKey = recipient ? `fade.store.cart.v1.${user ? `account.${user.id}` : 'guest'}.${recipient.toLowerCase()}` : '';
  const items = catalog.filter(item => ids.includes(item.id));
  const providers = config?.providers || [];
  const activeProvider = providers.some(item => item.id === provider) ? provider : providers[0]?.id || '';

  useEffect(() => {
    let active = true;
    checkoutApi<CheckoutConfig>('/config')
      .then(data => { if (active) setConfig(data); })
      .catch((e: unknown) => { if (active) setConfigError(e instanceof Error ? e.message : 'Não foi possível carregar as formas de pagamento.'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (checking) return;
    if (!cartKey) { setIds([]); return; }
    setIds(readCart(cartKey));
    setNickname(user ? user.nickname : recipient);
    if (user?.email) setEmail(current => current || user.email);
  }, [checking, cartKey, user, recipient]);

  useEffect(() => {
    if (!initialOrder) return;
    let active = true;
    checkoutApi<Order>(`/order/${encodeURIComponent(initialOrder)}`)
      .then(data => { if (active) setOrder(data); })
      .catch((e: unknown) => {
        if (!active) return;
        setOrderError(e instanceof Error ? e.message : 'Pedido não encontrado.');
        history.replaceState(null, '', '/checkout');
      })
      .finally(() => { if (active) setLoadingOrder(false); });
    return () => { active = false; };
  }, [initialOrder]);

  const orderId = order?.id;
  const orderStatus = order?.status;
  useEffect(() => {
    if (!orderId || orderStatus !== 'pending') return;
    let active = true;
    const check = async () => {
      try {
        const updated = await checkoutApi<Order>(`/order/${encodeURIComponent(orderId)}/confirm`, {});
        if (active && updated?.id === orderId) setOrder(current => current && current.id === orderId ? updated : current);
      } catch { /* mantém pendente em falhas temporárias */ }
    };
    void check();
    const timer = window.setInterval(check, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [orderId, orderStatus]);

  useEffect(() => {
    if (orderStatus !== 'paid' || !orderId || !cartKey || clearedOrder.current === orderId) return;
    clearedOrder.current = orderId;
    try { localStorage.removeItem(cartKey); } catch {}
    setIds([]);
  }, [orderStatus, orderId, cartKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !items.length) return;
    setError('');
    setNotice('');
    const nick = (user ? user.nickname : nickname).trim();
    if (!validNick(nick)) { setError('Informe um nickname válido (3 a 16 letras, números ou _).'); return; }
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) { setError('Informe um e-mail válido para o pagamento.'); return; }
    if (!activeProvider) { setError('Escolha uma forma de pagamento.'); return; }
    setBusy(true);
    try {
      const created = await checkoutApi<Order>('/order', { provider: activeProvider, items: ids, nickname: nick, email: mail });
      if (created.payment?.type === 'redirect' && created.payment.url) {
        window.location.assign(created.payment.url);
        return;
      }
      setOrder(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível criar o pedido.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmNow() {
    if (!order || confirmBusy) return;
    setConfirmBusy(true);
    setOrderError('');
    try {
      const updated = await checkoutApi<Order>(`/order/${encodeURIComponent(order.id)}/confirm`, {});
      setOrder(updated);
    } catch {
      setOrderError('Não foi possível verificar o pagamento agora.');
    } finally {
      setConfirmBusy(false);
    }
  }

  async function copy(value: string, label: string) {
    setError('');
    setNotice('');
    try {
      if (!navigator.clipboard) throw Error();
      await navigator.clipboard.writeText(value);
      setNotice(label);
      window.setTimeout(() => setNotice(''), 2500);
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.');
    }
  }

  function retry() {
    setOrder(null);
    setOrderError('');
    setError('');
    setNotice('');
    history.replaceState(null, '', '/checkout');
    if (!checking && cartKey) setIds(readCart(cartKey));
  }

  const providerLabel = (id: string) => providers.find(item => item.id === id)?.label || id;

  return (
    <section className="page store-page checkout-page">
      <Heading eyebrow="Finalizar compra" title="Checkout" description="Revise o pedido, informe seus dados e escolha a forma de pagamento." />
      {notice && <p className="auth-success" role="status">{notice}</p>}
      {orderError && <p className="auth-error" role="alert">{orderError}</p>}
      {loadingOrder ? (
        <p className="session-message">Carregando pedido...</p>
      ) : order ? (
        <article className="panel checkout-order">
          <div className="checkout-order-head">
            <h2><Pixel>Seu pedido</Pixel></h2>
            <span className={`checkout-status ${order.status}`} role="status">{STATUS_LABEL[order.status] || order.status}</span>
          </div>
          <dl className="checkout-meta">
            <div><dt>Pedido</dt><dd><code>{order.id}</code></dd></div>
            <div><dt>Recebedor</dt><dd>{order.nickname}</dd></div>
            <div><dt>Forma de pagamento</dt><dd>{providerLabel(order.provider)}</dd></div>
            <div><dt>Valor</dt><dd><strong>{money(order.amountCents, order.currency)}</strong></dd></div>
          </dl>
          <ul className="checkout-items">
            {order.items.map((item, index) => (
              <li key={index}><span>{item.name}</span><span>{money(item.priceCents, order.currency)}</span></li>
            ))}
          </ul>
          {order.status === 'paid' && (
            <div className="checkout-payment-block">
              <p className="auth-success">Pagamento confirmado! A entrega será feita para <strong>{order.nickname}</strong>{order.paidAt ? ` (${formatDate(order.paidAt)})` : ''}.</p>
              <p className="checkout-muted">Guarde o código do pedido para acompanhar o atendimento.</p>
            </div>
          )}
          {order.status === 'pending' && order.payment && <PaymentDetails order={order} onCopy={(value, label) => void copy(value, label)} />}
          {order.status === 'pending' && (
            <p className="checkout-muted" role="status">Estamos verificando o pagamento automaticamente. Esta página é atualizada a cada poucos segundos.</p>
          )}
          {(order.status === 'failed' || order.status === 'cancelled') && (
            <div className="checkout-payment-block">
              <p className="auth-error">O pagamento não foi concluído. Você pode tentar novamente.</p>
              <button className="button" type="button" onClick={retry}>Tentar novamente</button>
            </div>
          )}
          <div className="checkout-actions">
            <button className="button" type="button" onClick={() => navigate('loja')}>Voltar à loja</button>
            {order.status === 'pending' && order.payment && (
              <button className="button red" type="button" onClick={() => void confirmNow()} disabled={confirmBusy}>{confirmBusy ? 'Verificando...' : 'Já paguei, verificar agora'}</button>
            )}
          </div>
        </article>
      ) : configError ? (
        <article className="panel checkout-order">
          <p className="auth-error" role="alert">{configError}</p>
          <button className="button" type="button" onClick={() => navigate('loja')}>Voltar à loja</button>
        </article>
      ) : !config ? (
        <p className="session-message">Carregando formas de pagamento...</p>
      ) : !items.length ? (
        <article className="panel checkout-order">
          <h2><Pixel>Carrinho vazio</Pixel></h2>
          <p>Adicione produtos à loja antes de finalizar a compra.</p>
          <button className="button" type="button" onClick={() => navigate('loja')}>Ir para a loja</button>
        </article>
      ) : !config.enabled || !providers.length ? (
        <article className="panel checkout-order">
          <h2><Pixel>Checkout não configurado</Pixel></h2>
          <p>Nenhuma forma de pagamento está ativa neste servidor. Um administrador precisa configurar as credenciais de pagamento no arquivo <code>.env</code> e reiniciar o serviço.</p>
          <button className="button" type="button" onClick={() => navigate('loja')}>Voltar à loja</button>
        </article>
      ) : (
        <form className="cart-layout checkout-layout" onSubmit={submit}>
          <article className="panel cart-panel">
            <h2><Pixel>Seu carrinho</Pixel></h2>
            <div className="cart-items">
              {items.map((item: Item) => (
                <div className="cart-line" key={item.id}>
                  <div className="cart-product">
                    <span className="cart-swatch" style={toneStyle(item.product[2], item.product[3])} />
                    <div><strong>{item.product[0]}</strong><small>{item.product[4] ?? 'Permanente'}</small></div>
                  </div>
                  <strong className="cart-line-price">{money(item.cents, config.currency)}</strong>
                </div>
              ))}
            </div>
            <div className="cart-total"><span>Total</span><strong>{money(cartTotal(items), config.currency)}</strong></div>
          </article>
          <aside className="panel cart-summary">
            <h2><Pixel>Pagamento</Pixel></h2>
            {user ? (
              <div className="cart-delivery">
                <PlayerHead nickname={user.nickname} />
                <div><small>Produtos entregues para</small><strong>{user.nickname}</strong></div>
              </div>
            ) : (
              <label className="checkout-input">
                <span>Nickname que receberá os produtos</span>
                <input value={nickname} onChange={event => { setNickname(event.target.value); setError(''); }} required minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" placeholder="Seu nickname..." autoComplete="off" />
              </label>
            )}
            <label className="checkout-input">
              <span>E-mail para contato</span>
              <input type="email" value={email} onChange={event => { setEmail(event.target.value); setError(''); }} required maxLength={254} placeholder="seu@email.com" autoComplete="email" />
            </label>
            <fieldset className="checkout-providers">
              <legend>Forma de pagamento</legend>
              {providers.map(item => (
                <label key={item.id} className={`checkout-provider${activeProvider === item.id ? ' active' : ''}`}>
                  <input type="radio" name="provider" value={item.id} checked={activeProvider === item.id} onChange={() => setProvider(item.id)} />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="button red" type="submit" disabled={busy || !activeProvider}>{busy ? 'Processando...' : 'Ir para o pagamento'}</button>
            <small className="checkout-note">O valor é calculado pelo servidor com base no catálogo. A entrega é feita pela equipe após a confirmação do pagamento.</small>
          </aside>
        </form>
      )}
      <Divider bottom />
    </section>
  );
}
