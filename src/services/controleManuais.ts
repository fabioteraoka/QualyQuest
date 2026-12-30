// ============================================================================
// CONTROLE DE MANUAIS — PRINCÍPIO ÚNICO (F 001-02-1)
// ----------------------------------------------------------------------------
// Como funciona na Impacto (e como o sistema passa a funcionar):
// 1. Registro mínimo, 6 colunas: Publicação | Título | Proprietário |
//    Cessor | Revisão | Data da revisão. Todo o resto é derivado ou log.
// 2. Atualização chega por uma de 4 vias, inferida do próprio registro:
//    site público da autoridade (ANAC/FAA/EASA), site público da empresa,
//    portal restrito (conferência humana, sem credencial no sistema) ou
//    carta/termo de concessão do cliente. Interno não tem fonte externa.
// 3. Verificação mensal automática das vias públicas e das cartas;
//    portal restrito vira pendência para quem tem o login conferir.
// 4. Divergência NUNCA altera o registro: vira pendência para validação.
//    "Conforme" só existe com conferência real (leitura da fonte ou carta
//    vigente conferindo) — sem conferência, o estado é "a verificar".
// 5. Relatório final = as 6 colunas dos ativos + anexo de pendências.
//    Nada de estatística que conte "sem verificação" como conforme.
// ============================================================================

import {
  classificarFonte,
  type FonteTipoVerificacao,
} from './fontesVerificacao.ts';

export interface DocumentoMinimoInput {
  codigo?: string;
  titulo?: string;
  proprietario?: string;
  cessor?: string;
  proprietarioCessor?: string;
  emissor?: string;
  clienteNome?: string;
  numeroRevisao?: string;
  revisaoVigenteNumero?: string;
  revisaoAtual?: string;
  dataRevisao?: string;
  dataAprovacao?: string;
  fonteTipoVerificacao?: string;
  tipoVerificacao?: string;
  urlFonteVerificacao?: string;
  portalClienteUrl?: string;
  portalFabricanteUrl?: string;
  acessoPortal?: string;
  autoridadeNome?: string;
  statusGeral?: string;
  statusVerificacao?: string;
  pendenciaVerificacao?: string;
  dataUltimaVerificacao?: string;
  cartaConcessaoDataValidade?: string;
  cartaConcessaoDataEmissao?: string;
  revisaoNaCartaConcessao?: string;
  [key: string]: any;
}

export interface LinhaF001021 {
  publicacao: string;
  titulo: string;
  proprietario: string;
  cessor: string;
  revisao: string;
  dataRevisao: string;
}

const txt = (v: any) => String(v || '').trim();
const norm = (v: any) => txt(v).toUpperCase();

/** As 6 colunas oficiais, com uma única cadeia de fallback. */
export function linhaF001021(doc: DocumentoMinimoInput): LinhaF001021 {
  const proprietario = txt(doc.proprietario) || txt(doc.emissor);
  // proprietarioCessor legado mistura os dois; só usa como cessor se já
  // houver proprietário separado, senão ele é o proprietário.
  const cessor =
    txt(doc.cessor) ||
    txt(doc.clienteNome) ||
    (proprietario && norm(doc.proprietarioCessor) !== norm(proprietario)
      ? txt(doc.proprietarioCessor)
      : '');
  return {
    publicacao: txt(doc.codigo),
    titulo: txt(doc.titulo),
    proprietario: proprietario || txt(doc.proprietarioCessor),
    cessor,
    revisao: txt(doc.numeroRevisao) || txt(doc.revisaoVigenteNumero) || txt(doc.revisaoAtual),
    dataRevisao: txt(doc.dataRevisao),
  };
}

// Clientes controlados pela carta/termo que eles enviam (não por portal).
const CLIENTES_CARTA = ['AVION', 'PLACAR', 'BRASPRESS'];
// Clientes/fabricantes cujo acesso é portal restrito (login/MFA/popup).
const CLIENTES_PORTAL_RESTRITO = [
  'CMA', 'KALITTA', 'EUROATLANTIC', 'EURO ATLANTIC', 'KOREAN',
  'AIR EUROPA', 'ATLAS', 'POLAR', 'BOEING', 'AIRBUS', 'EMBRAER',
];

