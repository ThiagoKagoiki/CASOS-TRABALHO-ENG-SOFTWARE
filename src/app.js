'use strict';
/*
 * Interface das PoCs do Lar do Seu Doca.
 * Nenhum dado vem pronto: o estoque começa vazio e tudo é criado pelo usuário.
 * Todas as regras (RN02, RN03, RN04, RN08, RN09, RN11, RF-10, RF-24, RF-25...) são
 * aplicadas pelas classes reais do repositório, empacotadas em poc.bundle.js.
 * A interface só coleta os dados, chama as classes e mostra o resultado.
 */
const { Lote, SeletorFEFO, BaixaService, Doacao, TriagemService } = PoC;

const CHAVE = 'lar-estoque-poc-v2';

/* ===== Utilidades ===== */
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inicioDoDia = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const deInput = (v) => { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d); };
const pad2 = (n) => String(n).padStart(2, '0');
const paraInput = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fmtData = (d) => d.toLocaleDateString('pt-BR');
const fmtHora = (d) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const brl = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const soma = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const ehRegra = (msg) => /^(RN|RF)/.test(msg);

/* ===== Estado ===== */
let S;

function novoEstado() {
  const estoque = [];
  return {
    estoque,
    doacoes: [],
    triagem: new TriagemService(estoque),
    baixa: new BaixaService(estoque),
    seletor: new SeletorFEFO(),
    hoje: inicioDoDia(new Date()),
    proxDoacao: 1,
    rascunho: [],
    form: {},
    view: 'triagem',
  };
}

function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({
      estoque: S.estoque,
      doacoes: S.doacoes,
      auditoria: S.triagem.auditoria,
      baixas: S.baixa.baixas,
      hoje: S.hoje,
      proxDoacao: S.proxDoacao,
    }));
  } catch (e) { /* navegador sem armazenamento: segue só em memória */ }
}

function carregar() {
  S = novoEstado();
  let o = null;
  try { o = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { o = null; }
  if (!o) return;
  try {
    for (const x of o.estoque) {
      S.estoque.push(new Lote(x.id, x.itemId, new Date(x.validade), x.saldo, x.custo, x.bloqueado));
    }
    for (const x of o.doacoes) {
      // Recria a Doacao sem passar pelo construtor (a RN08 já foi verificada quando ela foi registrada).
      const d = Object.create(Doacao.prototype);
      Object.assign(d, {
        id: x.id,
        itens: x.itens.map((i) => ({ ...i, validade: new Date(i.validade) })),
        dataDoacao: new Date(x.dataDoacao),
        situacao: x.situacao,
        motivo: x.motivo,
      });
      S.doacoes.push(d);
    }
    S.triagem.auditoria.push(...o.auditoria.map((a) => ({ ...a, dataHora: new Date(a.dataHora) })));
    S.baixa.baixas.push(...o.baixas.map((b) => ({ ...b, dataHora: new Date(b.dataHora) })));
    S.hoje = inicioDoDia(new Date(o.hoje));
    S.proxDoacao = o.proxDoacao || 1;
  } catch (e) {
    S = novoEstado();
  }
}

/* ===== Consultas derivadas do estado ===== */
const v = (k) => S.form[k] ?? '';
const itensConhecidos = () => [...new Set([...S.estoque.map((l) => l.itemId), ...S.doacoes.flatMap((d) => d.itens.map((i) => i.itemId))])].sort();
const itensNoEstoque = () => [...new Set(S.estoque.map((l) => l.itemId))].sort();
const setoresUsados = () => [...new Set(S.baixa.baixas.map((b) => b.setor))].sort();
const usuariosUsados = () => [...new Set([...S.baixa.baixas.map((b) => b.usuario), ...S.triagem.auditoria.map((a) => a.usuario)])].sort();
const itemDoLote = (id) => (S.estoque.find((l) => l.id === id) || {}).itemId || '';
const diasAte = (d) => Math.round((inicioDoDia(d) - S.hoje) / 86400000);
const pendentes = () => S.doacoes.filter((d) => d.situacao === 'AGUARDANDO_TRIAGEM');

function proximoIdDoacao() {
  let n = S.proxDoacao;
  while (S.doacoes.some((d) => d.id === `D-${String(n).padStart(3, '0')}`)) n++;
  return { n, id: `D-${String(n).padStart(3, '0')}` };
}

function situacaoLote(l) {
  if (l.estaDisponivel(S.hoje)) return { k: 'disponivel', t: 'Disponível', c: 'b-ok' };
  if (l.saldo <= 0) return { k: 'esgotado', t: 'Esgotado', c: 'b-mute' };
  if (l.validade.getTime() < S.hoje.getTime()) return { k: 'vencido', t: 'Vencido', c: 'b-bad' };
  return { k: 'bloqueado', t: 'Bloqueado', c: 'b-info' };
}

function textoValidade(d) {
  const n = diasAte(d);
  const rel = n < 0 ? `venceu há ${plural(-n, 'dia', 'dias')}` : n === 0 ? 'vence hoje' : `em ${plural(n, 'dia', 'dias')}`;
  return `${fmtData(d)} · ${rel}`;
}

/* ===== Avisos ===== */
function toast(titulo, msg, tipo = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast' + (tipo === 'bad' ? ' bad' : tipo === 'info' ? ' info' : '');
  el.innerHTML = `<b>${esc(titulo)}</b>${esc(msg)}`;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 5500);
}

