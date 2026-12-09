'use client';

import React from 'react';
import { UploadCloud, Plus, Bell, Printer, Mail, LogOut } from 'lucide-react';
import { useProjects } from '@/context/ProjectContext';
import { useAuth } from '@/context/AuthContext';
import { PdfSnapshotService } from '@/services/pdfSnapshotService';

interface HeaderProps {
  onOpenUpload: () => void;
  onOpenNewProject: () => void;
  onOpenNotifications: () => void;
  onOpenDailyReport: () => void;
}

const SYNC_PILL: Record<string, { label: string; dot: string; fg: string; bg: string; border: string; title: string }> = {
  synced: {
    label: 'Sincronizado · histórico em tempo real',
    dot: '#10B981',
    fg: '#047857',
    bg: '#ECFDF5',
    border: '#A7F3D0',
    title: 'Conectado ao banco. As alterações da equipe aparecem aqui sozinhas (a cada 20 segundos).',
  },
  syncing: {
    label: 'Sincronizando…',
    dot: '#F59E0B',
    fg: '#B45309',
    bg: '#FFFBEB',
    border: '#FDE68A',
    title: 'Enviando ou buscando alterações no banco.',
  },
  local: {
    label: 'Modo local',
    dot: '#94A3B8',
    fg: '#475569',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    title: 'Sem conexão configurada com o banco.',
  },
  error: {
    label: 'Sem conexão com o banco',
    dot: '#EF4444',
    fg: '#B91C1C',
    bg: '#FEF2F2',
    border: '#FECACA',
    title: 'Erro ao falar com o banco. Recarregue a página; se continuar, avise o suporte.',
  },
};

export const Header: React.FC<HeaderProps> = ({
  onOpenUpload,
  onOpenNewProject,
  onOpenNotifications,
  onOpenDailyReport,
}) => {
  const { projects, historyLogs, syncStatus } = useProjects();
  const { user, logout } = useAuth();
  const pill = SYNC_PILL[syncStatus] || SYNC_PILL.local;

  const handleExportPdf = () => {
    PdfSnapshotService.printKanbanSnapshot({
      company: 'Quest Consult',
      systemName: 'Quest Deadline Control',
      generatedAt: new Date().toISOString(),
      totalProjects: projects.length,
      criticalCount: projects.filter((p) => p.columnId === 'col_risk' || (p.columnId as string) === 'col_32').length,
    });
  };

  const btn =
    'inline-flex items-center gap-1.5 h-9 px-3 text-[13px] font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors';

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="w-full max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-6 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src="/logo.png" alt="Quest" className="h-7 w-auto object-contain shrink-0 select-none" />
          <div className="h-6 w-px bg-slate-200 hidden sm:block" />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 leading-tight">Controle de Prazos</p>
            <span
              title={pill.title}
              className="inline-flex items-center gap-1.5 mt-0.5 px-2 py-[1px] rounded-full text-[11px] font-medium border"
              style={{ color: pill.fg, background: pill.bg, borderColor: pill.border }}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${syncStatus === 'syncing' ? 'animate-ping' : ''}`}
                style={{ background: pill.dot }}
              />
              {pill.label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenDailyReport}
            className={btn}
            title="Enviar o relatório de prazos por e-mail (Catelani, TK, Lucas e Bruno)"
          >
            <Mail className="w-4 h-4 text-slate-500" />
            Relatório por e-mail
          </button>
          <button onClick={handleExportPdf} className={btn} title="Imprimir ou salvar em PDF (paisagem)">
            <Printer className="w-4 h-4 text-slate-500" />
            Imprimir / PDF
          </button>
          <button onClick={onOpenUpload} className={btn} title="Importar ou atualizar pela planilha (.xlsx / .csv)">
            <UploadCloud className="w-4 h-4 text-slate-500" />
            Importar planilha
          </button>
          <button
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white transition-colors"
            title="Cadastrar um projeto novo"
          >
            <Plus className="w-4 h-4" />
            Novo projeto
          </button>

          <button
            onClick={onOpenNotifications}
            title="Histórico de e-mails e avisos enviados"
            className="relative h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <Bell className="w-4 h-4" />
            {historyLogs.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 h-[18px] min-w-[18px] px-1 inline-flex items-center justify-center rounded-full bg-[#B91C1C] text-[10px] font-semibold text-white">
                {historyLogs.length}
              </span>
            )}
          </button>

          {user && (
            <div className="flex items-center gap-2 pl-2 ml-1 border-l border-slate-200">
              <div className="flex items-center gap-2" title={`Conectado como ${user.name} (${user.email})`}>
                <div className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#1D4ED8] font-semibold text-[12px] flex items-center justify-center">
                  {user.avatarInitials}
                </div>
                <div className="hidden lg:block leading-tight">
                  <p className="text-[13px] font-medium text-slate-900">{user.name}</p>
                  <p className="text-[11px] text-slate-500 truncate max-w-[140px]">{user.role.split('/')[0]}</p>
                </div>
              </div>
              <button
                onClick={logout}
                title="Sair do sistema"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
