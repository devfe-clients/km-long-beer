import { z } from 'zod';
const amount = z.number().finite().min(0).max(1e8);
const positive = z.number().finite().positive().max(1e6);
const text = z.string().trim().min(1).max(160);
const key = z.string().min(1).max(100).regex(/^[\w-]+$/);
const payment = z.enum(['Dinheiro','PIX','Crédito','Débito','Fiado']);
const unit = z.enum(['unidade','fardo','caixa','dose','pack']);
const item = z.object({produtoId:key,quantidade:positive,unidade:unit,precoUnitario:positive.optional()});
const schemas = {
  finalizarVenda: z.object({itens:z.array(item).min(1).max(100),descontoPercentual:z.number().finite().min(0).max(100),pagamento:payment,parcelas:z.number().int().min(1).max(24).optional(),clienteId:key.optional(),comandaId:key.optional()}),
  cancelarVenda:z.object({vendaId:key}),
  salvarComanda:z.object({comandaId:key.optional(),nome:text,itens:z.array(item).min(1).max(100)}),
  removerComanda:z.object({comandaId:key}),
  abrirCaixa:z.object({troco:amount}), fecharCaixa:z.object({valorContado:amount}),
  registrarSangria:z.object({valor:positive,motivo:text}),
  adicionarProduto:z.object({nome:text,codigo:z.string().trim().min(3).max(40),categoria:text,preco:positive,custo:amount,estoque:amount,estoqueMinimo:amount,unidadeBase:unit,validade:z.string().max(10),embalagens:z.array(z.object({nome:unit,fator:positive,preco:positive})).max(10)}),
  editarProduto:z.object({produtoId:key,nome:text,codigo:z.string().trim().min(3).max(40),categoria:text,preco:positive,custo:amount,estoqueMinimo:amount,validade:z.string().max(10),ativo:z.boolean(),embalagens:z.array(z.object({nome:unit,fator:positive,preco:positive})).max(10)})
    .refine(p=>new Set(p.embalagens.map(e=>e.nome)).size===p.embalagens.length,'Cada embalagem só pode aparecer uma vez.'),
  ajustarEstoque:z.object({produtoId:key,saldo:amount,motivo:text}),
  excluirProduto:z.object({produtoId:key,motivo:text}),
  bipar:z.object({codigo:z.string().min(3).max(40),quantidade:positive,fator:positive,tipo:z.enum(['entrada','saida']),motivo:z.string().trim().max(160).optional()}).refine(p=>p.tipo!=='saida'||Boolean(p.motivo&&p.motivo.length>0),'Informe o motivo da saída do estoque.'),
  adicionarFornecedor:z.object({nome:text,contato:z.string().max(100),telefone:z.string().max(30)}),
  registrarCompra:z.object({fornecedorId:key,pagamento:payment.exclude(['Fiado']),status:z.enum(['paga','a_pagar']),itens:z.array(z.object({produtoId:key,quantidade:positive,unidade:unit,fator:positive,custoTotal:positive})).min(1).max(100)}),
  adicionarLancamento:z.object({tipo:z.enum(['pagar','receber']),descricao:text,categoria:text,valor:positive,vencimento:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}),
  quitarLancamento:z.object({idLancamento:key,forma:payment.exclude(['Fiado'])}),
  receberFiado:z.object({clienteId:key,valor:positive,forma:payment.exclude(['Fiado'])}),
  adicionarCliente:z.object({nome:text,telefone:z.string().max(30),limite:amount}),
};
export const envelope = z.object({id:key,lojaId:key,acao:z.string(),payload:z.unknown()});
const round = n => Math.round((n + Number.EPSILON)*100)/100;
// Percentuais usados até a proprietária cadastrar os da maquininha dela.
export const CONFIGURACAO_PADRAO = {taxas:{pix:0,debito:1.99,credito:3.49,creditoParcelado:3.49},limiteSangriaSemPin:200,pinDefinido:false};
export const LIMITE_DESCONTO = 10;
const percent = z.number().finite().min(0).max(30);
export const schemaConfiguracao = z.object({taxas:z.object({pix:percent,debito:percent,credito:percent,creditoParcelado:percent}),limiteSangriaSemPin:amount});
export const schemaPin = z.string().regex(/^(\d{4}|\d{6})$/,'O PIN deve ter 4 ou 6 dígitos.')
  .refine(pin=>!/^(\d)\1+$/.test(pin)&&!'0123456789 9876543210'.includes(pin),'Escolha um PIN menos óbvio.');
