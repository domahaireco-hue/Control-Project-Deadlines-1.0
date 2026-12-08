'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Project, KanbanColumnId, KvStatus } from '@/types';
import { MoreVertical, Lock, Edit3, CheckCircle2, FileCheck2, Send, Trash2, ChevronDown } from 'lucide-react';
import { useProjects } from '@/context/ProjectContext';
import {
  KV_LABELS,
  boardColumnOf,
  daysSinceUpdate,
  deadlineLabel,
  formatDateBR,
  isBlank,
  relativeUpdate,
  themeOf,
} from '@/lib/boardGroups';

interface ProjectCardProps {
  project: Project;
  onEdit: (project: Project) => void;
}

const MOVE_TARGETS: { id: KanbanColumnId; label: string }[] = [
  { id: 'col_90', label: '90 dias' },
  { id: 'col_60', label: '60 dias' },
  { id: 'col_45', label: '45 dias' },
  { id: 'col_risk', label: '32 dias (risco)' },
  { id: 'col_completed', label: 'Concluídos' },
];

const KV_ORDER: KvStatus[] = ['nao_enviado', 'em_aprovacao', 'aprovada', 'reprovada'];

/** Fecha um menu ao clicar fora dele. */
function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);
  return ref;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onEdit }) => {
  const { moveCard, deleteProject, updateKvStatus, toggleTreaty, toggleCompleted } = useProjects();
  const [showMenu, setShowMenu] = useState(false);
  const [showKv, setShowKv] = useState(false);
  const menuRef = useClickOutside(showMenu, () => setShowMenu(false));
  const kvRef = useClickOutside(showKv, () => setShowKv(false));

  const col = boardColumnOf(project);
  const accent = themeOf(col).dot;
  const deadline = deadlineLabel(project);
  const kv = KV_LABELS[project.kvStatus || 'nao_enviado'] || KV_LABELS.nao_enviado;
  const stale = daysSinceUpdate(project);
  const isStale = stale !== null && stale >= 15 && !project.isCompleted;
  const code = isBlank(project.code) ? '' : project.code.split('\n')[0];
  const law = project.amendmentType || project.lawMechanism || '';
  const status = isBlank(project.status) ? '' : project.status;
  const notes = isBlank(project.notes) ? '' : project.notes;

  const handleQuickMove = (to: KanbanColumnId) => {
    moveCard(project.id, to, 'Movimentação rápida via menu do card');
    setShowMenu(false);
  };

  const row = (label: string, value: React.ReactNode, title?: string) => (
    <div className="grid grid-cols-[52px_1fr] gap-2 items-center min-h-[20px]">
      <span className="text-[11px] text-slate-400">{label}</span>
      <div className="text-[12px] text-slate-700 truncate min-w-0" title={title}>
        {value}
      </div>
    </div>
  );

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', project.id);
        e.dataTransfer.effectAllowed = 'move';
        e.currentTarget.classList.add('opacity-40');
      }}
      onDragEnd={(e) => e.currentTarget.classList.remove('opacity-40')}
      onClick={() => onEdit(project)}
      className="project-card group relative bg-white border border-slate-200 rounded-xl p-3 cursor-grab active:cursor-grabbing select-none hover:border-slate-300 hover:shadow-[0_4px_12px_-4px_rgba(15,23,42,0.12)] transition-all"
      style={{ boxShadow: `inset 3px 0 0 ${accent}` }}
    >
      {/* Nome + menu */}
      <div className="flex items-start gap-1.5">
        <h3
          className="flex-1 min-w-0 text-[13px] font-semibold text-slate-900 leading-[18px] line-clamp-2 h-9"
          title={project.name}
        >
          {project.name}
        </h3>
        <div className="relative shrink-0 -mr-1 -mt-0.5" ref={menuRef} onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => setShowMenu((v) => !v)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            title="Ações do projeto"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-7 z-40 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1 text-[12.5px]">
              <MenuItem icon={<Edit3 className="w-3.5 h-3.5" />} onClick={() => { setShowMenu(false); onEdit(project); }}>
                Abrir / editar
              </MenuItem>
              <MenuItem
                icon={<FileCheck2 className="w-3.5 h-3.5 text-[#7E22CE]" />}
                onClick={() => { toggleTreaty(project.id); setShowMenu(false); }}
              >
                {project.isInTreaty ? 'Tirar de Em Tratativa' : 'Marcar Em Tratativa'}
              </MenuItem>
              {project.columnId !== 'col_accountability' && (
                <MenuItem icon={<Send className="w-3.5 h-3.5 text-[#475569]" />} onClick={() => handleQuickMove('col_accountability')}>
                  Marcar PC Enviada
                </MenuItem>
              )}
              <MenuItem
                icon={<CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E]" />}
                onClick={() => { toggleCompleted(project.id); setShowMenu(false); }}
              >
                {project.isCompleted ? 'Desmarcar concluído' : 'Marcar concluído'}
              </MenuItem>
              <div className="border-t border-slate-100 my-1" />
              <p className="px-3 py-1 text-[10.5px] font-semibold text-slate-400 uppercase tracking-wide">Mover para</p>
              {MOVE_TARGETS.filter((t) => t.id !== col).map((t) => (
                <MenuItem
                  key={t.id}
                  icon={<span className="w-2 h-2 rounded-full" style={{ background: themeOf(t.id).dot }} />}
                  onClick={() => handleQuickMove(t.id)}
                >
                  {t.label}
                </MenuItem>
              ))}
              <div className="border-t border-slate-100 my-1" />
              <MenuItem
                danger
                icon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={() => {
                  setShowMenu(false);
                  if (confirm(`Tem certeza que deseja excluir o projeto "${project.name}"?`)) deleteProject(project.id);
                }}
              >
                Excluir projeto
              </MenuItem>
            </div>
          )}
        </div>
      </div>

      {/* Código · Lei */}
      <p className="mt-1 text-[11.5px] text-slate-500 truncate h-4" title={[code && `#${code}`, law].filter(Boolean).join(' · ')}>
        {code ? <span className="font-mono">#{code}</span> : <span>—</span>}
        {law && <span> · {law}</span>}
      </p>

      {/* Ficha fixa */}
      <div className="mt-2.5 space-y-1">
        {row('Entrega', formatDateBR(project.targetDate))}
        {row(
          'Prazo',
          <span className="inline-block px-1.5 rounded text-[11.5px] font-medium" style={{ color: deadline.fg, background: deadline.bg }}>
            {deadline.text}
          </span>,
        )}
        {row('Status', status || '—', status)}
        {row(
          'Arte',
          <div className="relative inline-block" ref={kvRef} onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowKv((v) => !v)}
              className="inline-flex items-center gap-0.5 px-1.5 rounded text-[11.5px] font-medium hover:ring-1 hover:ring-slate-300"
              style={{ color: kv.fg, background: kv.bg }}
              title="Clique para mudar o status da arte (KV)"
            >
              {kv.label}
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showKv && (
              <div className="absolute left-0 top-6 z-40 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1 text-[12.5px]">
                {KV_ORDER.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      updateKvStatus(project.id, s);
                      setShowKv(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 ${
                      (project.kvStatus || 'nao_enviado') === s ? 'font-semibold' : ''
                    }`}
                    style={{ color: KV_LABELS[s].fg }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: KV_LABELS[s].fg }} />
                    {KV_LABELS[s].label}
                  </button>
                ))}
              </div>
            )}
          </div>,
        )}
        {row('Obs', notes || '—', notes)}
      </div>

      {/* Rodapé */}
      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
        {isStale ? (
          <span className="font-medium text-[#B91C1C]" title="Projeto sem nenhuma alteração há 15 dias ou mais">
            ⚠️ Sem atualização há {stale}d
          </span>
        ) : (
          <span className="text-slate-400">Atualizado {relativeUpdate(project)}</span>
        )}
        {project.isManualColumn && (
          <span title="Posição fixada à mão (não muda de coluna sozinho)" className="text-slate-400">
            <Lock className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );
};

const MenuItem: React.FC<{ icon: React.ReactNode; onClick: () => void; danger?: boolean; children: React.ReactNode }> = ({
  icon,
  onClick,
  danger,
  children,
}) => (
  <button
    onClick={onClick}
    className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${
      danger ? 'text-[#B91C1C] hover:bg-[#FEF2F2]' : 'text-slate-700 hover:bg-slate-50'
    }`}
  >
    <span className="w-4 inline-flex justify-center">{icon}</span>
    {children}
  </button>
);
