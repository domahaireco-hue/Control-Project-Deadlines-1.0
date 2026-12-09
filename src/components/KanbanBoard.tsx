'use client';

import React, { useMemo, useState } from 'react';
import { useProjects } from '@/context/ProjectContext';
import { KanbanColumn } from './KanbanColumn';
import { ProjectCard } from './ProjectCard';
import { PrintReportView } from './PrintReportView';
import { Project } from '@/types';
import { LayoutGrid, List, Printer, X } from 'lucide-react';
import { PdfSnapshotService } from '@/services/pdfSnapshotService';
import { formatHistoryEntry } from '@/lib/historyFormat';
import {
  FocusGroup,
  KV_LABELS,
  boardColumnOf,
  deadlineLabel,
  formatDateBR,
  isBlank,
  projectInGroup,
  themeOf,
} from '@/lib/boardGroups';

interface KanbanBoardProps {
  onEditProject: (project: Project) => void;
  focus: FocusGroup;
  onFocusChange: (g: FocusGroup) => void;
}

const FOCUS_NAMES: Record<string, string> = {
  col_90: '90 dias',
  col_60: '60 dias',
  col_45: '45 dias',
  col_risk: '32 dias (risco)',
  fundraising: 'Em captação',
  col_treaty: 'Em tratativa',
  col_accountability: 'PC enviada',
  col_completed: 'Concluídos',
};

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ onEditProject, focus, onFocusChange }) => {
  const { columns, filteredProjects, selectedMechanism, searchQuery } = useProjects();
  const [view, setView] = useState<'board' | 'list'>('board');

  const handlePrint = () => {
    PdfSnapshotService.printKanbanSnapshot({
      company: 'Quest Consult',
      systemName: 'Quest Deadline Control',
      generatedAt: new Date().toISOString(),
      totalProjects: filteredProjects.length,
      criticalCount: filteredProjects.filter((p) => boardColumnOf(p) === 'col_risk').length,
    });
  };

  const byColumn = useMemo(() => {
    const map: Record<string, Project[]> = {};
    for (const col of columns) map[col.id] = [];
    for (const p of filteredProjects) {
      const c = boardColumnOf(p);
      (map[c] ||= []).push(p);
    }
    return map;
  }, [columns, filteredProjects]);

  const focused = focus === 'all' ? [] : filteredProjects.filter((p) => projectInGroup(p, focus));
  const ft = themeOf(focus);

  // Grupos mostrados na Lista: todas as colunas, ou só o grupo escolhido
  const listGroups: { key: string; title: string; items: Project[] }[] =
    focus === 'all'
      ? columns.map((c) => ({ key: c.id, title: c.title, items: byColumn[c.id] || [] }))
      : [{ key: focus, title: FOCUS_NAMES[focus] || focus, items: focused }];

  return (
    <div className="w-full">
      {/* Barra: Quadro | Lista e Imprimir */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70">
          {(
            [
              ['board', 'Quadro', LayoutGrid],
              ['list', 'Lista', List],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              onClick={() => setView(k)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] transition-colors ${
                view === k ? 'bg-white text-slate-900 font-medium shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[12px] text-slate-500">
            {filteredProjects.length} projeto{filteredProjects.length === 1 ? '' : 's'} · arraste o cartão para mudar de coluna
          </span>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            title="Imprimir a lista em paisagem"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            Imprimir lista
          </button>
        </div>
      </div>

      {/* Aviso de grupo em foco */}
      {focus !== 'all' && (
        <div
          className="no-print flex items-center justify-between gap-3 mb-3 px-3.5 py-2 rounded-xl border text-[13px]"
          style={{ background: ft.bg, borderColor: ft.border, color: ft.fg }}
        >
          <span>
            Mostrando só <strong>{FOCUS_NAMES[focus]}</strong> · {focused.length} projeto{focused.length === 1 ? '' : 's'}
          </span>
          <button onClick={() => onFocusChange('all')} className="inline-flex items-center gap-1 font-medium hover:underline">
            <X className="w-3.5 h-3.5" />
            Ver quadro inteiro
          </button>
        </div>
      )}

      {/* QUADRO */}
      {view === 'board' && focus === 'all' && (
        <div className="kanban-board-container grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {columns.map((col) => (
            <KanbanColumn key={col.id} column={col} projects={byColumn[col.id] || []} onEditProject={onEditProject} />
          ))}
        </div>
      )}

      {view === 'board' && focus !== 'all' && (
        <div className="kanban-board-container">
          {focused.length === 0 ? (
            <div className="py-16 text-center text-[13px] text-slate-500 bg-white border border-dashed border-slate-300 rounded-xl">
              Nenhum projeto neste grupo com os filtros atuais.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
              {focused.map((p) => (
                <ProjectCard key={p.id} project={p} onEdit={onEditProject} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* LISTA */}
      {view === 'list' && (
        <div className="no-print space-y-4">
          {listGroups.map((g) => {
            const t = themeOf(g.key);
            return (
              <section key={g.key} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <header className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-200" style={{ background: t.bg }}>
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: t.dot }} />
                  <h3 className="text-[13px] font-semibold" style={{ color: t.fg }}>
                    {g.title}
                  </h3>
                  <span className="text-[12px] text-slate-500">{g.items.length}</span>
                </header>
                {g.items.length === 0 ? (
                  <p className="px-4 py-3 text-[12.5px] text-slate-400">Nenhum projeto.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12.5px]">
                      <thead>
                        <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                          <th className="px-4 py-2 font-medium">Projeto</th>
                          <th className="px-3 py-2 font-medium w-[100px]">Entrega</th>
                          <th className="px-3 py-2 font-medium w-[130px]">Prazo</th>
                          <th className="px-3 py-2 font-medium">Status</th>
                          <th className="px-3 py-2 font-medium w-[120px]">Arte (KV)</th>
                          <th className="px-4 py-2 font-medium">Última atualização</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.items.map((p) => (
                          <ListRow key={p.id} project={p} onOpen={() => onEditProject(p)} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Relatório de impressão (só aparece ao imprimir) */}
      <div className="print-only">
        <PrintReportView projects={filteredProjects} selectedMechanism={selectedMechanism} searchQuery={searchQuery} />
      </div>
    </div>
  );
};

const ListRow: React.FC<{ project: Project; onOpen: () => void }> = ({ project: p, onOpen }) => {
  const d = deadlineLabel(p);
  const kv = KV_LABELS[p.kvStatus || 'nao_enviado'] || KV_LABELS.nao_enviado;
  const code = isBlank(p.code) ? '' : p.code.split('\n')[0];
  const last = p.history && p.history[0];
  const lastText = last ? formatHistoryEntry(last) : null;
  return (
    <tr onClick={onOpen} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer align-top">
      <td className="px-4 py-2.5 max-w-[360px]">
        <p className="font-medium text-slate-900 line-clamp-2">{p.name}</p>
        <p className="text-[11.5px] text-slate-500 truncate">
          {code ? `#${code}` : '—'}
          {(p.amendmentType || p.lawMechanism) && ` · ${p.amendmentType || p.lawMechanism}`}
        </p>
      </td>
      <td className="px-3 py-2.5 text-slate-700 tabular-nums">{formatDateBR(p.targetDate)}</td>
      <td className="px-3 py-2.5">
        <span className="inline-block px-1.5 rounded text-[11.5px] font-medium whitespace-nowrap" style={{ color: d.fg, background: d.bg }}>
          {d.text}
        </span>
      </td>
      <td className="px-3 py-2.5 text-slate-700 max-w-[260px]">
        <span className="line-clamp-2">{isBlank(p.status) ? '—' : p.status}</span>
      </td>
      <td className="px-3 py-2.5">
        <span className="inline-block px-1.5 rounded text-[11.5px] font-medium whitespace-nowrap" style={{ color: kv.fg, background: kv.bg }}>
          {kv.label}
        </span>
      </td>
      <td className="px-4 py-2.5 text-slate-600 max-w-[320px]">
        {last ? (
          <>
            <p className="line-clamp-1" title={lastText?.details || lastText?.action}>
              {lastText?.action}
            </p>
            <p className="text-[11px] text-slate-400">
              {new Date(last.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              {last.user ? ` · ${last.user}` : ''}
            </p>
          </>
        ) : (
          '—'
        )}
      </td>
    </tr>
  );
};
