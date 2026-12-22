import { describe, expect, it } from 'vitest';
import { applyOperation } from '../../functions/operations.mjs';
import { analisarVendas, calcularVenda, criarDadosDemo, eanValido, faixaMargem, gerarCodigoInterno, digitoVerificadorEAN13, linkWhatsApp, listaCompraCsv, margemMarkup, mensagemReposicao, montarCsv, sugerirReposicao, USUARIOS_DEMO, type DadosLoja, type Usuario, type Venda } from '@/lib/domain';

const now = `${new Date().toISOString().slice(0, 10)}T20:00:00`;
const dona = USUARIOS_DEMO[0]!; const func = USUARIOS_DEMO[1]!;
const run = (acao: string, payload: unknown, data: DadosLoja = criarDadosDemo(), user: Usuario = dona) => applyOperation({ id: 'T', lojaId: 'loja-1', acao, payload }, data, user, now);
const edicao = (extra = {}) => ({ produtoId: 'P-1', nome: 'Heineken', codigo: '7891149100017', categoria: 'Cervejas', preco: 9, custo: 5.1, estoqueMinimo: 24, validade: '', ativo: true, embalagens: [{ nome: 'fardo', fator: 6, preco: 45 }], ...extra });

describe('Código de barras interno', () => {
  it('EAN-13 conhecido: dígito verificador de 400638133393 é 1', () => { expect(digitoVerificadorEAN13('400638133393')).toBe(1); expect(eanValido('4006381333931')).toBe(true); expect(eanValido('4006381333932')).toBe(false); });
  it('gera 13 dígitos, prefixo 2, dígito válido, sempre diferente dos existentes', () => {
    const usados = new Set<string>();
    for (let i = 0; i < 300; i++) { const c = gerarCodigoInterno(usados); expect(c).toMatch(/^2\d{12}$/); expect(eanValido(c)).toBe(true); expect(usados.has(c)).toBe(false); usados.add(c); }
  });
  it('desiste com erro claro quando não acha código livre', () => { expect(() => gerarCodigoInterno([], () => 0.5)).not.toThrow(); const unico = gerarCodigoInterno([], () => 0.5); expect(() => gerarCodigoInterno([unico], () => 0.5)).toThrow('código único'); });
});

describe('Margem e markup', () => {
  it('aplica as fórmulas pedidas', () => { const m = margemMarkup(10, 6)!; expect(m.margem).toBeCloseTo(40); expect(m.markup).toBeCloseTo(66.667, 2); expect(m.lucro).toBe(4); });
  it('prejuízo é negativo e não tem divisão por zero', () => { expect(margemMarkup(5, 8)!.margem).toBeLessThan(0); expect(margemMarkup(10, 0)).toBeNull(); expect(margemMarkup(0, 3)).toBeNull(); expect(margemMarkup(NaN, 3)).toBeNull(); });
  it('classifica por faixa', () => { expect([-1, 5, 20, 45].map((x) => faixaMargem(x).tom)).toEqual(['danger', 'warning', 'gold', 'success']); });
});

