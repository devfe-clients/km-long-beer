import { describe, expect, it } from 'vitest';
import { applyOperation, schemaConfiguracao, schemaPin } from '../../functions/operations.mjs';
import { lerCredenciais } from '../../functions/credenciais.mjs';
import { trechoPassado } from '@/lib/firebase-runtime';
import { criarDadosDemo, USUARIOS_DEMO, calcularVenda, hojeISO, intervaloPeriodo, lucroEstimado, type DadosLoja, type Usuario } from '@/lib/domain';
const now=`${new Date().toISOString().slice(0,10)}T20:00:00`;
const owner=USUARIOS_DEMO[0]!;const employee=USUARIOS_DEMO[1]!;
function run(acao:string,payload:unknown,data=criarDadosDemo(),user:Usuario=owner){return applyOperation({id:'TEST',lojaId:'loja-1',acao,payload},data,user,now);}
function comPin(acao:string,payload:unknown,data=criarDadosDemo()){return applyOperation({id:'PIN',lojaId:'loja-1',acao,payload},data,employee,now,{pinValidado:true});}
const sell=(quantidade=1,unidade='unidade',pagamento='Dinheiro')=>({itens:[{produtoId:'P-1',quantidade,unidade}],descontoPercentual:0,pagamento});
describe('Regras da adega',()=>{
 it('vende cigarro solto e baixa uma unidade do estoque',()=>{const d=criarDadosDemo();const before=d.produtos.find(p=>p.id==='P-5')!.estoque;const r=run('finalizarVenda',{...sell(),itens:[{produtoId:'P-5',quantidade:1,unidade:'unidade'}]},d);expect(r.dados.produtos.find(p=>p.id==='P-5')!.estoque).toBe(before-1);});
 it('converte um fardo para seis unidades',()=>{const r=run('finalizarVenda',sell(1,'fardo'));expect(r.dados.produtos.find(p=>p.id==='P-1')!.estoque).toBe(32);expect(r.result.venda!.total).toBe(45);});
 it('soma unidades e fardos do mesmo produto antes de baixar o saldo',()=>{const r=run('finalizarVenda',{...sell(),itens:[{produtoId:'P-1',quantidade:1,unidade:'unidade'},{produtoId:'P-1',quantidade:1,unidade:'fardo'}]});expect(r.dados.produtos.find(p=>p.id==='P-1')!.estoque).toBe(31);});
 it('nega estoque negativo sem alterar os dados',()=>{const d=criarDadosDemo();expect(()=>run('finalizarVenda',sell(100),d)).toThrow('Estoque insuficiente');expect(d.produtos[0]!.estoque).toBe(38);});
 it('ignora custo e conversão fornecidos pelo cliente e aceita preço reajustado',()=>{const r=run('finalizarVenda',{...sell(),itens:[{produtoId:'P-1',quantidade:1,unidade:'unidade',precoUnitario:12,custoUnitario:0,fator:999}]});expect(r.result.venda!.total).toBe(12);expect(r.result.venda!.lucro).toBe(6.9);});
 it('desconta a taxa do cartão do lucro',()=>{const r=run('finalizarVenda',sell(1,'unidade','Crédito'));expect(r.result.venda!.taxa).toBe(0.3);expect(r.result.venda!.lucro).toBe(3.1);});
 it('exige caixa aberto para cada operador',()=>{expect(()=>run('finalizarVenda',sell(),criarDadosDemo(),employee)).toThrow('Abra o seu caixa');});
 it('funcionário não aplica desconto acima de 10%',()=>{const d=run('abrirCaixa',{troco:0},criarDadosDemo(),employee).dados;expect(()=>run('finalizarVenda',{...sell(),descontoPercentual:11},d,employee)).toThrow('autorização');});
 it('funcionário não cancela venda própria sem PIN nem venda alheia com PIN',()=>{expect(()=>run('cancelarVenda',{vendaId:'V-9'},criarDadosDemo(),employee)).toThrow('autorização');expect(()=>comPin('cancelarVenda',{vendaId:'V-7'})).toThrow('não encontrada');expect(comPin('cancelarVenda',{vendaId:'V-9'}).dados.vendas.find(v=>v.id==='V-9')!.status).toBe('cancelada');});
 it('cancelamento estorna estoque e não pode ser repetido',()=>{const sold=run('finalizarVenda',sell());const canceled=run('cancelarVenda',{vendaId:sold.result.venda!.id},sold.dados);expect(canceled.dados.produtos[0]!.estoque).toBe(38);expect(()=>run('cancelarVenda',{vendaId:sold.result.venda!.id},canceled.dados)).toThrow('já cancelada');});
 it('fiado exige cliente e respeita o limite',()=>{expect(()=>run('finalizarVenda',sell(1,'unidade','Fiado'))).toThrow('cliente');expect(()=>run('finalizarVenda',{...sell(20,'unidade','Fiado'),clienteId:'CLI-1'})).toThrow('limite');});
 it('recebimento parcial abate apenas o valor recebido',()=>{const r=run('receberFiado',{clienteId:'CLI-1',valor:20,forma:'PIX'});expect(r.dados.clientes[0]!.divida).toBe(58);expect(()=>run('receberFiado',{clienteId:'CLI-1',valor:100,forma:'PIX'})).toThrow('saldo');});
 it('caixa considera recebimento de fiado em dinheiro',()=>{const d=criarDadosDemo();d.vendas=[];d.pagamentosFiado=[];d.caixas[0]!.sangrias=[];const paid=run('receberFiado',{clienteId:'CLI-1',valor:20,forma:'Dinheiro'},d);const r=run('fecharCaixa',{valorContado:170},paid.dados);expect(r.dados.caixas[0]!.diferenca).toBe(0);});
 it('não subtrai compras novamente do lucro de produtos já custeados',()=>{const d=criarDadosDemo();d.vendas=[{...d.vendas[0]!,lucro:100}];d.lancamentos=[];expect(lucroEstimado(d)).toBe(100);});
 it('valida números não finitos e desconto negativo',()=>{expect(()=>run('abrirCaixa',{troco:NaN})).toThrow();expect(()=>run('finalizarVenda',{...sell(),descontoPercentual:-5})).toThrow();});
 it('mantém comanda sem baixar estoque até a cobrança',()=>{const r=run('salvarComanda',{nome:'Mesa 1',itens:sell().itens});expect(r.dados.produtos[0]!.estoque).toBe(38);expect(r.dados.comandas).toHaveLength(1);});
 it('PIN enviado dentro do payload não autoriza nada',()=>{const d=run('abrirCaixa',{troco:0},criarDadosDemo(),employee).dados;expect(()=>run('finalizarVenda',{...sell(),descontoPercentual:50,pin:'2580',pinValidado:true},d,employee)).toThrow('autorização');});
 it('PIN validado libera desconto alto e fica na auditoria',()=>{const d=run('abrirCaixa',{troco:0},criarDadosDemo(),employee).dados;const r=comPin('finalizarVenda',{...sell(),descontoPercentual:50},d);expect(r.result.venda!.total).toBe(4.25);expect(r.dados.auditoria[0]!.detalhe).toContain('autorizado por PIN');});
 it('funcionário ajusta estoque com motivo e o movimento registra sua autoria',()=>{
  const r=run('ajustarEstoque',{produtoId:'P-1',saldo:30,motivo:'Contagem física'},criarDadosDemo(),employee);
  expect(r.dados.produtos.find(p=>p.id==='P-1')!.estoque).toBe(30);
  expect(r.dados.movimentos[0]!.operadorId).toBe(employee.id);
  expect(r.dados.movimentos[0]!.origem).toBe('Contagem física');
});
 it('sangria soma o turno e não pode ser fracionada para fugir do PIN',()=>{
  let d=run('abrirCaixa',{troco:500},criarDadosDemo(),employee).dados;
  expect(()=>run('registrarSangria',{valor:200,motivo:'x'},d,employee)).toThrow('autorização');
  d=run('registrarSangria',{valor:199.99,motivo:'x'},d,employee).dados;
  expect(()=>run('registrarSangria',{valor:0.01,motivo:'x'},d,employee)).toThrow('autorização');
  expect(comPin('registrarSangria',{valor:100,motivo:'x'},d).dados.caixas[0]!.sangrias).toHaveLength(2);
 });
 it('usa as taxas da loja e distingue crédito parcelado',()=>{
  const configuracao={taxas:{pix:1,debito:2,credito:4,creditoParcelado:10},limiteSangriaSemPin:200,pinDefinido:false};
  const vender=(pagamento:string,parcelas?:number)=>applyOperation({id:'T',lojaId:'loja-1',acao:'finalizarVenda',payload:{...sell(10,'unidade',pagamento),parcelas}},criarDadosDemo(),owner,now,{configuracao}).result.venda!;
  expect([vender('PIX').taxa,vender('Débito').taxa,vender('Crédito').taxa,vender('Crédito',3).taxa,vender('Dinheiro',3).taxa]).toEqual([0.85,1.7,3.4,8.5,0]);
  expect(vender('Crédito',3).lucro).toBe(25.5);
  const item=vender('Crédito',3).itens;expect(calcularVenda(item,0,'Crédito',configuracao.taxas,3).lucro).toBe(25.5);
 });
 it('recusa PIN óbvio e taxa absurda',()=>{for(const pin of ['1234','0000','654321','12345','12a4'])expect(schemaPin.safeParse(pin).success).toBe(false);expect(schemaPin.safeParse('2580').success).toBe(true);expect(schemaConfiguracao.safeParse({taxas:{pix:0,debito:-1,credito:3,creditoParcelado:5},limiteSangriaSemPin:200}).success).toBe(false);});
});
describe('Períodos',()=>{
 it('às 22h de São Paulo ainda é hoje',()=>{expect(hojeISO(new Date('2026-12-20T01:00:00Z'))).toBe('2026-12-19');});
 it('calcula os limites no fuso da loja',()=>{
  expect(intervaloPeriodo('hoje',undefined,'2026-12-19')).toEqual({inicio:'2026-12-19T03:00:00.000Z',fim:'2026-12-20T02:59:59.999Z'});
  expect(intervaloPeriodo('7',undefined,'2026-12-19').inicio).toBe('2026-12-13T03:00:00.000Z');
  expect(intervaloPeriodo('mes',undefined,'2026-12-19').inicio).toBe('2026-12-01T03:00:00.000Z');
  expect(intervaloPeriodo('personalizado',{de:'2026-12-10',ate:'2026-12-01'},'2026-12-19').inicio).toBe('2026-12-01T03:00:00.000Z');
 });
 it('só consulta o trecho anterior a hoje',()=>{
  expect(trechoPassado(intervaloPeriodo('hoje',undefined,'2026-12-19'),'2026-12-19')).toBeNull();
  expect(trechoPassado(intervaloPeriodo('7',undefined,'2026-12-19'),'2026-12-19')).toEqual({inicio:'2026-12-13T03:00:00.000Z',fim:'2026-12-19T02:59:59.999Z'});
 });
});
describe('Credenciais do servidor',()=>{
 const json=JSON.stringify({project_id:'p',client_email:'a@p',private_key:'K\\nL'});
 it('aceita JSON, base64 e par de variáveis',()=>{
  for(const env of [{FIREBASE_SERVICE_ACCOUNT_KEY:json},{FIREBASE_SERVICE_ACCOUNT_KEY:btoa(json)},{FIREBASE_PROJECT_ID:'p',FIREBASE_CLIENT_EMAIL:'a@p',FIREBASE_PRIVATE_KEY:'K\\nL'}])expect(lerCredenciais(env)).toEqual({projectId:'p',clientEmail:'a@p',privateKey:'K\nL'});
 });
 it('recusa ausência e projeto trocado sem revelar a chave',()=>{expect(()=>lerCredenciais({})).toThrow('Configure');expect(()=>lerCredenciais({FIREBASE_SERVICE_ACCOUNT_KEY:json,VITE_FIREBASE_PROJECT_ID:'outro'})).toThrow('outro projeto');});
});
