import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, sendPasswordResetEmail } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { toast } from "sonner";
import { applyOperation } from '../../functions/operations.mjs';
import { criarDadosDemo, criarEstadoInicial, dadosVazios, id, type Caixa, type DadosLoja, type EstadoApp, type Fornecedor, type ItemVenda, type Lancamento, type Loja, type Pagamento, type Papel, type Produto, type Usuario, type Venda } from './domain';
import { firebaseConfigurado, firebaseAuth, firebaseDb, entrarFirebase, sairFirebase } from './firebase';
import { carregarPerfil, chamar, enfileirar, observarDados, sincronizarFila } from './firebase-runtime';
const CHAVE='km-long-beer:gestao:v1';
const CHAVE_SESSAO='km-long-beer:sessao:v1';
type Resultado={ok:boolean;erro?:string;venda?:Venda;pendente?:boolean};
type EntradaVenda={itens:ItemVenda[];descontoPercentual:number;pagamento:Pagamento;clienteId?:string;comandaId?:string};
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
  finalizarVenda: (entrada: EntradaVenda) => Promise<Resultado>;
  cancelarVenda: (vendaId: string) => Promise<Resultado>;
  salvarComanda: (nome: string, itens: ItemVenda[]) => Promise<Resultado>;
  removerComanda: (comandaId: string) => Promise<Resultado>;
  abrirCaixa: (troco: number) => Promise<Resultado>;
  fecharCaixa: (valorContado: number) => Promise<Resultado>;
  registrarSangria: (valor: number, motivo: string) => Promise<Resultado>;
  adicionarProduto: (produto: Omit<Produto, "id" | "ativo" | "ultimaVenda">) => Promise<Resultado>;
  ajustarEstoque: (produtoId: string, saldo: number, motivo: string) => Promise<Resultado>;
  bipar: (codigo: string, quantidade: number, fator: number, tipo: "entrada" | "saida") => Promise<Resultado>;
  adicionarFornecedor: (dados: Omit<Fornecedor, "id" | "totalCompras">) => Promise<Resultado>;
  registrarCompra: (compra: NovaCompra) => Promise<Resultado>;
  adicionarLancamento: (lancamento: Omit<Lancamento, "id" | "status">) => Promise<Resultado>;
  quitarLancamento: (idLancamento: string, forma: Exclude<Pagamento, "Fiado">) => Promise<Resultado>;
  receberFiado: (clienteId: string, valor: number, forma: Exclude<Pagamento, "Fiado">) => Promise<Resultado>;
  adicionarUsuario: (dados: Pick<Usuario, "nome" | "email" | "papel"> & {senha?: string}) => Promise<Resultado>;
  alternarUsuario: (idUsuario: string) => Promise<void>;
  restaurarDemonstracao: () => void;
};


