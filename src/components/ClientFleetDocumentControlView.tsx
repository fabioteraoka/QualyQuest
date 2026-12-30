import React, { useState, useMemo } from 'react';
import {
  Building2,
  Plane,
  FileText,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Search,
  Filter,
  Plus,
  ArrowRight,
  Send,
  MessageSquare,
  FileCheck,
  ShieldAlert,
  ChevronRight,
  Download,
  Copy,
  ExternalLink,
  HelpCircle,
  Calendar,
  User,
  Phone,
  Mail,
  RefreshCw,
  Eye,
  Info,
  Table,
  Layers,
  Printer,
  Sparkles,
  Check,
  Edit3,
  Save,
  RotateCcw,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  DocumentoControlado,
  SolicitacaoRevisaoCliente,
  ClienteExterno,
  UserProfile,
  InteracaoCobrancaItem,
  CanalCobrancaDocumental,
  ResultadoAcaoCobranca,
} from '../types';
import {
  calcularMetricasEmpresasFrotas,
  compararRevisaoRecebidaComReferencia,
  verificarAtrasoPrazoSolicitacao,
  prepararMensagemCobranca,
} from '../services/clientFleetDocumentService';
import {
  registrarInteracaoCobranca,
  registrarRecebimentoDocumento,
  registrarConferenciaDocumento,
  encerrarSolicitacaoDocumentoControlado,
  saveDocumentoControlado,
  saveSolicitacaoCliente,
} from '../services/firebase/documentControlFirestore';
import { recordOrganizationAudit } from '../services/firebase/firestore';
import {
  obterCatalogoF001Estruturado,
  PublicacaoControladaF001,
} from '../data/f001021ControlledPublications';
import {
  publicacoesDoRegistro,
  conferirUnificacao,
  aplicarEdicaoMatriz,
} from '../services/controleManuais';

interface ClientFleetDocumentControlViewProps {
  organizationId: string;
  documentos: DocumentoControlado[];
  solicitacoes: SolicitacaoRevisaoCliente[];
  clientes: ClienteExterno[];
  currentUser?: UserProfile | null;
  onRefresh?: () => void;
  showToast?: (msg: string) => void;
  onOpenFilePreview?: (doc: DocumentoControlado) => void;
}

