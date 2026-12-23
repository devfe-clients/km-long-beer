import { describe, expect, it } from 'vitest';
import { applyOperation } from '../../functions/operations.mjs';
import { criarDadosDemo, diferencaAcumulada, rankingProdutos, resumirRecebimentos, USUARIOS_DEMO, type Caixa, type ItemVenda, type Venda } from '@/lib/domain';

const base = criarDadosDemo();
const item = (produtoId: string, unidade: ItemVenda['unidade'], quantidade: number, precoUnitario: number): ItemVenda => ({ produtoId, nome: produtoId, unidade, quantidade, precoUnitario, fator: 1, custoUnitario: 999 });
const venda = (itens: ItemVenda[], status: Venda['status'] = 'concluida'): Venda => ({ ...base.vendas[0]!, itens, status });
const caixa = (diferenca: number | undefined, status: Caixa['status'] = 'fechado'): Caixa => ({ ...base.caixas[0]!, status, ...(diferenca === undefined ? {} : { diferenca }) });

describe('Ranking de produtos do extrato', () => {
  it('soma por produto e unidade, ignorando vendas canceladas', () => {
    const r = rankingProdutos([
      venda([item('cigarro', 'unidade', 5, 0.75), item('cigarro', 'caixa', 1, 13.5)]),
      venda([item('cigarro', 'unidade', 3, 0.75)]),
      venda([item('cigarro', 'unidade', 100, 0.75), item('gelo', 'unidade', 100, 15)], 'cancelada'),
      venda([item('cerveja', 'fardo', 2, 45)]),
    ]);
    expect(r.map((l) => [l.nome, l.unidade, l.quantidade, l.total])).toEqual([
      ['cigarro', 'unidade', 8, 6],
      ['cerveja', 'fardo', 2, 90],
      ['cigarro', 'caixa', 1, 13.5],
    ]);
  });
  it('desempata pelo valor vendido e não expõe custo nem lucro', () => {
    const r = rankingProdutos([venda([item('barato', 'unidade', 2, 1), item('caro', 'unidade', 2, 10)])]);
    expect(r.map((l) => l.nome)).toEqual(['caro', 'barato']);
    expect(Object.keys(r[0]!)).not.toContain('custoUnitario');
    expect(Object.keys(r[0]!)).not.toContain('lucro');
  });
  it('sem venda concluída fica vazio', () => {
    expect(rankingProdutos([venda([item('a', 'unidade', 1, 1)], 'cancelada')])).toEqual([]);
  });
});

describe('Quebra e sobra acumulada', () => {
  it('saldo negativo, ignorando caixa aberto e sem diferença', () => {
    expect(diferencaAcumulada([caixa(-10.1), caixa(-0.2), caixa(500, 'aberto'), caixa(undefined)])).toEqual({ valor: -10.3, caixas: 2 });
  });
  it('saldo positivo sem ruído de ponto flutuante', () => {
    expect(diferencaAcumulada([caixa(0.1), caixa(0.2)]).valor).toBe(0.3);
  });
  it('saldo zerado não vira -0', () => {
    expect(diferencaAcumulada([caixa(-0.3), caixa(0.1), caixa(0.2)]).valor).toBe(0);
    expect(diferencaAcumulada([caixa(0.3), caixa(-0.1), caixa(-0.2)]).valor).toBe(0);
    expect(diferencaAcumulada([])).toEqual({ valor: 0, caixas: 0 });
  });
});

describe('Recebimentos de fiado do extrato', () => {
  it('soma o período e resolve o nome, inclusive de cliente removido', () => {
    const pagamento = { ...base.pagamentosFiado[0]!, valor: 0.1 };
    const r = resumirRecebimentos([pagamento, { ...pagamento, id: 'PG-2', clienteId: 'removido', valor: 0.2 }], base.clientes);
    expect(r.total).toBe(0.3);
    expect(r.itens.map((p) => p.clienteNome)).toEqual(['Ricardo Alves', 'Cliente não informado']);
  });
});

describe('Comanda aberta', () => {
  it('atualiza a comanda existente sem alterar o estoque', () => {
    const dona = USUARIOS_DEMO[0]!;
    const salvar = (dados: typeof base, payload: unknown) => applyOperation({ id: 'C', lojaId: 'loja-1', acao: 'salvarComanda', payload }, dados, dona, new Date().toISOString()).dados;
    const aberta = salvar(criarDadosDemo(), { nome: 'Mesa 1', itens: [{ produtoId: 'P-1', quantidade: 1, unidade: 'unidade' }] });
    const atualizada = salvar(aberta, { comandaId: aberta.comandas[0]!.id, nome: 'Mesa 2', itens: [{ produtoId: 'P-1', quantidade: 3, unidade: 'fardo' }] });
    expect(atualizada.comandas).toHaveLength(1);
    expect(atualizada.comandas[0]).toMatchObject({ id: aberta.comandas[0]!.id, nome: 'Mesa 2', itens: [{ produtoId: 'P-1', quantidade: 3, unidade: 'fardo' }] });
    expect(atualizada.produtos.map((p) => p.estoque)).toEqual(base.produtos.map((p) => p.estoque));
    expect(atualizada.movimentos).toHaveLength(base.movimentos.length);
  });
});
