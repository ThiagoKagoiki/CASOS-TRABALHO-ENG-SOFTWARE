// Lote: saldo, validade, custo e disponibilidade (RN09, RN04)

export class Lote {
  constructor(
    public id: string,
    public itemId: string,
    public validade: Date,
    public saldo: number,
    public custo: number = 0,
    public bloqueado: boolean = false,
  ) {}

  estaDisponivel(hoje: Date): boolean {
    return (
      !this.bloqueado &&
      this.saldo > 0 &&
      this.validade.getTime() >= hoje.getTime()
    );
  }
}
