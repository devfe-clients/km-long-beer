import { describe, expect, it } from 'vitest';
import { applyOperation } from '../../functions/operations.mjs';
import { criarDadosDemo, USUARIOS_DEMO, lucroEstimado, type DadosLoja, type Usuario } from '@/lib/domain';
const now=`${new Date().toISOString().slice(0,10)}T20:00:00`;
const owner=USUARIOS_DEMO[0]!;const employee=USUARIOS_DEMO[1]!;
function run(acao:string,payload:unknown,data=criarDadosDemo(),user:Usuario=owner){return applyOperation({id:'TEST',lojaId:'loja-1',acao,payload},data,user,now);}
const sell=(quantidade=1,unidade='unidade',pagamento='Dinheiro')=>({itens:[{produtoId:'P-1',quantidade,unidade}],descontoPercentual:0,pagamento});
describe('Regras da adega',()=>{
 it('vende cigarro solto e baixa uma unidade do estoque',()=>{const d=criarDadosDemo();const before=d.produtos.find(p=>p.id==='P-5')!.estoque;const r=run('finalizarVenda',{...sell(),itens:[{produtoId:'P-5',quantidade:1,unidade:'unidade'}]},d);expect(r.dados.produtos.find(p=>p.id==='P-5')!.estoque).toBe(before-1);});
 it('converte um fardo para seis unidades',()=>{const r=run('finalizarVenda',sell(1,'fardo'));expect(r.dados.produtos.find(p=>p.id==='P-1')!.estoque).toBe(32);expect(r.result.venda!.total).toBe(45);});
 it('soma unidades e fardos do mesmo produto antes de baixar o saldo',()=>{const r=run('finalizarVenda',{...sell(),itens:[{produtoId:'P-1',quantidade:1,unidade:'unidade'},{produtoId:'P-1',quantidade:1,unidade:'fardo'}]});expect(r.dados.produtos.find(p=>p.id==='P-1')!.estoque).toBe(31);});
 it('nega estoque negativo sem alterar os dados',()=>{const d=criarDadosDemo();expect(()=>run('finalizarVenda',sell(100),d)).toThrow('Estoque insuficiente');expect(d.produtos[0]!.estoque).toBe(38);});
 it('ignora preço, custo e conversão fornecidos pelo cliente',()=>{const r=run('finalizarVenda',{...sell(),itens:[{produtoId:'P-1',quantidade:1,unidade:'unidade',precoUnitario:0.01,custoUnitario:0,fator:999}]});expect(r.result.venda!.total).toBe(8.5);expect(r.result.venda!.lucro).toBe(3.4);});
 it('desconta a taxa do cartão do lucro',()=>{const r=run('finalizarVenda',sell(1,'unidade','Crédito'));expect(r.result.venda!.taxa).toBe(0.3);expect(r.result.venda!.lucro).toBe(3.1);});
 it('exige caixa aberto para cada operador',()=>{expect(()=>run('finalizarVenda',sell(),criarDadosDemo(),employee)).toThrow('Abra o seu caixa');});
 it('funcionário não aplica desconto acima de 10%',()=>{const d=run('abrirCaixa',{troco:0},criarDadosDemo(),employee).dados;expect(()=>run('finalizarVenda',{...sell(),descontoPercentual:11},d,employee)).toThrow('autorização');});
 it('funcionário não cancela vendas',()=>{expect(()=>run('cancelarVenda',{vendaId:'V-1'},criarDadosDemo(),employee)).toThrow('exclusiva');});
 it('cancelamento estorna estoque e não pode ser repetido',()=>{const sold=run('finalizarVenda',sell());const canceled=run('cancelarVenda',{vendaId:sold.result.venda!.id},sold.dados);expect(canceled.dados.produtos[0]!.estoque).toBe(38);expect(()=>run('cancelarVenda',{vendaId:sold.result.venda!.id},canceled.dados)).toThrow('já cancelada');});
 it('fiado exige cliente e respeita o limite',()=>{expect(()=>run('finalizarVenda',sell(1,'unidade','Fiado'))).toThrow('cliente');expect(()=>run('finalizarVenda',{...sell(20,'unidade','Fiado'),clienteId:'CLI-1'})).toThrow('limite');});
 it('recebimento parcial abate apenas o valor recebido',()=>{const r=run('receberFiado',{clienteId:'CLI-1',valor:20,forma:'PIX'});expect(r.dados.clientes[0]!.divida).toBe(58);expect(()=>run('receberFiado',{clienteId:'CLI-1',valor:100,forma:'PIX'})).toThrow('saldo');});
 it('caixa considera recebimento de fiado em dinheiro',()=>{const d=criarDadosDemo();d.vendas=[];d.pagamentosFiado=[];d.caixas[0]!.sangrias=[];const paid=run('receberFiado',{clienteId:'CLI-1',valor:20,forma:'Dinheiro'},d);const r=run('fecharCaixa',{valorContado:170},paid.dados);expect(r.dados.caixas[0]!.diferenca).toBe(0);});
 it('não subtrai compras novamente do lucro de produtos já custeados',()=>{const d=criarDadosDemo();d.vendas=[{...d.vendas[0]!,lucro:100}];d.lancamentos=[];expect(lucroEstimado(d)).toBe(100);});
 it('valida números não finitos e desconto negativo',()=>{expect(()=>run('abrirCaixa',{troco:NaN})).toThrow();expect(()=>run('finalizarVenda',{...sell(),descontoPercentual:-5})).toThrow();});
 it('mantém comanda sem baixar estoque até a cobrança',()=>{const r=run('salvarComanda',{nome:'Mesa 1',itens:sell().itens});expect(r.dados.produtos[0]!.estoque).toBe(38);expect(r.dados.comandas).toHaveLength(1);});
});
