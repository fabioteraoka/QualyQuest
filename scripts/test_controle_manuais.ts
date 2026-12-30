// Teste do princípio único do controle de manuais (sem rede).
import assert from 'node:assert';
import {
  linhaF001021, inferirFonte, verificacaoAutomatica, verificacaoDevida,
  situacaoControle, relatorioF001021, csvF001021,
} from '../src/services/controleManuais.ts';

// 6 colunas com fallback único; cessor separado do proprietário
let l = linhaF001021({ codigo: 'MEL', titulo: 'MEL A320', proprietario: 'AIRBUS', cessor: 'Avion Express', numeroRevisao: 'Rev. 06', dataRevisao: '2026-12-02' });
assert.deepEqual(l, { publicacao: 'MEL', titulo: 'MEL A320', proprietario: 'AIRBUS', cessor: 'Avion Express', revisao: 'Rev. 06', dataRevisao: '2026-12-02' });
l = linhaF001021({ codigo: 'MOMQ', titulo: 'MOMQ', proprietarioCessor: 'IMPACTO', revisaoVigenteNumero: 'Rev. 09' });
assert.equal(l.proprietario, 'IMPACTO');
assert.equal(l.cessor, '');

// Inferência da via a partir do registro mínimo
assert.equal(inferirFonte({ codigo: 'RBAC 145', proprietario: 'ANAC' }), 'AUTORIDADE_PUBLICA');
assert.equal(inferirFonte({ codigo: 'MEL', proprietario: 'AIRBUS', cessor: 'Avion Express' }), 'CARTA_CONCESSAO');
assert.equal(inferirFonte({ codigo: 'AMM', proprietario: 'BOEING', cessor: 'Kalitta' }), 'PORTAL_CLIENTE_RESTRITO');
assert.equal(inferirFonte({ codigo: 'MOMQ', proprietario: 'IMPACTO' }), 'INTERNO');
// Explícito vence inferência
assert.equal(inferirFonte({ codigo: 'MEL', cessor: 'Avion', fonteTipoVerificacao: 'PORTAL_CLIENTE_RESTRITO' }), 'PORTAL_CLIENTE_RESTRITO');

assert.equal(verificacaoAutomatica({ codigo: 'RBAC 145' }), true);
assert.equal(verificacaoAutomatica({ codigo: 'AMM', cessor: 'CMA CGM' }), false);

// Devida: nunca conferido = já; conferido há 2 meses = devida; ontem = não
const hoje = new Date('2026-12-30T12:00:00');
assert.equal(verificacaoDevida({ codigo: 'RBAC 145' }, hoje), true);
assert.equal(verificacaoDevida({ codigo: 'RBAC 145', dataUltimaVerificacao: '2026-10-01' }, hoje), true);
assert.equal(verificacaoDevida({ codigo: 'RBAC 145', dataUltimaVerificacao: '2026-12-29' }, hoje), false);
assert.equal(verificacaoDevida({ codigo: 'MOMQ', proprietario: 'IMPACTO' }, hoje), false);

// Situação honesta: sem conferência nunca é conforme
assert.equal(situacaoControle({ codigo: 'RBAC 145' }), 'A_VERIFICAR');
assert.equal(situacaoControle({ codigo: 'RBAC 145', statusVerificacao: 'CONFORME' }), 'A_VERIFICAR');
assert.equal(situacaoControle({ codigo: 'RBAC 145', statusVerificacao: 'CONFORME', dataUltimaVerificacao: '2026-12-05' }), 'CONFORME');
assert.equal(situacaoControle({ codigo: 'MEL', cessor: 'Avion', pendenciaVerificacao: 'carta vencida' }), 'PENDENCIA');

// Relatório: ativos ordenados, inativo fora, pendências em anexo
const docs = [
  { codigo: 'MOMQ', titulo: 'MOMQ', proprietario: 'IMPACTO', numeroRevisao: 'Rev. 09', dataRevisao: '2026-12-14' },
  { codigo: 'RBAC 145', titulo: 'OM', proprietario: 'ANAC', numeroRevisao: 'Emenda 09', dataRevisao: '2024-01-01', statusVerificacao: 'CONFORME', dataUltimaVerificacao: '2026-12-05' },
  { codigo: 'VELHO', titulo: 'x', proprietario: 'ANAC', statusGeral: 'INATIVO' },
];
const r = relatorioF001021(docs);
assert.equal(r.total, 2);
assert.equal(r.conformes, 1);
assert.equal(r.internos, 1);
assert.equal(r.pendencias.length, 0);
assert.equal(r.linhas[0].publicacao, 'RBAC 145'); // ANAC antes de IMPACTO

