// TriagemService: triagem, liberação ao estoque e auditoria (RN03, RN04, RF-11, RF-48)
import { Doacao } from './doacao';
import { Lote } from './lote';

export type ResultadoTriagem = 'APROVADA' | 'REJEITADA';

export interface RegistroAuditoria {
  doacaoId: string;
  resultado: ResultadoTriagem;
  usuario: string;
  dataHora: Date;
  motivo?: string;
}

export class TriagemService {
  auditoria: RegistroAuditoria[] = [];

  constructor(private estoque: Lote[]) {}

  registrarTriagem(doacao: Doacao, resultado: ResultadoTriagem, usuario: string, motivo?: string, hoje: Date = new Date()): void {
    if (resultado === 'APROVADA') {
      doacao.aprovar();
      doacao.itens.forEach((item, i) => {
        this.estoque.push(
          new Lote(`${doacao.id}-L${i + 1}`, item.itemId, item.validade, item.quantidade, 0)
        );
      });
    } else {
      doacao.rejeitar(motivo ?? '');
    }

    this.auditoria.push({ doacaoId: doacao.id, resultado, usuario, dataHora: hoje, motivo });
  }
}
