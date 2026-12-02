// Testes da PoC 2: baixa por setor com FEFO (T08 a T13)
import { describe, it, expect } from 'vitest';
import { Lote } from '../src/lote';
import { SeletorFEFO } from '../src/seletorFefo';
import { BaixaService } from '../src/baixaService';

const hoje = new Date('2026-12-01T10:00:00');
const seletor = new SeletorFEFO();

describe('PoC 2 – Baixa por setor com FEFO', () => {
  // T08
  it('RN02: escolhe primeiro o lote que vence antes', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-05-01'), 10);
    const b = new Lote('B', 'fralda-G', new Date('2027-01-01'), 10);

    const plano = seletor.selecionarLotes([a, b], 4, hoje);

    expect(plano.length).toBe(1);
    expect(plano[0]?.lote.id).toBe('B');
    expect(plano[0]?.quantidade).toBe(4);
  });

  // T09 (Código 5 do documento)
  it('RN11: completa com o próximo lote quando o primeiro não basta', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-01-01'), 3);
    const b = new Lote('B', 'fralda-G', new Date('2027-02-01'), 10);

    const plano = seletor.selecionarLotes([a, b], 8, hoje);

    expect(plano.length).toBe(2);
    expect(plano[0]?.quantidade).toBe(3);
    expect(plano[1]?.quantidade).toBe(5);
  });

  // T10
  it('RN09: ignora lotes vencidos e bloqueados', () => {
    const vencido = new Lote('V', 'fralda-G', new Date('2026-11-20'), 50);
    const bloqueado = new Lote('X', 'fralda-G', new Date('2026-12-15'), 50, 0, true);
    const bom = new Lote('OK', 'fralda-G', new Date('2027-02-01'), 20);

    const plano = seletor.selecionarLotes([vencido, bloqueado, bom], 5, hoje);

    expect(plano.length).toBe(1);
    expect(plano[0]?.lote.id).toBe('OK');
  });

  // T11
  it('RN11: recusa quando não há saldo suficiente', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-01-01'), 3);
    const b = new Lote('B', 'fralda-G', new Date('2027-02-01'), 2);

    expect(() => seletor.selecionarLotes([a, b], 10, hoje)).toThrow('RN11');
  });

  // T12
  it('RF-24: registra a baixa com setor e usuário e atualiza o saldo', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-01-01'), 3);
    const b = new Lote('B', 'fralda-G', new Date('2027-02-01'), 10);
    const servico = new BaixaService([a, b], seletor);

    servico.registrarBaixa('fralda-G', 8, 'Enfermaria', 'Ana', hoje);

    expect(a.saldo).toBe(0);
    expect(b.saldo).toBe(5);
    expect(servico.baixas).toEqual([
      { loteId: 'A', quantidade: 3, setor: 'Enfermaria', usuario: 'Ana', dataHora: hoje },
      { loteId: 'B', quantidade: 5, setor: 'Enfermaria', usuario: 'Ana', dataHora: hoje },
    ]);
  });

  // T13
  it('RF-25: baixa recusada não altera o saldo nem registra saída', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-01-01'), 3);
    const b = new Lote('B', 'fralda-G', new Date('2027-02-01'), 2);
    const servico = new BaixaService([a, b], seletor);

    expect(() => servico.registrarBaixa('fralda-G', 10, 'Enfermaria', 'Ana', hoje)).toThrow('RN11');
    expect(a.saldo).toBe(3);
    expect(b.saldo).toBe(2);
    expect(servico.baixas.length).toBe(0);
  });
});