export const ClientFleetDocumentControlView: React.FC<ClientFleetDocumentControlViewProps> = ({
  organizationId,
  documentos,
  solicitacoes,
  clientes,
  currentUser,
  onRefresh,
  showToast,
  onOpenFilePreview,
}) => {
  // Navegação Interna da Visão
  const [activeTab, setActiveTab] = useState<'geral' | 'empresas' | 'planilha-f001' | 'matriz-multi-cessor' | 'cobrancas' | 'relatorio'>('geral');
  const [selectedClienteId, setSelectedClienteId] = useState<string>('TODAS');

  // Filtros Visão Geral
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTipoDoc, setSelectedTipoDoc] = useState<string>('TODOS');
  const [selectedFrota, setSelectedFrota] = useState<string>('TODAS');
  const [selectedSituacaoRecebimento, setSelectedSituacaoRecebimento] = useState<string>('TODAS');

  // Filtros Planilha Oficial F 001-02-1
  const [f001SearchTerm, setF001SearchTerm] = useState('');
  const [f001SelectedCessor, setF001SelectedCessor] = useState<string>('TODOS');
  const [f001SelectedProprietario, setF001SelectedProprietario] = useState<string>('TODOS');
  const [f001SelectedFrota, setF001SelectedFrota] = useState<string>('TODAS');
  const [f001SelectedTipoPub, setF001SelectedTipoPub] = useState<string>('TODOS');
  const [f001ExportSuccess, setF001ExportSuccess] = useState(false);

  // Filtros Matriz Multi-Cessor (Mesmo Manual em Diferentes Cessores e Frotas)
  const [matrizSearchTerm, setMatrizSearchTerm] = useState('');
  const [matrizSelectedCessor, setMatrizSelectedCessor] = useState<string>('TODOS');
  const [expandedManualGroup, setExpandedManualGroup] = useState<string | null>(null);

  // Modais
  const [isCobrancaModalOpen, setIsCobrancaModalOpen] = useState(false);
  const [selectedDocForCobranca, setSelectedDocForCobranca] = useState<DocumentoControlado | null>(null);
  const [selectedSolicitacaoForCobranca, setSelectedSolicitacaoForCobranca] = useState<SolicitacaoRevisaoCliente | null>(null);

  const [isRecebimentoModalOpen, setIsRecebimentoModalOpen] = useState(false);
  const [selectedDocForRecebimento, setSelectedDocForRecebimento] = useState<DocumentoControlado | null>(null);

  const [isConferenciaModalOpen, setIsConferenciaModalOpen] = useState(false);
  const [selectedDocForConferencia, setSelectedDocForConferencia] = useState<DocumentoControlado | null>(null);

  const [isNovoDocModalOpen, setIsNovoDocModalOpen] = useState(false);

  // Estados de Formulário
  const [cobrancaCanal, setCobrancaCanal] = useState<CanalCobrancaDocumental>('EMAIL');
  const [cobrancaResultado, setCobrancaResultado] = useState<ResultadoAcaoCobranca>('MENSAGEM_ENVIADA');
  const [cobrancaObservacao, setCobrancaObservacao] = useState('');
  const [cobrancaNovaData, setCobrancaNovaData] = useState('');
  const [cobrancaIdioma, setCobrancaIdioma] = useState<'PT' | 'EN'>('PT');
  const [copiedMsg, setCopiedMsg] = useState(false);

  const [recRevisao, setRecRevisao] = useState('');
  const [recData, setRecData] = useState(new Date().toISOString().split('T')[0]);
  const [recArquivoNome, setRecArquivoNome] = useState('');

  const [confAprovado, setConfAprovado] = useState(true);
  const [confParecer, setConfParecer] = useState('');
  const [confRevisaoFinal, setConfRevisaoFinal] = useState('');

  // Cálculo de Métricas com Dados Reais
  const metricas = useMemo(() => {
    return calcularMetricasEmpresasFrotas(documentos, solicitacoes, clientes);
  }, [documentos, solicitacoes, clientes]);

  // Lista de Documentos de Clientes
  const docsClientes = useMemo(() => {
    return documentos.filter(
      (d) =>
        d.categoria === 'DOCUMENTO_CLIENTE' ||
        d.tipoOrigemDocumental === 'CLIENTE' ||
        Boolean(d.clienteId) ||
        Boolean(d.proprietarioCessor && d.proprietarioCessor !== 'IMPACTO')
    );
  }, [documentos]);

  // Lista de Frotas Únicas presentes nos documentos
  const frotasDisponiveis = useMemo(() => {
    const set = new Set<string>();
    docsClientes.forEach((d) => {
      if (d.frota && d.frota.trim()) set.add(d.frota.trim());
      if (d.frotas) d.frotas.forEach((f) => f && set.add(f.trim()));
    });
    return Array.from(set).sort();
  }, [docsClientes]);

  // Filtro de Documentos
  const docsFiltrados = useMemo(() => {
    return docsClientes.filter((d) => {
      if (selectedClienteId !== 'TODAS' && d.clienteId !== selectedClienteId) {
        return false;
      }
      if (selectedTipoDoc !== 'TODOS') {
        if (selectedTipoDoc === 'MEL' && !d.codigo.toUpperCase().includes('MEL') && d.tipoDocumentalTecnico !== 'MEL') {
          return false;
        }
        if (selectedTipoDoc === 'AMM' && !d.codigo.toUpperCase().includes('AMM') && d.tipoDocumentalTecnico !== 'AMM') {
          return false;
        }
        if (selectedTipoDoc === 'IPC' && !d.codigo.toUpperCase().includes('IPC') && d.tipoDocumentalTecnico !== 'IPC') {
          return false;
        }
      }
      if (selectedFrota !== 'TODAS') {
        const hasFrota =
          d.frota?.toLowerCase().includes(selectedFrota.toLowerCase()) ||
          d.frotas?.some((f) => f.toLowerCase().includes(selectedFrota.toLowerCase()));
        if (!hasFrota) return false;
      }
      if (selectedSituacaoRecebimento !== 'TODAS') {
        const sit = d.situacaoRecebimento || 'PENDENTE_SOLICITACAO';
        if (sit !== selectedSituacaoRecebimento) return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matches =
          d.codigo.toLowerCase().includes(q) ||
          d.titulo.toLowerCase().includes(q) ||
          (d.clienteNome && d.clienteNome.toLowerCase().includes(q)) ||
          (d.frota && d.frota.toLowerCase().includes(q)) ||
          (d.modeloAeronave && d.modeloAeronave.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [docsClientes, selectedClienteId, selectedTipoDoc, selectedFrota, selectedSituacaoRecebimento, searchTerm]);

  // =========================================================================
  // CATÁLOGO ESTRUTURADO F 001-02-1 & MATRIZ MULTI-CESSOR COM PERSISTÊNCIA
  // =========================================================================
  const [catalogoLegado, setCatalogoLegado] = useState<PublicacaoControladaF001[]>(() => {
    try {
      const storageKey = `qualyquest_f001_catalog_${organizationId || 'default'}`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar catálogo F001 do storage:', e);
    }
    return obterCatalogoF001Estruturado();
  });

  // UNIFICAÇÃO: planilha/matriz são visão do registro canônico
  // (DocumentoControlado). Legado (catálogo fixo/localStorage) só aparece
  // se o registro estiver vazio, e serve de conferência de contagens.
  const catalogoDoRegistro = useMemo(
    () => publicacoesDoRegistro(documentos as any),
    [documentos]
  );
  const usandoRegistroCanonico = catalogoDoRegistro.length > 0;
  const catalogoF001: PublicacaoControladaF001[] = usandoRegistroCanonico
    ? (catalogoDoRegistro as unknown as PublicacaoControladaF001[])
    : catalogoLegado;
  const conferenciaUnificacao = useMemo(
    () => conferirUnificacao(documentos as any, catalogoLegado as any),
    [documentos, catalogoLegado]
  );

  // Modal de Edição de Registro Individual da Matriz Multi-Cessor / Planilha F 001-02-1
  const [editingF001Item, setEditingF001Item] = useState<PublicacaoControladaF001 | null>(null);
  const [isF001EditModalOpen, setIsF001EditModalOpen] = useState(false);
  const [f001EditFormData, setF001EditFormData] = useState<Partial<PublicacaoControladaF001>>({});
  const [f001MotivoAlteracao, setF001MotivoAlteracao] = useState('');
  const [f001ToastMessage, setF001ToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [matrizViewMode, setMatrizViewMode] = useState<'cards' | 'tabela'>('cards');

  const handleOpenEditF001 = (item: PublicacaoControladaF001) => {
    if (currentUser?.role === 'CONSULTA' || currentUser?.role === 'VIEWER') {
      alert('Perfil de consulta não possui permissão para editar registros de documentação.');
      return;
    }
    setEditingF001Item(item);
    setF001EditFormData({
      id: item.id,
      codigo: item.codigo || `${item.publicacao}-${item.cessor}`,
      publicacao: item.publicacao,
      titulo: item.titulo,
      proprietario: item.proprietario || 'BOEING',
      cessor: item.cessor || 'EUR',
      frota: item.frota || 'Geral',
      revisao: item.revisao || 'Rev. 00',
      dataRevisao: item.dataRevisao || '',
      situacaoDocumental: item.situacaoDocumental || 'Vigente / Homologado',
      situacaoRecebimento: item.situacaoRecebimento || 'Conferido / Aprovado',
    });
    setF001MotivoAlteracao('');
    setIsF001EditModalOpen(true);
  };

  const handleSaveF001Edit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingF001Item) return;
    if (!f001EditFormData.revisao?.trim()) {
      alert('Informe o número da revisão vigente.');
      return;
    }
    if (!f001EditFormData.dataRevisao?.trim()) {
      alert('Informe a data da revisão.');
      return;
    }

    const now = new Date().toISOString();
    const usuarioNome = currentUser?.displayName || currentUser?.email || 'SGQ';
    const usuarioEmail = currentUser?.email || 'sgq@impacto.aero';

    const novaRev = f001EditFormData.revisao.trim();
    const novaData = f001EditFormData.dataRevisao.trim();
    const novoCessor = (f001EditFormData.cessor || editingF001Item.cessor || '').trim().toUpperCase();
    const novaFrota = (f001EditFormData.frota || editingF001Item.frota || '').trim();
    const novoProp = (f001EditFormData.proprietario || editingF001Item.proprietario || '').trim();
    const novoTitulo = (f001EditFormData.titulo || editingF001Item.titulo || '').trim();
    const novaSitDoc = f001EditFormData.situacaoDocumental || editingF001Item.situacaoDocumental || 'Vigente / Homologado';
    const novaSitRec = f001EditFormData.situacaoRecebimento || editingF001Item.situacaoRecebimento || 'Conferido / Aprovado';

    const detalhesAuditoria: Array<{ campo: string; valorAnterior: string; novoValor: string }> = [];

    if (editingF001Item.revisao !== novaRev) {
      detalhesAuditoria.push({ campo: 'Revisão', valorAnterior: editingF001Item.revisao || 'N/I', novoValor: novaRev });
    }
    if (editingF001Item.dataRevisao !== novaData) {
      detalhesAuditoria.push({ campo: 'Data da Revisão', valorAnterior: editingF001Item.dataRevisao || 'N/I', novoValor: novaData });
    }
    if (editingF001Item.cessor !== novoCessor) {
      detalhesAuditoria.push({ campo: 'Cessor / Operador', valorAnterior: editingF001Item.cessor || 'N/I', novoValor: novoCessor });
    }
    if (editingF001Item.frota !== novaFrota) {
      detalhesAuditoria.push({ campo: 'Frota / Aplicação', valorAnterior: editingF001Item.frota || 'N/I', novoValor: novaFrota });
    }
    if (editingF001Item.proprietario !== novoProp) {
      detalhesAuditoria.push({ campo: 'Proprietário OEM', valorAnterior: editingF001Item.proprietario || 'N/I', novoValor: novoProp });
    }
    if (editingF001Item.titulo !== novoTitulo) {
      detalhesAuditoria.push({ campo: 'Título', valorAnterior: editingF001Item.titulo || '', novoValor: novoTitulo });
    }

    const novoHistorico = [...(editingF001Item.historicoAuditoria || [])];
    detalhesAuditoria.forEach((det) => {
      novoHistorico.unshift({
        dataHora: now,
        usuario: usuarioNome,
        usuarioEmail,
        campo: det.campo,
        valorAnterior: det.valorAnterior,
        novoValor: det.novoValor,
        motivo: f001MotivoAlteracao.trim() || 'Ajuste de controle documental',
      });
    });

    const registroAtualizado: PublicacaoControladaF001 = {
      ...editingF001Item,
      publicacao: (f001EditFormData.publicacao || editingF001Item.publicacao).trim().toUpperCase(),
      titulo: novoTitulo,
      proprietario: novoProp,
      cessor: novoCessor,
      frota: novaFrota,
      revisao: novaRev,
      dataRevisao: novaData,
      numeroRevisao: novaRev,
      numeroEDataRevisao: `Rev. ${novaRev} – ${novaData}`,
      proprietarioCessor: `${novoProp} (${novoCessor})`,
      situacaoDocumental: novaSitDoc,
      situacaoRecebimento: novaSitRec,
      atualizadoEm: now,
      atualizadoPor: usuarioNome,
      historicoAuditoria: novoHistorico,
    };

    // UNIFICAÇÃO: edição na matriz grava no documento canônico; o legado
    // local só é atualizado quando o registro ainda está vazio.
    const docCanonico = documentos.find((d) => d.id === (editingF001Item as any).documentoId || d.id === editingF001Item.id);
    if (docCanonico) {
      try {
        await saveDocumentoControlado(
          organizationId || docCanonico.organizationId,
          aplicarEdicaoMatriz(docCanonico as any, {
            titulo: novoTitulo,
            proprietario: novoProp,
            cessor: novoCessor,
            frota: novaFrota,
            revisao: novaRev,
            dataRevisao: novaData,
          }) as DocumentoControlado,
          currentUser,
          docCanonico
        );
        onRefresh?.();
      } catch (err) {
        console.warn('Erro ao gravar edição da matriz no registro canônico:', err);
        alert('Não foi possível gravar no registro canônico. Nada foi alterado no legado.');
        return;
      }
    } else {
      const novoCatalogo = catalogoLegado.map((item) =>
        item.id === editingF001Item.id ? registroAtualizado : item
      );
      setCatalogoLegado(novoCatalogo);
      try {
        const storageKey = `qualyquest_f001_catalog_${organizationId || 'default'}`;
        localStorage.setItem(storageKey, JSON.stringify(novoCatalogo));
      } catch (err) {
        console.warn('Erro ao salvar catálogo no localStorage:', err);
      }
    }

    // Gravação da trilha de auditoria rastreável
    try {
      await recordOrganizationAudit(organizationId || 'org_impacto_aviation', {
        entity: 'DOCUMENTO' as any,
        entityId: registroAtualizado.id || `f001-${registroAtualizado.publicacao}-${registroAtualizado.cessor}`,
        action: 'UPDATE',
        changedByUid: currentUser?.uid || 'sgq-user',
        changedByEmail: usuarioEmail,
        summary: `Edição F 001-02-1: ${registroAtualizado.publicacao} (${registroAtualizado.cessor} - ${registroAtualizado.frota}) -> Rev. ${registroAtualizado.revisao} (${registroAtualizado.dataRevisao})`,
        details: JSON.stringify({
          publicacao: registroAtualizado.publicacao,
          cessor: registroAtualizado.cessor,
          frota: registroAtualizado.frota,
          revisaoAnterior: editingF001Item.revisao,
          revisaoNova: registroAtualizado.revisao,
          dataRevisaoAnterior: editingF001Item.dataRevisao,
          dataRevisaoNova: registroAtualizado.dataRevisao,
          motivo: f001MotivoAlteracao,
          alteracoes: detalhesAuditoria,
        }),
      });
    } catch (auditErr) {
      console.warn('Registro de auditoria efetuado com aviso:', auditErr);
    }

    setIsF001EditModalOpen(false);
    setEditingF001Item(null);
    setF001ToastMessage({
      type: 'success',
      text: `Publicação ${registroAtualizado.publicacao} (${registroAtualizado.cessor} / ${registroAtualizado.frota}) salva com sucesso!`,
    });
    setTimeout(() => setF001ToastMessage(null), 4000);
  };

  // Lista de Cessores únicos presentes na planilha
  const f001Cessores = useMemo(() => {
    const set = new Set<string>();
    catalogoF001.forEach((i) => {
      if (i.cessor) set.add(i.cessor);
    });
    return Array.from(set).sort();
  }, [catalogoF001]);

  // Lista de Proprietários únicos
  const f001Proprietarios = useMemo(() => {
    const set = new Set<string>();
    catalogoF001.forEach((i) => {
      if (i.proprietario) set.add(i.proprietario);
    });
    return Array.from(set).sort();
  }, [catalogoF001]);

  // Lista de Frotas únicas
  const f001Frotas = useMemo(() => {
    const set = new Set<string>();
    catalogoF001.forEach((i) => {
      if (i.frota) set.add(i.frota);
    });
    return Array.from(set).sort();
  }, [catalogoF001]);

  // Catálogo Filtrado da Planilha F 001-02-1
  const catalogoF001Filtrado = useMemo(() => {
    return catalogoF001.filter((item) => {
      if (f001SelectedCessor !== 'TODOS' && item.cessor !== f001SelectedCessor) {
        return false;
      }
      if (f001SelectedProprietario !== 'TODOS' && item.proprietario !== f001SelectedProprietario) {
        return false;
      }
      if (f001SelectedFrota !== 'TODAS' && item.frota !== f001SelectedFrota) {
        return false;
      }
      if (f001SelectedTipoPub !== 'TODOS') {
        if (
          f001SelectedTipoPub === 'MANUAIS' &&
          !['AMM', 'AIPC', 'SRM', 'FIM', 'WDM', 'MPD', 'NDT', 'SSM', 'SWPM', 'CDL', 'DDG', 'DTR', 'SOPM', 'TC', 'WBM', 'SDS', 'TM', 'MGCA', 'MGM', 'AMTM', 'GMM', 'OPSPECS'].includes(item.publicacao)
        ) {
          return false;
        }
        if (f001SelectedTipoPub === 'FORMULARIOS' && !item.publicacao.startsWith('F 001')) {
          return false;
        }
        if (f001SelectedTipoPub === 'PROCEDIMENTOS' && !item.publicacao.startsWith('P 001')) {
          return false;
        }
        if (f001SelectedTipoPub === 'INSTRUCOES' && !item.publicacao.startsWith('I 001')) {
          return false;
        }
        if (f001SelectedTipoPub === 'REGULAMENTACAO' && !(item.publicacao.startsWith('RBAC') || item.publicacao.startsWith('IS'))) {
          return false;
        }
      }
      if (f001SearchTerm.trim()) {
        const q = f001SearchTerm.toLowerCase();
        const matches =
          item.publicacao.toLowerCase().includes(q) ||
          item.titulo.toLowerCase().includes(q) ||
          item.proprietario.toLowerCase().includes(q) ||
          item.cessor.toLowerCase().includes(q) ||
          (item.frota && item.frota.toLowerCase().includes(q)) ||
          item.revisao.toLowerCase().includes(q) ||
          item.dataRevisao.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [catalogoF001, f001SelectedCessor, f001SelectedProprietario, f001SelectedFrota, f001SelectedTipoPub, f001SearchTerm]);

  // Matriz Multi-Cessor (Mesmo Manual em Diferentes Cessores e Frotas)
  const matrizMultiCessor = useMemo(() => {
    const grupos: Record<string, PublicacaoControladaF001[]> = {};
    catalogoF001.forEach((item) => {
      const pub = item.publicacao.trim().toUpperCase();
      if (!grupos[pub]) grupos[pub] = [];
      grupos[pub].push(item);
    });

    return Object.entries(grupos)
      .map(([publicacao, itens]) => {
        const cessoresUnicos = Array.from(new Set(itens.map((i) => i.cessor)));
        const frotasUnicas = Array.from(new Set(itens.map((i) => i.frota || 'Geral')));
        return {
          publicacao,
          totalInstancias: itens.length,
          cessoresUnicos,
          frotasUnicas,
          itens,
        };
      })
      .filter((g) => ['AMM', 'AIPC', 'SRM', 'FIM', 'WDM', 'MPD', 'NDT', 'SSM', 'SWPM', 'CDL', 'DDG', 'DTR', 'WBM', 'MGM', 'MEL'].includes(g.publicacao) || g.cessoresUnicos.length > 1)
      .sort((a, b) => b.cessoresUnicos.length - a.cessoresUnicos.length || a.publicacao.localeCompare(b.publicacao));
  }, [catalogoF001]);

  // Matriz Multi-Cessor Filtrada
  const matrizMultiCessorFiltrada = useMemo(() => {
    return matrizMultiCessor.filter((grupo) => {
      if (matrizSelectedCessor !== 'TODOS') {
        const temCessor = grupo.cessoresUnicos.includes(matrizSelectedCessor);
        if (!temCessor) return false;
      }
      if (matrizSearchTerm.trim()) {
        const q = matrizSearchTerm.toLowerCase();
        const matchesPub = grupo.publicacao.toLowerCase().includes(q);
        const matchesCessor = grupo.cessoresUnicos.some((c) => c && c.toLowerCase().includes(q));
        const matchesFrota = grupo.frotasUnicas.some((f) => f && f.toLowerCase().includes(q));
        const matchesItem = grupo.itens.some(
          (it) =>
            it.titulo.toLowerCase().includes(q) ||
            (it.revisao && it.revisao.toLowerCase().includes(q)) ||
            (it.frota && it.frota.toLowerCase().includes(q))
        );
        if (!matchesPub && !matchesCessor && !matchesFrota && !matchesItem) return false;
      }
      return true;
    });
  }, [matrizMultiCessor, matrizSelectedCessor, matrizSearchTerm]);

  // Exportação Oficial F 001-02-1 (6 Colunas) para Excel
  const handleExportarPlanilhaF001 = () => {
    try {
      const dadosExport = catalogoF001Filtrado.map((p, idx) => ({
        'Item #': idx + 1,
        'Publicação': p.publicacao,
        'Título': p.titulo,
        'Proprietário': p.proprietario,
        'Cessor': p.cessor,
        'Revisão': p.revisao,
        'Data da revisão': p.dataRevisao,
        'Frota / Aplicação': p.frota || 'Geral',
      }));

      const ws = XLSX.utils.json_to_sheet(dadosExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'F 001-02-1 Publicações');
      XLSX.writeFile(wb, `F001_02_1_Publicacoes_Controladas_${new Date().toISOString().split('T')[0]}.xlsx`);

      setF001ExportSuccess(true);
      setTimeout(() => setF001ExportSuccess(false), 3000);
      showToast?.('Planilha F 001-02-1 exportada com sucesso em formato Excel (.xlsx)!');
    } catch (err: any) {
      alert(`Erro ao exportar planilha: ${err.message}`);
    }
  };

  // Helper para Encontrar Solicitação do Documento
  const getSolicitacaoDoc = (docId: string): SolicitacaoRevisaoCliente | undefined => {
    return solicitacoes.find((s) => s.documentoId === docId && s.status !== 'SOLICITACAO_ENCERRADA');
  };

  // Handlers de Ações
  const handleOpenCobranca = (doc: DocumentoControlado) => {
    setSelectedDocForCobranca(doc);
    const sol = getSolicitacaoDoc(doc.id);
    setSelectedSolicitacaoForCobranca(sol || null);
    setCobrancaCanal(sol?.canalContato || 'EMAIL');
    setCobrancaResultado('MENSAGEM_ENVIADA');
    setCobrancaObservacao('');
    setCobrancaNovaData('');
    // Idioma
    const clienteNomeUpper = (doc.clienteNome || '').toUpperCase();
    if (clienteNomeUpper.includes('ATLAS') || clienteNomeUpper.includes('KALITTA') || clienteNomeUpper.includes('SWISS')) {
      setCobrancaIdioma('EN');
    } else {
      setCobrancaIdioma('PT');
    }
    setCopiedMsg(false);
    setIsCobrancaModalOpen(true);
  };

  const handleSalvarInteracaoCobranca = async () => {
    if (!selectedDocForCobranca) return;
    try {
      let sol = selectedSolicitacaoForCobranca;
      if (!sol) {
        // Cria solicitação inicial se ainda não existia
        const solId = `sol-${Date.now()}-${selectedDocForCobranca.id}`;
        const msg = prepararMensagemCobranca(selectedDocForCobranca, null, cobrancaIdioma);
        const novaSol: SolicitacaoRevisaoCliente = {
          id: solId,
          organizationId,
          clienteId: selectedDocForCobranca.clienteId,
          clienteNome: selectedDocForCobranca.clienteNome || 'Cliente',
          frota: selectedDocForCobranca.frota,
          modeloAeronave: selectedDocForCobranca.modeloAeronave,
          documentoId: selectedDocForCobranca.id,
          documentoCodigo: selectedDocForCobranca.codigo,
          documentoTitulo: selectedDocForCobranca.titulo,
          revisaoAtualArmazenada: selectedDocForCobranca.numeroRevisao || 'N/D',
          motivoSolicitacao: 'Acompanhamento periódico de vigência documental de frota',
          idioma: cobrancaIdioma,
          assuntoGerado: msg.assunto,
          corpoEmailGerado: msg.corpo,
          status: 'SOLICITACAO_ENVIADA',
          canalContato: cobrancaCanal,
          geradoPorNome: currentUser?.displayName || 'Gestor SGQ',
          geradoPorUid: currentUser?.uid || 'user',
          geradoEm: new Date().toISOString(),
          prazoRetornoData: cobrancaNovaData || undefined,
          historicoStatus: [
            {
              status: 'SOLICITACAO_ENVIADA',
              data: new Date().toISOString(),
              usuario: currentUser?.displayName || 'Gestor SGQ',
              observacao: 'Solicitação inicial gerada e registrada no controle de frotas.',
            },
          ],
        };
        await saveSolicitacaoCliente(organizationId, novaSol, currentUser);
        sol = novaSol;
      }

      const interacao: InteracaoCobrancaItem = {
        id: `inter-${Date.now()}`,
        data: new Date().toISOString(),
        responsavelNome: currentUser?.displayName || 'Gestor SGQ',
        responsavelUid: currentUser?.uid,
        contatoNome: selectedDocForCobranca.contatoFornecedorNome,
        contatoCanal: cobrancaCanal,
        resultadoAcao: cobrancaResultado,
        observacao: cobrancaObservacao.trim(),
        novaDataCombinada: cobrancaNovaData || undefined,
      };

      const novoStatus = cobrancaResultado === 'ARQUIVO_RECEBIDO' ? 'DOCUMENTO_RECEBIDO' : 'AGUARDANDO_RETORNO';
      await registrarInteracaoCobranca(organizationId, sol, interacao, novoStatus, currentUser);

      // Atualiza situação de recebimento no documento se ainda estava pendente
      if (selectedDocForCobranca.situacaoRecebimento === 'PENDENTE_SOLICITACAO') {
        await saveDocumentoControlado(
          organizationId,
          {
            ...selectedDocForCobranca,
            situacaoRecebimento: 'SOLICITADO',
            updatedAt: new Date().toISOString(),
          },
          currentUser
        );
      }

      setIsCobrancaModalOpen(false);
      showToast?.('Interação de cobrança registrada com sucesso no histórico auditável!');
      onRefresh?.();
    } catch (err: any) {
      alert(`Erro ao registrar cobrança: ${err.message || 'Falha inesperada'}`);
    }
  };

  const handleOpenRecebimento = (doc: DocumentoControlado) => {
    setSelectedDocForRecebimento(doc);
    setRecRevisao(doc.revisaoOficialReferencia || doc.numeroRevisao || '');
    setRecData(new Date().toISOString().split('T')[0]);
    setRecArquivoNome('');
    setIsRecebimentoModalOpen(true);
  };

  const handleSalvarRecebimento = async () => {
    if (!selectedDocForRecebimento) return;
    if (!recRevisao.trim()) {
      alert('Informe o número da revisão recebida no arquivo.');
      return;
    }
    try {
      await registrarRecebimentoDocumento(
        organizationId,
        selectedDocForRecebimento,
        {
          revisaoRecebida: recRevisao.trim(),
          dataRecebimento: recData,
          arquivoNome: recArquivoNome.trim() || undefined,
        },
        currentUser
      );

      // Se houver solicitação aberta, atualiza seu status
      const sol = getSolicitacaoDoc(selectedDocForRecebimento.id);
      if (sol && sol.status !== 'DOCUMENTO_RECEBIDO') {
        const interacao: InteracaoCobrancaItem = {
          id: `inter-${Date.now()}`,
          data: new Date().toISOString(),
          responsavelNome: currentUser?.displayName || 'Gestor SGQ',
          contatoCanal: 'PORTAL',
          resultadoAcao: 'ARQUIVO_RECEBIDO',
          observacao: `Arquivo recebido na revisão ${recRevisao.trim()} em ${recData}. Encaminhado para conferência técnica.`,
        };
        await registrarInteracaoCobranca(organizationId, sol, interacao, 'DOCUMENTO_RECEBIDO', currentUser);
      }

      setIsRecebimentoModalOpen(false);
      showToast?.(`Recebimento do documento "${selectedDocForRecebimento.codigo}" registrado. Aguardando conferência.`);
      onRefresh?.();
    } catch (err: any) {
      alert(`Erro ao registrar recebimento: ${err.message || 'Falha inesperada'}`);
    }
  };

  const handleOpenConferencia = (doc: DocumentoControlado) => {
    setSelectedDocForConferencia(doc);
    setConfAprovado(true);
    setConfParecer('Documento conferido conforme a lista de páginas efetivas (LEP) e aplicabilidade da frota.');
    setConfRevisaoFinal(doc.revisaoRecebida || doc.numeroRevisao || '');
    setIsConferenciaModalOpen(true);
  };

  const handleSalvarConferencia = async () => {
    if (!selectedDocForConferencia) return;
    if (!confParecer.trim()) {
      alert('Informe o parecer técnico da conferência.');
      return;
    }
    try {
      await registrarConferenciaDocumento(
        organizationId,
        selectedDocForConferencia,
        {
          aprovado: confAprovado,
          parecerTecnico: confParecer.trim(),
          revisaoConfirmada: confAprovado ? confRevisaoFinal.trim() : undefined,
        },
        currentUser
      );

      setIsConferenciaModalOpen(false);
      showToast?.(
        confAprovado
          ? `Conferência concluída: Documento "${selectedDocForConferencia.codigo}" ACEITO e homologado!`
          : `Conferência registrada com pendência para "${selectedDocForConferencia.codigo}".`
      );
      onRefresh?.();
    } catch (err: any) {
      alert(`Erro ao salvar conferência: ${err.message || 'Falha inesperada'}`);
    }
  };

  const handleEncerrarSolicitacao = async (doc: DocumentoControlado) => {
    const sol = getSolicitacaoDoc(doc.id);
    if (!sol) {
      alert('Não há solicitação ativa vinculada a este documento.');
      return;
    }
    const just = prompt('Informe a justificativa formal para encerramento da solicitação (mínimo 10 caracteres):');
    if (!just) return;

    try {
      const res = await encerrarSolicitacaoDocumentoControlado(
        organizationId,
        sol,
        doc,
        just,
        false,
        currentUser
      );

      if (!res.sucesso) {
        alert(res.mensagem);
        return;
      }

      showToast?.(res.mensagem);
      onRefresh?.();
    } catch (err: any) {
      alert(`Erro ao encerrar: ${err.message}`);
    }
  };

  const handleCopiarMensagem = (doc: DocumentoControlado) => {
    const msg = prepararMensagemCobranca(doc, getSolicitacaoDoc(doc.id), cobrancaIdioma);
    const textoCompleto = `ASSUNTO: ${msg.assunto}\n\n${msg.corpo}`;
    navigator.clipboard.writeText(textoCompleto);
    setCopiedMsg(true);
    showToast?.('Mensagem de cobrança copiada para a área de transferência! Envie pelo canal oficial da sua empresa.');
    setTimeout(() => setCopiedMsg(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* ========================================================================= */}
      {/* 1. HEADER E CARDS DE MÉTRICAS CONSOLIDADAS                                */}
      {/* ========================================================================= */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-semibold">
              <Building2 className="w-3.5 h-3.5" />
              <span>Controle por Empresa & Frota (SGQ / RBAC 145)</span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              Controle Documental de Empresas e Frotas
            </h2>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Gestão centralizada de manuais técnicos de operadores atendidos (MELs, AMMs, IPCs).
              Cada MEL e manual possui registro, frota, revisão, cobrança e recebimento 100% independentes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsNovoDocModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-sky-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nova MEL / Manual de Frota</span>
            </button>
            {onRefresh && (
              <button
                onClick={onRefresh}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                title="Atualizar dados"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Grade de Indicadores Reais */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6">
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-medium block">Empresas Atendidas</span>
            <div className="text-xl font-bold text-white mt-1 flex items-baseline gap-1">
              {metricas.totalEmpresasAtendidas}
              <span className="text-[10px] text-slate-500">clientes</span>
            </div>
            <span className="text-[9px] text-slate-500 block mt-0.5">Atlas, Kalitta, etc.</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-medium block">MELs Controladas</span>
            <div className="text-xl font-bold text-sky-400 mt-1 flex items-baseline gap-1">
              {metricas.totalMelsControladas}
              <span className="text-[10px] text-slate-500">por frota</span>
            </div>
            <span className="text-[9px] text-sky-500/80 block mt-0.5">Controle individual</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-medium block">Pendentes Solicitação</span>
            <div className="text-xl font-bold text-amber-400 mt-1">
              {metricas.documentosPendentesSolicitacao}
            </div>
            <span className="text-[9px] text-amber-500/80 block mt-0.5">A solicitar envio</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-medium block">Aguardando Conferência</span>
            <div className="text-xl font-bold text-indigo-400 mt-1">
              {metricas.documentosAguardandoConferencia}
            </div>
            <span className="text-[9px] text-indigo-500/80 block mt-0.5">Arquivo recebido</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-medium block">Revisão Desatualizada</span>
            <div className="text-xl font-bold text-rose-400 mt-1">
              {metricas.revisoesPossivelmenteDesatualizadas}
            </div>
            <span className="text-[9px] text-rose-500/80 block mt-0.5">Requer atualização</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-medium block">Cobranças / Atraso</span>
            <div className="text-xl font-bold text-amber-300 mt-1 flex items-baseline gap-1">
              {metricas.cobrancasNecessarias}
              {metricas.solicitacoesPrazoUltrapassado > 0 && (
                <span className="text-[10px] text-rose-400 font-semibold">
                  ({metricas.solicitacoesPrazoUltrapassado} venc.)
                </span>
              )}
            </div>
            <span className="text-[9px] text-amber-500/80 block mt-0.5">Acompanhamento</span>
          </div>
        </div>

        {/* Sub-Navegação */}
        <div className="flex flex-wrap gap-2 mt-6 pt-4 border-t border-slate-800">
          <button
            onClick={() => setActiveTab('geral')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'geral'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
            }`}
          >
            1. Visão Geral & Documentos ({docsFiltrados.length})
          </button>
          <button
            onClick={() => setActiveTab('empresas')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'empresas'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
            }`}
          >
            2. Visão por Empresa & Múltiplas MELs
          </button>
          <button
            onClick={() => setActiveTab('planilha-f001')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'planilha-f001'
                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50 shadow-xs font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
            }`}
          >
            <Table className="w-3.5 h-3.5 text-emerald-400" />
            <span>3. Planilha Oficial F 001-02-1 (6 Colunas)</span>
          </button>
          <button
            onClick={() => setActiveTab('matriz-multi-cessor')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'matriz-multi-cessor'
                ? 'bg-purple-500/25 text-purple-300 border border-purple-500/50 shadow-xs font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-purple-400" />
            <span>4. Matriz Multi-Cessor & Frotas</span>
          </button>
          <button
            onClick={() => setActiveTab('cobrancas')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'cobrancas'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
            }`}
          >
            5. Solicitações & Histórico de Cobranças
          </button>
          <button
            onClick={() => setActiveTab('relatorio')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'relatorio'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
            }`}
          >
            6. Relatório Executivo da Qualidade
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. FILTROS DA VISÃO GERAL                                                 */}
      {/* ========================================================================= */}
      {activeTab === 'geral' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por código, título, frota, modelo ou empresa..."
                className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-sky-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedClienteId}
                onChange={(e) => setSelectedClienteId(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
              >
                <option value="TODAS">Todas as Empresas</option>
                {clientes.map((cli) => (
                  <option key={cli.id} value={cli.id}>
                    {cli.nome} ({cli.codigo})
                  </option>
                ))}
              </select>

              <select
                value={selectedFrota}
                onChange={(e) => setSelectedFrota(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
              >
                <option value="TODAS">Todas as Frotas</option>
                {frotasDisponiveis.map((f) => (
                  <option key={f} value={f}>
                    Frota: {f}
                  </option>
                ))}
              </select>

              <select
                value={selectedTipoDoc}
                onChange={(e) => setSelectedTipoDoc(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
              >
                <option value="TODOS">Todos os Tipos</option>
                <option value="MEL">Apenas MEL (Minimum Equipment List)</option>
                <option value="AMM">Apenas AMM (Aircraft Maintenance Manual)</option>
                <option value="IPC">Apenas IPC (Illustrated Parts Catalog)</option>
              </select>

              <select
                value={selectedSituacaoRecebimento}
                onChange={(e) => setSelectedSituacaoRecebimento(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
              >
                <option value="TODAS">Todas as Situações de Recebimento</option>
                <option value="PENDENTE_SOLICITACAO">Pendente de Solicitação</option>
                <option value="SOLICITADO">Solicitado à Empresa</option>
                <option value="AGUARDANDO_RETORNO">Aguardando Retorno</option>
                <option value="AGUARDANDO_CONFERENCIA">Aguardando Conferência</option>
                <option value="CONFERIDO_ACEITO">Conferido e Aceito</option>
                <option value="RECEBIDO_COM_PENDENCIA">Com Pendência Apontada</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. ABA 1: VISÃO GERAL & LISTA DE DOCUMENTOS                               */}
      {/* ========================================================================= */}
      {activeTab === 'geral' && (
        <div className="space-y-4">
          {docsFiltrados.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
              <Building2 className="w-12 h-12 text-slate-600 mx-auto" />
              <h3 className="text-sm font-bold text-white">Nenhum documento de cliente localizado com os filtros</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Cadastre novas MELs ou manuais técnicos de frota usando o botão acima.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {docsFiltrados.map((doc) => {
                const sol = getSolicitacaoDoc(doc.id);
                const revOficial = doc.numeroRevisao || doc.revisaoOficialReferencia || doc.revisaoVigenteNumero || 'N/D';
                const revRecebida = doc.revisaoRecebida || 'Pendente';
                const comp = compararRevisaoRecebidaComReferencia(revOficial, doc.revisaoRecebida);
                const atrasada = sol ? verificarAtrasoPrazoSolicitacao(sol) : false;
                const isMel = doc.tipoDocumentalTecnico === 'MEL' || doc.codigo.toUpperCase().includes('MEL');

                return (
                  <div
                    key={doc.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all space-y-4 shadow-sm"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white bg-slate-800 px-2.5 py-0.5 rounded-lg border border-slate-700">
                            {doc.codigo}
                          </span>

                          {isMel && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                              <Plane className="w-3 h-3 text-purple-400" />
                              MEL (Minimum Equipment List)
                            </span>
                          )}

                          {doc.frota && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              Frota: {doc.frota}
                            </span>
                          )}

                          {doc.modeloAeronave && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                              {doc.modeloAeronave}
                            </span>
                          )}

                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-amber-300 border border-amber-500/20">
                            {doc.clienteNome || doc.proprietarioCessor || 'Empresa Cliente'}
                          </span>
                        </div>

                        <h3 className="text-sm font-semibold text-slate-200">
                          {doc.titulo}
                        </h3>
                        {doc.observacoesAplicabilidade && (
                          <p className="text-[11px] text-slate-400 italic">
                            Aplicabilidade: {doc.observacoesAplicabilidade}
                          </p>
                        )}
                      </div>

                      {/* Botões de Ações Rápidas */}
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenFilePreview && doc.arquivoUrl && (
                          <button
                            onClick={() => onOpenFilePreview(doc)}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                            title="Visualizar documento arquivado"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ver Arquivo</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleOpenCobranca(doc)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Cobrar / Interagir</span>
                        </button>

                        <button
                          onClick={() => handleOpenRecebimento(doc)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Registrar Recebimento</span>
                        </button>

                        {doc.situacaoRecebimento === 'AGUARDANDO_CONFERENCIA' && (
                          <button
                            onClick={() => handleOpenConferencia(doc)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <FileCheck className="w-3.5 h-3.5" />
                            <span>Conferir Técnico</span>
                          </button>
                        )}

                        {sol && sol.status !== 'SOLICITACAO_ENCERRADA' && (
                          <button
                            onClick={() => handleEncerrarSolicitacao(doc)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs transition-colors cursor-pointer"
                            title="Encerrar solicitação"
                          >
                            Encerrar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Barra de Status Segregada: Situação Documental vs Situação de Recebimento vs Cobrança */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-800/80 text-xs">
                      {/* Situação Documental */}
                      <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-1">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                          Situação Documental (Vigência)
                        </span>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-300">Oficial: <strong className="text-white">{revOficial}</strong></span>
                          <span className="text-slate-300">Recebida: <strong className="text-white">{revRecebida}</strong></span>
                        </div>
                        <div className="mt-1">
                          {comp.status === 'CONFORME_VIGENTE' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              Revisão Conforme
                            </span>
                          )}
                          {comp.status === 'RECEBIDO_DESATUALIZADO' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-rose-400 font-bold">
                              <AlertTriangle className="w-3 h-3" />
                              Recebido Desatualizado
                            </span>
                          )}
                          {comp.status === 'RECEBIDO_POSTERIOR' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-indigo-400 font-semibold">
                              <Info className="w-3 h-3" />
                              Nova Revisão Detectada
                            </span>
                          )}
                          {comp.status === 'ANALISE_MANUAL_OBRIGATORIA' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-bold">
                              <ShieldAlert className="w-3 h-3" />
                              Análise Manual Obrigatória
                            </span>
                          )}
                          {comp.status === 'REVISAO_NAO_CONFIRMADA' && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Clock className="w-3 h-3" />
                              Pendente Confirmação
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Situação de Recebimento */}
                      <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-1">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                          Situação de Recebimento (Arquivo)
                        </span>
                        <div>
                          {doc.situacaoRecebimento === 'CONFERIDO_ACEITO' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Conferido e Aceito
                            </span>
                          ) : doc.situacaoRecebimento === 'AGUARDANDO_CONFERENCIA' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              <Clock className="w-3.5 h-3.5" />
                              Aguardando Conferência SGQ
                            </span>
                          ) : doc.situacaoRecebimento === 'RECEBIDO_COM_PENDENCIA' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Com Pendência Técnica
                            </span>
                          ) : doc.situacaoRecebimento === 'SOLICITADO' || doc.situacaoRecebimento === 'AGUARDANDO_RETORNO' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              <Clock className="w-3.5 h-3.5" />
                              Solicitado à Empresa
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                              Pendente de Solicitação
                            </span>
                          )}
                        </div>
                        {doc.dataRecebimento && (
                          <span className="text-[10px] text-slate-400 block">
                            Recebido em: {doc.dataRecebimento}
                          </span>
                        )}
                        {doc.conferidoPorNome && (
                          <span className="text-[10px] text-slate-400 block truncate" title={doc.parecerConferencia}>
                            Conferido por: {doc.conferidoPorNome}
                          </span>
                        )}
                      </div>

                      {/* Situação da Solicitação e Cobrança */}
                      <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-1">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                          Cobrança & Solicitação
                        </span>
                        <div className="flex items-center gap-2">
                          {atrasada ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              <AlertTriangle className="w-3 h-3" />
                              Prazo Ultrapassado
                            </span>
                          ) : sol ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              {sol.status}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">Sem solicitação ativa</span>
                          )}
                        </div>
                        {sol?.prazoRetornoData && (
                          <span className="text-[10px] text-slate-400 block">
                            Prazo combinado: {sol.prazoRetornoData}
                          </span>
                        )}
                        {sol?.dataUltimaInteracao && (
                          <span className="text-[10px] text-slate-500 block">
                            Última interação: {new Date(sol.dataUltimaInteracao).toLocaleDateString('pt-BR')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. ABA 2: VISÃO POR EMPRESA & MÚLTIPLAS MELS                               */}
      {/* ========================================================================= */}
      {activeTab === 'empresas' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-400" />
              Selecione uma Empresa para Gestão Isolada de Frotas e Múltiplas MELs
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {clientes.map((cli) => {
                const cliDocs = documentos.filter((d) => d.clienteId === cli.id || d.clienteNome === cli.nome);
                const cliMels = cliDocs.filter((d) => d.tipoDocumentalTecnico === 'MEL' || d.codigo.toUpperCase().includes('MEL'));
                const isSelected = selectedClienteId === cli.id;

                return (
                  <button
                    key={cli.id}
                    onClick={() => setSelectedClienteId(cli.id)}
                    className={`p-4 rounded-xl text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-sky-500/15 border-sky-500/50 shadow-md ring-1 ring-sky-500/30'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-sky-400">{cli.codigo}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {cliDocs.length} docs
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-white mt-1 truncate">{cli.nome}</h4>
                    <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-400">
                      <Plane className="w-3.5 h-3.5 text-purple-400" />
                      <span>{cliMels.length} MELs registradas</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destaque das Múltiplas MELs da Empresa Selecionada */}
          {selectedClienteId !== 'TODAS' && (
            <div className="space-y-4">
              <div className="bg-purple-950/20 border border-purple-500/30 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Plane className="w-5 h-5 text-purple-400" />
                    <h3 className="text-sm font-bold text-white">
                      Múltiplas MELs (Minimum Equipment Lists) da Empresa Selecionada
                    </h3>
                  </div>
                  <span className="text-xs text-purple-300">
                    Controle estritamente individualizado por Frota / Aplicação
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Conforme a regulamentação aeronáutica, um mesmo operador possui MELs específicas para cada frota e configuração.
                  No QualyQuest, a atualização da MEL de uma frota jamais sobrescreve os dados, revisões ou cobranças das outras.
                </p>
              </div>

              {/* Lista de MELs desta Empresa */}
              {(() => {
                const melsDaEmpresa = docsClientes.filter(
                  (d) =>
                    (d.clienteId === selectedClienteId || d.clienteNome === selectedClienteId) &&
                    (d.tipoDocumentalTecnico === 'MEL' || d.codigo.toUpperCase().includes('MEL'))
                );

                if (melsDaEmpresa.length === 0) {
                  return (
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400 text-xs">
                      Nenhuma MEL cadastrada para esta empresa. Clique em "Nova MEL / Manual de Frota" para cadastrar.
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {melsDaEmpresa.map((mel) => {
                      const sol = getSolicitacaoDoc(mel.id);
                      const revOficial = mel.numeroRevisao || mel.revisaoOficialReferencia || mel.revisaoVigenteNumero || 'N/D';
                      const revRec = mel.revisaoRecebida || 'Pendente';
                      const comp = compararRevisaoRecebidaComReferencia(revOficial, mel.revisaoRecebida);

                      return (
                        <div
                          key={mel.id}
                          className="bg-slate-900 border border-purple-500/20 rounded-2xl p-5 space-y-3 shadow-md"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-white bg-purple-950/60 px-2.5 py-0.5 rounded border border-purple-500/30">
                                  {mel.codigo}
                                </span>
                                <span className="text-xs font-bold text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20">
                                  Frota: {mel.frota || 'Geral'}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-white mt-1.5">{mel.titulo}</h4>
                              {mel.modeloAeronave && (
                                <span className="text-[11px] text-slate-400 block">
                                  Modelo: {mel.modeloAeronave}
                                </span>
                              )}
                            </div>

                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                              ID: {mel.id.substring(0, 10)}...
                            </span>
                          </div>

                          <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs space-y-1.5">
                            <div className="flex justify-between">
                              <span className="text-slate-400">Revisão Oficial:</span>
                              <strong className="text-white">{revOficial}</strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">Revisão Recebida:</span>
                              <strong className="text-white">{revRec}</strong>
                            </div>
                            <div className="flex justify-between pt-1 border-t border-slate-800">
                              <span className="text-slate-400">Situação:</span>
                              <span
                                className={`font-semibold ${
                                  comp.status === 'CONFORME_VIGENTE'
                                    ? 'text-emerald-400'
                                    : comp.status === 'RECEBIDO_DESATUALIZADO'
                                    ? 'text-rose-400'
                                    : 'text-amber-400'
                                }`}
                              >
                                {comp.detalhes}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button
                              onClick={() => handleOpenCobranca(mel)}
                              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Cobrar esta MEL</span>
                            </button>
                            <button
                              onClick={() => handleOpenRecebimento(mel)}
                              className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Receber Revisão</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. ABA 3: PLANILHA OFICIAL F 001-02-1 (6 COLUNAS)                         */}
      {/* ========================================================================= */}
      {activeTab === 'planilha-f001' && (
        <div className="space-y-6">
          {/* Header e Métricas da Planilha */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    FORMULÁRIO F 001-02-1
                  </span>
                  <span className="text-xs text-slate-400">
                    Controle de Documentações Normativas / Manuais Técnicos Controlados
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1 flex items-center gap-2">
                  <Table className="w-5 h-5 text-emerald-400" />
                  Planilha Oficial de Publicações Técnicas (Estrutura de 6 Colunas)
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                  Espelho fiel do formulário oficial com desdobramento inteligente: <strong>Publicação</strong>, <strong>Título</strong>, <strong>Proprietário</strong> (Fabricante/Autoridade), <strong>Cessor</strong> (Operador da frota), <strong>Revisão</strong> e <strong>Data da revisão</strong>, com mapeamento automático de <strong>Frota/Aplicação</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleExportarPlanilhaF001}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-emerald-950/40 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{f001ExportSuccess ? 'Exportado com Sucesso!' : 'Exportar Planilha (.xlsx)'}</span>
                </button>
                <button
                  onClick={() => setActiveTab('matriz-multi-cessor')}
                  className="px-4 py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/40 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-purple-400" />
                  <span>Ver Matriz Multi-Cessor</span>
                </button>
              </div>
            </div>

            {/* Badges de Resumo Técnico */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Total de Itens</span>
                <span className="text-xl font-bold text-white">{catalogoF001.length}</span>
                <span className="text-[10px] text-slate-500 block">
                  {usandoRegistroCanonico
                    ? `do registro canônico (legado: ${conferenciaUnificacao.totalLegado}, só no legado: ${conferenciaUnificacao.soNoLegado.length}, divergentes: ${conferenciaUnificacao.divergentes.length})`
                    : 'legado — registro canônico vazio'}
                </span>
              </div>
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Filtrados</span>
                <span className="text-xl font-bold text-emerald-400">{catalogoF001Filtrado.length}</span>
                <span className="text-[10px] text-slate-500 block">em exibição na grade</span>
              </div>
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Cessores Distintos</span>
                <span className="text-xl font-bold text-purple-400">{f001Cessores.length}</span>
                <span className="text-[10px] text-slate-500 block truncate" title={f001Cessores.join(', ')}>
                  {f001Cessores.slice(0, 5).join(', ')}...
                </span>
              </div>
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Frotas / Aplicações</span>
                <span className="text-xl font-bold text-sky-400">{f001Frotas.length}</span>
                <span className="text-[10px] text-slate-500 block">modelos aeronáuticos</span>
              </div>
            </div>
          </div>

          {/* Filtros da Planilha F 001 */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  value={f001SearchTerm}
                  onChange={(e) => setF001SearchTerm(e.target.value)}
                  placeholder="Filtrar por publicação (ex: AMM, AIPC), título, cessor (ex: EUR, KAT, MWM), frota..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={f001SelectedCessor}
                  onChange={(e) => setF001SelectedCessor(e.target.value)}
                  className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
                >
                  <option value="TODOS">Todos os Cessores</option>
                  {f001Cessores.map((cess) => (
                    <option key={cess} value={cess}>
                      Cessor: {cess}
                    </option>
                  ))}
                </select>

                <select
                  value={f001SelectedProprietario}
                  onChange={(e) => setF001SelectedProprietario(e.target.value)}
                  className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
                >
                  <option value="TODOS">Todos os Proprietários (OEM)</option>
                  {f001Proprietarios.map((prop) => (
                    <option key={prop} value={prop}>
                      Proprietário: {prop}
                    </option>
                  ))}
                </select>

                <select
                  value={f001SelectedFrota}
                  onChange={(e) => setF001SelectedFrota(e.target.value)}
                  className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
                >
                  <option value="TODAS">Todas as Frotas</option>
                  {f001Frotas.map((frota) => (
                    <option key={frota} value={frota}>
                      Frota: {frota}
                    </option>
                  ))}
                </select>

                <select
                  value={f001SelectedTipoPub}
                  onChange={(e) => setF001SelectedTipoPub(e.target.value)}
                  className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
                >
                  <option value="TODOS">Todos os Tipos de Documento</option>
                  <option value="MANUAIS">Manuais Técnicos (AMM, AIPC, SRM, etc.)</option>
                  <option value="FORMULARIOS">Formulários SGQ (F 001)</option>
                  <option value="PROCEDIMENTOS">Procedimentos Operacionais (P 001)</option>
                  <option value="INSTRUCOES">Instruções de Trabalho (I 001)</option>
                  <option value="REGULAMENTACAO">Regulamentação (RBAC / IS ANAC)</option>
                </select>

                {(f001SearchTerm || f001SelectedCessor !== 'TODOS' || f001SelectedProprietario !== 'TODOS' || f001SelectedFrota !== 'TODAS' || f001SelectedTipoPub !== 'TODOS') && (
                  <button
                    onClick={() => {
                      setF001SearchTerm('');
                      setF001SelectedCessor('TODOS');
                      setF001SelectedProprietario('TODOS');
                      setF001SelectedFrota('TODAS');
                      setF001SelectedTipoPub('TODOS');
                    }}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs text-slate-300 font-semibold"
                  >
                    Limpar Filtros
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Tabela Tabular das 6 Colunas Oficiais */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 bg-slate-950/40 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300">
                Grade de Publicações Técnicas ({catalogoF001Filtrado.length} registros)
              </span>
              <span className="text-[11px] text-slate-400">
                Colunas oficiais do Formulário F 001-02-1 aprovado pela Diretoria Técnica
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold bg-slate-950/60 uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3 w-12 text-center">#</th>
                    <th className="py-3 px-3 w-28">1. Publicação</th>
                    <th className="py-3 px-4 min-w-[280px]">2. Título da Publicação</th>
                    <th className="py-3 px-3 w-32">3. Proprietário</th>
                    <th className="py-3 px-3 w-28">4. Cessor</th>
                    <th className="py-3 px-3 w-32 text-center">5. Revisão</th>
                    <th className="py-3 px-3 w-32 text-center">6. Data da Revisão</th>
                    <th className="py-3 px-4 w-44">Frota / Aplicação</th>
                    <th className="py-3 px-3 w-24 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {catalogoF001Filtrado.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500 text-xs">
                        Nenhuma publicação localizada com os filtros informados.
                      </td>
                    </tr>
                  ) : (
                    catalogoF001Filtrado.map((item, idx) => {
                      const isMultiCessorPub = ['AMM', 'AIPC', 'SRM', 'FIM', 'WDM', 'MPD', 'NDT', 'SSM', 'SWPM', 'CDL', 'DDG', 'DTR', 'WBM', 'MGM', 'MEL'].includes(item.publicacao);
                      const isImpacto = item.cessor === 'IMPACTO';
                      const isAnac = item.cessor === 'ANAC';

                      return (
                        <tr key={item.id || idx} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-3 text-center text-slate-500 font-mono text-[11px]">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono font-bold text-white bg-slate-800 px-2 py-0.5 rounded border border-slate-700 inline-block">
                              {item.publicacao}
                            </span>
                            {isMultiCessorPub && (
                              <span className="block mt-1 text-[9px] text-purple-400 font-semibold" title="Esta publicação possui versões em diferentes cessores">
                                Multi-Cessor
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-200 font-medium">
                            <div>{item.titulo}</div>
                            {item.proprietarioCessor && item.proprietarioCessor !== item.cessor && (
                              <span className="text-[10px] text-slate-500 block mt-0.5">
                                Ref. Formulário: {item.proprietarioCessor}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              item.proprietario === 'BOEING'
                                ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                : item.proprietario === 'AIRBUS'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : item.proprietario === 'ANAC'
                                ? 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}>
                              {item.proprietario}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                              item.cessor === 'EUR'
                                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                                : item.cessor === 'KAT'
                                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                                : item.cessor === 'BAC'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : item.cessor === 'MWM'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : item.cessor === 'CMA'
                                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                                : isAnac
                                ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}>
                              {item.cessor}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="font-mono font-bold text-emerald-400 bg-emerald-950/40 px-2.5 py-0.5 rounded border border-emerald-500/30 inline-block">
                              {item.revisao || 'Rev. 00'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-slate-300">
                            {item.dataRevisao || <span className="text-slate-500 italic">Não informado</span>}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800/80 text-slate-300 border border-slate-700/80 inline-block">
                              {item.frota || 'Geral'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => handleOpenEditF001(item)}
                              className="px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Editar este registro de publicação"
                            >
                              <Edit3 className="w-3 h-3 text-indigo-300" />
                              <span>Editar</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. ABA 4: MATRIZ MULTI-CESSOR & FROTAS                                    */}
      {/* ========================================================================= */}
      {activeTab === 'matriz-multi-cessor' && (
        <div className="space-y-6">
          {/* Banner Conceitual Aeronáutico */}
          <div className="bg-gradient-to-r from-purple-950/40 via-slate-900 to-slate-900 border border-purple-500/30 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    CONTROLE COMPARATIVO DE ACERVO
                  </span>
                  <span className="text-xs text-purple-200">
                    Mapeamento de Publicações Técnicas Compartilhadas entre Frotas
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-purple-400" />
                  Matriz Multi-Cessor: O Mesmo Manual em Cessores e Frotas Distintas
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                  Na manutenção aeronáutica (RBAC 145), publicações de fabricante com a mesma sigla (ex: <strong>AMM</strong>, <strong>AIPC</strong>, <strong>SRM</strong>, <strong>FIM</strong>) possuem revisões, datas e números de peça específicos para cada <strong>Cessor (Operador da Frota)</strong>. O QualyQuest SGQ garante que a revisão de uma operadora nunca contamine ou sobrescreva os registros de outra.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setActiveTab('planilha-f001')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Table className="w-4 h-4 text-emerald-400" />
                  <span>Ver Planilha F 001-02-1</span>
                </button>
              </div>
            </div>

            {/* Dicionário Visual dos Cessores Ativos */}
            <div className="p-4 bg-slate-950/70 border border-purple-500/20 rounded-xl space-y-2">
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                Operadoras & Cessores Homologados na Frota Impacto MRO:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/30">
                  <div className="font-mono font-bold text-emerald-300">MWM</div>
                  <div className="text-[11px] text-white font-medium">Modern Logistics</div>
                  <div className="text-[10px] text-slate-400">Boeing 737-800BCF</div>
                </div>
                <div className="p-2.5 rounded-lg bg-blue-950/20 border border-blue-500/30">
                  <div className="font-mono font-bold text-blue-300">EUR</div>
                  <div className="text-[11px] text-white font-medium">EuroAtlantic Airways</div>
                  <div className="text-[10px] text-slate-400">B767-300 / B777-200 / A330</div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-500/30">
                  <div className="font-mono font-bold text-amber-300">BAC</div>
                  <div className="text-[11px] text-white font-medium">Braspress Transportes</div>
                  <div className="text-[10px] text-slate-400">Boeing 737-400</div>
                </div>
                <div className="p-2.5 rounded-lg bg-purple-950/20 border border-purple-500/30">
                  <div className="font-mono font-bold text-purple-300">KAT</div>
                  <div className="text-[11px] text-white font-medium">Kalitta Air</div>
                  <div className="text-[10px] text-slate-400">Boeing 747-400 / B777</div>
                </div>
                <div className="p-2.5 rounded-lg bg-indigo-950/20 border border-indigo-500/30">
                  <div className="font-mono font-bold text-indigo-300">CMA</div>
                  <div className="text-[11px] text-white font-medium">CMA CGM Air Cargo</div>
                  <div className="text-[10px] text-slate-400">Boeing 777F</div>
                </div>
              </div>
            </div>
          </div>

          {/* Filtros da Matriz Multi-Cessor */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                value={matrizSearchTerm}
                onChange={(e) => setMatrizSearchTerm(e.target.value)}
                placeholder="Buscar manual na matriz (ex: AMM, AIPC, SRM, B777, EUR, KAT)..."
                className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-purple-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={matrizSelectedCessor}
                onChange={(e) => setMatrizSelectedCessor(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-hidden"
              >
                <option value="TODOS">Todos os Cessores da Matriz</option>
                {f001Cessores.filter((c) => ['MWM', 'EUR', 'BAC', 'KAT', 'CMA', 'MODERN'].includes(c)).map((cess) => (
                  <option key={cess} value={cess}>
                    Cessor: {cess}
                  </option>
                ))}
              </select>

              {/* Seletor de Modo de Visualização: Cards vs Tabela */}
              <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setMatrizViewMode('cards')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    matrizViewMode === 'cards'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Visualizar em cards detalhados por aplicação"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMatrizViewMode('tabela')}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    matrizViewMode === 'tabela'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Visualizar em grade comparativa tabular"
                >
                  <Table className="w-3.5 h-3.5" />
                  <span>Tabela</span>
                </button>
              </div>

              {(matrizSearchTerm || matrizSelectedCessor !== 'TODOS') && (
                <button
                  onClick={() => {
                    setMatrizSearchTerm('');
                    setMatrizSelectedCessor('TODOS');
                  }}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs text-slate-300 font-semibold"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          {/* Lista de Manuais Multi-Cessor Agrupados */}
          <div className="space-y-4">
            {matrizMultiCessorFiltrada.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-500 text-xs">
                Nenhum grupo de manual localizado com os filtros selecionados.
              </div>
            ) : (
              matrizMultiCessorFiltrada.map((grupo) => {
                const isExpanded = expandedManualGroup === grupo.publicacao || expandedManualGroup === null;

                return (
                  <div
                    key={grupo.publicacao}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-purple-500/40 transition-all space-y-4 shadow-md"
                  >
                    {/* Header do Grupo de Publicação */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-base font-bold text-white bg-purple-950/70 px-3 py-1 rounded-xl border border-purple-500/40">
                          {grupo.publicacao}
                        </span>
                        <div>
                          <h4 className="text-sm font-bold text-white">
                            {grupo.publicacao === 'AMM'
                              ? 'Aircraft Maintenance Manual (Manual de Manutenção de Aeronaves)'
                              : grupo.publicacao === 'AIPC'
                              ? 'Aircraft Illustrated Parts Catalog (Catálogo Ilustrado de Peças)'
                              : grupo.publicacao === 'SRM'
                              ? 'Structural Repair Manual (Manual de Reparos Estruturais)'
                              : grupo.publicacao === 'FIM'
                              ? 'Fault Isolation Manual (Manual de Isolamento de Falhas)'
                              : grupo.publicacao === 'SSM'
                              ? 'System Schematic Manual (Esquemáticos de Sistemas)'
                              : grupo.publicacao === 'WDM'
                              ? 'Wiring Diagram Manual (Diagramas de Fiação Elétrica)'
                              : grupo.publicacao === 'MPD'
                              ? 'Maintenance Planning Document (Documento de Planejamento da Manutenção)'
                              : grupo.publicacao === 'NDT'
                              ? 'Non-Destructive Test Manual (Ensaios Não-Destrutivos)'
                              : grupo.publicacao === 'SWPM'
                              ? 'Standard Wiring Practices Manual'
                              : grupo.itens[0]?.titulo || grupo.publicacao}
                          </h4>
                          <span className="text-[11px] text-slate-400">
                            Manual presente em <strong>{grupo.cessoresUnicos.length}</strong> operadoras/cessores diferentes com frotas distintas ({grupo.itens.length} aplicações controladas)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {grupo.cessoresUnicos.map((cess) => (
                            <span
                              key={cess}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                                cess === 'EUR'
                                  ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                                  : cess === 'KAT'
                                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                                  : cess === 'BAC'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                  : cess === 'MWM'
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : cess === 'CMA'
                                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                                  : 'bg-slate-800 text-slate-300 border-slate-700'
                              }`}
                            >
                              {cess}
                            </span>
                          ))}
                        </div>

                        <button
                          onClick={() =>
                            setExpandedManualGroup(expandedManualGroup === grupo.publicacao ? '' : grupo.publicacao)
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                        >
                          {isExpanded ? 'Recolher' : 'Expandir'}
                        </button>
                      </div>
                    </div>

                    {/* Exibição das Aplicações deste Manual */}
                    {isExpanded && (
                      <>
                        {/* Modo 1: Cards por Aplicação (Individualmente Editáveis) */}
                        {matrizViewMode === 'cards' ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {grupo.itens.map((instancia, instIdx) => {
                              const dataRev = instancia.dataRevisao || null;

                              return (
                                <div
                                  key={instancia.id || instIdx}
                                  className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3 hover:border-purple-500/40 transition-all shadow-xs"
                                >
                                  <div className="space-y-2.5">
                                    {/* Top Bar do Card */}
                                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${
                                          instancia.cessor === 'EUR'
                                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                                            : instancia.cessor === 'KAT'
                                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                                            : instancia.cessor === 'BAC'
                                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                            : instancia.cessor === 'MWM'
                                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                            : instancia.cessor === 'CMA'
                                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                                            : 'bg-slate-800 text-slate-300 border-slate-700'
                                        }`}>
                                          {instancia.cessor}
                                        </span>
                                        <span className="text-xs font-semibold text-white truncate max-w-[140px]">
                                          {instancia.frota || 'Geral'}
                                        </span>
                                      </div>

                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                                        <Check className="w-3 h-3 text-emerald-400" />
                                        {instancia.situacaoDocumental || 'Vigente'}
                                      </span>
                                    </div>

                                    {/* Título & P/N */}
                                    <div>
                                      <h5 className="text-xs font-bold text-slate-200 leading-snug">
                                        {instancia.titulo}
                                      </h5>
                                      <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                                        P/N & Ref: {instancia.proprietarioCessor || `${instancia.proprietario} (${instancia.cessor})`}
                                      </span>
                                    </div>

                                    {/* Grid de Metadados Segregados */}
                                    <div className="grid grid-cols-2 gap-2 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 text-[11px]">
                                      <div>
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Revisão Vigente:</span>
                                        <span className="font-mono font-bold text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/30 inline-block mt-0.5">
                                          {instancia.revisao || 'Rev. 00'}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Data da Revisão:</span>
                                        <span className="font-mono font-semibold text-slate-200 flex items-center gap-1 mt-0.5">
                                          <Calendar className="w-3 h-3 text-purple-400 shrink-0" />
                                          {dataRev ? dataRev : <span className="text-slate-500 font-normal italic">Não informado</span>}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Proprietário OEM:</span>
                                        <span className="font-medium text-slate-300 mt-0.5 block truncate">{instancia.proprietario || 'OEM'}</span>
                                      </div>
                                      <div>
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Recebimento:</span>
                                        <span className="text-[10px] font-medium text-blue-300 mt-0.5 block truncate">{instancia.situacaoRecebimento || 'Conferido'}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Botão de Edição Individual */}
                                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      {instancia.publicacao} • {instancia.cessor}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditF001(instancia)}
                                      className="px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-200 border border-purple-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                                      title="Editar metadados desta aplicação específica"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 text-purple-400" />
                                      <span>Editar registro</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          /* Modo 2: Grade Comparativa Tabular */
                          <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950/60">
                            <table className="w-full text-xs text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-800 text-slate-400 font-bold bg-slate-900/80 text-[10px] uppercase tracking-wider">
                                  <th className="py-2.5 px-3 w-28">Cessor (Operador)</th>
                                  <th className="py-2.5 px-3 w-40">Frota da Empresa</th>
                                  <th className="py-2.5 px-4">Título Específico & Código do Fabricante (P/N)</th>
                                  <th className="py-2.5 px-3 w-28 text-center">Revisão Vigente</th>
                                  <th className="py-2.5 px-3 w-32 text-center">Data da Revisão</th>
                                  <th className="py-2.5 px-3 w-28">Proprietário OEM</th>
                                  <th className="py-2.5 px-3 w-32 text-center">Status no SGQ</th>
                                  <th className="py-2.5 px-3 w-24 text-right">Ações</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/50">
                                {grupo.itens.map((instancia, instIdx) => (
                                  <tr key={instancia.id || instIdx} className="hover:bg-slate-800/30">
                                    <td className="py-3 px-3">
                                      <span className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border inline-block ${
                                        instancia.cessor === 'EUR'
                                          ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                                          : instancia.cessor === 'KAT'
                                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                                          : instancia.cessor === 'BAC'
                                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                          : instancia.cessor === 'MWM'
                                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                          : instancia.cessor === 'CMA'
                                          ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                                          : 'bg-slate-800 text-slate-300 border-slate-700'
                                      }`}>
                                        {instancia.cessor}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 font-semibold text-white">
                                      {instancia.frota || 'Geral'}
                                    </td>
                                    <td className="py-3 px-4 text-slate-300">
                                      <div>{instancia.titulo}</div>
                                      <span className="text-[10px] text-slate-500 block font-mono mt-0.5">
                                        Ref: {instancia.proprietarioCessor || `${instancia.proprietario} (${instancia.cessor})`}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 text-center">
                                      <span className="font-mono font-bold text-emerald-400 bg-emerald-950/40 px-2.5 py-0.5 rounded border border-emerald-500/30 inline-block">
                                        {instancia.revisao || 'Rev. 00'}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 text-center font-mono text-slate-300">
                                      {instancia.dataRevisao || <span className="text-slate-500 italic">Não informado</span>}
                                    </td>
                                    <td className="py-3 px-3 font-medium text-slate-400">
                                      {instancia.proprietario || 'OEM'}
                                    </td>
                                    <td className="py-3 px-3 text-center">
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                                        <Check className="w-3 h-3 text-emerald-400" />
                                        {instancia.situacaoDocumental || 'Homologado'}
                                      </span>
                                    </td>
                                    <td className="py-3 px-3 text-right">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditF001(instancia)}
                                        className="px-2 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-200 border border-purple-500/40 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                        title="Editar este registro individual da matriz"
                                      >
                                        <Edit3 className="w-3 h-3 text-purple-400" />
                                        <span>Editar</span>
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. ABA 5: SOLICITAÇÕES & HISTÓRICO DE COBRANÇAS                           */}
      {/* ========================================================================= */}
      {activeTab === 'cobrancas' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-400" />
              Painel de Solicitações e Histórico Completo de Interações
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Cada cobrança é registrada com data, responsável, canal utilizado e resultado da ação, sem sobrescrever registros históricos anteriores.
            </p>
          </div>

          {solicitacoes.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 text-xs">
              Nenhuma solicitação de revisão registrada no sistema.
            </div>
          ) : (
            <div className="space-y-3">
              {solicitacoes.map((sol) => {
                const atrasada = verificarAtrasoPrazoSolicitacao(sol);

                return (
                  <div
                    key={sol.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-white bg-slate-800 px-2.5 py-0.5 rounded border border-slate-700">
                            {sol.documentoCodigo}
                          </span>
                          <span className="text-xs font-semibold text-amber-300">
                            {sol.clienteNome}
                          </span>
                          {sol.frota && (
                            <span className="text-xs text-sky-400 bg-sky-950/60 px-2 py-0.5 rounded border border-sky-500/20">
                              Frota: {sol.frota}
                            </span>
                          )}
                          {atrasada && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              Prazo Ultrapassado
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-white mt-1">{sol.documentoTitulo}</h4>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-400">Prazo Acordado:</span>
                        <strong className={atrasada ? 'text-rose-400' : 'text-slate-200'}>
                          {sol.prazoRetornoData || sol.dataLimiteResposta || 'Não especificado'}
                        </strong>
                      </div>
                    </div>

                    {/* Histórico de Interações */}
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 space-y-2">
                      <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Histórico de Interações e Cobranças ({sol.historicoCobrancas?.length || 0})
                      </h5>

                      {(!sol.historicoCobrancas || sol.historicoCobrancas.length === 0) ? (
                        <p className="text-xs text-slate-500 italic">
                          Solicitação gerada sem interações subsequentes registradas.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {sol.historicoCobrancas.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="text-xs p-2.5 bg-slate-900 border border-slate-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-slate-200">
                                    Canal: {item.contatoCanal}
                                  </span>
                                  <span className="text-[10px] px-2 py-0.2 rounded bg-slate-800 text-sky-300">
                                    {item.resultadoAcao}
                                  </span>
                                </div>
                                {item.observacao && (
                                  <p className="text-[11px] text-slate-400">{item.observacao}</p>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 sm:text-right shrink-0">
                                <div>{new Date(item.data).toLocaleString('pt-BR')}</div>
                                <div>Por: {item.responsavelNome}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. ABA 4: RELATÓRIO EXECUTIVO DA QUALIDADE                                */}
      {/* ========================================================================= */}
      {activeTab === 'relatorio' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-sky-400" />
                  Relatório de Controle Documental por Empresa e Frota
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Métricas em tempo real geradas estritamente com base nos registros persistidos.
                </p>
              </div>

              <button
                onClick={() => {
                  const headers = ['Empresa', 'Total Docs', 'MELs', 'Pendentes', 'Aguardando Conf.', 'Desatualizados', 'Cobrancas Atrasadas'];
                  const rows = Object.values(metricas.distribuicaoPorEmpresa).map((d: any) => [
                    `"${d.clienteNome}"`,
                    d.totalDocs,
                    d.melsCount,
                    d.pendentes,
                    d.aguardandoConferencia,
                    d.desatualizados,
                    d.cobrancasAtrasadas,
                  ]);
                  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `relatorio_documental_empresas_${new Date().toISOString().split('T')[0]}.csv`;
                  a.click();
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exportar CSV</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold">
                    <th className="py-3 px-3">Empresa / Operador</th>
                    <th className="py-3 px-3 text-center">Total Docs</th>
                    <th className="py-3 px-3 text-center">MELs Controladas</th>
                    <th className="py-3 px-3 text-center">Pendentes Envio</th>
                    <th className="py-3 px-3 text-center">Aguardando Conferência</th>
                    <th className="py-3 px-3 text-center">Desatualizados</th>
                    <th className="py-3 px-3 text-center">Cobranças Atrasadas</th>
                    <th className="py-3 px-3 text-right">Última Interação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {Object.entries(metricas.distribuicaoPorEmpresa)
                    .filter(([_, d]: [string, any]) => d.totalDocs > 0)
                    .map(([empId, d]: [string, any]) => (
                      <tr key={empId} className="hover:bg-slate-800/30">
                        <td className="py-3 px-3 font-semibold text-white">
                          {d.clienteNome}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-200">
                          {d.totalDocs}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-purple-400">
                          {d.melsCount}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {d.pendentes > 0 ? (
                            <span className="font-bold text-amber-400">{d.pendentes}</span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {d.aguardandoConferencia > 0 ? (
                            <span className="font-bold text-indigo-400">{d.aguardandoConferencia}</span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {d.desatualizados > 0 ? (
                            <span className="font-bold text-rose-400">{d.desatualizados}</span>
                          ) : (
                            <span className="text-emerald-400 font-semibold">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {d.cobrancasAtrasadas > 0 ? (
                            <span className="font-bold text-rose-400">{d.cobrancasAtrasadas}</span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-400">
                          {d.ultimaInteracao
                            ? new Date(d.ultimaInteracao).toLocaleDateString('pt-BR')
                            : '—'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL DE REGISTRO DE COBRANÇA / INTERAÇÃO                              */}
      {/* ========================================================================= */}
      {isCobrancaModalOpen && selectedDocForCobranca && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Registrar Cobrança: {selectedDocForCobranca.codigo}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Empresa: {selectedDocForCobranca.clienteNome} | Frota: {selectedDocForCobranca.frota || 'Geral'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCobrancaModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2.5 py-1 rounded-lg bg-slate-800"
              >
                Fechar
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Opções da Interação */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold mb-1">Canal de Contato Utilizado:</label>
                  <select
                    value={cobrancaCanal}
                    onChange={(e) => setCobrancaCanal(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  >
                    <option value="EMAIL">E-mail Oficial</option>
                    <option value="PORTAL">Portal do Operador / Fabricante</option>
                    <option value="TELEFONE">Contato Telefônico</option>
                    <option value="WHATSAPP">WhatsApp Corporativo</option>
                    <option value="REUNIAO">Reunião Técnica / Alinhamento</option>
                    <option value="OUTRO">Outro Canal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold mb-1">Resultado da Ação:</label>
                  <select
                    value={cobrancaResultado}
                    onChange={(e) => setCobrancaResultado(e.target.value as any)}
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  >
                    <option value="MENSAGEM_ENVIADA">Mensagem / Notificação Enviada</option>
                    <option value="CONTATO_REALIZADO">Contato Realizado com Sucesso</option>
                    <option value="PROMESSA_ENVIO">Promessa de Envio pela Empresa</option>
                    <option value="ARQUIVO_RECEBIDO">Arquivo Enviado pela Empresa</option>
                    <option value="SEM_RESPOSTA">Sem Retorno / Mensagem Pendente</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Nova Data Combinada para Retorno (se acordado):</label>
                <input
                  type="date"
                  value={cobrancaNovaData}
                  onChange={(e) => setCobrancaNovaData(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Observações e Resposta Recebida:</label>
                <textarea
                  value={cobrancaObservacao}
                  onChange={(e) => setCobrancaObservacao(e.target.value)}
                  rows={2}
                  placeholder="Ex: Contato com o Eng. Paulo da Atlas Air; informou que a MEL Rev. 14 será emitida na próxima semana..."
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              {/* Mensagem Pronta para Cópia Manual (Não finge envio) */}
              <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-sky-400" />
                    <span className="font-bold text-white">Preparar Mensagem de Cobrança:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCobrancaIdioma('PT')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${cobrancaIdioma === 'PT' ? 'bg-sky-500 text-white' : 'text-slate-400 bg-slate-800'}`}
                    >
                      PT
                    </button>
                    <button
                      type="button"
                      onClick={() => setCobrancaIdioma('EN')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${cobrancaIdioma === 'EN' ? 'bg-sky-500 text-white' : 'text-slate-400 bg-slate-800'}`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopiarMensagem(selectedDocForCobranca)}
                      className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedMsg ? 'Copiado!' : 'Copiar Texto'}</span>
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 font-mono bg-slate-900 p-3 rounded-lg border border-slate-800/80 max-h-36 overflow-y-auto whitespace-pre-wrap">
                  {prepararMensagemCobranca(selectedDocForCobranca, selectedSolicitacaoForCobranca, cobrancaIdioma).corpo}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCobrancaModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarInteracaoCobranca}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Salvar Registro de Cobrança</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL DE REGISTRO DE RECEBIMENTO DO DOCUMENTO                          */}
      {/* ========================================================================= */}
      {isRecebimentoModalOpen && selectedDocForRecebimento && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Download className="w-5 h-5 text-indigo-400" />
              Registrar Recebimento de Arquivo: {selectedDocForRecebimento.codigo}
            </h3>
            <p className="text-xs text-slate-400">
              O registro de recebimento altera a situação para "Aguardando Conferência" e preserva o histórico documental.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Número da Revisão Recebida no Arquivo:</label>
                <input
                  type="text"
                  value={recRevisao}
                  onChange={(e) => setRecRevisao(e.target.value)}
                  placeholder="Ex: Rev. 14, Emenda 09, Edição 2026"
                  required
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Data Efetiva do Recebimento:</label>
                <input
                  type="date"
                  value={recData}
                  onChange={(e) => setRecData(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Nome do Arquivo / Referência:</label>
                <input
                  type="text"
                  value={recArquivoNome}
                  onChange={(e) => setRecArquivoNome(e.target.value)}
                  placeholder="Ex: MEL_B737_AtlasAir_Rev14.pdf"
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsRecebimentoModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarRecebimento}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
              >
                Confirmar Recebimento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. MODAL DE CONFERÊNCIA TÉCNICA SGQ                                       */}
      {/* ========================================================================= */}
      {isConferenciaModalOpen && selectedDocForConferencia && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-emerald-400" />
              Conferência Técnica SGQ: {selectedDocForConferencia.codigo}
            </h3>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Revisão Declarada:</span>
                <strong className="text-white">{selectedDocForConferencia.revisaoRecebida || 'N/D'}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Frota / Aplicação:</span>
                <strong className="text-white">{selectedDocForConferencia.frota || 'Geral'}</strong>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Resultado da Conferência:</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-emerald-300 cursor-pointer">
                    <input
                      type="radio"
                      name="aprovado"
                      checked={confAprovado}
                      onChange={() => setConfAprovado(true)}
                    />
                    <span>Conferido e Aceito (Aprovado)</span>
                  </label>
                  <label className="flex items-center gap-2 text-rose-300 cursor-pointer">
                    <input
                      type="radio"
                      name="aprovado"
                      checked={!confAprovado}
                      onChange={() => setConfAprovado(false)}
                    />
                    <span>Recebido com Pendência (Rejeitado)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Revisão Final Confirmada:</label>
                <input
                  type="text"
                  value={confRevisaoFinal}
                  onChange={(e) => setConfRevisaoFinal(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Parecer Técnico Formal do Auditor/Responsável:</label>
                <textarea
                  value={confParecer}
                  onChange={(e) => setConfParecer(e.target.value)}
                  rows={3}
                  required
                  placeholder="Justifique a conformidade de acordo com LEP, assinaturas de aprovação e escopo da frota..."
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsConferenciaModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarConferencia}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                Concluir Conferência
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 10. MODAL DE CADASTRO DE NOVA MEL / MANUAL DE FROTA                       */}
      {/* ========================================================================= */}
      {isNovoDocModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-sky-400" />
                Cadastrar Novo Documento de Frota / MEL
              </h3>
              <button
                onClick={() => setIsNovoDocModalOpen(false)}
                className="text-slate-400 hover:text-white text-xs px-2.5 py-1 rounded-lg bg-slate-800"
              >
                Fechar
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const codigo = form.get('codigo') as string;
                const titulo = form.get('titulo') as string;
                const clienteId = form.get('clienteId') as string;
                const frota = form.get('frota') as string;
                const modeloAeronave = form.get('modeloAeronave') as string;
                const tipoDoc = form.get('tipoDoc') as any;
                const revInicial = form.get('revInicial') as string;
                const emissor = form.get('emissor') as string;
                const obs = form.get('observacoes') as string;

                const cliObj = clientes.find((c) => c.id === clienteId);
                const clienteNome = cliObj ? cliObj.nome : 'Empresa Atendida';

                const newDocId = `doc-frota-${Date.now()}`;
                const novoDoc: DocumentoControlado = {
                  id: newDocId,
                  organizationId,
                  codigo: codigo.trim(),
                  titulo: titulo.trim(),
                  categoria: 'DOCUMENTO_CLIENTE',
                  tipoOrigemDocumental: 'CLIENTE',
                  tipoDocumentalTecnico: tipoDoc,
                  clienteId: clienteId || undefined,
                  clienteNome,
                  frota: frota.trim() || undefined,
                  modeloAeronave: modeloAeronave.trim() || undefined,
                  emissor: emissor.trim() || clienteNome,
                  responsavelNome: currentUser?.displayName || 'Eng. Paulo Okubo',
                  numeroRevisao: revInicial.trim() || 'Rev. 01',
                  revisaoVigenteNumero: revInicial.trim() || 'Rev. 01',
                  situacaoRecebimento: 'PENDENTE_SOLICITACAO',
                  observacoesAplicabilidade: obs.trim() || undefined,
                  exigeEvidenciaLeitura: false,
                  aplicabilidadePadrao: {
                    statusDeterminacao: 'DETERMINADA',
                    clientes: [clienteNome],
                    frotas: frota ? [frota.trim()] : [],
                  },
                  statusGeral: 'ATIVO',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                };

                try {
                  await saveDocumentoControlado(organizationId, novoDoc, currentUser);
                  setIsNovoDocModalOpen(false);
                  showToast?.(`Documento "${codigo}" cadastrado com sucesso para a frota "${frota}" de ${clienteNome}!`);
                  onRefresh?.();
                } catch (err: any) {
                  alert(`Erro ao cadastrar: ${err.message}`);
                }
              }}
              className="p-6 overflow-y-auto space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Empresa Atendida:</label>
                  <select name="clienteId" required className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white">
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.codigo})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Tipo Documental:</label>
                  <select name="tipoDoc" required className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white">
                    <option value="MEL">MEL — Minimum Equipment List</option>
                    <option value="AMM">AMM — Aircraft Maintenance Manual</option>
                    <option value="IPC">IPC — Illustrated Parts Catalog</option>
                    <option value="CMM">CMM — Component Maintenance Manual</option>
                    <option value="WDM">WDM — Wiring Diagram Manual</option>
                    <option value="FCOM">FCOM — Flight Crew Operating Manual</option>
                    <option value="OUTRO">Outro Manual Específico</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Frota Aplicável:</label>
                  <input
                    type="text"
                    name="frota"
                    placeholder="Ex: Boeing 737-800, Airbus A320, B747-400F"
                    required
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Modelo da Aeronave:</label>
                  <input
                    type="text"
                    name="modeloAeronave"
                    placeholder="Ex: B737-800, A320-214, B777F"
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Código Oficial do Documento:</label>
                <input
                  type="text"
                  name="codigo"
                  placeholder="Ex: MEL-B737-ATLAS ou MEL-A320-ATLAS"
                  required
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Múltiplas MELs da mesma empresa coexistem harmoniosamente associadas a cada frota.
                </span>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Título do Documento:</label>
                <input
                  type="text"
                  name="titulo"
                  placeholder="Ex: Minimum Equipment List — Frota B737-800 (Atlas Air)"
                  required
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Revisão Inicial de Referência:</label>
                  <input
                    type="text"
                    name="revInicial"
                    defaultValue="Rev. 01"
                    required
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Emissor / Proprietário:</label>
                  <input
                    type="text"
                    name="emissor"
                    placeholder="Ex: Atlas Air, Kalitta, Boeing"
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Observações de Aplicabilidade (opcional):</label>
                <input
                  type="text"
                  name="observacoes"
                  placeholder="Ex: Aplicável às aeronaves N801AA a N820AA, configuração ETOPS 180"
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNovoDocModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold"
                >
                  Cadastrar Documento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Toast Notification para F 001-02-1 */}
      {f001ToastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border border-emerald-400 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-100" />
          <span className="text-xs font-bold">{f001ToastMessage.text}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIÇÃO INDIVIDUAL DE PUBLICAÇÃO & APLICAÇÃO (F 001-02-1)            */}
      {/* ========================================================================= */}
      {isF001EditModalOpen && editingF001Item && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-purple-600/30 text-purple-300 border border-purple-500/40">
                  {f001EditFormData.publicacao || 'F001'}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-purple-400" />
                    Editar Registro da Publicação & Aplicação
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Cessor: <strong>{editingF001Item.cessor}</strong> • Frota: <strong>{editingF001Item.frota || 'Geral'}</strong>. A alteração afeta apenas este registro individual.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsF001EditModalOpen(false);
                  setEditingF001Item(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveF001Edit} className="p-6 space-y-4 overflow-y-auto text-xs">
              {/* Alerta de Isolamento de Aplicação */}
              <div className="p-3 bg-purple-950/30 border border-purple-500/30 rounded-xl text-purple-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-xs text-purple-300">
                  <ShieldAlert className="w-3.5 h-3.5 text-purple-400" />
                  <span>Isolamento Estrito Multi-Cessor & Rastreabilidade</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  As modificações salvas atualizarão exclusivamente este manual para o operador <strong>{f001EditFormData.cessor}</strong> na frota <strong>{f001EditFormData.frota}</strong>. A Planilha Oficial F 001-02-1 e as exportações refletirão os novos valores instantaneamente com trilha de auditoria.
                </p>
              </div>

              {/* Bloco 1: Publicação, Cessor, Frota e Proprietário */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Publicação / Sigla *</label>
                  <input
                    type="text"
                    required
                    value={f001EditFormData.publicacao || ''}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, publicacao: e.target.value.toUpperCase() })}
                    placeholder="Ex: AMM, AIPC, SRM, FIM"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono font-bold text-white uppercase focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Cessor / Operador *</label>
                  <select
                    value={f001EditFormData.cessor || 'EUR'}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, cessor: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono font-bold text-purple-300 focus:border-purple-500 focus:outline-hidden"
                  >
                    {f001Cessores.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="OUTRO">OUTRO / NOVO CESSOR</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Frota / Modelo de Aeronave *</label>
                  <input
                    type="text"
                    required
                    value={f001EditFormData.frota || ''}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, frota: e.target.value })}
                    placeholder="Ex: Boeing 737-800BCF, Airbus A330"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Proprietário OEM *</label>
                  <input
                    type="text"
                    required
                    value={f001EditFormData.proprietario || ''}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, proprietario: e.target.value })}
                    placeholder="Ex: BOEING, AIRBUS, EMBRAER, IMPACTO"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white uppercase focus:border-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Bloco 2: Datas e Revisão Segregadas com Rigor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Número da Revisão Vigente *
                    <span className="text-[10px] text-slate-500 font-normal ml-1">(Ex: Rev. 44, Emenda 08)</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={f001EditFormData.revisao || ''}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, revisao: e.target.value })}
                    placeholder="Ex: Rev. 44"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono font-bold text-emerald-400 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Data da Revisão *
                    <span className="text-[10px] text-purple-400 font-normal ml-1">(Data real da revisão técnica)</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={f001EditFormData.dataRevisao || ''}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, dataRevisao: e.target.value })}
                    placeholder="Ex: 15/Mai/2024 ou 2024-05-15"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono font-semibold text-white focus:border-purple-500 focus:outline-hidden"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Data oficial emitida pelo fabricante/órgão para esta revisão.</p>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Situação Documental</label>
                  <select
                    value={f001EditFormData.situacaoDocumental || 'Vigente / Homologado'}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, situacaoDocumental: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-purple-500 focus:outline-hidden"
                  >
                    <option value="Vigente / Homologado">Vigente / Homologado</option>
                    <option value="Em Revisão Periódica">Em Revisão Periódica</option>
                    <option value="Aguardando Recebimento">Aguardando Recebimento</option>
                    <option value="Obsoleto / Substituído">Obsoleto / Substituído</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Situação de Recebimento / Conferência</label>
                  <select
                    value={f001EditFormData.situacaoRecebimento || 'Conferido / Aprovado'}
                    onChange={(e) => setF001EditFormData({ ...f001EditFormData, situacaoRecebimento: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-purple-500 focus:outline-hidden"
                  >
                    <option value="Conferido / Aprovado">Conferido / Aprovado</option>
                    <option value="Recebido sem Divergências">Recebido sem Divergências</option>
                    <option value="Pendente de Conferência Física">Pendente de Conferência Física</option>
                    <option value="Divergência Notificada">Divergência Notificada ao Operador</option>
                  </select>
                </div>
              </div>

              {/* Título da Publicação */}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Título Completo da Publicação *</label>
                <input
                  type="text"
                  required
                  value={f001EditFormData.titulo || ''}
                  onChange={(e) => setF001EditFormData({ ...f001EditFormData, titulo: e.target.value })}
                  placeholder="Ex: Aircraft Maintenance Manual — B767-300 (EuroAtlantic)"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Justificativa para a Trilha de Auditoria */}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  Justificativa Técnica da Alteração *
                  <span className="text-[10px] text-slate-500 font-normal ml-1">(Rastreabilidade SGQ / RBAC 145)</span>
                </label>
                <input
                  type="text"
                  required
                  value={f001MotivoAlteracao}
                  onChange={(e) => setF001MotivoAlteracao(e.target.value)}
                  placeholder="Ex: Atualização para a Revisão 44 recebida via portal do operador EuroAtlantic"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:border-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Histórico de Alterações Auditadas do Registro */}
              {editingF001Item.historicoAuditoria && editingF001Item.historicoAuditoria.length > 0 && (
                <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 space-y-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Histórico de Alterações Auditadas ({editingF001Item.historicoAuditoria.length}):
                  </span>
                  <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                    {editingF001Item.historicoAuditoria.map((h, hIdx) => (
                      <div key={hIdx} className="text-[10px] text-slate-300 bg-slate-900 p-2 rounded-lg border border-slate-800 flex flex-col gap-0.5">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>{new Date(h.dataHora).toLocaleString('pt-BR')} • {h.usuario}</span>
                          <span className="text-purple-400 font-semibold">{h.campo}</span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-300">
                          De: <span className="text-rose-400">{h.valorAnterior}</span> &rarr; Para: <span className="text-emerald-400">{h.novoValor}</span>
                        </div>
                        {h.motivo && <span className="text-slate-400 italic">Motivo: {h.motivo}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsF001EditModalOpen(false);
                    setEditingF001Item(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Alterações no Registro</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