const csv = csvF001021(docs);
assert.ok(csv.includes('"Publicação";"Título";"Proprietário";"Cessor";"Revisão";"Data da revisão"'));
assert.equal(csv.trim().split('\n').length, 3);

console.log('test_controle_manuais: OK');

// Unificação matriz × registro: matriz deriva do registro, sem segundo cadastro
import { publicacoesDoRegistro, conferirUnificacao, aplicarEdicaoMatriz } from '../src/services/controleManuais.ts';
const registro = [
  { id: 'd1', codigo: 'AMM', titulo: 'AMM B777', proprietario: 'BOEING', cessor: 'Kalitta', frota: 'B777', numeroRevisao: 'Rev. 40', dataRevisao: '2026-12-16', updatedAt: '2026-12-20' },
  { id: 'd2', codigo: 'AMM', titulo: 'AMM B777', proprietario: 'BOEING', cessor: 'CMA CGM', frota: 'B777', numeroRevisao: 'Rev. 39', dataRevisao: '2026-10-01', updatedAt: '2026-12-20' },
  { id: 'd3', codigo: 'AMM', titulo: 'AMM B777 dup', proprietario: 'BOEING', cessor: 'Kalitta', frota: 'B777', numeroRevisao: 'Rev. 41', dataRevisao: '2026-12-28', updatedAt: '2026-12-29' },
  { id: 'd4', codigo: 'MEL', titulo: 'MEL', proprietario: 'AIRBUS', cessor: 'Avion', numeroRevisao: 'Rev. 06', dataRevisao: '2026-12-02', statusGeral: 'INATIVO' },
];
const pubs = publicacoesDoRegistro(registro);
assert.equal(pubs.length, 2); // duplicado colapsa no mais recente, inativo fora
assert.equal(pubs.find((p) => p.cessor === 'Kalitta')?.revisao, 'Rev. 41');
assert.equal(pubs.find((p) => p.cessor === 'Kalitta')?.documentoId, 'd3');
const conf = conferirUnificacao(registro, [
  { publicacao: 'AMM', cessor: 'Kalitta', frota: 'B777', revisao: 'Rev. 40', dataRevisao: '2026-12-16' },
  { publicacao: 'SRM', cessor: 'Kalitta', frota: 'B777', revisao: 'Rev. 10', dataRevisao: '2026-01-01' },
]);
assert.equal(conf.totalRegistro, 2);
assert.equal(conf.totalLegado, 2);
assert.deepEqual(conf.soNoLegado, ['SRM|KALITTA|B777']);
assert.equal(conf.divergentes.length, 1);
const editado = aplicarEdicaoMatriz(registro[0], { revisao: 'Rev. 42', dataRevisao: '2026-12-30', cessor: 'Kalitta' });
assert.equal(editado.numeroRevisao, 'Rev. 42');
assert.equal(editado.revisaoVigenteNumero, 'Rev. 42');
assert.equal(editado.titulo, 'AMM B777'); // resto preservado
console.log('test_controle_manuais unificacao: OK');

// Importação F 001-02-1: Proprietário e Cessor mapeiam separados
import { gerarMapeamentoAutomaticoCampos, validarECompararLinhasImportacao } from '../src/utils/smartImportEngine.ts';
const colunas = ['Publicação', 'Título', 'Proprietário', 'Cessor', 'Revisão', 'Data da revisão'];
const linha = { 'Publicação': 'MEL', 'Título': 'MEL A320', 'Proprietário': 'AIRBUS', 'Cessor': 'Avion Express', 'Revisão': 'Rev. 06', 'Data da revisão': '02/12/2026' };
const mapa = gerarMapeamentoAutomaticoCampos(colunas, 'CONTROLE_DOCUMENTAL', [linha]);
const porColuna = Object.fromEntries(mapa.map((m: any) => [m.colunaOrigem, m.campoQualigest]));
assert.equal(porColuna['Proprietário'], 'proprietario');
assert.equal(porColuna['Cessor'], 'cessor');
const previa = validarECompararLinhasImportacao([linha], mapa, 'CONTROLE_DOCUMENTAL', {});
const dados = (previa.registrosLinhas[0] as any).dadosMapeados;
assert.equal(dados.proprietario, 'AIRBUS');
assert.equal(dados.cessor, 'Avion Express');
console.log('test_controle_manuais importacao proprietario/cessor: OK');
