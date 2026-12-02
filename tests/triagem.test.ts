import { describe, it, expect } from 'vitest';
import { Doacao } from '../src/doacao';
import { Lote } from '../src/lote';
import { TriagemService } from '../src/triagemService';

const hoje = new Date('2026-12-01');
const validadeFutura = new Date('2027-06-01');

function criarDoacao() {
  return new Doacao(
    'D1',
    [{ itemId: 'fralda-G', quantidade: 20, lote: 'L1', validade: validadeFutura }],
    hoje
  );
}

describe('PoC 1 - Triagem de Doações', () => {
  it('RN03: a doação nasce em quarentena e não entra no estoque', () => {
    const estoque: Lote[] = [];
    const doacao = criarDoacao();

    expect(doacao.situacao).toBe('AGUARDANDO_TRIAGEM');
    expect(estoque.length).toBe(0);
  });

  it('RN08: recusa item com validade expirada', () => {
    const itemVencido = {
      itemId: 'fralda-G',
      quantidade: 20,
      lote: 'L1',
      validade: new Date('2026-01-01'),
    };

    expect(() => new Doacao('D2', [itemVencido], hoje)).toThrow('RN08');
  });

  it('RF-10: a rejeição exige motivo', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    expect(() => triagem.registrarTriagem(doacao, 'REJEITADA', 'Ana', '')).toThrow('RF-10');
  });

  it('RF-11 e RN04: a aprovação libera o lote no estoque com custo zero', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'APROVADA', 'Ana');

    expect(doacao.situacao).toBe('APROVADA');
    expect(estoque.length).toBe(1);
    expect(estoque[0]?.custo).toBe(0);
  });

  it('a doação rejeitada não entra no estoque', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'REJEITADA', 'Ana', 'embalagem violada');

    expect(doacao.situacao).toBe('REJEITADA');
    expect(estoque.length).toBe(0);
  });

  it('RN03: não permite triar a mesma doação duas vezes', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'APROVADA', 'Ana');

    expect(() => triagem.registrarTriagem(doacao, 'APROVADA', 'Ana')).toThrow('RN03');
    expect(estoque.length).toBe(1);
  });

  it('toda triagem fica registrada na auditoria', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'APROVADA', 'Ana');

    expect(triagem.auditoria.length).toBe(1);
  });
});