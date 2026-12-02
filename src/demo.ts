import { Doacao } from './doacao';
import { Lote } from './lote';
import { TriagemService } from './triagemService';
import { BaixaService } from './baixaService';

const estoque: Lote[] = [];
const triagem = new TriagemService(estoque);
const baixa = new BaixaService(estoque);

function mostrarEstoque() {
  for (const l of estoque) {
    console.log(`   lote ${l.id}: saldo ${l.saldo}, validade ${l.validade.toISOString().slice(0, 10)}`);
  }
}

console.log('=== PoC 1: Triagem de Doações ===');
const doacao = new Doacao('D1', [
  { itemId: 'fralda-G', quantidade: 20, lote: 'L1', validade: new Date('2030-06-01') },
]);
console.log('1) Doação criada. Situação:', doacao.situacao);
console.log('   Itens no estoque:', estoque.length, '(quarentena: ainda não pode ser usada)');

triagem.registrarTriagem(doacao, 'APROVADA', 'Ana');
console.log('2) Triagem aprovada. Situação:', doacao.situacao);
console.log('   Itens no estoque:', estoque.length, '| custo:', estoque[0]?.custo);

try {
  triagem.registrarTriagem(doacao, 'APROVADA', 'Ana');
} catch (e) {
  console.log('3) Tentar triar de novo ->', (e as Error).message);
}
console.log('   Auditoria:', triagem.auditoria);

console.log('\n=== PoC 2: Baixa por Setor com FEFO ===');
estoque.push(new Lote('L-antigo', 'fralda-G', new Date('2030-01-15'), 3));
console.log('4) Estoque antes da baixa:');
mostrarEstoque();

baixa.registrarBaixa('fralda-G', 5, 'Enfermaria', 'Bia');
console.log('5) Baixa de 5 unidades para a Enfermaria. Estoque depois:');
mostrarEstoque();
console.log('   Registros da baixa:', baixa.baixas.map((b) => `${b.loteId} (${b.quantidade})`));

try {
  baixa.registrarBaixa('fralda-G', 100, 'Cozinha', 'Caio');
} catch (e) {
  console.log('6) Baixa de 100 unidades ->', (e as Error).message);
}
console.log('   Estoque continua igual:');
mostrarEstoque();