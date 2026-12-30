// ============================================================================
// FONTES DE VERIFICAÇÃO DO CONTROLE DE MANUAIS (F 001-02-1)
// ----------------------------------------------------------------------------
// Regras invioláveis:
// 1. Credencial NUNCA entra no QualyQuest: nada de senha/token/cookie aqui.
//    Portal restrito de cliente/fabricante é conferido por pessoa autorizada,
//    com o login dela, fora do sistema; o sistema só registra o resultado.
// 2. Robô só lê página PÚBLICA (autoridade ou site público da empresa),
//    sem autenticação, e nunca altera a revisão controlada.
// 3. Divergência (nova revisão, carta vencida/a vencer, fonte inconclusiva)
//    vira PENDÊNCIA para validação humana — nunca correção automática.
// 4. Carta/termo de concessão é fonte documental: vale a revisão e a
//    validade escritas na carta; vencida ou divergente = pendência.
// ============================================================================

export type FonteTipoVerificacao =
  | 'AUTORIDADE_PUBLICA' // ANAC, FAA, EASA... página pública oficial
  | 'PORTAL_CLIENTE_PUBLICO' // site público da empresa/cliente, sem login
  | 'PORTAL_CLIENTE_RESTRITO' // portal com login/MFA: conferência humana
  | 'CARTA_CONCESSAO' // carta/termo de concessão ou cessão do cliente
  | 'INTERNO'; // documento interno Impacto, sem fonte externa

export type StatusVerificacaoFonte =
  | 'CONFORME'
  | 'NOVA_REVISAO_IDENTIFICADA'
  | 'PENDENTE_VERIFICACAO'
  | 'FONTE_INDISPONIVEL'
  | 'VERIFICACAO_NAO_CONCLUSIVA'
  | 'CARTA_CONCESSAO_VENCIDA'
  | 'CARTA_CONCESSAO_A_VENCER'
  | 'AGUARDANDO_CONFERENCIA_PORTAL';

export interface PendenciaVerificacao {
  tipo:
    | 'DIVERGENCIA_REVISAO'
    | 'CARTA_VENCIDA'
    | 'CARTA_A_VENCER'
    | 'CARTA_SEM_VALIDADE_REGISTRADA'
    | 'CONFERIR_PORTAL_RESTRITO'
    | 'FONTE_INDISPONIVEL'
    | 'VERIFICACAO_INCONCLUSIVA'
    | 'FONTE_NAO_MAPEADA';
  severidade: 'ALTA' | 'MEDIA' | 'BAIXA';
  titulo: string;
  descricao: string;
  acaoRequerida: string;
  prazoSugeridoDias: number;
}

export interface DocumentoFonteInput {
  codigo?: string;
  titulo?: string;
  tipoVerificacao?: string;
  fonteTipoVerificacao?: string;
  urlFonteVerificacao?: string;
  portalClienteUrl?: string;
  portalFabricanteUrl?: string;
  acessoPortal?: string; // 'PUBLICO' | 'RESTRITO_LOGIN' | 'RESTRITO_MFA'
  clienteNome?: string;
  cessor?: string;
  proprietario?: string;
  emissor?: string;
  autoridadeNome?: string;
  cartaConcessaoNumero?: string;
  cartaConcessaoDataEmissao?: string;
  cartaConcessaoDataValidade?: string;
  cartaConcessaoPeriodicidadeMeses?: number;
  revisaoNaCartaConcessao?: string;
  dataRevisaoNaCarta?: string;
  [key: string]: any;
}

const norm = (v: any) => String(v || '').trim().toUpperCase();

/** Remove credencial embutida e parâmetros sensíveis de uma URL. */
export function sanitizarUrlFonte(url: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    u.username = '';
    u.password = '';
    for (const p of [...u.searchParams.keys()]) {
      if (/token|senha|password|auth|session|cookie|key|secret/i.test(p)) {
        u.searchParams.delete(p);
      }
    }
    return u.toString();
  } catch {
    return '';
  }
}

/**
 * URL que o robô pode ler: somente http(s) público, sem credencial embutida
 * e sem apontar para rede interna (proteção contra SSRF).
 */
export function urlPublicaSegura(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (/^(10\.|127\.|192\.168\.|169\.254\.|0\.)/.test(host)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    if (host === '::1' || host.startsWith('[')) return false;
    return true;
  } catch {
    return false;
  }
}

