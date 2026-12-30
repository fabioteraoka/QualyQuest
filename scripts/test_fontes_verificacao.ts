// Teste das regras de fonte do controle de manuais (sem rede, sem credencial).
import assert from 'node:assert';
import {
  classificarFonte,
  avaliarCartaConcessao,
  resultadoPortalRestrito,
  compararRevisao,
  sanitizarUrlFonte,
  urlPublicaSegura,
} from '../src/services/fontesVerificacao.ts';

const hoje = new Date('2026-12-30T12:00:00');

// Classificação
assert.equal(classificarFonte({ codigo: 'RBAC 145' }), 'AUTORIDADE_PUBLICA');
assert.equal(classificarFonte({ codigo: 'MEL A320', clienteNome: 'Avion', cartaConcessaoDataValidade: '2027-03-29' }), 'CARTA_CONCESSAO');
assert.equal(classificarFonte({ codigo: 'AMM', clienteNome: 'CMA', portalClienteUrl: 'https://portal.exemplo.com', tipoVerificacao: 'MANUAL' }), 'PORTAL_CLIENTE_RESTRITO');
assert.equal(classificarFonte({ codigo: 'GMM', clienteNome: 'Kalitta', acessoPortal: 'PUBLICO', urlFonteVerificacao: 'https://exemplo.com/gmm' }), 'PORTAL_CLIENTE_PUBLICO');
assert.equal(classificarFonte({ codigo: 'MOMQ', emissor: 'Impacto Aviation' }), 'INTERNO');

// Carta vigente e revisão confere
let r = avaliarCartaConcessao(
  { codigo: 'MEL', clienteNome: 'Avion', revisaoNaCartaConcessao: 'Rev. 06', cartaConcessaoDataValidade: '2027-03-29' },
  'Rev. 06', hoje
);
assert.equal(r.statusVerificacao, 'CONFORME');
assert.equal(r.pendencia, null);

// Carta indica revisão maior -> divergência vira pendência, sem alterar nada
r = avaliarCartaConcessao(
  { codigo: 'MEL', clienteNome: 'Avion', revisaoNaCartaConcessao: 'Rev. 07', cartaConcessaoDataValidade: '2027-03-29' },
  'Rev. 06', hoje
);
assert.equal(r.statusVerificacao, 'NOVA_REVISAO_IDENTIFICADA');
assert.equal(r.pendencia?.tipo, 'DIVERGENCIA_REVISAO');

// Carta vencida / a vencer / sem validade / periodicidade
r = avaliarCartaConcessao({ codigo: 'X', cartaConcessaoDataValidade: '2026-12-01' }, 'Rev. 01', hoje);
assert.equal(r.statusVerificacao, 'CARTA_CONCESSAO_VENCIDA');
r = avaliarCartaConcessao({ codigo: 'X', cartaConcessaoDataEmissao: '2026-12-18', cartaConcessaoPeriodicidadeMeses: 1 }, 'Rev. 01', hoje);
assert.equal(r.statusVerificacao, 'CARTA_CONCESSAO_A_VENCER');
r = avaliarCartaConcessao({ codigo: 'X', cartaConcessaoNumero: 'CT-1' }, 'Rev. 01', hoje);
assert.equal(r.pendencia?.tipo, 'CARTA_SEM_VALIDADE_REGISTRADA');

// Portal restrito: nunca acessa, vira pendência de conferência humana
r = resultadoPortalRestrito(
  { codigo: 'AMM', clienteNome: 'euroAtlantic', portalClienteUrl: 'https://user:segredo@portal.exemplo.com/x?token=abc' },
  'Rev. 108'
);
assert.equal(r.statusVerificacao, 'AGUARDANDO_CONFERENCIA_PORTAL');
assert.equal(r.pendencia?.tipo, 'CONFERIR_PORTAL_RESTRITO');
assert.ok(!r.mensagem.includes('segredo') && !r.mensagem.includes('token=abc'), 'credencial vazou na mensagem');

// Comparação de revisões
assert.equal(compararRevisao('Rev. 06', 'Rev. 6'), 'IGUAL');
assert.equal(compararRevisao('Rev. 06', 'Rev. 07'), 'FONTE_MAIOR');
assert.equal(compararRevisao('Emenda 09', 'Rev. 10'), 'INCOMPARAVEL');
assert.equal(compararRevisao('02/12/2026', 'Rev. 07'), 'INCOMPARAVEL');

// URL: sanitização e guarda anti-SSRF/credencial
assert.equal(sanitizarUrlFonte('https://u:p@exemplo.com/a?token=x&b=1'), 'https://exemplo.com/a?b=1');
assert.equal(urlPublicaSegura('https://www.anac.gov.br/x'), true);
assert.equal(urlPublicaSegura('https://u:p@exemplo.com/'), false);
assert.equal(urlPublicaSegura('http://169.254.169.254/latest/meta-data/'), false);
assert.equal(urlPublicaSegura('http://localhost:3000/admin'), false);

console.log('test_fontes_verificacao: OK');
