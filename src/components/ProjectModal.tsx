'use client';

import React, { useState, useEffect } from 'react';
import { Project, KanbanColumnId, LawMechanism, KvStatus } from '@/types';
import { 
  X, 
  Save, 
  Calendar, 
  User, 
  FileText, 
  Tag, 
  CheckCircle2, 
  Building2, 
  HelpCircle, 
  Clock4, 
  Clock, 
  XCircle, 
  CalendarCheck2, 
  Building,
  History,
  Plus,
  AlertTriangle,
  Send,
  Scale
} from 'lucide-react';
import { useProjects } from '@/context/ProjectContext';
import { IncentiveLawsModal } from '@/components/IncentiveLawsModal';
import { TablesModal } from '@/components/TablesModal';
import { EMPTY_CELL_FALLBACK, calculateDaysRemaining, determineKanbanColumn } from '@/services/spreadsheetService';
import { formatHistoryEntry } from '@/lib/historyFormat';

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectToEdit?: Project | null;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  onClose,
  projectToEdit,
}) => {
 const { 
    projects,
    addProject, 
    updateProject, 
    deleteProject,
    addProjectHistoryNote, 
    columns, 
    availableMechanisms, 
    addCustomLaw,
    incentiveLaws,
    addIncentiveLaw 
  } = useProjects();

  const [activeTab, setActiveTab] = useState<'details' | 'history'>('details');
  const [newHistoryNote, setNewHistoryNote] = useState('');
  const [newStatusInput, setNewStatusInput] = useState('');
  const [noteFeedback, setNoteFeedback] = useState('');

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [client, setClient] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [responsible, setResponsible] = useState('');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState('Em Execução');
  const [lawMechanism, setLawMechanism] = useState<LawMechanism>('Rouanet');
  const [columnId, setColumnId] = useState<KanbanColumnId>('col_90');
  const [notes, setNotes] = useState('');
  const [isManualColumn, setIsManualColumn] = useState(false);

  // Modal de Gestão de Leis e cadastro inline de Lei de Incentivo
  const [isLawsManagerOpen, setIsLawsManagerOpen] = useState(false);
  const [isAddingNewLawInModal, setIsAddingNewLawInModal] = useState(false);
  const [newLawModalInput, setNewLawModalInput] = useState('');

  // Modal de Gestão de Tabelas e cadastro inline de Tabela
  const [isTablesManagerOpen, setIsTablesManagerOpen] = useState(false);
  const [isAddingNewTableInModal, setIsAddingNewTableInModal] = useState(false);
  const [newTableModalInput, setNewTableModalInput] = useState('');

  const handleAddNewLawInModal = () => {
    const trimmed = newLawModalInput.trim();
    if (!trimmed) return;
    const res = addIncentiveLaw(trimmed);
    if (res.success) {
      setAmendmentType(trimmed);
      setIsAddingNewLawInModal(false);
      setNewLawModalInput('');
    } else {
      alert(res.error || 'Erro ao cadastrar lei de incentivo.');
    }
  };

  const handleAddNewTableInModal = () => {
    const trimmed = newTableModalInput.trim();
    if (!trimmed) return;
    addCustomLaw(trimmed);
    setLawMechanism(trimmed);
    setIsAddingNewTableInModal(false);
    setNewTableModalInput('');
  };

  // Classificação / Tipo de Emenda
  const [amendmentType, setAmendmentType] = useState('Emenda 2026');
  const [customAmendment, setCustomAmendment] = useState('');

  // Novos campos
  const [kvStatus, setKvStatus] = useState<KvStatus>('nao_enviado');
  const [agendaVivaRegistered, setAgendaVivaRegistered] = useState(false);
  const [proacSystemRegistered, setProacSystemRegistered] = useState(false);
  const [isInTreaty, setIsInTreaty] = useState(false);
  const [readequationNotes, setReadequationNotes] = useState('');

  // Versão sempre atualizada do projeto (o histórico muda sozinho quando alguém da equipe edita)
  const liveProject = projectToEdit ? projects.find((p) => p.id === projectToEdit.id) || projectToEdit : null;
  const liveHistory = liveProject?.history || [];

  const isProac = lawMechanism === 'PROAC' || 
    (lawMechanism && lawMechanism.toUpperCase().includes('PROAC')) ||
    (lawMechanism && lawMechanism.toUpperCase().includes('ICMS'));

  const isEmenda = lawMechanism === 'Emenda 2026' || 
    lawMechanism === 'Emenda 24-25' || 
    (lawMechanism && lawMechanism.toUpperCase().includes('EMENDA'));

  useEffect(() => {
    if (projectToEdit) {
      setName(projectToEdit.name || '');
      setCode(projectToEdit.code === EMPTY_CELL_FALLBACK ? '' : projectToEdit.code || '');
      setClient(projectToEdit.client === EMPTY_CELL_FALLBACK ? '' : projectToEdit.client || '');
      setSponsor(projectToEdit.sponsor === EMPTY_CELL_FALLBACK ? '' : projectToEdit.sponsor || '');
      setResponsible(projectToEdit.responsible === EMPTY_CELL_FALLBACK ? '' : projectToEdit.responsible || '');
      setStartDate(projectToEdit.startDate || '');
      setTargetDate(projectToEdit.targetDate || '');
      setStatus(projectToEdit.status || 'Em Execução');
      setLawMechanism(projectToEdit.lawMechanism || 'Rouanet');
      setColumnId(projectToEdit.isCompleted ? 'col_completed' : projectToEdit.columnId || 'col_90');
      setReadequationNotes(projectToEdit.readequationNotes || '');
      setNotes(projectToEdit.notes === EMPTY_CELL_FALLBACK ? '' : projectToEdit.notes || '');
      setIsManualColumn(projectToEdit.isManualColumn || false);
      setKvStatus(projectToEdit.kvStatus || 'nao_enviado');
      setAgendaVivaRegistered(projectToEdit.agendaVivaRegistered || false);
      setProacSystemRegistered(projectToEdit.proacSystemRegistered || false);
      setIsInTreaty(projectToEdit.isInTreaty || false);
      setAmendmentType(projectToEdit.amendmentType || '');
      setCustomAmendment('');
      setActiveTab('details');
      setNewHistoryNote('');
      setNewStatusInput(projectToEdit.status || '');
      setNoteFeedback('');
    } else {
      setName('');
      setCode('');
      setClient('');
      setSponsor('');
      setResponsible('Quest Consult');
      setStartDate('');
      setTargetDate('');
      setStatus('Em Execução');
      setLawMechanism('Rouanet');
      setColumnId('col_90');
      setReadequationNotes('');
      setNotes('');
      setIsManualColumn(false);
      setKvStatus('nao_enviado');
      setAgendaVivaRegistered(false);
      setProacSystemRegistered(false);
      setIsInTreaty(false);
      setAmendmentType('');
      setCustomAmendment('');
      setActiveTab('details');
      setNewHistoryNote('');
      setNewStatusInput('');
      setNoteFeedback('');
    }
  }, [projectToEdit, isOpen]);

  const handleTargetDateChange = (val: string) => {
    setTargetDate(val);
    if (!isManualColumn && val) {
      const days = calculateDaysRemaining(val);
      setColumnId(determineKanbanColumn(days));
    }
  };

  // Situação exibida no formulário (derivada da coluna e da marca de tratativa)
  const situation: 'normal' | 'treaty' | 'accountability' | 'completed' = columnId === 'col_completed'
    ? 'completed'
    : isInTreaty
      ? 'treaty'
      : columnId === 'col_accountability'
        ? 'accountability'
        : 'normal';

  const handleSituationChange = (next: 'normal' | 'treaty' | 'accountability' | 'completed') => {
    if (next === 'completed') {
      setIsInTreaty(false);
      setColumnId('col_completed');
      setIsManualColumn(true);
    } else if (next === 'treaty') {
      setIsInTreaty(true);
      setColumnId('col_treaty');
      setIsManualColumn(true);
    } else if (next === 'accountability') {
      setIsInTreaty(false);
      setColumnId('col_accountability');
      setIsManualColumn(true);
    } else {
      setIsInTreaty(false);
      if (columnId === 'col_treaty' || columnId === 'col_accountability' || columnId === 'col_completed') {
        setColumnId(targetDate ? determineKanbanColumn(calculateDaysRemaining(targetDate)) : 'col_90');
        setIsManualColumn(false);
      }
    }
  };

  const handleRegisterNote = () => {
    if (!projectToEdit) return;
    if (!newHistoryNote.trim() && !newStatusInput.trim()) return;

    const finalNote = newHistoryNote.trim() || 'Atualização de status registrada';
    const finalStatus = newStatusInput.trim() || undefined;

    addProjectHistoryNote(projectToEdit.id, finalNote, finalStatus);
    if (finalStatus) setStatus(finalStatus);
    setNotes(finalNote);
    setNewHistoryNote('');
    setNoteFeedback('✅ Status e acompanhamento atualizados com sucesso no projeto e no Kanban!');
    setTimeout(() => setNoteFeedback(''), 4000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('Por favor, informe o Nome do Projeto.');
      return;
    }

    const calculatedDays = targetDate ? calculateDaysRemaining(targetDate) : null;
    const finalColumn = columnId;

    const finalAmendmentType = amendmentType === 'Outro'
      ? (customAmendment.trim() || undefined)
      : (amendmentType.trim() || undefined);

    const baseTags = projectToEdit?.tags ? [...projectToEdit.tags] : [lawMechanism];
    if (finalAmendmentType && !baseTags.includes(finalAmendmentType)) {
      baseTags.push(finalAmendmentType);
    }
    if (isInTreaty && !baseTags.includes('Projetos em Tratativa')) {
      baseTags.push('Projetos em Tratativa');
    } else if (!isInTreaty) {
      const idx = baseTags.indexOf('Projetos em Tratativa');
      if (idx !== -1) baseTags.splice(idx, 1);
    }

    if (projectToEdit) {
      updateProject(projectToEdit.id, {
        name: name.trim(),
        code: code.trim() || EMPTY_CELL_FALLBACK,
        client: client.trim() || EMPTY_CELL_FALLBACK,
        sponsor: sponsor.trim() || EMPTY_CELL_FALLBACK,
        responsible: responsible.trim() || 'Quest Consult',
        startDate: startDate || null,
        targetDate: targetDate || null,
        daysRemaining: calculatedDays,
        status: status.trim() || 'Em Execução',
        lawMechanism,
        amendmentType: finalAmendmentType,
        columnId: finalColumn,
        isManualColumn,
        notes: notes.trim() || EMPTY_CELL_FALLBACK,
        readequationNotes: readequationNotes.trim() || (projectToEdit.readequationNotes ? '' : undefined),
        kvStatus,
        kvSent: kvStatus !== 'nao_enviado',
        agendaVivaRegistered: isProac ? agendaVivaRegistered : undefined,
        proacSystemRegistered: isProac ? proacSystemRegistered : undefined,
        isInTreaty,
        tags: baseTags,
      });
    } else {
      addProject({
        name: name.trim(),
        code: code.trim() || EMPTY_CELL_FALLBACK,
        client: client.trim() || EMPTY_CELL_FALLBACK,
        sponsor: sponsor.trim() || EMPTY_CELL_FALLBACK,
        responsible: responsible.trim() || 'Quest Consult',
        startDate: startDate || null,
        targetDate: targetDate || null,
        daysRemaining: calculatedDays,
        status: status.trim() || 'Em Execução',
        lawMechanism,
        amendmentType: finalAmendmentType,
        columnId: finalColumn,
        isManualColumn,
        notes: notes.trim() || EMPTY_CELL_FALLBACK,
        tags: baseTags,
        kvStatus,
        kvSent: kvStatus !== 'nao_enviado',
        agendaVivaRegistered: isProac ? agendaVivaRegistered : undefined,
        proacSystemRegistered: isProac ? proacSystemRegistered : undefined,
        isInTreaty,
        isCompleted: finalColumn === 'col_completed' ? true : undefined,
        readequationNotes: readequationNotes.trim() || undefined,
      });
    }

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
      <div role="dialog" aria-modal="true" className="relative bg-white h-full w-full max-w-[640px] shadow-2xl border-l border-slate-200 flex flex-col">
        
        {/* Header Modal */}
        <div className="bg-white px-6 py-4 flex items-start justify-between gap-3 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold text-slate-900 leading-snug line-clamp-2" title={projectToEdit?.name}>
              {projectToEdit ? projectToEdit.name : 'Novo projeto'}
            </h2>
            <p className="text-[12.5px] text-slate-500 mt-0.5">
              {projectToEdit ? `Código: ${projectToEdit.code || 'Sem informação Migrada'}` : 'Preencha os dados operacionais do projeto'}
            </p>
          </div>
          <button
            onClick={onClose}
            title="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas: Detalhes do Projeto e Histórico de Atualizações */}
        {projectToEdit && (
          <div className="bg-white px-6 border-b border-slate-200 flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`py-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors flex items-center gap-1.5 ${
                activeTab === 'details'
                  ? 'border-[#1D4ED8] text-[#1D4ED8]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Dados do projeto</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'border-[#1D4ED8] text-[#1D4ED8]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="w-3.5 h-3.5 text-sky-600" />
              <span>Histórico</span>
              <span className="px-1.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                {liveHistory.length}
              </span>
            </button>
          </div>
        )}

        {/* Aba de Histórico de Auditoria */}
        {activeTab === 'history' && projectToEdit && (
          <div className="p-6 space-y-4 flex-1 overflow-y-auto">
            
            {/* Caixa para registrar nova anotação / atualização de status */}
            <div className="p-4 bg-sky-50/80 border border-sky-200 rounded-xl space-y-3">
              <label className="block text-xs font-bold text-sky-950 uppercase tracking-wider">
                Registrar Nova Anotação / Atualização de Status & Acompanhamento
              </label>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Status (Coluna C)
                  </label>
                  <input
                    type="text"
                    value={newStatusInput}
                    onChange={(e) => setNewStatusInput(e.target.value)}
                    placeholder={status || "Ex: Desbloqueado..."}
                    className="w-full px-3 py-2 text-xs border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                  />
                </div>
                
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nova Anotação / Observação
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newHistoryNote}
                      onChange={(e) => setNewHistoryNote(e.target.value)}
                      placeholder="Ex: Documentação de prorrogação enviada..."
                      className="flex-1 px-3 py-2 text-xs border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500 bg-white"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleRegisterNote();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleRegisterNote}
                      className="px-4 py-2 text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shrink-0 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Registrar</span>
                    </button>
                  </div>
                </div>
              </div>

              {noteFeedback && (
                <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1 animate-in fade-in">
                  {noteFeedback}
                </p>
              )}
            </div>

            {/* Linha do tempo dos registros */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                <span>Histórico Completo de Alterações</span>
                <span className="text-[11px] font-normal text-slate-500">
                  Total de registros: {liveHistory.length} · atualiza sozinho
                </span>
              </h3>

              {liveHistory.length === 0 ? (
                <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 text-slate-500">
                  <Clock className="w-6 h-6 mx-auto mb-1 text-slate-400" />
                  <p className="text-xs font-medium">Nenhum registro no histórico deste projeto ainda.</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Qualquer edição, movimentação de card ou anotação ficará salva aqui.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {liveHistory.map((rawEntry) => {
                    const readable = formatHistoryEntry(rawEntry);
                    const entry = { ...rawEntry, action: readable.action, details: readable.details };
                    return (
                    <div key={entry.id} className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                          {entry.action}
                        </span>
                        <span className="text-slate-400 font-mono text-[10px]">
                          {new Date(entry.timestamp).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      {entry.user && (
                        <p className="text-[10px] text-slate-400 mb-1">por {entry.user}</p>
                      )}
                      {entry.details && (
                        <p className="text-slate-600 text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-100 mt-1 whitespace-pre-wrap">
                          {entry.details}
                        </p>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Rodapé da aba de histórico */}
            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Formulário de Edição */}
        {activeTab === 'details' && (
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 pt-5 space-y-4">
          
          {/* Nome do Projeto */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Nome do Projeto <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Mostra de Cinema Cine na Praça"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          {/* Grid: Código e Mecanismo / Lei */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código / PRONAC / PROMAC
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ex: 221656 / 30256"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>

            {/* Campo: Tabela (Aba de Origem) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Tabela (Aba de Origem)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingNewTableInModal(!isAddingNewTableInModal)}
                    className="text-[11px] font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1 transition-colors"
                    title="Cadastrar uma nova Tabela de projetos"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Nova Tabela</span>
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setIsTablesManagerOpen(true)}
                    className="text-[11px] font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1 transition-colors underline"
                    title="Gerenciar lista de Tabelas (cadastrar novas ou excluir tabelas)"
                  >
                    <span>Gerenciar Tabelas</span>
                  </button>
                </div>
              </div>

              {isAddingNewTableInModal && (
                <div className="flex items-center gap-1.5 mb-2 animate-in fade-in duration-150">
                  <input
                    type="text"
                    value={newTableModalInput}
                    onChange={(e) => setNewTableModalInput(e.target.value)}
                    placeholder="Nome da tabela..."
                    autoFocus
                    className="flex-1 px-2.5 py-1.5 text-xs border border-sky-400 rounded-lg outline-none font-medium bg-sky-50/50"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddNewTableInModal();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddNewTableInModal}
                    className="px-2.5 py-1.5 text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white rounded-lg shadow-xs"
                  >
                    Adicionar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingNewTableInModal(false);
                      setNewTableModalInput('');
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <select
                value={lawMechanism}
                onChange={(e) => setLawMechanism(e.target.value as LawMechanism)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none bg-white font-medium"
              >
                {availableMechanisms
                  .filter((m) => m !== 'Todos' && m !== 'Todas')
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Campo: Lei de Incentivo (Aplicável a Todos os Projetos) */}
          <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-indigo-600" />
                <span>Lei de Incentivo</span>
              </label>
              
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingNewLawInModal(!isAddingNewLawInModal)}
                  className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 transition-colors"
                  title="Cadastrar rapidamente uma nova Lei de Incentivo"
                >
                  <Plus className="w-3 h-3" />
                  <span>Nova Lei</span>
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setIsLawsManagerOpen(true)}
                  className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 transition-colors underline"
                  title="Gerenciar lista de Leis de Incentivo (adicionar ou excluir)"
                >
                  <span>Gerenciar Leis</span>
                </button>
              </div>
            </div>

            {/* Cadastro Rápido Inline de Lei de Incentivo */}
            {isAddingNewLawInModal && (
              <div className="flex items-center gap-1.5 p-2 bg-white rounded-lg border border-indigo-300 shadow-2xs animate-in fade-in duration-150">
                <input
                  type="text"
                  value={newLawModalInput}
                  onChange={(e) => setNewLawModalInput(e.target.value)}
                  placeholder="Nome da nova lei (ex: Lei Paulo Gustavo)..."
                  autoFocus
                  className="flex-1 px-2.5 py-1 text-xs border border-indigo-200 rounded-md outline-none font-medium"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNewLawInModal();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddNewLawInModal}
                  className="px-2.5 py-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
                >
                  Salvar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNewLawInModal(false);
                    setNewLawModalInput('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={amendmentType}
                onChange={(e) => setAmendmentType(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-indigo-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-semibold text-indigo-950"
              >
                <option value="">Nenhuma / Não especificada</option>
                {incentiveLaws.map((law) => (
                  <option key={law} value={law}>
                    {law}
                  </option>
                ))}
                <option value="Outro">Outra Lei Personalizada...</option>
              </select>

              {amendmentType === 'Outro' && (
                <input
                  type="text"
                  value={customAmendment}
                  onChange={(e) => setCustomAmendment(e.target.value)}
                  placeholder="Especifique o nome da lei..."
                  className="w-full px-3 py-2 text-xs border border-indigo-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-medium"
                />
              )}
            </div>
          </div>

          {/* Seção Nova: KV / Arte Digital */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <span>Aprovação de KV / Arte Digital</span>
            </h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status de KV / Arte Digital
                </label>
                <select
                  value={kvStatus}
                  onChange={(e) => setKvStatus(e.target.value as KvStatus)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none bg-white font-medium"
                >
                  <option value="nao_enviado">⚪ Não Enviada (Pendente de Envio)</option>
                  <option value="em_aprovacao">🟡 Enviada / Em Aprovação</option>
                  <option value="aprovada">🟢 Aprovada (Baixa Concedida)</option>
                  <option value="reprovada">🔴 Reprovada</option>
                </select>
              </div>

              <div className="flex items-center pt-5">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={kvStatus !== 'nao_enviado'}
                    onChange={(e) => setKvStatus(e.target.checked ? 'em_aprovacao' : 'nao_enviado')}
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 focus:ring-sky-500"
                  />
                  <span>Arte já foi enviada para aprovação</span>
                </label>
              </div>
            </div>
          </div>

          {/* Seção Nova: Sinalizações Específicas para PROAC ICMS */}
          {isProac && (
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-amber-700" />
                <span>Sinalizações Obrigatórias PROAC ICMS</span>
              </h4>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-amber-200 cursor-pointer text-xs font-semibold text-slate-800 hover:border-amber-400 transition-colors">
                  <input
                    type="checkbox"
                    checked={agendaVivaRegistered}
                    onChange={(e) => setAgendaVivaRegistered(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <span>1) Cadastrado no Agenda Viva</span>
                </label>

                <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-amber-200 cursor-pointer text-xs font-semibold text-slate-800 hover:border-amber-400 transition-colors">
                  <input
                    type="checkbox"
                    checked={proacSystemRegistered}
                    onChange={(e) => setProacSystemRegistered(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <span>2) Cadastrado no Sistema do PROAC</span>
                </label>
              </div>
            </div>
          )}

          {/* Situação do projeto: fluxo normal, Em Tratativa (prorrogação) ou Prestação de Contas Enviada */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <p className="text-xs font-bold text-slate-900">Situação do projeto</p>
            <div className="grid grid-cols-2 gap-2">
              {([
                { key: 'normal', label: 'Fluxo normal', hint: 'Segue as janelas de prazo', on: 'border-emerald-500 bg-emerald-50 text-emerald-900' },
                { key: 'treaty', label: 'Em Tratativa', hint: 'Prorrogação solicitada / em análise', on: 'border-purple-500 bg-purple-50 text-purple-900' },
                { key: 'accountability', label: 'Prestação de Contas Enviada', hint: 'PC enviada, aguardando análise', on: 'border-slate-600 bg-slate-100 text-slate-900' },
                { key: 'completed', label: 'Concluído', hint: 'PC aprovada / projeto finalizado', on: 'border-teal-600 bg-teal-50 text-teal-900' },
              ] as const).map((opt) => {
                const selected = situation === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSituationChange(opt.key)}
                    className={`text-left p-2 rounded-lg border-2 transition-colors ${
                      selected ? opt.on : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span className="block text-xs font-bold">{opt.label}</span>
                    <span className="block text-[10.5px] opacity-80">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid: Cliente e Patrocinador */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cliente / Proponente
              </label>
              <input
                type="text"
                value={client}
                onChange={(e) => setClient(e.target.value)}
                placeholder="Ex: Associação Cultural..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Patrocinador
              </label>
              <input
                type="text"
                value={sponsor}
                onChange={(e) => setSponsor(e.target.value)}
                placeholder="Ex: ArcelorMittal, Usiminas..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Grid: Responsável e Status (Coluna C) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Responsável / Líder Quest
              </label>
              <input
                type="text"
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
                placeholder="Ex: Equipe Quest Consult"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status Atual (Coluna C da Planilha)
              </label>
              <input
                type="text"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                placeholder="Ex: Desbloqueado, Em Execução, Prestação de Contas Apresentada..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Grid: Datas (Início e Entrega Prevista) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data de Início / Readequação
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data de Entrega Prevista <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => handleTargetDateChange(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Grid: Coluna Kanban e Detalhamento de Dias Restantes (Calculado Dinamicamente) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Coluna do Kanban (Janela Temporal)
              </label>
              <select
                value={columnId}
                onChange={(e) => {
                  const col = e.target.value as KanbanColumnId;
                  setColumnId(col);
                  setIsInTreaty(col === 'col_treaty');
                  setIsManualColumn(true);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none bg-white font-medium"
              >
                <option value="col_90">90 Dias (&gt; 60 dias) — Prazo Seguro</option>
                <option value="col_60">60 Dias (46 a 60 dias) — Atenção Operacional</option>
                <option value="col_45">45 Dias (33 a 45 dias) — Alerta Prorrogação</option>
                <option value="col_risk">32 Dias (Risco) — Limite legal (&lt;= 32 dias)</option>
                <option value="col_treaty">Em Tratativa — Prorrogação solicitada</option>
                <option value="col_accountability">Prestação de Contas Enviada — Aguardando análise</option>
                <option value="col_completed">Concluídos / Finalizados</option>
              </select>
            </div>

            {/* Detalhamento de quantos dias faltam (Badge Dinâmico Solicitado) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                <span>Detalhamento de Prazos</span>
                <span className="text-[10px] text-slate-400 font-normal">Cálculo dinâmico</span>
              </label>
              <div className="h-[38px] px-3 py-1 rounded-lg border border-slate-200 flex items-center gap-2 bg-slate-50">
                {targetDate ? (
                  (() => {
                    const days = calculateDaysRemaining(targetDate);
                    if (days === null) {
                      return <span className="text-xs text-slate-400 italic">Data inválida</span>;
                    }
                    if (days <= 0) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-black bg-red-100 text-red-900 border border-red-300 animate-pulse">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                          VENCIDO ({Math.abs(days)}d)
                        </span>
                      );
                    }
                    if (days <= 32) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-black bg-red-100 text-red-900 border border-red-300">
                          <Clock className="w-3.5 h-3.5 text-red-600" />
                          {days}d restantes (32d Risco)
                        </span>
                      );
                    }
                    if (days <= 45) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          {days}d restantes (Alerta 45d)
                        </span>
                      );
                    }
                    if (days <= 60) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-sky-100 text-sky-900 border border-sky-300">
                          <Clock className="w-3.5 h-3.5 text-sky-600" />
                          {days}d restantes (60d Atenção)
                        </span>
                      );
                    }
                    return (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        {days}d restantes (Prazo Seguro 90d+)
                      </span>
                    );
                  })()
                ) : (
                  <span className="text-xs text-slate-400 italic">Preencha a data de entrega</span>
                )}
              </div>
            </div>
          </div>

          {/* Observações / Histórico de Readequação */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Observações / Histórico de Readequação
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Enviado pedido de prorrogação..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          {/* Anotações da readequação (vinham da planilha e antes apareciam no cartão) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Readequação (anotações)
            </label>
            <textarea
              rows={2}
              value={readequationNotes}
              onChange={(e) => setReadequationNotes(e.target.value)}
              placeholder="Ex: Readequação aprovada em 10/11..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          {/* Footer Ações */}
          <div className="sticky bottom-0 bg-white -mx-6 px-6 py-3 border-t border-slate-200 flex items-center justify-end gap-3">
            {projectToEdit && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Tem certeza que deseja excluir o projeto "${projectToEdit.name}"?`)) {
                    deleteProject(projectToEdit.id);
                    onClose();
                  }
                }}
                className="mr-auto px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors"
              >
                Excluir projeto
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg shadow-xs transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{projectToEdit ? 'Salvar Alterações' : 'Criar Projeto'}</span>
            </button>
          </div>

        </form>
        )}

      </div>

      {/* Modal de Gerenciamento Completo de Tabelas */}
      <TablesModal
        isOpen={isTablesManagerOpen}
        onClose={() => setIsTablesManagerOpen(false)}
      />

      {/* Modal de Gerenciamento Completo de Leis de Incentivo */}
      <IncentiveLawsModal
        isOpen={isLawsManagerOpen}
        onClose={() => setIsLawsManagerOpen(false)}
      />
    </div>
  );
};
