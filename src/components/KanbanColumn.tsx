'use client';

import React, { useState } from 'react';
import { KanbanColumnConfig, Project } from '@/types';
import { ProjectCard } from './ProjectCard';
import { useProjects } from '@/context/ProjectContext';
import { themeOf } from '@/lib/boardGroups';

interface KanbanColumnProps {
  column: KanbanColumnConfig;
  projects: Project[];
  onEditProject: (project: Project) => void;
}

export const KanbanColumn: React.FC<KanbanColumnProps> = ({ column, projects, onEditProject }) => {
  const { moveCard } = useProjects();
  const [isDragOver, setIsDragOver] = useState(false);
  const t = themeOf(column.id);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const cardId = e.dataTransfer.getData('text/plain');
        if (cardId) moveCard(cardId, column.id, `Movido manualmente para a coluna ${column.title}`);
      }}
      className="kanban-column flex flex-col rounded-2xl bg-slate-100/80 border transition-colors min-h-[520px] max-h-[82vh]"
      style={{
        borderColor: isDragOver ? t.fg : '#E2E8F0',
        background: isDragOver ? t.bg : undefined,
      }}
    >
      <div className="px-3 pt-3 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.dot }} />
            <h2 className="text-[13px] font-semibold truncate" style={{ color: t.fg }}>
              {column.title}
            </h2>
          </div>
          <span
            className="min-w-[26px] h-[22px] px-1.5 inline-flex items-center justify-center rounded-full text-[12px] font-semibold tabular-nums"
            style={{ color: t.fg, background: t.bg, border: `1px solid ${t.border}` }}
          >
            {projects.length}
          </span>
        </div>
        <p className="text-[11px] text-slate-500 mt-0.5 truncate pl-[18px]" title={column.subtitle}>
          {column.subtitle}
        </p>
      </div>

      <div className="px-2 pb-2 flex-1 overflow-y-auto space-y-2">
        {projects.length === 0 ? (
          <div className="h-32 flex items-center justify-center text-center px-3 border border-dashed border-slate-300 rounded-xl text-[12px] text-slate-400">
            Nenhum projeto aqui.
            <br />
            Arraste um cartão para cá.
          </div>
        ) : (
          projects.map((project) => <ProjectCard key={project.id} project={project} onEdit={onEditProject} />)
        )}
      </div>
    </div>
  );
};
