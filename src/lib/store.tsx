import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, sendPasswordResetEmail } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { toast } from "sonner";
import { applyOperation } from '../../functions/operations.mjs';
import { criarDadosDemo, criarEstadoInicial, CONFIGURACAO_PADRAO, LIMITE_DESCONTO, filtrarPeriodo, hojeISO, dadosVazios, id, type Caixa, type ConfiguracaoLoja, type DadosLoja, type Intervalo, type Movimento, type EstadoApp, type Fornecedor, type ItemVenda, type Lancamento, type Loja, type Pagamento, type Papel, type Produto, type Usuario, type Venda } from './domain';
import { firebaseConfigurado, firebaseAuth, firebaseDb, entrarFirebase, sairFirebase } from './firebase';
import { buscarPeriodo, carregarPerfil, chamar, enfileirar, limparHistorico, observarDados, observarMovimentos, sincronizarFila, trechoPassado, type CampoHistorico } from './firebase-runtime';
import { schemaConfiguracao, schemaPin } from '../../functions/operations.mjs';
const CHAVE='km-long-beer:gestao:v1';
const CHAVE_SESSAO='km-long-beer:sessao:v1';
// O PIN da demonstração é fictício e vive só neste aparelho. Com Firebase, a conferência é do servidor.
const CHAVE_PIN_DEMO='km-long-beer:pin-demo:v1';
export const PIN_DEMO='2580';
const pinDemo=()=>localStorage.getItem(CHAVE_PIN_DEMO)??PIN_DEMO;
export type Resultado={ok:boolean;erro?:string;codigo?:string|undefined;venda?:Venda;pendente?:boolean};
type EntradaVenda={itens:ItemVenda[];descontoPercentual:number;pagamento:Pagamento;parcelas?:number;clienteId?:string;comandaId?:string};
type NovaCompra={fornecedorId:string;pagamento:Exclude<Pagamento,'Fiado'>;status:'paga'|'a_pagar';itens:{produtoId:string;quantidade:number;unidade:'unidade'|'fardo'|'caixa'|'dose'|'pack';fator:number;custoTotal:number}[]};
type Contexto = {
  estado: EstadoApp;
  dados: DadosLoja;
  usuario: Usuario | null;
  lojaAtual: Loja;
  online: boolean;
  carregando: boolean;
  ocupado: boolean;
  entrar: (email:string,senha:string) => Promise<void>;
  redefinirSenha:(email:string)=>Promise<void>;
  adicionarCliente:(nome:string,telefone:string,limite:number)=>Promise<Resultado>;
  entrarDemo: (papel: Papel) => void;
  sair: () => Promise<void>;
  trocarLoja: (lojaId: string) => void;
  adicionarLoja: (nome: string, apelido: string) => Promise<void>;
  finalizarVenda: (entrada: EntradaVenda, pin?: string) => Promise<Resultado>;
  cancelarVenda: (vendaId: string, pin?: string) => Promise<Resultado>;
  salvarComanda: (nome: string, itens: ItemVenda[], comandaId?: string) => Promise<Resultado>;
  removerComanda: (comandaId: string) => Promise<Resultado>;
  abrirCaixa: (troco: number) => Promise<Resultado>;
  fecharCaixa: (valorContado: number) => Promise<Resultado>;
  registrarSangria: (valor: number, motivo: string, pin?: string) => Promise<Resultado>;
  adicionarProduto: (produto: Omit<Produto, "id" | "ativo" | "ultimaVenda">) => Promise<Resultado>;
  editarProduto: (produtoId: string, dados: Omit<Produto, "id" | "estoque" | "unidadeBase" | "ultimaVenda">) => Promise<Resultado>;
  excluirProduto: (produtoId: string, motivo: string) => Promise<Resultado>;
  ajustarEstoque: (produtoId: string, saldo: number, motivo: string) => Promise<Resultado>;
  bipar: (codigo: string, quantidade: number, fator: number, tipo: "entrada" | "saida", motivo?: string) => Promise<Resultado>;
  adicionarFornecedor: (dados: Omit<Fornecedor, "id" | "totalCompras">) => Promise<Resultado>;
  registrarCompra: (compra: NovaCompra) => Promise<Resultado>;
  adicionarLancamento: (lancamento: Omit<Lancamento, "id" | "status">) => Promise<Resultado>;
  quitarLancamento: (idLancamento: string, forma: Exclude<Pagamento, "Fiado">) => Promise<Resultado>;
  receberFiado: (clienteId: string, valor: number, forma: Exclude<Pagamento, "Fiado">) => Promise<Resultado>;
  adicionarUsuario: (dados: Pick<Usuario, "nome" | "email" | "papel"> & {senha?: string}) => Promise<Resultado>;
  alternarUsuario: (idUsuario: string) => Promise<void>;
  excluirUsuario: (idUsuario: string) => Promise<Resultado>;
  salvarConfiguracao: (config: Omit<ConfiguracaoLoja, 'pinDefinido'>) => Promise<Resultado>;
  definirPin: (pin: string) => Promise<Resultado>;
  restaurarDemonstracao: () => void;
};