/**
 * Infere a via de verificação a partir do registro mínimo, para ninguém
 * precisar mapear fonte documento a documento. Configuração explícita
 * (fonteTipoVerificacao) sempre vence a inferência.
 */
export function inferirFonte(doc: DocumentoMinimoInput): FonteTipoVerificacao {
  if (txt(doc.fonteTipoVerificacao)) return classificarFonte(doc);
  const linha = linhaF001021(doc);
  const dono = norm(`${linha.proprietario} ${linha.cessor} ${doc.clienteNome || ''}`);
  const codigo = norm(doc.codigo);

  if (CLIENTES_CARTA.some((c) => dono.includes(c))) return 'CARTA_CONCESSAO';
  if (
    codigo.startsWith('RBAC') || codigo.startsWith('RBHA') ||
    codigo.startsWith('IS ') || codigo.startsWith('IS-') ||
    codigo.startsWith('14 CFR') || codigo.includes('PART-145') ||
    codigo.includes('PART 145') || txt(doc.autoridadeNome) ||
    /\b(ANAC|FAA|EASA)\b/.test(dono)
  ) {
    return 'AUTORIDADE_PUBLICA';
  }
  if (norm(linha.proprietario) === 'IMPACTO' || dono.includes('IMPACTO')) return 'INTERNO';
  if (CLIENTES_PORTAL_RESTRITO.some((c) => dono.includes(c))) return 'PORTAL_CLIENTE_RESTRITO';
  return classificarFonte(doc);
}

/** Automático = o robô confere sozinho (site público ou carta). */
export function verificacaoAutomatica(doc: DocumentoMinimoInput): boolean {
  const fonte = inferirFonte(doc);
  return fonte === 'AUTORIDADE_PUBLICA' || fonte === 'PORTAL_CLIENTE_PUBLICO' || fonte === 'CARTA_CONCESSAO';
}

/** Próxima verificação: mensal, a partir da última conferência real. */
export function proximaVerificacao(doc: DocumentoMinimoInput): Date | null {
  if (inferirFonte(doc) === 'INTERNO') return null;
  const ultima = doc.dataUltimaVerificacao ? new Date(doc.dataUltimaVerificacao) : null;
  if (!ultima || isNaN(ultima.getTime())) return new Date(0); // nunca conferido = devido já
  const prox = new Date(ultima);
  prox.setMonth(prox.getMonth() + 1);
  return prox;
}

export function verificacaoDevida(doc: DocumentoMinimoInput, hoje = new Date()): boolean {
  if (doc.statusGeral === 'INATIVO' || doc.statusGeral === 'CANCELADO') return false;
  const prox = proximaVerificacao(doc);
  return prox !== null && prox.getTime() <= hoje.getTime();
}

export type SituacaoControle = 'CONFORME' | 'PENDENCIA' | 'A_VERIFICAR' | 'INTERNO';

/**
 * Situação honesta para tela/relatório: conforme só com conferência real
 * registrada; pendência aberta manda; o resto é "a verificar".
 */
export function situacaoControle(doc: DocumentoMinimoInput): SituacaoControle {
  if (inferirFonte(doc) === 'INTERNO') return 'INTERNO';
  if (txt(doc.pendenciaVerificacao)) return 'PENDENCIA';
  const status = norm(doc.statusVerificacao);
  if (status && status !== 'CONFORME') return 'PENDENCIA';
  if (status === 'CONFORME' && txt(doc.dataUltimaVerificacao)) return 'CONFORME';
  return 'A_VERIFICAR';
}

export interface RelatorioF001021 {
  linhas: LinhaF001021[];
  pendencias: Array<{ linha: LinhaF001021; situacao: SituacaoControle; detalhe: string }>;
  total: number;
  conformes: number;
  comPendencia: number;
  aVerificar: number;
  internos: number;
}

