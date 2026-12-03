var PoC = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // ../entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    BaixaService: () => BaixaService,
    Doacao: () => Doacao,
    Lote: () => Lote,
    SeletorFEFO: () => SeletorFEFO,
    TriagemService: () => TriagemService
  });

  // src/lote.ts
  var Lote = class {
    constructor(id, itemId, validade, saldo, custo = 0, bloqueado = false) {
      __publicField(this, "id", id);
      __publicField(this, "itemId", itemId);
      __publicField(this, "validade", validade);
      __publicField(this, "saldo", saldo);
      __publicField(this, "custo", custo);
      __publicField(this, "bloqueado", bloqueado);
    }
    estaDisponivel(hoje) {
      return !this.bloqueado && this.saldo > 0 && this.validade.getTime() >= hoje.getTime();
    }
  };

  // src/seletorFefo.ts
  var SeletorFEFO = class {
    selecionarLotes(lotes, quantidade, hoje) {
      const disponiveis = lotes.filter((l) => l.estaDisponivel(hoje)).sort((a, b) => a.validade.getTime() - b.validade.getTime());
      const plano = [];
      let faltante = quantidade;
      for (const lote of disponiveis) {
        if (faltante === 0) break;
        const retirar = Math.min(lote.saldo, faltante);
        plano.push({ lote, quantidade: retirar });
        faltante -= retirar;
      }
      if (faltante > 0) {
        throw new Error("RN11: saldo insuficiente");
      }
      return plano;
    }
  };

  // src/baixaService.ts
  var BaixaService = class {
    constructor(estoque, seletor = new SeletorFEFO()) {
      __publicField(this, "estoque", estoque);
      __publicField(this, "seletor", seletor);
      __publicField(this, "baixas", []);
    }
    registrarBaixa(itemId, quantidade, setor, usuario, hoje = /* @__PURE__ */ new Date()) {
      const lotesDoItem = this.estoque.filter((l) => l.itemId === itemId);
      const plano = this.seletor.selecionarLotes(lotesDoItem, quantidade, hoje);
      for (const { lote, quantidade: q } of plano) {
        lote.saldo -= q;
        this.baixas.push({ loteId: lote.id, quantidade: q, setor, usuario, dataHora: hoje });
      }
    }
  };

  // src/doacao.ts
  var Doacao = class {
    constructor(id, itens, dataDoacao = /* @__PURE__ */ new Date()) {
      __publicField(this, "id", id);
      __publicField(this, "itens", itens);
      __publicField(this, "dataDoacao", dataDoacao);
      __publicField(this, "situacao", "AGUARDANDO_TRIAGEM");
      __publicField(this, "motivo");
      for (const item of itens) {
        if (item.validade.getTime() < dataDoacao.getTime()) {
          throw new Error("RN08: item com validade expirada");
        }
      }
    }
    verificarPendente() {
      if (this.situacao !== "AGUARDANDO_TRIAGEM") {
        throw new Error("RN03: esta doa\xE7\xE3o j\xE1 foi triada");
      }
    }
    aprovar() {
      this.verificarPendente();
      this.situacao = "APROVADA";
    }
    rejeitar(motivo) {
      this.verificarPendente();
      if (motivo.trim() === "") {
        throw new Error("RF-10: o motivo \xE9 obrigat\xF3rio na rejei\xE7\xE3o");
      }
      this.situacao = "REJEITADA";
      this.motivo = motivo;
    }
  };

  // src/triagemService.ts
  var TriagemService = class {
    constructor(estoque) {
      __publicField(this, "estoque", estoque);
      __publicField(this, "auditoria", []);
    }
    registrarTriagem(doacao, resultado, usuario, motivo, hoje = /* @__PURE__ */ new Date()) {
      if (resultado === "APROVADA") {
        doacao.aprovar();
        doacao.itens.forEach((item, i) => {
          this.estoque.push(
            new Lote(`${doacao.id}-L${i + 1}`, item.itemId, item.validade, item.quantidade, 0)
          );
        });
      } else {
        doacao.rejeitar(motivo != null ? motivo : "");
      }
      this.auditoria.push({ doacaoId: doacao.id, resultado, usuario, dataHora: hoje, motivo });
    }
  };
  return __toCommonJS(entry_exports);
})();