/** Classifica de onde a revisão deve ser conferida. */
export function classificarFonte(doc: DocumentoFonteInput): FonteTipoVerificacao {
  const explicito = norm(doc.fonteTipoVerificacao);
  if (
    ['AUTORIDADE_PUBLICA', 'PORTAL_CLIENTE_PUBLICO', 'PORTAL_CLIENTE_RESTRITO', 'CARTA_CONCESSAO', 'INTERNO'].includes(
      explicito
    )
  ) {
    return explicito as FonteTipoVerificacao;
  }

  const temCarta = Boolean(
    doc.cartaConcessaoNumero ||
      doc.cartaConcessaoDataValidade ||
      doc.cartaConcessaoDataEmissao ||
      doc.revisaoNaCartaConcessao
  );
  if (temCarta) return 'CARTA_CONCESSAO';

  const acesso = norm(doc.acessoPortal);
  const urlPortal = doc.portalClienteUrl || doc.portalFabricanteUrl || '';
  if (acesso === 'RESTRITO_LOGIN' || acesso === 'RESTRITO_MFA') return 'PORTAL_CLIENTE_RESTRITO';
  if (urlPortal && doc.tipoVerificacao === 'MANUAL') return 'PORTAL_CLIENTE_RESTRITO';
  if (acesso === 'PUBLICO' && (urlPortal || doc.urlFonteVerificacao)) return 'PORTAL_CLIENTE_PUBLICO';

  const codigo = norm(doc.codigo);
  const ehAutoridade =
    codigo.startsWith('RBAC') ||
    codigo.startsWith('RBHA') ||
    codigo.startsWith('IS ') ||
    codigo.startsWith('IS-') ||
    codigo.startsWith('14 CFR') ||
    codigo.includes('PART-145') ||
    codigo.includes('PART 145') ||
    Boolean(doc.autoridadeNome);
  if (ehAutoridade) return 'AUTORIDADE_PUBLICA';

  const emissor = norm(doc.emissor);
  const proprietario = norm(doc.proprietario);
  if (emissor.includes('IMPACTO') || proprietario === 'IMPACTO') return 'INTERNO';

  if (doc.urlFonteVerificacao && doc.tipoVerificacao === 'AUTOMATICO') {
    return doc.clienteNome || doc.cessor ? 'PORTAL_CLIENTE_PUBLICO' : 'AUTORIDADE_PUBLICA';
  }
  if (doc.clienteNome || doc.cessor) return 'PORTAL_CLIENTE_RESTRITO';
  return 'INTERNO';
}

const limpaRev = (r: string) =>
  String(r || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^rev(isao)?/, '')
    .replace(/^emenda/, '')
    .replace(/^ed(icao)?/, '')
    .trim();