/** Relatório final: 6 colunas dos ativos, ordenado, + anexo de pendências. */
export function relatorioF001021(docs: DocumentoMinimoInput[]): RelatorioF001021 {
  const ativos = (docs || []).filter(
    (d) => d.statusGeral !== 'INATIVO' && d.statusGeral !== 'CANCELADO'
  );
  const ordenados = [...ativos].sort((a, b) => {
    const la = linhaF001021(a);
    const lb = linhaF001021(b);
    return (
      la.proprietario.localeCompare(lb.proprietario, 'pt-BR') ||
      la.cessor.localeCompare(lb.cessor, 'pt-BR') ||
      la.publicacao.localeCompare(lb.publicacao, 'pt-BR')
    );
  });
  const pendencias = ordenados
    .map((d) => ({ doc: d, situacao: situacaoControle(d) }))
    .filter((x) => x.situacao === 'PENDENCIA' || x.situacao === 'A_VERIFICAR')
    .map((x) => ({
      linha: linhaF001021(x.doc),
      situacao: x.situacao,
      detalhe:
        txt(x.doc.pendenciaVerificacao) ||
        txt(x.doc.detalhesUltimaVerificacao) ||
        (x.situacao === 'A_VERIFICAR' ? 'Sem conferência registrada na fonte.' : ''),
    }));
  const contar = (s: SituacaoControle) =>
    ordenados.filter((d) => situacaoControle(d) === s).length;
  return {
    linhas: ordenados.map(linhaF001021),
    pendencias,
    total: ordenados.length,
    conformes: contar('CONFORME'),
    comPendencia: contar('PENDENCIA'),
    aVerificar: contar('A_VERIFICAR'),
    internos: contar('INTERNO'),
  };
}

/** CSV do relatório: exatamente as 6 colunas oficiais. */
export function csvF001021(docs: DocumentoMinimoInput[]): string {
  const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
  const { linhas } = relatorioF001021(docs);
  const cabecalho = ['Publicação', 'Título', 'Proprietário', 'Cessor', 'Revisão', 'Data da revisão'];
  const corpo = linhas.map((l) =>
    [l.publicacao, l.titulo, l.proprietario, l.cessor, l.revisao, l.dataRevisao].map(esc).join(';')
  );
  return '\uFEFF' + [cabecalho.map(esc).join(';'), ...corpo].join('\n');
}

// ============================================================================
// UNIFICAÇÃO MATRIZ MULTI-CESSOR × REGISTRO CANÔNICO
// A matriz/planilha F 001-02-1 NÃO é um segundo cadastro: é uma visão do
// mesmo registro (DocumentoControlado). Catálogo fixo no código e
// localStorage viram apenas legado de conferência quando o registro ainda
// está vazio; edição na matriz grava no documento canônico.
// ============================================================================

export interface PublicacaoMatriz extends LinhaF001021 {
  id: string;
  /** ID do DocumentoControlado canônico; vazio = linha só do legado. */
  documentoId: string;
  frota: string;
  codigo: string;
  situacaoDocumental: string;
  situacaoRecebimento: string;
  atualizadoEm: string;
  /** Compatibilidade com a tela legada (derivados, não são cadastro). */
  proprietarioCessor: string;
  numeroRevisao: string;
  numeroEDataRevisao: string;
}

const chaveMatriz = (p: { publicacao: string; cessor: string; frota?: string }) =>
  `${norm(p.publicacao)}|${norm(p.cessor)}|${norm(p.frota || 'Geral')}`;

/**
 * Publicações da matriz derivadas do registro canônico: ativos, uma linha
 * por publicação+cessor+frota (duplicado fica o mais recente), ordenado
 * como o relatório. Contagem da matriz = contagem do registro, sem sobra.
 */
export function publicacoesDoRegistro(docs: DocumentoMinimoInput[]): PublicacaoMatriz[] {
  const porChave = new Map<string, PublicacaoMatriz>();
  for (const doc of docs || []) {
    if (doc.statusGeral === 'INATIVO' || doc.statusGeral === 'CANCELADO') continue;
    const linha = linhaF001021(doc);
    if (!linha.publicacao) continue;
    const frota = txt(doc.frota) || txt(doc.modeloAeronave) || 'Geral';
    const pub: PublicacaoMatriz = {
      ...linha,
      id: txt(doc.id) || chaveMatriz({ ...linha, frota }),
      documentoId: txt(doc.id),
      frota,
      codigo: linha.publicacao,
      situacaoDocumental: txt(doc.situacaoDocumental) || 'Vigente / Homologado',
      situacaoRecebimento: txt(doc.situacaoRecebimento),
      atualizadoEm: txt(doc.updatedAt) || txt(doc.atualizadoEm),
      proprietarioCessor:
        linha.cessor && norm(linha.cessor) !== norm(linha.proprietario)
          ? `${linha.proprietario} (${linha.cessor})`
          : linha.proprietario,
      numeroRevisao: linha.revisao,
      numeroEDataRevisao: [linha.revisao, linha.dataRevisao].filter(Boolean).join(' – '),
    };
    const chave = chaveMatriz(pub);
    const existente = porChave.get(chave);
    if (!existente || pub.atualizadoEm >= existente.atualizadoEm) porChave.set(chave, pub);
  }
  return [...porChave.values()].sort(
    (a, b) =>
      a.proprietario.localeCompare(b.proprietario, 'pt-BR') ||
      a.cessor.localeCompare(b.cessor, 'pt-BR') ||
      a.publicacao.localeCompare(b.publicacao, 'pt-BR') ||
      a.frota.localeCompare(b.frota, 'pt-BR')
  );
}

