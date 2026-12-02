// SeletorFEFO: escolha dos lotes pela regra FEFO (RN02, RN09, RN11)
import { Lote } from './lote';

export interface Retirada {
  lote: Lote;
  quantidade: number;
}

export class SeletorFEFO {
  selecionarLotes(lotes: Lote[], quantidade: number, hoje: Date): Retirada[] {
    const disponiveis = lotes
      .filter((l) => l.estaDisponivel(hoje))
      .sort((a, b) => a.validade.getTime() - b.validade.getTime());

    const plano: Retirada[] = [];
    let faltante = quantidade;

    for (const lote of disponiveis) {
      if (faltante === 0) break;
      const retirar = Math.min(lote.saldo, faltante);
      plano.push({ lote, quantidade: retirar });
      faltante -= retirar;
    }

    if (faltante > 0) { //verifica se todos os itens solicitados foram retirados
      throw new Error('RN11: saldo insuficiente');
    }
    return plano;
  }
}
