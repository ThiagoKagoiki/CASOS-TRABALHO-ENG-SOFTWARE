import { describe, it, expect } from 'vitest';
import { Lote } from '../src/lote';
import { SeletorFEFO } from '../src/seletorFefo';
import { BaixaService } from '../src/baixaService';

const hoje = new Date('2026-12-01');

describe('SeletorFEFO', () => {
  const seletor = new SeletorFEFO();

  it('RN02: escolhe primeiro o lote que vence antes', () => {
    const tarde = new Lote('A', 'fralda-G', new Date('2027-12-01'), 10);
    const cedo = new Lote('B', 'fralda-G', new Date('2027-01-01'), 10);

    const plano = seletor.selecionarLotes([tarde, cedo], 5, hoje);

    expect(plano[0]?.lote.id).toBe('B');
  });

  it('RN11: completa com o próximo lote quando o primeiro não basta', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-01-01'), 3);
    const b = new Lote('B', 'fralda-G', new Date('2027-02-01'), 10);

    const plano = seletor.selecionarLotes([a, b], 8, hoje);

    expect(plano.length).toBe(2);
    expect(plano[0]?.quantidade).toBe(3);
    expect(plano[1]?.quantidade).toBe(5);
  });

  it('RN09: ignora lotes vencidos e bloqueados', () => {
    const vencido = new Lote('V', 'fralda-G', new Date('2026-01-01'), 10);
    const bloqueado = new Lote('K', 'fralda-G', new Date('2027-01-01'), 10, 0, true);
    const ok = new Lote('O', 'fralda-G', new Date('2027-06-01'), 10);

    const plano = seletor.selecionarLotes([vencido, bloqueado, ok], 4, hoje);

    expect(plano.length).toBe(1);
    expect(plano[0]?.lote.id).toBe('O');
  });

  it('RN11: recusa quando não há saldo suficiente', () => {
    const a = new Lote('A', 'fralda-G', new Date('2027-01-01'), 3);

    expect(() => seletor.selecionarLotes([a], 4, hoje)).toThrow('RN11');
  });
});

describe('PoC 2 - Baixa por Setor com FEFO', () => {
  it('RF-24: registra a baixa com setor e usuário e atualiza o saldo', () => {
    const lote = new Lote('A', 'fralda-G', new Date('2027-01-01'), 5);
    const baixa = new BaixaService([lote]);

    baixa.registrarBaixa('fralda-G', 2, 'Enfermaria', 'Bia', hoje);

    expect(lote.saldo).toBe(3);
    expect(baixa.baixas[0]?.setor).toBe('Enfermaria');
    expect(baixa.baixas[0]?.usuario).toBe('Bia');
  });

  it('RF-25: baixa recusada não altera o saldo', () => {
    const lote = new Lote('A', 'fralda-G', new Date('2027-01-01'), 5);
    const baixa = new BaixaService([lote]);

    expect(() => baixa.registrarBaixa('fralda-G', 9, 'Enfermaria', 'Bia', hoje)).toThrow('RN11');
    expect(lote.saldo).toBe(5);
    expect(baixa.baixas.length).toBe(0);
  });
});