export interface ConferenciaUnificacao {
  totalRegistro: number;
  totalLegado: number;
  /** Chaves publicação|cessor|frota só de um lado (conferir antes de aposentar o legado). */
  soNoRegistro: string[];
  soNoLegado: string[];
  /** Mesma chave, revisão/data diferentes entre registro e legado. */
  divergentes: Array<{ chave: string; registro: string; legado: string }>;
}

/** Conferência de contagens registro × legado, para unificar sem perder linha. */
export function conferirUnificacao(
  docs: DocumentoMinimoInput[],
  legado: Array<Partial<LinhaF001021> & { frota?: string }>
): ConferenciaUnificacao {
  const registro = publicacoesDoRegistro(docs);
  const mapaRegistro = new Map(registro.map((p) => [chaveMatriz(p), p]));
  const mapaLegado = new Map<string, { revisao: string; dataRevisao: string }>();
  for (const item of legado || []) {
    if (!txt(item.publicacao)) continue;
    mapaLegado.set(
      chaveMatriz({ publicacao: txt(item.publicacao), cessor: txt(item.cessor), frota: item.frota }),
      { revisao: txt(item.revisao), dataRevisao: txt(item.dataRevisao) }
    );
  }
  const divergentes: ConferenciaUnificacao['divergentes'] = [];
  for (const [chave, leg] of mapaLegado) {
    const reg = mapaRegistro.get(chave);
    if (reg && (norm(reg.revisao) !== norm(leg.revisao) || reg.dataRevisao !== leg.dataRevisao)) {
      divergentes.push({
        chave,
        registro: `${reg.revisao} ${reg.dataRevisao}`.trim(),
        legado: `${leg.revisao} ${leg.dataRevisao}`.trim(),
      });
    }
  }
  return {
    totalRegistro: registro.length,
    totalLegado: mapaLegado.size,
    soNoRegistro: [...mapaRegistro.keys()].filter((c) => !mapaLegado.has(c)).sort(),
    soNoLegado: [...mapaLegado.keys()].filter((c) => !mapaRegistro.has(c)).sort(),
    divergentes: divergentes.sort((a, b) => a.chave.localeCompare(b.chave)),
  };
}

/**
 * Edição feita na matriz aplicada ao documento canônico: grava os 6 campos
 * oficiais (e frota) nos campos canônicos e nos sinônimos legados, sem
 * tocar no resto do documento. Quem persiste é saveDocumentoControlado.
 */
export function aplicarEdicaoMatriz<T extends DocumentoMinimoInput>(
  doc: T,
  edicao: Partial<LinhaF001021> & { frota?: string }
): T {
  const revisao = txt(edicao.revisao) || txt(doc.numeroRevisao);
  const proprietario = txt(edicao.proprietario) || txt(doc.proprietario);
  const cessor = txt(edicao.cessor) || txt(doc.cessor);
  return {
    ...doc,
    titulo: txt(edicao.titulo) || txt(doc.titulo),
    proprietario,
    emissor: proprietario || txt(doc.emissor),
    cessor,
    proprietarioCessor: cessor && norm(cessor) !== norm(proprietario) ? `${proprietario} (${cessor})` : proprietario,
    numeroRevisao: revisao,
    revisaoVigenteNumero: revisao,
    revisaoAtual: revisao,
    dataRevisao: txt(edicao.dataRevisao) || txt(doc.dataRevisao),
    frota: txt(edicao.frota) || txt(doc.frota),
    updatedAt: new Date().toISOString(),
  };
}
