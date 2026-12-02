// Testes da PoC 1: triagem de doações (T01 a T07)
import { describe, it, expect } from 'vitest';
import { Doacao } from '../src/doacao';
import { Lote } from '../src/lote';
import { TriagemService } from '../src/triagemService';

const hoje = new Date('2026-12-01T10:00:00');

function criarDoacao(): Doacao {
  return new Doacao('D1', [
    { itemId: 'leite', quantidade: 12, validade: new Date('2027-03-01') },
  ], hoje);
}

describe('PoC 1 – Triagem de doações', () => {
  // T01
  it('RN03: a doação nasce em quarentena e não entra no estoque', () => {
    const estoque: Lote[] = [];
    new TriagemService(estoque);
    const doacao = criarDoacao();

    expect(doacao.situacao).toBe('AGUARDANDO_TRIAGEM');
    expect(estoque.length).toBe(0);
  });

  // T02
  it('RN08: recusa item com validade expirada', () => {
    const itens = [{ itemId: 'leite', quantidade: 12, validade: new Date('2026-11-01') }];

    expect(() => new Doacao('D2', itens, hoje)).toThrow('RN08');
  });

  // T03
  it('RF-10: a rejeição exige motivo', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    expect(() => triagem.registrarTriagem(doacao, 'REJEITADA', 'Ana', '   ', hoje)).toThrow('RF-10');
    expect(doacao.situacao).toBe('AGUARDANDO_TRIAGEM');
  });

  // T04
  it('RF-11/RN04: a aprovação libera o lote ao estoque com custo zero', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'APROVADA', 'Ana', undefined, hoje);

    expect(doacao.situacao).toBe('APROVADA');
    expect(estoque.length).toBe(1);
    expect(estoque[0]?.custo).toBe(0);
    expect(estoque[0]?.saldo).toBe(12);
  });

  // T05
  it('RN03: a doação rejeitada não entra no estoque', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'REJEITADA', 'Ana', 'Embalagem violada', hoje);

    expect(doacao.situacao).toBe('REJEITADA');
    expect(doacao.motivo).toBe('Embalagem violada');
    expect(estoque.length).toBe(0);
  });

  // T06 (Código 4 do documento)
  it('RN03: não permite triar a mesma doação duas vezes', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const doacao = criarDoacao();

    triagem.registrarTriagem(doacao, 'APROVADA', 'Ana');

    expect(() => triagem.registrarTriagem(doacao, 'APROVADA', 'Ana')).toThrow('RN03');
    expect(estoque.length).toBe(1);
  });

  // T07
  it('RF-48/RN12: toda triagem fica registrada na auditoria', () => {
    const estoque: Lote[] = [];
    const triagem = new TriagemService(estoque);
    const aprovada = criarDoacao();
    const rejeitada = new Doacao('D9', [
      { itemId: 'arroz', quantidade: 5, validade: new Date('2027-06-01') },
    ], hoje);

    triagem.registrarTriagem(aprovada, 'APROVADA', 'Ana', undefined, hoje);
    triagem.registrarTriagem(rejeitada, 'REJEITADA', 'Bruno', 'Sem rótulo', hoje);

    expect(triagem.auditoria.length).toBe(2);
    expect(triagem.auditoria[0]).toEqual(
      { doacaoId: 'D1', resultado: 'APROVADA', usuario: 'Ana', dataHora: hoje, motivo: undefined },
    );
    expect(triagem.auditoria[1]).toEqual(
      { doacaoId: 'D9', resultado: 'REJEITADA', usuario: 'Bruno', dataHora: hoje, motivo: 'Sem rótulo' },
    );
  });
});