const numeroRev = (r: string): number | null => {
  const m = String(r || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
};

export type ComparacaoRevisao = 'IGUAL' | 'FONTE_MAIOR' | 'FONTE_MENOR_OU_IGUAL' | 'INCOMPARAVEL';

/** Compara revisão controlada × revisão encontrada na fonte. */
export function compararRevisao(revisaoAtual: string, revisaoFonte: string): ComparacaoRevisao {
  if (!revisaoAtual || !revisaoFonte) return 'INCOMPARAVEL';
  if (limpaRev(revisaoAtual) === limpaRev(revisaoFonte)) return 'IGUAL';
  const a = numeroRev(revisaoAtual);
  const f = numeroRev(revisaoFonte);
  if (a === null || f === null) return 'INCOMPARAVEL';
  // Só compara número quando os formatos são do mesmo tipo (Rev. x Rev.,
  // Emenda x Emenda, data x data não se compara por número solto).
  const tipo = (r: string) =>
    /emenda/i.test(r) ? 'EMENDA' : /rev/i.test(r) ? 'REV' : /\d{4}/.test(r) ? 'DATA' : 'NUM';
  if (tipo(revisaoAtual) !== tipo(revisaoFonte)) return 'INCOMPARAVEL';
  if (f === a) return 'IGUAL';
  if (f > a) return 'FONTE_MAIOR';
  return 'FONTE_MENOR_OU_IGUAL';
}

const parseData = (v?: string): Date | null => {
  if (!v) return null;
  const d = new Date(v.length <= 10 ? `${v}T12:00:00` : v);
  return isNaN(d.getTime()) ? null : d;
};

/** Validade efetiva da carta: campo explícito ou emissão + periodicidade. */
export function validadeCarta(doc: DocumentoFonteInput): Date | null {
  const explicita = parseData(doc.cartaConcessaoDataValidade);
  if (explicita) return explicita;
  const emissao = parseData(doc.cartaConcessaoDataEmissao);
  const meses = Number(doc.cartaConcessaoPeriodicidadeMeses || 0);
  if (emissao && meses > 0) {
    const v = new Date(emissao);
    v.setMonth(v.getMonth() + meses);
    return v;
  }
  return null;
}

export interface ResultadoFonte {
  fonteTipo: FonteTipoVerificacao;
  statusVerificacao: StatusVerificacaoFonte;
  revisaoNaFonte: string;
  mensagem: string;
  pendencia: PendenciaVerificacao | null;
  /** true quando houve conferência real (leitura pública ou carta avaliada) */
  conferiu: boolean;
}

/**
 * Avalia a carta/termo de concessão como fonte: revisão escrita na carta
 * × revisão controlada e validade da carta. Não acessa site nenhum.
 */
export function avaliarCartaConcessao(
  doc: DocumentoFonteInput,
  revisaoAtual: string,
  hoje = new Date()
): ResultadoFonte {
  const cliente = doc.clienteNome || doc.cessor || 'cliente';
  const revisaoCarta = String(doc.revisaoNaCartaConcessao || '').trim();
  const validade = validadeCarta(doc);
  const diasParaVencer = validade
    ? Math.ceil((validade.getTime() - hoje.getTime()) / 86400000)
    : null;

  if (revisaoCarta) {
    const cmp = compararRevisao(revisaoAtual, revisaoCarta);
    if (cmp === 'FONTE_MAIOR' || cmp === 'INCOMPARAVEL') {
      return {
        fonteTipo: 'CARTA_CONCESSAO',
        statusVerificacao: 'NOVA_REVISAO_IDENTIFICADA',
        revisaoNaFonte: revisaoCarta,
        mensagem: `Carta de concessão de ${cliente} indica a revisão "${revisaoCarta}" e o controle está em "${revisaoAtual}". Divergência registrada como pendência; nenhuma revisão foi alterada automaticamente.`,
        pendencia: {
          tipo: 'DIVERGENCIA_REVISAO',
          severidade: 'ALTA',
          titulo: `Divergência carta de concessão × controle — ${doc.codigo || ''}`.trim(),
          descricao: `Carta indica "${revisaoCarta}", controle em "${revisaoAtual}".`,
          acaoRequerida:
            'Validar com o cliente qual revisão vale, obter a publicação e só então atualizar o registro F 001-02-1.',
          prazoSugeridoDias: 5,
        },
        conferiu: true,
      };
    }
  }

  if (!validade) {
    return {
      fonteTipo: 'CARTA_CONCESSAO',
      statusVerificacao: 'PENDENTE_VERIFICACAO',
      revisaoNaFonte: revisaoCarta || revisaoAtual,
      mensagem: `Carta de concessão de ${cliente} sem validade registrada: não dá para afirmar vigência. Pendência aberta para registrar emissão/validade ou solicitar carta atualizada.`,
      pendencia: {
        tipo: 'CARTA_SEM_VALIDADE_REGISTRADA',
        severidade: 'MEDIA',
        titulo: `Carta de concessão sem validade — ${doc.codigo || ''}`.trim(),
        descricao: 'Validade da carta não registrada no controle.',
        acaoRequerida: 'Registrar data de emissão e validade da carta ou solicitar carta vigente ao cliente.',
        prazoSugeridoDias: 10,
      },
      conferiu: true,
    };
  }

  if (diasParaVencer !== null && diasParaVencer < 0) {
    return {
      fonteTipo: 'CARTA_CONCESSAO',
      statusVerificacao: 'CARTA_CONCESSAO_VENCIDA',
      revisaoNaFonte: revisaoCarta || revisaoAtual,
      mensagem: `Carta de concessão de ${cliente} venceu em ${validade.toLocaleDateString('pt-BR')}. Uso da publicação sem carta vigente é pendência de validação humana; nada foi alterado automaticamente.`,
      pendencia: {
        tipo: 'CARTA_VENCIDA',
        severidade: 'ALTA',
        titulo: `Carta de concessão vencida — ${doc.codigo || ''}`.trim(),
        descricao: `Validade encerrada em ${validade.toLocaleDateString('pt-BR')}.`,
        acaoRequerida: 'Solicitar carta/termo vigente ao cliente e arquivar; registrar nova validade.',
        prazoSugeridoDias: 5,
      },
      conferiu: true,
    };
  }

  if (diasParaVencer !== null && diasParaVencer <= 30) {
    return {
      fonteTipo: 'CARTA_CONCESSAO',
      statusVerificacao: 'CARTA_CONCESSAO_A_VENCER',
      revisaoNaFonte: revisaoCarta || revisaoAtual,
      mensagem: `Carta de concessão de ${cliente} vence em ${validade.toLocaleDateString('pt-BR')} (${diasParaVencer} dia(s)). Revisão da carta confere com o controle; renovação virou pendência.`,
      pendencia: {
        tipo: 'CARTA_A_VENCER',
        severidade: 'MEDIA',
        titulo: `Carta de concessão a vencer — ${doc.codigo || ''}`.trim(),
        descricao: `Vence em ${validade.toLocaleDateString('pt-BR')}.`,
        acaoRequerida: 'Pedir a renovação da carta/termo ao cliente antes do vencimento.',
        prazoSugeridoDias: Math.max(1, diasParaVencer),
      },
      conferiu: true,
    };
  }

  return {
    fonteTipo: 'CARTA_CONCESSAO',
    statusVerificacao: 'CONFORME',
    revisaoNaFonte: revisaoCarta || revisaoAtual,
    mensagem: `Carta de concessão de ${cliente} vigente até ${validade.toLocaleDateString('pt-BR')} e revisão confere com o controle ("${revisaoAtual}").`,
    pendencia: null,
    conferiu: true,
  };
}

/**
 * Portal restrito: o sistema NÃO acessa e NÃO guarda credencial.
 * Resultado é pendência de conferência humana com registro posterior.
 */
export function resultadoPortalRestrito(doc: DocumentoFonteInput, revisaoAtual: string): ResultadoFonte {
  const cliente = doc.clienteNome || doc.cessor || doc.fabricanteNome || 'empresa';
  const portal = sanitizarUrlFonte(doc.portalClienteUrl || doc.portalFabricanteUrl || doc.urlFonteVerificacao || '');
  return {
    fonteTipo: 'PORTAL_CLIENTE_RESTRITO',
    statusVerificacao: 'AGUARDANDO_CONFERENCIA_PORTAL',
    revisaoNaFonte: revisaoAtual,
    mensagem: `Fonte é portal restrito de ${cliente}${portal ? ` (${portal})` : ''}. O QualyQuest não acessa portal com login nem guarda credencial: a conferência é feita por pessoa autorizada, com o acesso dela, e o resultado registrado aqui. Pendência aberta.`,
    pendencia: {
      tipo: 'CONFERIR_PORTAL_RESTRITO',
      severidade: 'MEDIA',
      titulo: `Conferir no portal de ${cliente} — ${doc.codigo || ''}`.trim(),
      descricao: `Revisão controlada "${revisaoAtual}" aguarda conferência humana no portal restrito.`,
      acaoRequerida:
        'Acessar o portal com login próprio, conferir a revisão vigente e registrar o resultado (conforme ou divergência) no controle.',
      prazoSugeridoDias: 5,
    },
    conferiu: false,
  };
}

/** Pendência genérica a partir de um status de verificação. */
export function pendenciaDoStatus(
  doc: DocumentoFonteInput,
  status: StatusVerificacaoFonte,
  revisaoAtual: string,
  revisaoFonte: string
): PendenciaVerificacao | null {
  switch (status) {
    case 'NOVA_REVISAO_IDENTIFICADA':
      return {
        tipo: 'DIVERGENCIA_REVISAO',
        severidade: 'ALTA',
        titulo: `Nova revisão na fonte — ${doc.codigo || ''}`.trim(),
        descricao: `Fonte indica "${revisaoFonte}", controle em "${revisaoAtual}".`,
        acaoRequerida: 'Validar a nova revisão, obter a publicação e atualizar o registro somente após validação.',
        prazoSugeridoDias: 5,
      };
    case 'FONTE_INDISPONIVEL':
      return {
        tipo: 'FONTE_INDISPONIVEL',
        severidade: 'BAIXA',
        titulo: `Fonte indisponível — ${doc.codigo || ''}`.trim(),
        descricao: 'A fonte não respondeu na verificação.',
        acaoRequerida: 'Repetir a verificação; se persistir, conferir manualmente e registrar.',
        prazoSugeridoDias: 5,
      };
    case 'VERIFICACAO_NAO_CONCLUSIVA':
      return {
        tipo: 'VERIFICACAO_INCONCLUSIVA',
        severidade: 'MEDIA',
        titulo: `Verificação inconclusiva — ${doc.codigo || ''}`.trim(),
        descricao: 'Não foi possível determinar a revisão na fonte com segurança.',
        acaoRequerida: 'Conferir manualmente na fonte e registrar a revisão vigente.',
        prazoSugeridoDias: 5,
      };
    case 'PENDENTE_VERIFICACAO':
      return {
        tipo: 'FONTE_NAO_MAPEADA',
        severidade: 'MEDIA',
        titulo: `Fonte não mapeada — ${doc.codigo || ''}`.trim(),
        descricao: 'Documento sem fonte de verificação configurada.',
        acaoRequerida:
          'Configurar a fonte: autoridade pública, site público da empresa, portal restrito (conferência humana) ou carta de concessão.',
        prazoSugeridoDias: 10,
      };
    default:
      return null;
  }
}