describe('Edição de produto', () => {
  it('funcionário pode editar produto sem ver margem ou markup', () => {
  const r = run('editarProduto', edicao({ preco: 12, custo: 6 }), criarDadosDemo(), func);
  const produto = r.dados.produtos.find((x) => x.id === 'P-1')!;
  expect([produto.preco, produto.custo]).toEqual([12, 6]);
  expect(r.dados.auditoria[0]!.usuarioId).toBe(func.id);
});
it('funcionário cadastra produto, fornecedor, compra e bipagem', () => {
  let dados = criarDadosDemo();

  dados = run('adicionarProduto', {
    nome: 'Refrigerante 2L',
    codigo: '2000000000015',
    categoria: 'Bebidas',
    preco: 10,
    custo: 6,
    estoque: 12,
    estoqueMinimo: 4,
    unidadeBase: 'unidade',
    validade: '',
    embalagens: [],
  }, dados, func).dados;

  const produto = dados.produtos.find((p) => p.codigo === '2000000000015')!;

  dados = run('adicionarFornecedor', {
    nome: 'Distribuidora Teste',
    contato: 'Ana',
    telefone: '11999999999',
  }, dados, func).dados;

  const fornecedor = dados.fornecedores.find((f) => f.nome === 'Distribuidora Teste')!;

  dados = run('registrarCompra', {
    fornecedorId: fornecedor.id,
    pagamento: 'PIX',
    status: 'paga',
    itens: [{ produtoId: produto.id, quantidade: 2, unidade: 'unidade', fator: 1, custoTotal: 12 }],
  }, dados, func).dados;

  dados = run('bipar', {
    codigo: produto.codigo,
    quantidade: 1,
    fator: 1,
    tipo: 'saida',
    motivo: 'Avaria no transporte',
  }, dados, func).dados;

  expect(dados.compras).toHaveLength(2);
  expect(dados.produtos.find((p) => p.id === produto.id)!.estoque).toBe(13);
});

  it('altera preço e custo sem tocar no saldo, e audita a mudança', () => {
    const r = run('editarProduto', edicao({ preco: 12, custo: 6 })); const p = r.dados.produtos.find((x) => x.id === 'P-1')!;
    expect([p.preco, p.custo, p.estoque]).toEqual([12, 6, 38]);
    expect(r.dados.auditoria[0]!.detalhe).toContain('preço 8.5 → 12');
  });
  it('recusa código de outro produto, aceita o próprio', () => {
    expect(() => run('editarProduto', edicao({ codigo: '7891149100024' }))).toThrow('Código já cadastrado');
    expect(run('editarProduto', edicao()).dados.produtos[0]!.codigo).toBe('7891149100017');
  });
  it('recusa embalagem repetida, inexistente e preço inválido', () => {
    expect(() => run('editarProduto', edicao({ embalagens: [{ nome: 'fardo', fator: 6, preco: 40 }, { nome: 'fardo', fator: 12, preco: 80 }] }))).toThrow();
    expect(() => run('editarProduto', edicao({ embalagens: [{ nome: 'unidade', fator: 1, preco: 8 }] }))).toThrow('unidade base');
    expect(() => run('editarProduto', edicao({ produtoId: 'nao-existe' }))).toThrow('não encontrado');
    expect(() => run('editarProduto', edicao({ preco: 0 }))).toThrow();
  });
  it('desativar tira o produto da venda', () => {
    const d = run('editarProduto', edicao({ ativo: false })).dados;
    expect(() => run('finalizarVenda', { itens: [{ produtoId: 'P-1', quantidade: 1, unidade: 'unidade' }], descontoPercentual: 0, pagamento: 'PIX' }, d)).toThrow('Produto não encontrado');
  });
  it('funcionário exclui produto com motivo registrado na auditoria', () => {
    let dados = criarDadosDemo();
    const r = run('excluirProduto', { produtoId: 'P-1', motivo: 'Erro de digitação' }, dados, func);
    expect(r.dados.produtos.find((p) => p.id === 'P-1')).toBeUndefined();
    expect(r.dados.auditoria[0]!.acao).toBe('Exclusão de produto');
    expect(r.dados.auditoria[0]!.detalhe).toContain('Erro de digitação');
    expect(r.dados.auditoria[0]!.usuarioId).toBe(func.id);
  });
});

describe('Auditoria de desconto', () => {
  const venda = (descontoPercentual: number) => ({ itens: [{ produtoId: 'P-1', quantidade: 2, unidade: 'unidade' }], descontoPercentual, pagamento: 'PIX' });
  it('registra um evento próprio por venda com desconto, e nenhum sem desconto', () => {
    const com = run('finalizarVenda', venda(10)).dados.auditoria.filter((a) => a.acao === 'Desconto');
    expect(com).toHaveLength(1); expect(com[0]!.detalhe).toContain('10%'); expect(com[0]!.detalhe).toContain('R$ 1.70');
    expect(run('finalizarVenda', venda(0)).dados.auditoria.filter((a) => a.acao === 'Desconto')).toHaveLength(0);
  });
  it('identifica quem concedeu e a autorização por PIN; ids de auditoria não colidem', () => {
    const d = run('abrirCaixa', { troco: 0 }, criarDadosDemo(), func).dados;
    const r = applyOperation({ id: 'X', lojaId: 'l', acao: 'finalizarVenda', payload: venda(40) }, d, func, now, { pinValidado: true });
    const eventos = r.dados.auditoria.filter((a) => a.id.startsWith('X-'));
    expect(eventos.map((e) => e.acao)).toEqual(['Venda', 'Desconto'].reverse());
    expect(new Set(eventos.map((e) => e.id)).size).toBe(2);
    expect(eventos[0]!.detalhe).toContain('João'); expect(eventos[0]!.detalhe).toContain('autorizado por PIN');
  });
});