/* ===== Pedaços de HTML ===== */
function cab(eyebrow, titulo, lead) {
  return `<header class="head"><span class="eyebrow">${eyebrow}</span><h1>${titulo}</h1><p class="lead">${lead}</p></header>`;
}

function campo(k, rotulo, attrs = '') {
  const id = 'c-' + k.replace(/[^\w-]/g, '_');
  return `<div class="field"><label for="${id}">${rotulo}</label><input class="in" id="${id}" data-bind="${esc(k)}" value="${esc(v(k))}" ${attrs}></div>`;
}

function datalists() {
  const dl = (id, vals) => `<datalist id="${id}">${vals.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>`;
  return dl('dl-itens', itensConhecidos()) + dl('dl-setores', setoresUsados()) + dl('dl-usuarios', usuariosUsados());
}

function listaItens(itens) {
  return `<ul class="mini">${itens.map((i) => `<li><span><span class="tag">${esc(i.itemId)}</span> ${i.quantidade} un.</span><span>val. ${fmtData(i.validade)}</span></li>`).join('')}</ul>`;
}

/* ===== Navegação ===== */
const VIEWS = [
  { id: 'triagem', nome: 'Triagem de doações', ico: '<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6zM8.5 12l2.5 2.5L16 9.5"/>', tag: () => pendentes().length || '' },
  { id: 'baixa', nome: 'Baixa por setor', ico: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>', tag: () => '' },
  { id: 'estoque', nome: 'Estoque por lote', ico: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>', tag: () => S.estoque.length || '' },
  { id: 'auditoria', nome: 'Auditoria', ico: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/>', tag: () => '' },
];

function renderNav() {
  $('#nav').innerHTML = VIEWS.map((x) => {
    const t = x.tag();
    return `<a href="#${x.id}" ${S.view === x.id ? 'aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x.ico}</svg>
      ${x.nome}${t !== '' ? `<small>${t}</small>` : ''}</a>`;
  }).join('');
}

function irPara() {
  const h = (location.hash || '').replace('#', '');
  S.view = VIEWS.some((x) => x.id === h) ? h : 'triagem';
  render();
  window.scrollTo(0, 0);
}

/* ===== Tela: Triagem (PoC 1) ===== */
function vTriagem() {
  const pend = pendentes();
  const feitas = S.doacoes.filter((d) => d.situacao !== 'AGUARDANDO_TRIAGEM').reverse();
  const { id: proxId } = proximoIdDoacao();

  const rascunho = S.rascunho.length
    ? `<ul class="mini">${S.rascunho.map((i, n) => `<li><span><span class="tag">${esc(i.itemId)}</span> ${i.quantidade} un. · val. ${fmtData(i.validade)}</span>
        <button class="btn btn-ghost btn-sm" type="button" data-action="rm-item" data-i="${n}">Remover</button></li>`).join('')}</ul>`
    : '<div class="empty">Nenhum item ainda. Adicione ao menos um item à doação.</div>';

  const cardPendente = (d) => {
    const i = S.doacoes.indexOf(d);
    const k = 'motivo:' + d.id;
    return `<article class="item">
      <div class="row between"><h3>${esc(d.id)}</h3><span class="badge b-warn">Aguardando triagem</span></div>
      <span class="muted">Registrada em ${fmtData(d.dataDoacao)}</span>
      ${listaItens(d.itens)}
      ${campo(k, 'Motivo (obrigatório para rejeitar)', 'placeholder="Por que a doação foi recusada?"')}
      <div class="row">
        <button class="btn btn-ok btn-sm" type="button" data-action="aprovar" data-i="${i}">Aprovar e liberar ao estoque</button>
        <button class="btn btn-bad btn-sm" type="button" data-action="rejeitar" data-i="${i}">Rejeitar</button>
      </div>
    </article>`;
  };

  const cardTriada = (d) => {
    const i = S.doacoes.indexOf(d);
    const ok = d.situacao === 'APROVADA';
    const lotes = S.estoque.filter((l) => l.id.startsWith(d.id + '-L'));
    return `<article class="item ${ok ? 'done-ok' : 'done-bad'}">
      <div class="row between"><h3>${esc(d.id)}</h3><span class="badge ${ok ? 'b-ok' : 'b-bad'}">${ok ? 'Aprovada' : 'Rejeitada'}</span></div>
      ${listaItens(d.itens)}
      <span class="muted">${ok
        ? `Lotes gerados: ${lotes.map((l) => `<span class="tag">${esc(l.id)}</span> ${brl(l.custo)}`).join(' · ') || 'nenhum'}`
        : `Motivo: ${esc(d.motivo)}`}</span>
      <div class="row"><button class="btn btn-ghost btn-sm" type="button" data-action="retriar" data-i="${i}">Triar de novo</button></div>
    </article>`;
  };

  return cab('PoC 1 · Triagem de doações', 'Triagem de doações',
    'Toda doação chega em quarentena. Ela só vira saldo depois que alguém confere embalagem, validade e autorização de uso.') +
  `<div class="grid g-2">
    <section class="card stack">
      <div><h2>Registrar doação</h2><p class="sub">Chama <code>new Doacao(id, itens, hoje)</code>. O construtor recusa item vencido (RN08).</p></div>
      <div class="cols">${campo('dId', 'Código da doação', `placeholder="${esc(proxId)}"`)}</div>
      <div class="cols">
        ${campo('dItem', 'Item', 'list="dl-itens" placeholder="Código do item"')}
        ${campo('dQtd', 'Quantidade', 'type="number" min="1" step="1"')}
        ${campo('dVal', 'Validade', 'type="date"')}
      </div>
      <div class="row"><button class="btn btn-ghost" type="button" data-action="add-item">Adicionar item</button></div>
      ${rascunho}
      <button class="btn" type="button" data-action="registrar-doacao" ${S.rascunho.length ? '' : 'disabled'}>Registrar em quarentena</button>
    </section>

    <section class="card stack">
      <div class="row between">
        <div><h2>Quarentena</h2><p class="sub">${plural(pend.length, 'doação aguardando', 'doações aguardando')} inspeção</p></div>
        <div style="min-width:180px">${campo('triador', 'Responsável pela triagem', 'list="dl-usuarios"')}</div>
      </div>
      <div class="list">${pend.length ? pend.map(cardPendente).join('') : '<div class="empty">Quarentena vazia. Registre uma doação ao lado.</div>'}</div>
    </section>
  </div>
  ${feitas.length ? `<section class="card stack mt"><div><h2>Doações já triadas</h2><p class="sub">"Triar de novo" chama <code>registrarTriagem</code> outra vez. A classe deve recusar (RN03).</p></div>
    <div class="list">${feitas.map(cardTriada).join('')}</div></section>` : ''}`;
}

/* ===== Tela: Baixa (PoC 2) ===== */
function htmlPlano() {
  const item = v('bItem');
  if (!item) return '<div class="empty">Nenhum item no estoque.</div>';
  const lotes = S.estoque.filter((l) => l.itemId === item);
  const q = Number(v('bQtd'));
  let plano = null;
  let erro = null;
  if (Number.isInteger(q) && q > 0) {
    try { plano = S.seletor.selecionarLotes(lotes, q, S.hoje); } catch (e) { erro = e.message; }
  }
  const usa = new Map((plano || []).map((p) => [p.lote.id, p.quantidade]));
  const disp = lotes.filter((l) => l.estaDisponivel(S.hoje)).sort((a, b) => a.validade - b.validade);
  const fora = lotes.filter((l) => !l.estaDisponivel(S.hoje));
  const max = Math.max(1, ...disp.map((l) => l.saldo));
  const totalDisp = soma(disp, (l) => l.saldo);

  const linhasDisp = disp.map((l, i) => {
    const t = usa.get(l.id) || 0;
    return `<div class="lot"><div class="ord">${i + 1}</div><div>
      <div class="lot-top"><span><span class="tag">${esc(l.id)}</span> <span class="muted">val. ${fmtData(l.validade)}</span></span>
      <span>${t ? `<b>retira ${t}</b> de ${l.saldo}` : `saldo ${l.saldo}`}</span></div>
      <div class="bar" aria-hidden="true"><span style="width:${(l.saldo / max) * 100}%"></span><b style="width:${(t / max) * 100}%"></b></div>
    </div></div>`;
  }).join('');

  const linhasFora = fora.map((l) => {
    const s = situacaoLote(l);
    return `<div class="lot skip"><div class="ord off">–</div><div><div class="lot-top">
      <span><span class="tag">${esc(l.id)}</span> <span class="muted">val. ${fmtData(l.validade)} · saldo ${l.saldo}</span></span>
      <span class="badge ${s.c}">${s.t} · ignorado</span></div></div></div>`;
  }).join('');

  let aviso;
  if (erro) aviso = `<div class="note n-bad"><b>${esc(erro)}.</b> Há ${totalDisp} disponíveis e você pediu ${q}. Se registrar, nada será alterado (RF-25).</div>`;
  else if (plano) aviso = `<div class="note n-ok">Plano FEFO: ${plano.map((p) => `${p.quantidade} do lote ${esc(p.lote.id)}`).join(' + ')}. Sobrarão ${totalDisp - q}.</div>`;
  else aviso = `<div class="note n-info">Informe a quantidade para ver quais lotes serão usados. Disponível: <b>${totalDisp}</b>.</div>`;

  return `${aviso}<div class="fila">${linhasDisp || '<div class="empty">Nenhum lote disponível deste item.</div>'}${linhasFora}</div>
    <div class="legend"><span><i class="l-ret"></i>será retirado</span><span><i class="l-sal"></i>saldo do lote</span><span>O número é a ordem FEFO</span></div>`;
}

function vBaixa() {
  const itens = itensNoEstoque();
  if (!itens.includes(S.form.bItem)) S.form.bItem = itens[0] || '';

  const hist = S.baixa.baixas.slice().reverse().map((b) => `<tr>
    <td><span class="tag">${esc(b.loteId)}</span></td><td>${esc(itemDoLote(b.loteId))}</td><td class="num">${b.quantidade}</td>
    <td>${esc(b.setor)}</td><td>${esc(b.usuario)}</td><td>${fmtData(b.dataHora)}</td></tr>`).join('');

  const form = itens.length
    ? `<div class="field"><label for="b-item">Item</label>
        <select class="in" id="b-item" data-bind="bItem" data-live="plano">${itens.map((i) => `<option value="${esc(i)}" ${v('bItem') === i ? 'selected' : ''}>${esc(i)}</option>`).join('')}</select></div>
      <div class="cols">
        ${campo('bQtd', 'Quantidade', 'type="number" min="1" step="1" data-live="plano"')}
        ${campo('bSetor', 'Setor de destino', 'list="dl-setores" placeholder="Nome do setor"')}
        ${campo('bUsuario', 'Usuário', 'list="dl-usuarios"')}
      </div>
      <div class="row"><button class="btn" type="button" data-action="registrar-baixa">Registrar baixa</button></div>`
    : '<div class="empty">O estoque está vazio. Aprove uma doação na Triagem ou cadastre um lote em Estoque por lote.</div>';

  return cab('PoC 2 · Baixa por setor com FEFO', 'Baixa por setor com FEFO',
    'Escolha o item, a quantidade e o setor. O sistema decide quais lotes saem: sempre o que vence antes, sem deixar o saldo negativo.') +
  `<div class="grid g-2">
    <section class="card stack">
      <div><h2>Registrar saída</h2><p class="sub">Chama <code>BaixaService.registrarBaixa(item, quantidade, setor, usuário, hoje)</code>.</p></div>
      ${form}
    </section>
    <section class="card stack">
      <div><h2>Fila FEFO do item</h2><p class="sub">Prévia feita com <code>SeletorFEFO.selecionarLotes</code>. Atualiza enquanto você digita.</p></div>
      <div id="plano" class="stack">${htmlPlano()}</div>
    </section>
  </div>
  <section class="card stack mt"><div><h2>Baixas registradas</h2><p class="sub">Uma baixa que passa por mais de um lote gera uma linha por lote.</p></div>
    ${hist ? `<div class="tw"><table><thead><tr><th>Lote</th><th>Item</th><th class="num">Qtd.</th><th>Setor</th><th>Usuário</th><th>Data</th></tr></thead><tbody>${hist}</tbody></table></div>`
      : '<div class="empty">Nenhuma baixa registrada ainda.</div>'}
  </section>`;
}

/* ===== Tela: Estoque ===== */
function htmlTabelaEstoque() {
  const busca = v('eBusca').trim().toLowerCase();
  const filtro = v('eSit') || 'todas';
  const corpo = itensNoEstoque().map((item) => {
    const lotes = S.estoque.filter((l) => l.itemId === item).sort((a, b) => a.validade - b.validade);
    const total = soma(lotes.filter((l) => l.estaDisponivel(S.hoje)), (l) => l.saldo);
    let ordem = 0;
    const linhas = lotes.map((l) => ({ l, ordem: l.estaDisponivel(S.hoje) ? ++ordem : 0 }))
      .filter(({ l }) => (filtro === 'todas' || situacaoLote(l).k === filtro)
        && (!busca || l.id.toLowerCase().includes(busca) || item.toLowerCase().includes(busca)))
      .map(({ l, ordem: o }) => {
        const s = situacaoLote(l);
        const idx = S.estoque.indexOf(l);
        return `<tr>
          <td>${o ? `<span class="badge b-ok">${o}º</span>` : '<span class="badge b-mute">fora</span>'}</td>
          <td><span class="tag">${esc(l.id)}</span></td>
          <td>${textoValidade(l.validade)}</td>
          <td class="num">${l.saldo}</td>
          <td class="num">${brl(l.custo)}</td>
          <td><span class="badge ${s.c}">${s.t}</span></td>
          <td><button class="btn btn-ghost btn-sm" type="button" data-action="bloqueio" data-i="${idx}">${l.bloqueado ? 'Desbloquear' : 'Bloquear'}</button></td>
        </tr>`;
      }).join('');
    if (!linhas) return '';
    return `<tr class="grp"><td colspan="7">${esc(item)} <span>· ${total} disponíveis</span></td></tr>${linhas}`;
  }).join('');

  return `<div class="tw"><table style="min-width:760px"><thead><tr><th>Ordem FEFO</th><th>Lote</th><th>Validade</th><th class="num">Saldo</th><th class="num">Custo un.</th><th>Situação</th><th>Ação</th></tr></thead>
    <tbody>${corpo || `<tr><td colspan="7"><div class="empty">${S.estoque.length ? 'Nenhum lote com esses filtros.' : 'O estoque está vazio.'}</div></td></tr>`}</tbody></table></div>`;
}

function vEstoque() {
  const sits = [['todas', 'Todas as situações'], ['disponivel', 'Disponível'], ['vencido', 'Vencido'], ['bloqueado', 'Bloqueado'], ['esgotado', 'Esgotado']];
  const disp = S.estoque.filter((l) => l.estaDisponivel(S.hoje));
  const retidos = S.estoque.filter((l) => l.saldo > 0 && !l.estaDisponivel(S.hoje));
  return cab('Consulta', 'Estoque por lote',
    'Cada lote tem validade, saldo e situação, calculados com <code>Lote.estaDisponivel(hoje)</code>. A primeira coluna mostra a ordem em que os lotes sairão pelo FEFO.') +
  `<div class="grid g-4">
    <div class="tile tone-info"><span class="n">${S.estoque.length}</span><span class="l">Lotes no estoque</span><span class="d">Todos os lotes cadastrados</span></div>
    <div class="tile tone-ok"><span class="n">${disp.length}</span><span class="l">Disponíveis</span><span class="d">Podem sair na baixa</span></div>
    <div class="tile tone-bad"><span class="n">${retidos.length}</span><span class="l">Vencidos ou bloqueados</span><span class="d">Nunca entram na baixa (RN09)</span></div>
    <div class="tile tone-warn"><span class="n">${pendentes().length}</span><span class="l">Em quarentena</span><span class="d">Fora do saldo até a triagem (RN03)</span></div>
  </div>
  <section class="card stack mt">
    <div class="cols">
      ${campo('eBusca', 'Buscar lote ou item', 'data-live="estoque" placeholder="Parte do código"')}
      <div class="field"><label for="e-sit">Situação</label>
        <select class="in" id="e-sit" data-bind="eSit" data-live="estoque">${sits.map(([val, t]) => `<option value="${val}" ${(v('eSit') || 'todas') === val ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    </div>
    <div id="tab-estoque">${htmlTabelaEstoque()}</div>
    <div class="note n-info">Bloquear um lote simula um recall: ele sai da fila FEFO até ser desbloqueado (RN09).</div>
  </section>
  <section class="card stack mt">
    <div><h2>Cadastrar lote</h2><p class="sub">Cria o lote direto com <code>new Lote(id, itemId, validade, saldo, custo, bloqueado)</code>, como os testes fazem. Aceita validade passada, para você testar a RN09.</p></div>
    <div class="cols">
      ${campo('lId', 'Código do lote')}
      ${campo('lItem', 'Item', 'list="dl-itens" placeholder="Código do item"')}
      ${campo('lVal', 'Validade', 'type="date"')}
      ${campo('lSaldo', 'Saldo', 'type="number" min="0" step="1"')}
      ${campo('lCusto', 'Custo por unidade (R$)', 'type="number" min="0" step="0.01" placeholder="0"')}
      <label class="check"><input type="checkbox" data-bind="lBloq" ${v('lBloq') ? 'checked' : ''}>Já bloqueado</label>
    </div>
    <div class="row"><button class="btn" type="button" data-action="cadastrar-lote">Cadastrar lote</button></div>
  </section>`;
}

/* ===== Tela: Auditoria ===== */
function vAuditoria() {
  const tri = S.triagem.auditoria.slice().reverse().map((a) => `<tr>
    <td>${fmtData(a.dataHora)}</td><td><span class="tag">${esc(a.doacaoId)}</span></td>
    <td><span class="badge ${a.resultado === 'APROVADA' ? 'b-ok' : 'b-bad'}">${a.resultado === 'APROVADA' ? 'Aprovada' : 'Rejeitada'}</span></td>
    <td>${esc(a.usuario)}</td><td>${esc(a.motivo || '')}</td></tr>`).join('');
  const bx = S.baixa.baixas.slice().reverse().map((b) => `<tr>
    <td>${fmtData(b.dataHora)}</td><td><span class="tag">${esc(b.loteId)}</span></td><td>${esc(itemDoLote(b.loteId))}</td>
    <td class="num">${b.quantidade}</td><td>${esc(b.setor)}</td><td>${esc(b.usuario)}</td></tr>`).join('');
  return cab('RF-48 · RN12', 'Auditoria',
    'Os registros vêm direto de <code>TriagemService.auditoria</code> e <code>BaixaService.baixas</code>. A data é a data de referência usada na operação.') +
  `<section class="card stack"><div><h2>Triagens</h2><p class="sub">${plural(S.triagem.auditoria.length, 'registro', 'registros')}</p></div>
    ${tri ? `<div class="tw"><table><thead><tr><th>Data</th><th>Doação</th><th>Resultado</th><th>Usuário</th><th>Motivo</th></tr></thead><tbody>${tri}</tbody></table></div>`
      : '<div class="empty">Nenhuma triagem ainda.</div>'}</section>
  <section class="card stack mt"><div><h2>Baixas</h2><p class="sub">${plural(S.baixa.baixas.length, 'registro', 'registros')}</p></div>
    ${bx ? `<div class="tw"><table><thead><tr><th>Data</th><th>Lote</th><th>Item</th><th class="num">Qtd.</th><th>Setor</th><th>Usuário</th></tr></thead><tbody>${bx}</tbody></table></div>`
      : '<div class="empty">Nenhuma baixa ainda.</div>'}</section>`;
}

/* ===== Renderização ===== */
function render() {
  renderNav();
  $('#hoje').value = paraInput(S.hoje);
  const telas = { triagem: vTriagem, baixa: vBaixa, estoque: vEstoque, auditoria: vAuditoria };
  $('#view').innerHTML = datalists() + telas[S.view]();
  salvar();
}

function atualizarParcial(alvo) {
  if (alvo === 'plano' && $('#plano')) $('#plano').innerHTML = htmlPlano();
  if (alvo === 'estoque' && $('#tab-estoque')) $('#tab-estoque').innerHTML = htmlTabelaEstoque();
}

/* ===== Ações ===== */
function responsavel() {
  const u = v('triador').trim();
  if (!u) throw new Error('Informe o responsável pela triagem.');
  return u;
}

function inteiroPositivo(valor, mensagem) {
  const n = Number(valor);
  if (valor === '' || !Number.isInteger(n) || n <= 0) throw new Error(mensagem);
  return n;
}

const ACOES = {
  'reset'() {
    if (!window.confirm('Apagar doações, lotes, baixas e auditoria deste navegador?')) return;
    try { localStorage.removeItem(CHAVE); } catch (e) { /* ignora */ }
    const view = S.view;
    S = novoEstado();
    S.view = view;
    toast('Dados apagados', 'O estoque voltou a ficar vazio.');
  },

  'hoje-real'() {
    S.hoje = inicioDoDia(new Date());
  },

  /* --- PoC 1 --- */
  'add-item'() {
    const itemId = v('dItem').trim();
    if (!itemId) throw new Error('Informe o código do item.');
    const quantidade = inteiroPositivo(v('dQtd'), 'Informe uma quantidade inteira maior que zero.');
    const validade = deInput(v('dVal'));
    if (!validade) throw new Error('Informe a validade do item.');
    S.rascunho.push({ itemId, quantidade, validade });
    S.form.dItem = ''; S.form.dQtd = ''; S.form.dVal = '';
  },

  'rm-item'(b) {
    S.rascunho.splice(Number(b.dataset.i), 1);
  },

  'registrar-doacao'() {
    const auto = proximoIdDoacao();
    const id = v('dId').trim() || auto.id;
    if (S.doacoes.some((d) => d.id === id)) throw new Error(`Já existe uma doação com o código ${id}.`);
    // O construtor real recusa item vencido (RN08).
    const doacao = new Doacao(id, S.rascunho.map((i) => ({ ...i })), new Date(S.hoje));
    S.doacoes.push(doacao);
    if (!v('dId').trim()) S.proxDoacao = auto.n + 1;
    S.rascunho = [];
    S.form.dId = '';
    toast('Doação em quarentena', `${id} aguarda a triagem e ainda não está no estoque.`);
  },

  'aprovar'(b) {
    const d = S.doacoes[Number(b.dataset.i)];
    const usuario = responsavel();
    const conflito = d.itens.map((_, i) => `${d.id}-L${i + 1}`).find((lid) => S.estoque.some((l) => l.id === lid));
    if (conflito) throw new Error(`Já existe um lote ${conflito} no estoque. Use outro código de doação.`);
    const estoqueAntes = S.estoque.length;
    S.triagem.registrarTriagem(d, 'APROVADA', usuario, undefined, new Date(S.hoje));
    const novos = S.estoque.length - estoqueAntes;
    delete S.form['motivo:' + d.id];
    toast('Doação aprovada', `${plural(novos, 'lote entrou', 'lotes entraram')} no estoque com custo zero (RN04).`);
  },

  'rejeitar'(b) {
    const d = S.doacoes[Number(b.dataset.i)];
    const usuario = responsavel();
    const motivo = v('motivo:' + d.id).trim();
    // Sem motivo, a classe recusa (RF-10).
    S.triagem.registrarTriagem(d, 'REJEITADA', usuario, motivo, new Date(S.hoje));
    delete S.form['motivo:' + d.id];
    toast('Doação rejeitada', `Motivo registrado: ${motivo}.`);
  },

  'retriar'(b) {
    // A classe recusa triar a mesma doação de novo (RN03).
    const d = S.doacoes[Number(b.dataset.i)];
    S.triagem.registrarTriagem(d, 'APROVADA', responsavel(), undefined, new Date(S.hoje));
  },

  /* --- PoC 2 --- */
  'registrar-baixa'() {
    const item = v('bItem');
    if (!item) throw new Error('Escolha um item.');
    const q = inteiroPositivo(v('bQtd'), 'Informe uma quantidade inteira maior que zero.');
    const setor = v('bSetor').trim();
    const usuario = v('bUsuario').trim();
    if (!setor) throw new Error('Informe o setor de destino.');
    if (!usuario) throw new Error('Informe o usuário responsável pela baixa.');
    const baixasAntes = S.baixa.baixas.length;
    // FEFO, lotes vencidos/bloqueados e saldo insuficiente são tratados pela classe (RN02, RN09, RN11).
    S.baixa.registrarBaixa(item, q, setor, usuario, new Date(S.hoje));
    const usados = S.baixa.baixas.length - baixasAntes;
    S.form.bQtd = '';
    toast('Baixa registrada', `${q} saíram para ${setor}, usando ${plural(usados, 'lote', 'lotes')} pela regra FEFO.`);
  },

  /* --- Estoque --- */
  'cadastrar-lote'() {
    const id = v('lId').trim();
    const itemId = v('lItem').trim();
    if (!id) throw new Error('Informe o código do lote.');
    if (S.estoque.some((l) => l.id === id)) throw new Error(`Já existe um lote ${id}.`);
    if (!itemId) throw new Error('Informe o código do item.');
    const validade = deInput(v('lVal'));
    if (!validade) throw new Error('Informe a validade do lote.');
    const saldo = Number(v('lSaldo'));
    if (v('lSaldo') === '' || !Number.isInteger(saldo) || saldo < 0) throw new Error('Informe um saldo inteiro, zero ou maior.');
    const custo = v('lCusto') === '' ? 0 : Number(v('lCusto'));
    if (!(custo >= 0)) throw new Error('Informe um custo válido.');
    const lote = new Lote(id, itemId, validade, saldo, custo, Boolean(v('lBloq')));
    S.estoque.push(lote);
    S.form.lId = ''; S.form.lVal = ''; S.form.lSaldo = ''; S.form.lCusto = ''; S.form.lBloq = false;
    toast('Lote cadastrado', `${id} entrou no estoque como "${situacaoLote(lote).t}".`);
  },

  'bloqueio'(b) {
    const l = S.estoque[Number(b.dataset.i)];
    l.bloqueado = !l.bloqueado;
    toast(l.bloqueado ? 'Lote bloqueado' : 'Lote desbloqueado', l.bloqueado ? `${l.id} saiu da fila FEFO.` : `${l.id} voltou à fila FEFO.`);
  },
};

/* ===== Eventos ===== */
function aoDigitar(e) {
  const k = e.target.dataset.bind;
  if (!k) return;
  S.form[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (e.target.dataset.live) atualizarParcial(e.target.dataset.live);
}
document.addEventListener('input', aoDigitar);
document.addEventListener('change', aoDigitar);

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || !ACOES[b.dataset.action]) return;
  try {
    ACOES[b.dataset.action](b);
  } catch (err) {
    toast(ehRegra(err.message) ? 'Regra violada' : 'Atenção', err.message, 'bad');
  }
  render();
});

$('#hoje').addEventListener('change', (e) => {
  const d = deInput(e.target.value);
  S.hoje = d || inicioDoDia(new Date());
  render();
});

window.addEventListener('hashchange', irPara);

carregar();
irPara();