const StoreContext=createContext<Contexto|null>(null);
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
      try{const saved=localStorage.getItem(CHAVE);if(saved)initial=JSON.parse(saved) as EstadoApp;}catch{localStorage.removeItem(CHAVE);}
      setEstado(initial);
      const role=localStorage.getItem(CHAVE_SESSAO);
      setUsuario(role==='sair'?null:initial.usuarios.find(u=>u.ativo&&u.papel===(role==='funcionario'?'funcionario':'dona'))??null);
      setCarregando(false);
    }else{
      stop=onAuthStateChanged(firebaseAuth(),async user=>{
        setUsuario(null);setEstado(vazio());
        if(user){try{const loaded=await carregarPerfil(user.uid);setUsuario(loaded.usuario);setEstado({lojas:loaded.lojas,lojaAtivaId:loaded.lojas[0]?.id??'',usuarios:[loaded.usuario],dadosPorLoja:{}});}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível carregar seu acesso.');await sairFirebase();}}
        setCarregando(false);
      });
    }
    return ()=>{stop();window.removeEventListener('online',on);window.removeEventListener('offline',off);};
  },[]);
  useEffect(()=>{if(!carregando&&!firebaseConfigurado)localStorage.setItem(CHAVE,JSON.stringify(estado));},[estado,carregando]);
  useEffect(()=>{
    if(!firebaseConfigurado||!usuario||!estado.lojaAtivaId)return;
    return observarDados(estado.lojaAtivaId,usuario,d=>setEstado(s=>({...s,dadosPorLoja:{...s.dadosPorLoja,[s.lojaAtivaId]:d}})),()=>toast.error('Não foi possível atualizar os dados. Confira conexão e permissões.'));
  },[usuario,estado.lojaAtivaId]);
  useEffect(()=>{
    if(!firebaseConfigurado||!usuario)return;
    const stops=[onSnapshot(doc(firebaseDb(),'usuarios',usuario.id),s=>{if(!s.exists()||!s.data()['ativo'])void sairFirebase();})];
    stops.push(onSnapshot(doc(firebaseDb(),'papeis',usuario.id),async()=>{try{const loaded=await carregarPerfil(usuario.id);setUsuario(current=>current&&JSON.stringify(current)!==JSON.stringify(loaded.usuario)?loaded.usuario:current);setEstado(s=>({...s,lojas:loaded.lojas}));}catch{void sairFirebase();}}));
    if(usuario.papel==='dona')stops.push(onSnapshot(collection(firebaseDb(),'usuarios'),s=>setEstado(current=>({...current,usuarios:s.docs.map(d=>({id:d.id,...d.data(),papel:d.id===usuario.id?'dona':'funcionario'} as Usuario))}))));
    return ()=>stops.forEach(stop=>stop());
  },[usuario?.id,usuario?.papel]);
  useEffect(()=>{if(firebaseConfigurado&&online&&usuario)void sincronizarFila(usuario.id,message=>toast.info(message));},[online,usuario?.id]);
  const lojaAtual=estado.lojas.find(l=>l.id===estado.lojaAtivaId)??{id:'loja-1',nome:'Km Long Beer',apelido:'Loja principal'};
  const dados=estado.dadosPorLoja[lojaAtual.id]??dadosVazios();
  const valor=useMemo<Contexto>(()=>{
    async function executar(acao:string,payload:unknown):Promise<Resultado>{
      if(!usuario)return {ok:false,erro:'Entre no sistema.'};
      if(busy.current)return {ok:false,erro:'Aguarde a operação anterior.'};
      busy.current=true;setOcupado(true);
      try{
        const command={id:id('OP'),lojaId:lojaAtual.id,acao,payload};
        if(firebaseConfigurado){
          if(!online){if(!['finalizarVenda','salvarComanda'].includes(acao))return {ok:false,erro:'Esta operação precisa de internet.'};const raw = payload as { itens?: ItemVenda[] }; const safePayload = raw.itens ? { ...raw, itens: raw.itens.map(({ produtoId, quantidade, unidade }) => ({ produtoId, quantidade, unidade })) } : payload; await enfileirar(usuario.id,{ ...command, payload: safePayload });toast.info('Salvo na fila offline. A venda será validada ao reconectar.');return {ok:true,pendente:true};}
          return await chamar<Resultado>('operar',command);
        }
        const result=applyOperation(command,dados,usuario,new Date().toISOString());
        setEstado(s=>({...s,dadosPorLoja:{...s.dadosPorLoja,[lojaAtual.id]:result.dados}}));return result.result;
      }catch(e){return {ok:false,erro:e instanceof Error?e.message:'Não foi possível concluir. Tente novamente.'};}
      finally{busy.current=false;setOcupado(false);}
    }
    return {
      estado,dados,usuario,lojaAtual,online,carregando,ocupado,
      entrarDemo(papel){if(firebaseConfigurado)return;const u=estado.usuarios.find(u=>u.papel===papel&&u.ativo);if(u){setUsuario(u);localStorage.setItem(CHAVE_SESSAO,papel);}},
      async entrar(email,senha){await entrarFirebase(email.trim(),senha);},
      async redefinirSenha(email){await sendPasswordResetEmail(firebaseAuth(),email.trim());},
      async sair(){if(firebaseConfigurado)await sairFirebase();else{setUsuario(null);localStorage.setItem(CHAVE_SESSAO,'sair');}},
      trocarLoja(lojaId){if(estado.lojas.some(l=>l.id===lojaId))setEstado(s=>({...s,lojaAtivaId:lojaId}));},
      async adicionarLoja(nome,apelido){if(usuario?.papel!=='dona'||!nome.trim())return;const loja={id:id('LOJA'),nome:nome.trim(),apelido:apelido.trim()||nome.trim()};try{if(firebaseConfigurado)await chamar('criarLoja',loja);setEstado(s=>({...s,lojas:[...s.lojas,loja],lojaAtivaId:loja.id,dadosPorLoja:{...s.dadosPorLoja,[loja.id]:dadosVazios()}}));toast.success('Loja criada.');}catch{toast.error('Não foi possível criar a loja.');}},
      finalizarVenda:p=>executar('finalizarVenda',p),
      cancelarVenda:vendaId=>executar('cancelarVenda',{vendaId}),
      salvarComanda:(nome,itens)=>executar('salvarComanda',{nome,itens}),
      removerComanda:comandaId=>executar('removerComanda',{comandaId}),
      abrirCaixa:troco=>executar('abrirCaixa',{troco}),
      fecharCaixa:valorContado=>executar('fecharCaixa',{valorContado}),
      registrarSangria:(valor,motivo)=>executar('registrarSangria',{valor,motivo}),
      adicionarProduto:p=>executar('adicionarProduto',p),
      ajustarEstoque:(produtoId,saldo,motivo)=>executar('ajustarEstoque',{produtoId,saldo,motivo}),
      bipar:(codigo,quantidade,fator,tipo)=>executar('bipar',{codigo,quantidade,fator,tipo}),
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
      restaurarDemonstracao(){if(firebaseConfigurado||usuario?.papel!=='dona')return;setEstado(criarEstadoInicial());toast.success('Demonstração restaurada.');},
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
export {criarDadosDemo,firebaseConfigurado};