const StoreContext=createContext<Contexto|null>(null);
// Demonstrações salvas por versões anteriores não têm a configuração da loja.
function migrarDemo(e:EstadoApp):EstadoApp{return {...e,dadosPorLoja:Object.fromEntries(Object.entries(e.dadosPorLoja).map(([k,d])=>[k,{...dadosVazios(),...d,configuracao:(d as Partial<DadosLoja>).configuracao??{...CONFIGURACAO_PADRAO,pinDefinido:true}}]))};}
const vazio=():EstadoApp=>({lojas:[],lojaAtivaId:'',usuarios:[],dadosPorLoja:{}});
export function AppProvider({children}:{children:ReactNode}){
  const [estado,setEstado]=useState<EstadoApp>(()=>firebaseConfigurado?vazio():criarEstadoInicial());
  const [usuario,setUsuario]=useState<Usuario|null>(null);
  const [carregando,setCarregando]=useState(true);
  const [online,setOnline]=useState(true);
  const [ocupado,setOcupado]=useState(false);const busy=useRef(false);
  useEffect(()=>{
    setOnline(navigator.onLine);
    const on=()=>setOnline(true),off=()=>setOnline(false);
    window.addEventListener('online',on);window.addEventListener('offline',off);
    let stop=()=>{};
    if(!firebaseConfigurado){
      let initial=criarEstadoInicial();
      try{const saved=localStorage.getItem(CHAVE);if(saved)initial=migrarDemo(JSON.parse(saved) as EstadoApp);}catch{localStorage.removeItem(CHAVE);}
      setEstado(initial);
      const role=localStorage.getItem(CHAVE_SESSAO);
      setUsuario(role==='sair'?null:initial.usuarios.find(u=>u.ativo&&u.papel===(role==='funcionario'?'funcionario':'dona'))??null);
      setCarregando(false);
    }else{
      stop=onAuthStateChanged(firebaseAuth(),async user=>{
        setUsuario(null);setEstado(vazio());limparHistorico();
        if(user){try{const loaded=await carregarPerfil(user.uid);void chamar('registrarAcesso',{}).catch(()=>null);setUsuario(loaded.usuario);setEstado({lojas:loaded.lojas,lojaAtivaId:loaded.lojas[0]?.id??'',usuarios:[loaded.usuario],dadosPorLoja:{}});}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível carregar seu acesso.');await sairFirebase();}}
        setCarregando(false);
      });
    }
    return ()=>{stop();window.removeEventListener('online',on);window.removeEventListener('offline',off);};
  },[]);
  useEffect(()=>{if(!carregando&&!firebaseConfigurado)localStorage.setItem(CHAVE,JSON.stringify(estado));},[estado,carregando]);
  // Ao virar o dia, refaz a janela de tempo real para o tablet que fica sempre ligado não acumular histórico.
  const [dia,setDia]=useState(()=>hojeISO());
  useEffect(()=>{const t=setInterval(()=>setDia(hojeISO()),60_000);return ()=>clearInterval(t);},[]);
  useEffect(()=>{
    if(!firebaseConfigurado||!usuario||!estado.lojaAtivaId)return;
    const lojaId=estado.lojaAtivaId;
    return observarDados(lojaId,usuario,d=>setEstado(s=>({...s,dadosPorLoja:{...s.dadosPorLoja,[lojaId]:d}})),()=>toast.error('Não foi possível atualizar os dados. Confira conexão e permissões.'));
  },[usuario?.id,usuario?.papel,estado.lojaAtivaId,dia]);
  useEffect(()=>{
    if(!firebaseConfigurado||!usuario)return;
    const stops=[onSnapshot(doc(firebaseDb(),'usuarios',usuario.id),s=>{if(!s.exists()||!s.data()['ativo'])void sairFirebase();})];
    let primeira=true; // o perfil acabou de ser lido no login
    stops.push(onSnapshot(doc(firebaseDb(),'papeis',usuario.id),async()=>{if(primeira){primeira=false;return;}try{const loaded=await carregarPerfil(usuario.id);setUsuario(current=>current&&JSON.stringify(current)!==JSON.stringify(loaded.usuario)?loaded.usuario:current);setEstado(s=>({...s,lojas:loaded.lojas}));}catch{void sairFirebase();}}));
    if(usuario.papel==='dona')stops.push(onSnapshot(collection(firebaseDb(),'usuarios'),s=>setEstado(current=>({...current,usuarios:s.docs.map(d=>({id:d.id,...d.data(),papel:d.id===usuario.id?'dona':'funcionario'} as Usuario))}))));
    return ()=>stops.forEach(stop=>stop());
  },[usuario?.id,usuario?.papel]);
  useEffect(()=>{if(firebaseConfigurado&&online&&usuario)void sincronizarFila(usuario.id,message=>toast.info(message));},[online,usuario?.id]);
  const lojaAtual=estado.lojas.find(l=>l.id===estado.lojaAtivaId)??{id:'loja-1',nome:'Km Long Beer',apelido:'Loja principal'};
  const dados=estado.dadosPorLoja[lojaAtual.id]??dadosVazios();
  const valor=useMemo<Contexto>(()=>{
    async function executar(acao:string,payload:unknown,pin?:string):Promise<Resultado>{
      if(!usuario)return {ok:false,erro:'Entre no sistema.'};
      if(busy.current)return {ok:false,erro:'Aguarde a operação anterior.'};
      busy.current=true;setOcupado(true);
      try{
        const command={id:id('OP'),lojaId:lojaAtual.id,acao,payload};
        if(firebaseConfigurado){
          if(!online){if(!['finalizarVenda','salvarComanda'].includes(acao))return {ok:false,erro:'Esta operação precisa de internet.'};if(pin||(usuario.papel!=='dona'&&((payload as EntradaVenda).descontoPercentual??0)>LIMITE_DESCONTO))return {ok:false,erro:'Autorização por PIN precisa de internet.'};const raw = payload as { itens?: ItemVenda[] }; const safePayload = raw.itens ? { ...raw, itens: raw.itens.map(({ produtoId, quantidade, unidade }) => ({ produtoId, quantidade, unidade })) } : payload; await enfileirar(usuario.id,{ ...command, payload: safePayload });toast.info('Salvo na fila offline. A venda será validada ao reconectar.');return {ok:true,pendente:true};}
          const r=await chamar<Resultado>('operar',pin?{...command,pin}:command);
          // Estes mudam registros de dias anteriores que podem estar no histórico já carregado.
          if(acao==='cancelarVenda')limparHistorico();
          return r;
        }
        if(pin!==undefined&&pin!==pinDemo())return {ok:false,erro:'PIN incorreto.',codigo:'PIN_INCORRETO'};
        const result=applyOperation(command,dados,usuario,new Date().toISOString(),{configuracao:dados.configuracao,pinValidado:pin!==undefined});
        setEstado(s=>({...s,dadosPorLoja:{...s.dadosPorLoja,[lojaAtual.id]:result.dados}}));return result.result;
      }catch(e){return falha(e);}
      finally{busy.current=false;setOcupado(false);}
    }
    const falha=(e:unknown):Resultado=>({ok:false,erro:e instanceof Error&&e.name!=='ZodError'?e.message:'Dados inválidos. Confira os campos.',codigo:(e as {codigo?:string}|null)?.codigo});
    const soDona=async(acao:()=>Promise<Resultado>):Promise<Resultado>=>{
      if(usuario?.papel!=='dona')return {ok:false,erro:'Apenas a proprietária altera esta configuração.'};
      try{return await acao();}catch(e){return falha(e);}
    };
    const configurarDemo=(c:Partial<ConfiguracaoLoja>)=>setEstado(s=>({...s,dadosPorLoja:{...s.dadosPorLoja,[lojaAtual.id]:{...dados,configuracao:{...dados.configuracao,...c}}}}));
    return {
      estado,dados,usuario,lojaAtual,online,carregando,ocupado,
      entrarDemo(papel){if(firebaseConfigurado)return;const u=estado.usuarios.find(u=>u.papel===papel&&u.ativo);if(u){setUsuario(u);localStorage.setItem(CHAVE_SESSAO,papel);}},
      async entrar(email,senha){await entrarFirebase(email.trim(),senha);},
      async redefinirSenha(email){await sendPasswordResetEmail(firebaseAuth(),email.trim());},
      async sair(){if(firebaseConfigurado)await sairFirebase();else{setUsuario(null);localStorage.setItem(CHAVE_SESSAO,'sair');}},
      trocarLoja(lojaId){if(estado.lojas.some(l=>l.id===lojaId))setEstado(s=>({...s,lojaAtivaId:lojaId}));},
      async adicionarLoja(nome,apelido){if(usuario?.papel!=='dona'||!nome.trim())return;const loja={id:id('LOJA'),nome:nome.trim(),apelido:apelido.trim()||nome.trim()};try{if(firebaseConfigurado)await chamar('criarLoja',loja);setEstado(s=>({...s,lojas:[...s.lojas,loja],lojaAtivaId:loja.id,dadosPorLoja:{...s.dadosPorLoja,[loja.id]:dadosVazios()}}));toast.success('Loja criada.');}catch{toast.error('Não foi possível criar a loja.');}},
      finalizarVenda:(p,pin)=>executar('finalizarVenda',p,pin),
      cancelarVenda:(vendaId,pin)=>executar('cancelarVenda',{vendaId},pin),
      salvarComanda:(nome,itens,comandaId)=>executar('salvarComanda',{nome,itens,...(comandaId?{comandaId}:{})}),
      removerComanda:comandaId=>executar('removerComanda',{comandaId}),
      abrirCaixa:troco=>executar('abrirCaixa',{troco}),
      fecharCaixa:valorContado=>executar('fecharCaixa',{valorContado}),
      registrarSangria:(valor,motivo,pin)=>executar('registrarSangria',{valor,motivo},pin),
      adicionarProduto:p=>executar('adicionarProduto',p),
      editarProduto:(produtoId,dados)=>executar('editarProduto',{produtoId,...dados}),
      excluirProduto:(produtoId,motivo)=>executar('excluirProduto',{produtoId,motivo}),
      ajustarEstoque:(produtoId,saldo,motivo)=>executar('ajustarEstoque',{produtoId,saldo,motivo}),
      bipar:(codigo,quantidade,fator,tipo,motivo)=>executar('bipar',{codigo,quantidade,fator,tipo,motivo}),
      adicionarFornecedor:p=>executar('adicionarFornecedor',p),
      registrarCompra:p=>executar('registrarCompra',p),
      adicionarLancamento:p=>executar('adicionarLancamento',p),
      quitarLancamento:(idLancamento,forma)=>executar('quitarLancamento',{idLancamento,forma}),
      receberFiado:(clienteId,valor,forma)=>executar('receberFiado',{clienteId,valor,forma}),
      adicionarCliente:(nome,telefone,limite)=>executar('adicionarCliente',{nome,telefone,limite}),
      async adicionarUsuario(novo){
        if(usuario?.papel!=='dona')return {ok:false,erro:'Apenas a proprietária cadastra usuários.'};
        try{if(firebaseConfigurado)return await chamar<Resultado>('criarUsuario',novo);
          if(!novo.nome.trim()||!/^\S+@\S+\.\S+$/.test(novo.email))return {ok:false,erro:'Informe nome e e-mail válidos.'};
          if(estado.usuarios.some(u=>u.email.toLowerCase()===novo.email.toLowerCase()))return {ok:false,erro:'E-mail já cadastrado.'};
          const u:Usuario={id:id('USER'),nome:novo.nome,email:novo.email,papel:novo.papel,ativo:true,ultimoAcesso:''};setEstado(s=>({...s,usuarios:[...s.usuarios,u]}));return {ok:true};
        }catch{ return {ok:false,erro:'Não foi possível criar a conta. Confira os dados e a conexão.'};}
      },
      async alternarUsuario(uid){if(usuario?.papel!=='dona'||uid===usuario.id)return;const target=estado.usuarios.find(u=>u.id===uid);if(!target)return;try{if(firebaseConfigurado)await chamar('alterarUsuario',{uid,ativo:!target.ativo});else setEstado(s=>({...s,usuarios:s.usuarios.map(u=>u.id===uid?{...u,ativo:!u.ativo}:u)}));toast.success(target.ativo?'Acesso desativado.':'Acesso reativado.');}catch{toast.error('Não foi possível alterar o acesso.');}},
      async excluirUsuario(uid){if(usuario?.papel!=='dona'||uid===usuario.id)return {ok:false,erro:'Apenas a proprietária pode excluir.'};try{if(firebaseConfigurado)await chamar('excluirUsuario',{uid});else setEstado(s=>({...s,usuarios:s.usuarios.filter(u=>u.id!==uid)}));toast.success('Usuário excluído.');return {ok:true};}catch(e){const erro=e instanceof Error?e.message:'Não foi possível excluir o usuário.';toast.error(erro);return {ok:false,erro};}},
      salvarConfiguracao:config=>soDona(async()=>{
        const valida=schemaConfiguracao.parse(config);
        if(firebaseConfigurado)return chamar<Resultado>('configurarLoja',{lojaId:lojaAtual.id,...valida});
        configurarDemo(valida);return {ok:true};
      }),
      definirPin:pin=>soDona(async()=>{
        const valido=schemaPin.safeParse(pin);
        if(!valido.success)return {ok:false,erro:'Use 4 ou 6 dígitos e evite sequências ou números repetidos.'};
        if(firebaseConfigurado)return chamar<Resultado>('definirPin',{lojaId:lojaAtual.id,pin});
        localStorage.setItem(CHAVE_PIN_DEMO,pin);configurarDemo({pinDefinido:true});return {ok:true};
      }),
      restaurarDemonstracao(){if(firebaseConfigurado||usuario?.papel!=='dona')return;localStorage.removeItem(CHAVE_PIN_DEMO);setEstado(criarEstadoInicial());toast.success('Demonstração restaurada.');},
    };
  },[estado,dados,usuario,lojaAtual,online,carregando,ocupado]);
  return <StoreContext.Provider value={valor}>{children}</StoreContext.Provider>;
}
export function useApp(){const value=useContext(StoreContext);if(!value)throw Error('useApp precisa estar dentro de AppProvider');return value;}
export function useCaixaAtual(){const {dados,usuario}=useApp();return dados.caixas.find(c=>c.operadorId===usuario?.id&&c.status==='aberto');}
export function useResumoCaixa(caixa?:Caixa){
  const {dados,usuario}=useApp();const values={Dinheiro:0,PIX:0,Crédito:0,Débito:0,Fiado:0};
  if(!caixa||!usuario)return {...values,sangrias:0,esperado:0};
  for(const v of dados.vendas.filter(v=>v.operadorId===usuario.id&&v.status==='concluida'&&v.data>=caixa.abertoEm))values[v.pagamento]+=v.total;
  const received=dados.pagamentosFiado.filter(p=>p.operadorNome===usuario.nome&&p.forma==='Dinheiro'&&p.data>=caixa.abertoEm).reduce((s,p)=>s+p.valor,0);
  const sangrias=caixa.sangrias.reduce((s,p)=>s+p.valor,0);return {...values,sangrias,esperado:caixa.trocoInicial+values.Dinheiro+received-sangrias};
}
/**
 * Dados de um período: hoje vem do tempo real e só os dias anteriores são consultados.
 * `campos` deve listar apenas o que a tela usa, pois cada registro trazido conta na cota.
 */
export function usePeriodo(intervalo:Intervalo,campos:readonly CampoHistorico[]){
  const {dados,lojaAtual}=useApp();
  const [passado,setPassado]=useState<Partial<DadosLoja>>({});
  const [carregando,setCarregando]=useState(firebaseConfigurado);
  const [versao,setVersao]=useState(0);
  const {inicio,fim}=intervalo;const lista=campos.join(',');
  useEffect(()=>{
    if(!firebaseConfigurado)return;
    let ativo=true;setCarregando(true);setPassado({});
    const nomes=lista.split(',') as CampoHistorico[];
    void Promise.all(nomes.map(async campo=>{
      // A auditoria não fica em tempo real, então é consultada por inteiro.
      const trecho=campo==='auditoria'?{inicio,fim}:trechoPassado({inicio,fim});
      return [campo,trecho?await buscarPeriodo(lojaAtual.id,campo,trecho):[]] as const;
    })).then(r=>{if(ativo)setPassado(Object.fromEntries(r) as Partial<DadosLoja>);},()=>{if(ativo)toast.error('Não foi possível consultar o período. Confira a conexão ou a cota diária do Firebase.');})
      .finally(()=>{if(ativo)setCarregando(false);});
    return ()=>{ativo=false;};
  },[lojaAtual.id,inicio,fim,lista,versao]);
  const resultado=useMemo(()=>{
    const vivo=filtrarPeriodo(dados,{inicio,fim});
    for(const campo of lista.split(',') as CampoHistorico[]){
      const unicos=new Map([...(passado[campo]??[]),...vivo[campo]].map(r=>[r.id,r] as const));
      Object.assign(vivo,{[campo]:[...unicos.values()].sort((a,b)=>String((b as {data?:string;abertoEm?:string}).data??(b as {abertoEm?:string}).abertoEm??'').localeCompare(String((a as {data?:string;abertoEm?:string}).data??(a as {abertoEm?:string}).abertoEm??'')))});
    }
    return vivo;
  },[dados,passado,inicio,fim,lista]);
  return {dados:resultado,carregando,atualizar(){limparHistorico();setVersao(v=>v+1);}};
}
export function useMovimentos(quantidade:number):Movimento[]{
  const {dados,lojaAtual}=useApp();const [vivos,setVivos]=useState<Movimento[]>([]);
  useEffect(()=>{if(!firebaseConfigurado)return;return observarMovimentos(lojaAtual.id,quantidade,setVivos,()=>toast.error('Não foi possível carregar as movimentações.'));},[lojaAtual.id,quantidade]);
  return firebaseConfigurado?vivos:dados.movimentos.slice(0,quantidade);
}
export {criarDadosDemo,firebaseConfigurado};