describe('Reposição', () => {
  const base = criarDadosDemo();
  const produto = { ...base.produtos[0]!, id: 'A', estoque: 10, estoqueMinimo: 0, embalagens: [{ nome: 'fardo' as const, fator: 12, preco: 1 }] };
  const venda = (quantidade: number, extra: Partial<Venda> = {}): Venda => ({ ...base.vendas[0]!, itens: [{ produtoId: 'A', nome: 'A', quantidade, unidade: 'unidade', fator: 1, precoUnitario: 1, custoUnitario: 1 }], status: 'concluida', ...extra });
  const calc = (vendas: Venda[], hist = 7, cob = 14, p = produto) => sugerirReposicao([p], vendas, hist, cob)[0]!;

  it('aplica VDM, cobertura e pedido', () => {
    const s = calc([venda(35)]); // 35 un / 7 dias = 5/dia
    expect(s.vdm).toBe(5); expect(s.cobertura).toBe(2); expect(s.sugerido).toBe(60); // 5×14−10
    expect(s.urgencia).toBe('Crítico'); expect(s.embalagem).toEqual({ nome: 'fardo', fator: 12, quantidade: 5 });
  });
  it('converte fardo vendido para unidades base e ignora canceladas', () => {
    const fardo = venda(1, { itens: [{ ...venda(1).itens[0]!, unidade: 'fardo', fator: 12 }] });
    expect(calc([fardo, venda(100, { status: 'cancelada' })]).vendido).toBe(12);
  });
  it('classifica Crítico / Baixo / Estável nas fronteiras', () => {
    const u = (estoque: number) => calc([venda(7)], 7, 14, { ...produto, estoque }).urgencia; // 1/dia
    expect([u(0), u(2), u(3), u(13), u(14), u(50)]).toEqual(['Crítico', 'Crítico', 'Baixo', 'Baixo', 'Estável', 'Estável']);
  });
  it('estoque suficiente não gera pedido negativo; sem venda não sugere nada', () => {
    expect(calc([venda(7)], 7, 14, { ...produto, estoque: 500 }).sugerido).toBe(0);
    const sem = calc([]); expect([sem.sugerido, sem.cobertura, sem.urgencia]).toEqual([0, null, 'Estável']);
  });
  it('não arredonda para cima por erro de ponto flutuante', () => { expect(calc([venda(3)], 10, 10, { ...produto, estoque: 0 }).sugerido).toBe(3); });
  it('ordena por urgência e depois por cobertura; inativos ficam de fora', () => {
    const a = { ...produto, id: 'a', nome: 'A', estoque: 20 }, b = { ...produto, id: 'b', nome: 'B', estoque: 1 }, c = { ...produto, id: 'c', nome: 'C', estoque: 0, ativo: false };
    const vs = ['a', 'b', 'c'].map((id) => venda(7, { itens: [{ ...venda(7).itens[0]!, produtoId: id }] }));
    expect(sugerirReposicao([a, b, c], vs, 7, 30).map((s) => s.produto.id)).toEqual(['b', 'a']);
  });
  it('CSV e WhatsApp não vazam custo e neutralizam fórmulas', () => {
    const s = calc([venda(35)], 7, 14, { ...produto, nome: '=HYPERLINK("x")', custo: 777 });
    const csv = listaCompraCsv([s]); expect(csv).not.toContain('777'); expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(mensagemReposicao([s], 'Ana')).not.toContain('777');
    expect(montarCsv([[-3, 'ok']])).toContain('"-3"');
  });
  it('monta o link do WhatsApp com DDI e texto codificado', () => {
    expect(linkWhatsApp('(11) 3333-1200', 'a b')).toBe('https://wa.me/551133331200?text=a%20b');
    expect(linkWhatsApp('+55 11 98888-1020', 'x')).toContain('wa.me/5511988881020');
    expect(linkWhatsApp('123', 'x')).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });
});

describe('Analytics do PDV', () => {
  const d = criarDadosDemo();
  const v = (id: string, over: Partial<Venda>): Venda => ({ ...d.vendas[0]!, id, status: 'concluida', ...over });
  const vendas = [
    v('1', { operadorId: 'o1', operadorNome: 'Ana', caixaId: 'c1', subtotal: 100, desconto: 10, total: 90, pagamento: 'PIX', data: '2026-12-01T10:00:00Z' }),
    v('2', { operadorId: 'o1', operadorNome: 'Ana', caixaId: 'c1', subtotal: 50, desconto: 0, total: 50, pagamento: 'Dinheiro', data: '2026-12-01T11:00:00Z' }),
    v('3', { operadorId: 'o2', operadorNome: 'Bia', subtotal: 60, desconto: 0, total: 60, pagamento: 'Fiado', data: '2026-12-02T10:00:00Z' }),
    v('4', { operadorId: 'o2', operadorNome: 'Bia', subtotal: 999, desconto: 999, total: 1, status: 'cancelada' }),
  ];
  const a = analisarVendas(vendas);
  it('totais, ticket e descontos ignoram canceladas', () => { expect([a.vendas, a.total, a.ticketMedio, a.descontoTotal, a.vendasComDesconto]).toEqual([3, 200, 66.67, 10, 1]); expect(a.percentualDesconto).toBeCloseTo(10 / 210 * 100); });
  it('ticket por operador e por turno (vendas antigas ficam sem turno)', () => {
    expect(a.porOperador.map((o) => [o.operador, o.vendas, o.ticket])).toEqual([['Ana', 2, 70], ['Bia', 1, 60]]);
    expect(a.porTurno.map((t) => [t.operador, t.semTurno, t.ticket])).toEqual([['Bia', true, 60], ['Ana', false, 70]]);
  });
  it('distribui as cinco formas, somando 100%', () => { expect(a.pagamentos.map((p) => p.forma)).toEqual(['Dinheiro', 'PIX', 'Débito', 'Crédito', 'Fiado']); expect(a.pagamentos.reduce((s, p) => s + p.percentual, 0)).toBeCloseTo(100); expect(analisarVendas([]).ticketMedio).toBe(0); });
  it('o cálculo de venda segue igual com taxas padrão', () => { expect(calcularVenda([{ ...d.vendas[0]!.itens[0]!, quantidade: 1, precoUnitario: 100, custoUnitario: 0, fator: 1 }], 0, 'Débito').taxa).toBe(1.99); });
});
