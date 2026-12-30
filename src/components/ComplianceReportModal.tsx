import React, { useState, useMemo } from 'react';
import { Printer, X, FileSpreadsheet, Search } from 'lucide-react';
import { DocumentoControlado } from '../types';
import { relatorioF001021, csvF001021, situacaoControle } from '../services/controleManuais';

interface ComplianceReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentos: DocumentoControlado[];
  organizationName?: string;
}

// Relatório final F 001-02-1: as 6 colunas oficiais dos ativos e, em
// anexo, o que está pendente/a verificar. Sem estatística de fachada:
// "conforme" só conta quem teve conferência real registrada.
export const ComplianceReportModal: React.FC<ComplianceReportModalProps> = ({
  isOpen,
  onClose,
  documentos = [],
  organizationName = 'Impacto Aviation',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [soPendencias, setSoPendencias] = useState(false);

  const relatorio = useMemo(() => relatorioF001021(documentos), [documentos]);
  const linhas = useMemo(() => {
    const termo = searchTerm.trim().toLowerCase();
    return relatorio.linhas.filter((l) => {
      if (soPendencias) {
        const doc = documentos.find((d) => d.codigo === l.publicacao && d.titulo === l.titulo);
        const sit = doc ? situacaoControle(doc) : 'A_VERIFICAR';
        if (sit !== 'PENDENCIA' && sit !== 'A_VERIFICAR') return false;
      }
      if (!termo) return true;
      return [l.publicacao, l.titulo, l.proprietario, l.cessor]
        .join(' ').toLowerCase().includes(termo);
    });
  }, [relatorio, searchTerm, soPendencias, documentos]);

  if (!isOpen) return null;

  const exportarCsv = () => {
    const blob = new Blob([csvF001021(documentos)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'F-001-02-1-controle-publicacoes.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hoje = new Date().toLocaleDateString('pt-BR');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:overflow-visible">
      <div className="print-manuais bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="print:hidden bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono font-bold bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded">F 001-02-1</span>
            <h2 className="text-lg font-bold">Controle de Documentações Normativas</h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input type="text" placeholder="Filtrar..." value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white" />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={soPendencias} onChange={(e) => setSoPendencias(e.target.checked)} />
              Só pendências
            </label>
            <button onClick={exportarCsv}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" /> CSV (6 colunas)
            </button>
            <button onClick={() => window.print()}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5">
              <Printer className="w-4 h-4" /> Imprimir / PDF
            </button>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-10 print:p-0 print:overflow-visible text-slate-900 bg-white">
          <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between gap-4">
            <div>
              <div className="font-black text-lg uppercase tracking-wide">{organizationName}</div>
              <h1 className="text-base font-bold uppercase">Controle de Documentações Normativas — F 001-02-1</h1>
              <p className="text-[11px] text-slate-500">Listagem de publicações técnicas controladas • Atualizado em {hoje}</p>
            </div>
            <div className="text-right text-[11px] text-slate-600 space-y-0.5">
              <div><strong>{relatorio.total}</strong> publicações ativas</div>
              <div><strong>{relatorio.conformes}</strong> conferidas conformes</div>
              <div><strong>{relatorio.comPendencia}</strong> com pendência • <strong>{relatorio.aVerificar}</strong> a verificar</div>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-[11px] print:text-[10px]">
            <thead>
              <tr className="bg-slate-900 text-white font-bold uppercase text-[10px] print:bg-slate-200 print:text-slate-900">
                <th className="py-2 px-3">Publicação</th>
                <th className="py-2 px-3">Título</th>
                <th className="py-2 px-3">Proprietário</th>
                <th className="py-2 px-3">Cessor</th>
                <th className="py-2 px-3 text-center">Revisão</th>
                <th className="py-2 px-3 text-center">Data da revisão</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {linhas.map((l, i) => (
                <tr key={`${l.publicacao}-${l.cessor}-${i}`} className={i % 2 ? 'bg-slate-50' : 'bg-white'}>
                  <td className="py-1.5 px-3 font-mono font-bold">{l.publicacao}</td>
                  <td className="py-1.5 px-3">{l.titulo}</td>
                  <td className="py-1.5 px-3 whitespace-nowrap">{l.proprietario}</td>
                  <td className="py-1.5 px-3 whitespace-nowrap">{l.cessor}</td>
                  <td className="py-1.5 px-3 text-center font-mono font-bold whitespace-nowrap">{l.revisao}</td>
                  <td className="py-1.5 px-3 text-center font-mono whitespace-nowrap">{l.dataRevisao}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {relatorio.pendencias.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-bold uppercase mb-2">Anexo — pendências e itens a verificar ({relatorio.pendencias.length})</h2>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-amber-100 text-amber-900 font-bold uppercase text-[10px]">
                    <th className="py-2 px-3">Publicação</th>
                    <th className="py-2 px-3">Situação</th>
                    <th className="py-2 px-3">Detalhe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {relatorio.pendencias.map((p, i) => (
                    <tr key={i}>
                      <td className="py-1.5 px-3 font-mono font-bold">{p.linha.publicacao}</td>
                      <td className="py-1.5 px-3 whitespace-nowrap">{p.situacao === 'PENDENCIA' ? 'Pendência' : 'A verificar'}</td>
                      <td className="py-1.5 px-3">{p.detalhe}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-2 gap-8 pt-10 text-center">
            <div>
              <div className="border-b border-slate-900 w-3/4 mx-auto pb-8 mb-2"></div>
              <p className="text-[11px] text-slate-600">Gerente da Qualidade</p>
            </div>
            <div>
              <div className="border-b border-slate-900 w-3/4 mx-auto pb-8 mb-2"></div>
              <p className="text-[11px] text-slate-600">Responsável Técnico</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
