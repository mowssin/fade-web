import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { shop, type Category, type Product } from '../data';
import { Divider, Heading, Pixel, toneStyle } from './Visual';
import { PlayerHead, type User } from './Auth';
import { compareGroups, catalog, type Item, type ComparisonRow, cartTotal, addItem } from '../store';
import { useBrandName } from '../brand';

const tabs: {key:Category;label:string}[]=[{key:'ranks',label:'Ranks'},{key:'chaos',label:'Chaos'},{key:'tags',label:'Tags'}];
const guestKey='fade.store.recipient.v1';
const validNick=(value:string)=>/^[A-Za-z0-9_]{3,16}$/.test(value);
function readStorage(key:string):string {try{return localStorage.getItem(key)??'';}catch{return '';}}
function saveStorage(key:string,value:string){try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}catch{/* Shopping still works for this visit. */}}
function CartIcon(){return <svg className="cart-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 3h3l1 3h16l-3 10H8L5 5H2zm7 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4m9 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4"/></svg>}
function Money({cents}:{cents:number}){return <>{(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</>}
function StoreNav({view,onView,recipient,count,onChange,account}:{view:Category|'cart';onView:(v:Category|'cart')=>void;recipient?:string;count:number;onChange?:()=>void;account?:boolean}){
 return <div className="store-nav" aria-label="Menu da loja"><div className="store-categories">{tabs.map(({key,label})=><button className={`button${view===key?' active':''}`} aria-pressed={view===key} key={key} onClick={()=>onView(key)}><Pixel>{label}</Pixel></button>)}</div><div className="store-tools"><button className={`button store-cart-button${view==='cart'?' active':''}`} aria-pressed={view==='cart'} onClick={()=>onView('cart')}><CartIcon/>Carrinho{recipient&&<span className="cart-count">{count}</span>}</button>{recipient&&<><span className="store-recipient"><PlayerHead key={recipient} nickname={recipient}/><strong>{recipient}</strong></span>{!account&&<button className="button red store-change" onClick={onChange}>Trocar nick</button>}</>}</div></div>
}
function GuestForm({onContinue}:{onContinue:(nickname:string)=>void}){
 const name=useBrandName();
 const [nickname,setNickname]=useState('');const [error,setError]=useState('');
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const value=nickname.trim();if(!validNick(value)){setError('Digite um nickname válido (3 a 16 caracteres, letras, números ou _).');return;}onContinue(value);}
   return <article className="panel store-gate"><h2><Pixel>{`Insira seu nickname no ${name}`}</Pixel></h2><form onSubmit={submit}><p>Informe o nick do jogador que receberá seus produtos no servidor. Não é necessário criar uma conta.</p><label className="store-nick-field"><span>Nickname do Minecraft</span><input name="nickname" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Seu nickname..." required maxLength={16} value={nickname} onChange={e=>{setNickname(e.target.value);setError('');}}/></label>{error&&<p className="auth-error" role="alert">{error}</p>}<button type="submit" className="button store-green">Continuar</button><p className="store-login-link">Já possui uma conta? <a href="/login">Entrar</a></p></form></article>
}
export function Store({user,checking,navigate}:{user:User|null;checking:boolean;navigate:(page:'checkout')=>void}){
 const name=useBrandName();
 const [guest,setGuest]=useState(()=>{const value=readStorage(guestKey);return validNick(value)?value:'';});
 const [view,setView]=useState<Category|'cart'>('ranks');
 const recipient=user?.nickname||guest;
 return <section className="page store-page"><Heading eyebrow="Apoie o servidor" title="Loja" description={`Escolha seus produtos e aproveite os benefícios no ${name}.`} />{checking?<p className="session-message">Verificando sessão...</p>:recipient?<Shopping key={user?`account:${user.id}:${recipient.toLowerCase()}`:`guest:${recipient.toLowerCase()}`} recipient={recipient} account={user} view={view} onView={setView} onChange={()=>{setGuest('');saveStorage(guestKey,'');}} onCheckout={()=>navigate('checkout')} />:<><StoreNav view={view} onView={setView} count={0}/><GuestForm onContinue={nick=>{setGuest(nick);saveStorage(guestKey,nick);}}/></>}<Divider bottom/></section>
}
function readCart(key:string):string[]{try{const value:unknown=JSON.parse(readStorage(key)||'[]');return Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==='string'&&catalog.some(i=>i.id===id)))]:[];}catch{return [];}}
function Shopping({recipient,account,view,onView,onChange,onCheckout}:{recipient:string;account:User|null;view:Category|'cart';onView:(v:Category|'cart')=>void;onChange:()=>void;onCheckout:()=>void}){
 const key=`fade.store.cart.v1.${account?`account.${account.id}`:'guest'}.${recipient.toLowerCase()}`;
 const [ids,setIds]=useState<string[]>(()=>readCart(key));const [status,setStatus]=useState('');
 useEffect(()=>saveStorage(key,JSON.stringify(ids)),[key,ids]);
 const selected=catalog.filter(i=>ids.includes(i.id));
 function add(item:Item){if(ids.includes(item.id)){onView('cart');return;}setIds(old=>addItem(old,item));setStatus(`${item.product[0]} adicionado ao carrinho.`);}
 function selectView(v:Category|'cart'){setStatus('');onView(v);}
 function remove(id:string){setIds(old=>old.filter(i=>i!==id));setStatus('Produto removido do carrinho.');}
 return <><StoreNav view={view} onView={selectView} recipient={recipient} count={selected.length} onChange={onChange} account={!!account}/><div className="delivery-note"><span>Os produtos serão entregues para <strong>{recipient}</strong>.</span>{!account&&<span>Compra sem cadastro</span>}</div><p className="store-status" role="status">{status||' '}</p>{view==='cart'?<Cart items={selected} recipient={recipient} remove={remove} back={()=>selectView('ranks')} checkout={onCheckout}/>:<Comparison category={view} ids={ids} add={add} onView={selectView}/>}</>
}
function ProductCard({product,children,featured=false,from=false}:{product:Product;children:ReactNode;featured?:boolean;from?:boolean}){
 const [name,price,tone,dark,duration,,oldPrice]=product;
 return <div className={`rank-card${featured?' featured':''}`} style={toneStyle(tone,dark)}><div className="rank-title"><Pixel>{name}</Pixel></div><div className="rank-price-area">{from&&<small>A partir de</small>}<div className="rank-price"><Pixel>{`R$ ${price}`}</Pixel></div>{oldPrice&&<><span className="rank-old">R$ {oldPrice}</span><span className="rank-promo">Promoção!</span></>}<span className="rank-duration">{from?'Assinatura':duration??'Permanente'}</span></div>{children}</div>
}
function Comparison({category,ids,add,onView}:{category:Category;ids:string[];add:(item:Item)=>void;onView:(v:Category|'cart')=>void}){
 const items=catalog.filter(i=>i.category===category);const featured=category==='ranks';
 const count=items.length+(featured?1:0);
 const columns=[...items.map(item=>({product:item.product,item,featured:false})),...(featured?[{product:['Chaos',shop.chaos[0][1],shop.chaos[0][2],shop.chaos[0][3]] as Product,item:null,featured:true}]:[])];
 function mark(row:ComparisonRow,index:number){const column=columns[index];const included=row.included[index]??false;return <td key={index} className={column.featured?'featured-cell':''} style={toneStyle(column.product[2],column.product[3])}><span className={`benefit-mark ${included?'included':'excluded'}`} aria-label={included?'Incluído':'Não incluído'} role="img">{included?'✓':'×'}</span></td>}
 return <div className="comparison-section"><div className="comparison-scroll" tabIndex={0} role="region" aria-label={`Comparativo de ${category}`}><table className={`comparison-table compare-${category}`}><caption className="sr-only">Compare os produtos e seus benefícios</caption><colgroup><col className="benefit-col"/>{columns.map((_,index)=><col key={index}/>)}</colgroup><thead><tr><th scope="col" className="compare-spacer"><span className="compare-intro"><Pixel>Compare</Pixel><small>Escolha o produto ideal para você.</small></span></th>{columns.map(({product,item,featured},index)=><th scope="col" key={index} className={featured?'featured-heading':''}><ProductCard product={product} featured={featured} from={featured}>{item?<button className={`button rank-buy${ids.includes(item.id)?' in-cart':''}`} onClick={()=>add(item)}><CartIcon/>{ids.includes(item.id)?'No carrinho':'Comprar'}</button>:<button className="button rank-buy chaos-buy" onClick={()=>onView('chaos')}>Ver planos</button>}</ProductCard></th>)}</tr></thead><tbody>{compareGroups[category].map(group=><ComparisonGroup key={group.title} title={group.title} rows={group.rows} count={count} mark={mark} featured={featured}/>)}</tbody></table></div><p className="comparison-footnote">{category==='ranks'?'Os benefícios de ranks anteriores estão incluídos conforme a hierarquia do catálogo. Tags indicadas pelo nome são as específicas de cada rank.':category==='chaos'?'Todos os planos Chaos incluem os mesmos benefícios. Escolha a duração desejada.':'As tags são permanentes e destinadas à personalização de clãs.'}</p></div>
}
function ComparisonGroup({title,rows,count,mark,featured}:{title:string;rows:ComparisonRow[];count:number;mark:(row:ComparisonRow,index:number)=>ReactNode;featured:boolean}){
 return <><tr className="compare-group"><th scope="colgroup" colSpan={featured?count:count+1}>{title}</th>{featured&&<td className="featured-cell"/>}</tr>{rows.map(row=><tr className="compare-row" key={row.label}><th scope="row">{row.label}</th>{Array.from({length:count},(_,i)=>mark(row,i))}</tr>)}</>
}
function Cart({items,recipient,remove,back,checkout}:{items:Item[];recipient:string;remove:(id:string)=>void;back:()=>void;checkout:()=>void}){
 return <div className="cart-layout"><article className="panel cart-panel"><h2><Pixel>Seu carrinho</Pixel></h2>{items.length===0?<div className="empty-cart"><CartIcon/><p>Seu carrinho está vazio.</p><button className="button" onClick={back}>Ver produtos</button></div>:<div className="cart-items">{items.map(item=><div className="cart-line" key={item.id}><div className="cart-product"><span className="cart-swatch" style={toneStyle(item.product[2],item.product[3])}/><div><strong>{item.product[0]}</strong><small>{item.product[4]??'Permanente'}</small></div></div><strong className="cart-line-price"><Money cents={item.cents}/></strong><button className="button cart-remove" onClick={()=>remove(item.id)} aria-label={`Remover ${item.product[0]}`}>Remover</button></div>)}</div>}</article><aside className="panel cart-summary"><h2><Pixel>Resumo</Pixel></h2><div className="cart-delivery"><PlayerHead nickname={recipient}/><div><small>Recebedor dos produtos</small><strong>{recipient}</strong></div></div><div className="cart-total"><span>Total</span><strong><Money cents={cartTotal(items)}/></strong></div><button className="button red" disabled={!items.length} onClick={checkout}>Finalizar compra</button><small className="checkout-note">O pagamento é processado pelo provedor escolhido e a entrega é feita pela equipe após a confirmação.</small></aside></div>
}
