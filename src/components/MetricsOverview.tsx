'use client';

import React, { useState } from 'react';
import { Search, X, Plus, Check, Layers, Scale } from 'lucide-react';
import { useProjects } from '@/context/ProjectContext';
import { IncentiveLawsModal } from '@/components/IncentiveLawsModal';
import { TablesModal } from '@/components/TablesModal';
import { FocusGroup, projectInGroup, themeOf } from '@/lib/boardGroups';

interface MetricsOverviewProps {
  focus: FocusGroup;
  onFocusChange: (g: FocusGroup) => void;
}

const KPIS: { key: FocusGroup; label: string; hint: string }[] = [
  { key: 'all', label: 'Total', hint: 'Projetos na tela' },
  { key: 'col_90', label: '90 dias', hint: 'Mais de 60 dias' },
  { key: 'col_60', label: '60 dias', hint: '46 a 60 dias' },
  { key: 'col_45', label: '45 dias', hint: 'Pedir prorrogação' },
  { key: 'col_risk', label: '32 dias · risco', hint: 'Limite legal' },
  { key: 'fundraising', label: 'Em captação', hint: 'Sem data de entrega' },
  { key: 'col_treaty', label: 'Em tratativa', hint: 'Prorrogação pedida' },
  { key: 'col_accountability', label: 'PC enviada', hint: 'Aguardando análise' },
  { key: 'col_completed', label: 'Concluídos', hint: 'PC aprovada' },
];

