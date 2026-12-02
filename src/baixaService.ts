// BaixaService: registro da baixa por setor (RF-24, RF-25)
import { Lote } from './lote';
import { SeletorFEFO } from './seletorFefo';

export interface Baixa {
  loteId: string;
  quantidade: number;
  setor: string;
  usuario: string;
  dataHora: Date;
}

export class BaixaService {
  baixas: Baixa[] = [];

  constructor(
    private estoque: Lote[],
    private seletor: SeletorFEFO = new SeletorFEFO(),
  ) { }

  registrarBaixa(itemId: string, quantidade: number, setor: string, usuario: string, hoje: Date = new Date()): void {
    const lotesDoItem = this.estoque.filter((l) => l.itemId === itemId);

    const plano = this.seletor.selecionarLotes(lotesDoItem, quantidade, hoje);

    for (const { lote, quantidade: q } of plano) {
      lote.saldo -= q; //tira a quantidade de cada lote, o q nunca vai tirar mais do que o lote tem (Math.min)
      this.baixas.push({ loteId: lote.id, quantidade: q, setor, usuario, dataHora: hoje });
    }
  }
}