export function percentualTaxa(taxas,pagamento,parcelas=1){
  if(pagamento==='PIX')return taxas.pix;
  if(pagamento==='Débito')return taxas.debito;
  if(pagamento==='Crédito')return parcelas>1?taxas.creditoParcelado:taxas.credito;
  return 0;
}
// Ações que o funcionário só conclui com o PIN da proprietária.
export const ACOES_COM_PIN = new Set(['finalizarVenda','cancelarVenda','registrarSangria']);
export class PinNecessario extends Error {
  constructor(message){super(message);this.codigo='PIN_NECESSARIO';}
}
const ownerActions = new Set(['adicionarLancamento','quitarLancamento']);
// `contexto` é montado por quem executa (servidor ou demonstração), nunca a partir do payload.
export function applyOperation(input, state, user, now, contexto={}) {
  const {taxas,limiteSangriaSemPin}={...CONFIGURACAO_PADRAO,...contexto.configuracao};
  const dona=user.papel==='dona';
  const exigirPin=message=>{if(!dona&&contexto.pinValidado!==true)throw new PinNecessario(message);};
  const autorizacao=()=>dona?'':' · autorizado por PIN';
  const schema=schemas[input.acao];
  if(!schema) throw Error('Operação desconhecida.');
  const p=schema.parse(input.payload);
  if(ownerActions.has(input.acao)&&!dona) throw Error('Esta operação é exclusiva da proprietária.');
  const d=structuredClone(state);
  const newId=label=>`${input.id}-${label}`;
  let logs=0;
  const log=(action,detail)=>d.auditoria.unshift({id:newId(logs++?`audit-${logs}`:'audit'),data:now,usuarioId:user.id,usuarioNome:user.nome,acao:action,detalhe:detail});
  const product=pid=>{const result=d.produtos.find(x=>x.id===pid&&x.ativo);if(!result)throw Error('Produto não encontrado.');return result;};
  const caixa=()=>{const c=d.caixas.find(c=>c.operadorId===user.id&&c.status==='aberto');if(!c)throw Error('Abra o seu caixa antes de continuar.');return c;};
  const move=(prod,delta,origin,index=0)=>{
    if(prod.estoque+delta<0)throw Error(`Estoque insuficiente de ${prod.nome}.`);
    d.movimentos.unshift({id:newId(`mov-${prod.id}-${index}`),produtoId:prod.id,produtoNome:prod.nome,tipo:delta>=0?'entrada':'saida',quantidade:Math.abs(delta),saldoAnterior:prod.estoque,saldoApos:prod.estoque+delta,origem:origin,data:now,operadorNome:user.nome,operadorId:user.id});
    prod.estoque+=delta;
  };
  const canonicalItems=items=>items.map(i=>{
    const prod=product(i.produtoId);
    const packaging=i.unidade===prod.unidadeBase?{fator:1,preco:prod.preco}:prod.embalagens.find(e=>e.nome===i.unidade);
    if(!packaging)throw Error('Unidade não cadastrada para o produto.');
    const precoUnitario=typeof i.precoUnitario==='number'&&i.precoUnitario>0?round(i.precoUnitario):packaging.preco;
    return {produtoId:prod.id,nome:prod.nome,quantidade:i.quantidade,unidade:i.unidade,fator:packaging.fator,precoUnitario,custoUnitario:prod.custo};
  });
  let result={ok:true};
  switch(input.acao){
    case 'finalizarVenda': {
      const turno=caixa();
      const descontoAlto=p.descontoPercentual>LIMITE_DESCONTO;
      if(descontoAlto)exigirPin(`Desconto acima de ${LIMITE_DESCONTO}% exige autorização da proprietária.`);
      const parcelas=p.pagamento==='Crédito'?p.parcelas??1:1;
      const items=canonicalItems(p.itens);
      const subtotal=round(items.reduce((s,i)=>s+i.quantidade*i.precoUnitario,0));
      const desconto=round(subtotal*p.descontoPercentual/100);const total=round(subtotal-desconto);
      const taxa=round(total*percentualTaxa(taxas,p.pagamento,parcelas)/100);const liquido=round(total-taxa);
      const lucro=round(liquido-items.reduce((s,i)=>s+i.quantidade*i.fator*i.custoUnitario,0));
      const client=p.clienteId?d.clientes.find(c=>c.id===p.clienteId):null;
      if(p.pagamento==='Fiado'){
        if(!client)throw Error('Escolha um cliente para o fiado.');
        if(client.divida+total>client.limite)throw Error('A venda ultrapassa o limite de fiado do cliente.');
        client.divida=round(client.divida+total);client.atualizadoEm=now;
      }
      const sale={id:newId('venda'),numero:`V${String(d.vendas.length+1).padStart(5,'0')}`,data:now,operadorId:user.id,operadorNome:user.nome,itens:items,subtotal,desconto,total,taxa,liquido,lucro,pagamento:p.pagamento,...(parcelas>1?{parcelas}:{}),caixaId:turno.id,status:'concluida',...(client?{clienteId:client.id,clienteNome:client.nome}:{})};
      items.forEach((i,index)=>{const prod=product(i.produtoId);move(prod,-i.quantidade*i.fator,`Venda ${sale.numero}`,index);prod.ultimaVenda=now;});
      d.vendas.unshift(sale);d.comandas=d.comandas.filter(c=>c.id!==p.comandaId);log('Venda',`${sale.numero} · ${p.pagamento} · ${total} · desconto ${desconto}${descontoAlto?autorizacao():''}`);
      // Um evento próprio por desconto permite à proprietária filtrar a auditoria só por eles.
      if(desconto>0)log('Desconto',`${sale.numero} · ${p.descontoPercentual}% (R$ ${desconto.toFixed(2)} sobre ${subtotal.toFixed(2)}) · ${user.nome}${descontoAlto?autorizacao():''}`);
      result.venda=dona?sale:{...sale,taxa:0,liquido:0,lucro:0,itens:sale.itens.map(i=>({...i,custoUnitario:0}))};break;
    }
    case 'cancelarVenda': {
      const sale=d.vendas.find(v=>v.id===p.vendaId&&v.status==='concluida');if(!sale||(!dona&&sale.operadorId!==user.id))throw Error('Venda já cancelada ou não encontrada.');
      exigirPin('Cancelar uma venda exige autorização da proprietária.');
      sale.itens.forEach((i,index)=>move(product(i.produtoId),i.quantidade*i.fator,`Estorno ${sale.numero}`,index));
      if(sale.pagamento==='Fiado'){const client=d.clientes.find(c=>c.id===sale.clienteId);if(client)client.divida=round(Math.max(0,client.divida-sale.total));}
      sale.status='cancelada';log('Cancelamento',`${sale.numero} · estoque estornado${autorizacao()}`);break;
    }
    case 'salvarComanda':{
      const itensComanda=canonicalItems(p.itens);
      if(p.comandaId){
        const aberta=d.comandas.find(c=>c.id===p.comandaId);
        if(!aberta)throw Error('Esta comanda já foi fechada ou removida.');
        aberta.nome=p.nome;
        aberta.itens=itensComanda;
        log('Comanda atualizada',`${p.nome} · ${itensComanda.length} item(ns)`);
      }else{
        d.comandas.unshift({id:newId('comanda'),nome:p.nome,itens:itensComanda,abertaEm:now});
        log('Comanda',p.nome);
      }
      break;
    }
    case 'removerComanda':d.comandas=d.comandas.filter(c=>c.id!==p.comandaId);log('Comanda removida',p.comandaId);break;
    case 'abrirCaixa':if(d.caixas.some(c=>c.operadorId===user.id&&c.status==='aberto'))throw Error('Seu caixa já está aberto.');d.caixas.unshift({id:newId('caixa'),operadorId:user.id,operadorNome:user.nome,abertoEm:now,trocoInicial:p.troco,sangrias:[],status:'aberto'});log('Abertura de caixa',`Troco inicial ${p.troco}`);break;
    case 'fecharCaixa':{
      const c=caixa();const sales=d.vendas.filter(v=>v.operadorId===user.id&&v.status==='concluida'&&v.data>=c.abertoEm&&v.pagamento==='Dinheiro').reduce((s,v)=>s+v.total,0);
      const receipts=d.pagamentosFiado.filter(r=>r.operadorId===user.id&&r.data>=c.abertoEm&&r.forma==='Dinheiro').reduce((s,r)=>s+r.valor,0);
      const expected=c.trocoInicial+sales+receipts-c.sangrias.reduce((s,r)=>s+r.valor,0);
      Object.assign(c,{status:'fechado',fechadoEm:now,valorContado:p.valorContado,diferenca:round(p.valorContado-expected)});log('Fechamento de caixa',`Diferença ${c.diferenca}`);break;
    }
    case 'registrarSangria':{
      const c=caixa();const expected=c.trocoInicial+d.vendas.filter(v=>v.operadorId===user.id&&v.data>=c.abertoEm&&v.status==='concluida'&&v.pagamento==='Dinheiro').reduce((s,v)=>s+v.total,0)+d.pagamentosFiado.filter(r=>r.operadorId===user.id&&r.data>=c.abertoEm&&r.forma==='Dinheiro').reduce((s,r)=>s+r.valor,0)-c.sangrias.reduce((s,r)=>s+r.valor,0);
      if(p.valor>expected)throw Error('Sangria maior que o dinheiro disponível.');
      // Soma o turno: duas retiradas de R$ 199 não podem escapar do limite de R$ 200.
      const semPin=c.sangrias.filter(s=>!s.autorizada).reduce((s,r)=>s+r.valor,0);
      const extraordinaria=round(semPin+p.valor)>=limiteSangriaSemPin;
      if(extraordinaria)exigirPin(`Retiradas a partir de R$ ${limiteSangriaSemPin.toFixed(2).replace('.',',')} no turno exigem autorização da proprietária.`);
      c.sangrias.push({id:newId('sangria'),valor:p.valor,motivo:p.motivo,data:now,...(extraordinaria||dona?{autorizada:true}:{})});log('Sangria',`${p.valor} · ${p.motivo}${extraordinaria?autorizacao():''}`);break;
    }
    case 'adicionarProduto':if(d.produtos.some(prod=>prod.codigo===p.codigo))throw Error('Código já cadastrado.');d.produtos.unshift({...p,id:newId('produto'),ativo:true,ultimaVenda:''});log('Produto',p.nome);break;
    case 'editarProduto':{
      // O saldo só muda por ajuste, compra ou venda: editar o cadastro nunca mexe no estoque.
      const prod=d.produtos.find(x=>x.id===p.produtoId);if(!prod)throw Error('Produto não encontrado.');
      if(d.produtos.some(x=>x.id!==prod.id&&x.codigo===p.codigo))throw Error('Código já cadastrado.');
      if(p.embalagens.some(e=>e.nome===prod.unidadeBase))throw Error('A embalagem não pode repetir a unidade base.');
      const mudancas=[];
      if(prod.preco!==p.preco)mudancas.push(`preço ${prod.preco} → ${p.preco}`);
      if(prod.custo!==p.custo)mudancas.push(`custo ${prod.custo} → ${p.custo}`);
      if(prod.codigo!==p.codigo)mudancas.push(`código ${prod.codigo} → ${p.codigo}`);
      if(prod.ativo!==p.ativo)mudancas.push(p.ativo?'reativado':'desativado');
      const {produtoId,...campos}=p;Object.assign(prod,campos);
      log('Produto editado',`${prod.nome}${mudancas.length?` · ${mudancas.join(' · ')}`:''}`);break;
    }
    case 'excluirProduto':{
      const prod=d.produtos.find(x=>x.id===p.produtoId);
      if(!prod)throw Error('Produto não encontrado.');
      d.produtos=d.produtos.filter(x=>x.id!==p.produtoId);
      log('Exclusão de produto',`${prod.nome} (${prod.codigo}) · Motivo: ${p.motivo}`);
      break;
    }
    case 'ajustarEstoque':{const prod=product(p.produtoId);move(prod,p.saldo-prod.estoque,p.motivo);log('Ajuste de estoque',`${prod.nome} · ${p.motivo}`);break;}
    case 'bipar':{
  const prod=d.produtos.find(x=>x.codigo===p.codigo);
  if(!prod)throw Error('Código não encontrado.');
  if(p.fator!==1&&!prod.embalagens.some(e=>e.fator===p.fator))throw Error('Conversão não cadastrada.');
  if(p.tipo==='saida'&&!p.motivo?.trim())throw Error('Informe o motivo da saída do estoque.');
  const origem=p.tipo==='saida'?`Saída: ${p.motivo}`:'Bipagem';
  move(prod,p.quantidade*p.fator*(p.tipo==='entrada'?1:-1),origem);
  log('Bipagem',`${prod.nome} · ${p.tipo === 'entrada' ? 'entrada' : `saída (${p.motivo})`} registrada por ${user.nome}`);
  break;
}
    case 'adicionarFornecedor':d.fornecedores.unshift({...p,id:newId('fornecedor'),totalCompras:0});log('Fornecedor',p.nome);break;
    case 'registrarCompra':{
      const f=d.fornecedores.find(f=>f.id===p.fornecedorId);if(!f)throw Error('Fornecedor não encontrado.');
      const items=p.itens.map((i,index)=>{const prod=product(i.produtoId);const factor=i.unidade===prod.unidadeBase?1:prod.embalagens.find(e=>e.nome===i.unidade)?.fator;if(!factor||factor!==i.fator)throw Error('Conversão de compra inválida.');move(prod,i.quantidade*factor,'Compra',index);prod.custo=round(i.custoTotal/(i.quantidade*factor));return {...i,nome:prod.nome};});
      const total=round(items.reduce((s,i)=>s+i.custoTotal,0));f.totalCompras=round(f.totalCompras+total);d.compras.unshift({...p,id:newId('compra'),data:now,fornecedorNome:f.nome,itens:items,total});log('Compra',`${f.nome} · ${total}`);break;
    }
    case 'adicionarLancamento':d.lancamentos.unshift({...p,id:newId('lancamento'),status:'aberto'});log('Financeiro',p.descricao);break;
    case 'quitarLancamento':{const l=d.lancamentos.find(l=>l.id===p.idLancamento&&l.status==='aberto');if(!l)throw Error('Lançamento não encontrado ou já quitado.');Object.assign(l,{status:'pago',dataPagamento:now,forma:p.forma});log('Pagamento',l.descricao);break;}
    case 'receberFiado':{caixa();const c=d.clientes.find(c=>c.id===p.clienteId);if(!c||p.valor>c.divida)throw Error('Valor maior que o saldo devedor.');c.divida=round(c.divida-p.valor);c.atualizadoEm=now;d.pagamentosFiado.unshift({...p,id:newId('recebimento'),data:now,operadorNome:user.nome,operadorId:user.id});log('Fiado recebido',`${c.nome} · ${p.valor}`);break;}
    case 'adicionarCliente':d.clientes.unshift({...p,id:newId('cliente'),divida:0,atualizadoEm:now});log('Cliente',p.nome);break;
  }
  return {dados:d,result};
}