export const MetricsOverview: React.FC<MetricsOverviewProps> = ({ focus, onFocusChange }) => {
  const {
    projects,
    filteredProjects,
    selectedMechanism,
    setSelectedMechanism,
    searchQuery,
    setSearchQuery,
    availableMechanisms,
    addCustomLaw,
    deleteTable,
    incentiveLaws,
    selectedIncentiveLaw,
    setSelectedIncentiveLaw,
  } = useProjects();

  const [isAddingTable, setIsAddingTable] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [isTablesModalOpen, setIsTablesModalOpen] = useState(false);
  const [isLawsModalOpen, setIsLawsModalOpen] = useState(false);

  const handleSaveNewTable = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTableName.trim();
    if (!trimmed) return;
    if (addCustomLaw(trimmed)) {
      setSelectedMechanism(trimmed);
      setIsAddingTable(false);
      setNewTableName('');
    } else {
      alert(`A tabela "${trimmed}" já está cadastrada ou o nome é inválido.`);
    }
  };

  const countFor = (g: FocusGroup) => filteredProjects.filter((p) => projectInGroup(p, g)).length;
  const isAllMech = selectedMechanism === 'Todos' || selectedMechanism === 'Todas';
  const isAllLaw = selectedIncentiveLaw === 'Todas' || selectedIncentiveLaw === 'Todos';
  const hasFilter = !isAllMech || !isAllLaw || !!searchQuery.trim();

  return (
    <div className="bg-white border-b border-slate-200 no-print metrics-overview">
      <div className="w-full max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-6 py-3 space-y-3">
        {/* Filtros: Tabela, Lei e Busca */}
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
            <span className="text-[12px] font-medium text-slate-500 mr-1">Tabela</span>
            {availableMechanisms.map((mech) => {
              const isAll = mech === 'Todos' || mech === 'Todas';
              const isSelected = selectedMechanism === mech;
              const count = isAll ? projects.length : projects.filter((p) => p.lawMechanism === mech).length;
              const canQuickDelete = count === 0 && !isAll;
              return (
                <button
                  key={mech}
                  onClick={() => setSelectedMechanism(mech)}
                  className={`h-8 px-2.5 rounded-lg text-[12.5px] whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors ${
                    isSelected
                      ? 'bg-[#0F172A] border-[#0F172A] text-white font-medium'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {isAll ? 'Todas' : mech}
                  <span className={`text-[11px] tabular-nums ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>{count}</span>
                  {canQuickDelete && (
                    <span
                      role="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (confirm(`Excluir a tabela vazia "${mech}"?`)) await deleteTable(mech);
                      }}
                      className="-mr-1 px-1 rounded text-[12px] leading-none text-slate-400 hover:text-[#B91C1C]"
                      title={`Excluir tabela vazia "${mech}"`}
                    >
                      ×
                    </span>
                  )}
                </button>
              );
            })}

            {isAddingTable ? (
              <form onSubmit={handleSaveNewTable} className="h-8 flex items-center gap-1 bg-white border border-[#1D4ED8] rounded-lg px-1">
                <input
                  type="text"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  placeholder="Nome da tabela"
                  autoFocus
                  className="px-1.5 text-[12.5px] outline-none w-32 bg-transparent"
                />
                <button type="submit" title="Adicionar" className="p-1 rounded text-[#047857] hover:bg-[#ECFDF5]">
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingTable(false);
                    setNewTableName('');
                  }}
                  title="Cancelar"
                  className="p-1 rounded text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                onClick={() => setIsAddingTable(true)}
                className="h-8 px-2.5 rounded-lg text-[12.5px] inline-flex items-center gap-1 border border-dashed border-slate-300 text-slate-600 hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova tabela
              </button>
            )}
            <button
              onClick={() => setIsTablesModalOpen(true)}
              className="h-8 px-2.5 rounded-lg text-[12.5px] inline-flex items-center gap-1 text-slate-600 hover:bg-slate-100"
            >
              <Layers className="w-3.5 h-3.5" />
              Gerenciar tabelas
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[12px] font-medium text-slate-500">Lei</span>
            <select
              value={isAllLaw ? 'Todas' : selectedIncentiveLaw}
              onChange={(e) => setSelectedIncentiveLaw(e.target.value)}
              className="h-8 pl-2 pr-7 rounded-lg border border-slate-200 bg-white text-[12.5px] text-slate-700 max-w-[200px]"
            >
              <option value="Todas">Todas as leis</option>
              {incentiveLaws.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <button
              onClick={() => setIsLawsModalOpen(true)}
              className="h-8 px-2.5 rounded-lg text-[12.5px] inline-flex items-center gap-1 text-slate-600 hover:bg-slate-100"
            >
              <Scale className="w-3.5 h-3.5" />
              Gerenciar leis
            </button>

            <div className="relative w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar projeto, PRONAC, status…"
                className="w-full h-8 pl-8 pr-7 text-[12.5px] bg-white border border-slate-200 rounded-lg placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  title="Limpar busca"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Cartões de totais (clique para ver só aquele grupo) */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {KPIS.map((k) => {
            const t = themeOf(k.key);
            const active = focus === k.key && k.key !== 'all';
            const isRisk = k.key === 'col_risk';
            const count = countFor(k.key);
            return (
              <button
                key={k.key}
                onClick={() => onFocusChange(focus === k.key || k.key === 'all' ? 'all' : k.key)}
                title={k.key === 'all' ? 'Mostrar o quadro inteiro' : `Mostrar só: ${k.label}`}
                className="text-left rounded-xl px-3 py-2.5 transition-all hover:-translate-y-px"
                style={{
                  background: isRisk ? t.bg : '#FFFFFF',
                  border: active ? `2px solid ${t.fg}` : `1px solid ${isRisk ? t.border : '#E2E8F0'}`,
                  padding: active ? '9px 11px' : undefined,
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: t.dot }} />
                  <span className="text-[11px] font-semibold uppercase tracking-wide truncate" style={{ color: t.fg }}>
                    {k.label}
                  </span>
                </div>
                <p className="text-[24px] font-semibold leading-tight mt-1 tabular-nums" style={{ color: k.key === 'all' ? '#0F172A' : t.fg }}>
                  {count}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{k.key === 'all' && hasFilter ? 'Com os filtros' : k.hint}</p>
              </button>
            );
          })}
        </div>
      </div>

      <TablesModal isOpen={isTablesModalOpen} onClose={() => setIsTablesModalOpen(false)} />
      <IncentiveLawsModal isOpen={isLawsModalOpen} onClose={() => setIsLawsModalOpen(false)} />
    </div>
  );
};
