// Doacao: quarentena, aprovação e rejeição (RN03, RN08, RF-10)

export type SituacaoDoacao = 'AGUARDANDO_TRIAGEM' | 'APROVADA' | 'REJEITADA';

export interface ItemDoacao {
  itemId: string;
  quantidade: number;
  validade: Date;
}

export class Doacao {
  situacao: SituacaoDoacao = 'AGUARDANDO_TRIAGEM';
  motivo?: string;

  constructor(public id: string, public itens: ItemDoacao[], public dataDoacao: Date = new Date()) {
    for (const item of itens) {
      if (item.validade.getTime() < dataDoacao.getTime()) {
        throw new Error('RN08: item com validade expirada');
      }
    }
  }

  private verificarPendente(): void {
    if (this.situacao !== 'AGUARDANDO_TRIAGEM') {
      throw new Error('RN03: esta doação já foi triada');
    }
  }
  
  aprovar(): void {
    this.verificarPendente();
    this.situacao = 'APROVADA';
  }

  rejeitar(motivo: string): void {
    this.verificarPendente();
    if (motivo.trim() === '') {
      throw new Error('RF-10: o motivo é obrigatório na rejeição');
    }
    this.situacao = 'REJEITADA';
    this.motivo = motivo;
  }

}
