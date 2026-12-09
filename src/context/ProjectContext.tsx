'use client';

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { Project, KanbanColumnConfig, KanbanColumnId, CardMoveEvent, NotificationLog, ImportResult, KvStatus, ProjectHistoryEntry } from '@/types';
import { notificationService } from '@/services/notificationService';
import { FunnelService, FunnelAdvanceResult } from '@/services/funnelService';
import { parseSpreadsheetBuffer, isProjectInFundraising, calculateDaysRemaining, determineKanbanColumn } from '@/services/spreadsheetService';
import { ProjectService } from '@/services/projectService';
import { isSupabaseConfigured } from '@/lib/supabase';
import { summarizeChanges } from '@/lib/historyFormat';
import { useAuth } from '@/context/AuthContext';
import initialProjectsData from '@/data/initialProjects.json';

/**
 * Pede ao servidor o alerta imediato de tratativa. Espera o projeto ser salvo antes,
 * porque o servidor lê os dados do banco (o navegador não tem mais a chave do AgentMail).
 */
async function requestTreatyAlert(projectId: string, saving: Promise<unknown> | null): Promise<void> {
  try {
    if (saving) await saving;
    const res = await fetch('/api/alerts/treaty', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId }),
    });
    if (!res.ok) {
      console.error('[ProjectContext] Falha ao solicitar alerta de tratativa:', res.status, await res.text());
    }
  } catch (err) {
    console.error('[ProjectContext] Falha ao solicitar alerta de tratativa:', err);
  }
}

export const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  {
    id: 'col_90',
    title: '90 Dias',
    subtitle: 'Vencimento em torno de 90 dias ou superior (> 60 dias)',
    badgeLabel: 'Prazo Seguro',
    minDays: 61,
    accentColor: '#10b981', // emerald
    lightBg: 'bg-emerald-50/60',
    borderClass: 'border-emerald-200',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    headerBg: 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white',
  },
  {
    id: 'col_60',
    title: '60 Dias',
    subtitle: 'Vencimento entre 46 e 60 dias restantes',
    badgeLabel: 'Atenção Operacional',
    minDays: 46,
    maxDays: 60,
    accentColor: '#0284c7', // sky
    lightBg: 'bg-sky-50/60',
    borderClass: 'border-sky-200',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    headerBg: 'bg-gradient-to-r from-sky-600 to-blue-700 text-white',
  },
  {
    id: 'col_45',
    title: '45 Dias',
    subtitle: 'Alerta para preparar prorrogação (33 a 45 dias)',
    badgeLabel: 'Alerta Prorrogação',
    minDays: 33,
    maxDays: 45,
    accentColor: '#f59e0b', // amber
    lightBg: 'bg-amber-50/60',
    borderClass: 'border-amber-200',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    headerBg: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white',
  },
  {
    id: 'col_risk',
    title: '32 Dias (Risco)',
    subtitle: 'Limite legal para pedir prorrogação (<= 32 dias)',
    badgeLabel: 'Ação Imediata',
    maxDays: 32,
    accentColor: '#ef4444', // red
    lightBg: 'bg-red-50/60',
    borderClass: 'border-red-200',
    badgeClass: 'bg-red-100 text-red-800 border-red-300 animate-pulse',
    headerBg: 'bg-gradient-to-r from-red-600 to-rose-700 text-white',
  },
  {
    id: 'col_treaty',
    title: 'Em Tratativa',
    subtitle: 'Prorrogação solicitada / Em análise no órgão',
    badgeLabel: 'Prorrogação',
    accentColor: '#9333ea', // purple
    lightBg: 'bg-purple-50/70',
    borderClass: 'border-purple-200',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-300',
    headerBg: 'bg-gradient-to-r from-purple-700 to-indigo-800 text-white',
  },
  {
    id: 'col_accountability',
    title: 'Prestação de Contas Enviada',
    subtitle: 'PC enviada ao órgão / Aguardando análise',
    badgeLabel: 'PC Enviada',
    accentColor: '#475569', // slate
    lightBg: 'bg-slate-50/70',
    borderClass: 'border-slate-300',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    headerBg: 'bg-gradient-to-r from-slate-600 to-slate-800 text-white',
  },
  {
    id: 'col_completed',
    title: 'Concluídos / Finalizados',
    subtitle: 'PC aprovada / Projeto finalizado',
    badgeLabel: 'Finalizado',
    accentColor: '#0d9488', // teal
    lightBg: 'bg-teal-50/60',
    borderClass: 'border-teal-200',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-300',
    headerBg: 'bg-gradient-to-r from-teal-600 to-emerald-700 text-white',
  },
];

export type TreatyFilter = 'ALL' | 'ACTIVE' | 'TREATY' | 'COMPLETED';
export type SyncStatus = 'synced' | 'syncing' | 'local' | 'error';

export const DEFAULT_INCENTIVE_LAWS: string[] = [
  'Emenda 2026',
  'Emenda 24-25',
  'Emenda Federal',
  'Emenda Estadual',
  'Emenda Municipal',
  'Emenda Especial (PIX)',
  'Lei Rouanet (Artigo 18)',
  'Lei Rouanet (Artigo 26)',
  'PROAC ICMS',
  'PROAC Editais',
  'PROMAC São Paulo',
  'Lei Federal do Esporte',
  'Lei Estadual do Esporte',
  'MG - ICMS Cultural',
];

interface ProjectContextType {
  projects: Project[];
  columns: KanbanColumnConfig[];
  // Tabelas (Abas de Origem)
  selectedMechanism: string;
  setSelectedMechanism: (mech: string) => void;
  selectedTable: string;
  setSelectedTable: (table: string) => void;
  availableTables: string[];
  addTable: (name: string) => { success: boolean; error?: string };
  deleteTable: (name: string, targetTableForProjects?: string) => Promise<{ success: boolean; error?: string }>;
  getProjectsCountByTable: (name: string) => number;
  // Leis de Incentivo
  incentiveLaws: string[];
  selectedIncentiveLaw: string;
  setSelectedIncentiveLaw: (law: string) => void;
  addIncentiveLaw: (name: string) => { success: boolean; error?: string };
  deleteIncentiveLaw: (name: string) => { success: boolean; error?: string };
  getProjectsCountByLaw: (name: string) => number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  treatyFilter: TreatyFilter;
  setTreatyFilter: (tf: TreatyFilter) => void;
  filteredProjects: Project[];
  availableMechanisms: string[];
  historyLogs: NotificationLog[];
  isAdvancingFunnel: boolean;
  activeToast: NotificationLog | null;
  dismissToast: () => void;
  // Supabase & Sincronização
  syncStatus: SyncStatus;
  isSupabaseConnected: boolean;
  // Ações
  moveCard: (cardId: string, toColumn: KanbanColumnId, reason?: string) => Promise<void>;
  updateKvStatus: (cardId: string, status: KvStatus) => void;
  toggleProacField: (cardId: string, field: 'agendaViva' | 'proacSystem') => void;
  toggleTreaty: (cardId: string) => void;
  toggleCompleted: (cardId: string) => void;
  addProjectHistoryNote: (cardId: string, noteText: string, newStatus?: string) => void;
  addProject: (newProj: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateProject: (id: string, updates: Partial<Project>, logNote?: string) => void;
  deleteProject: (id: string) => void;
  importSpreadsheet: (buffer: ArrayBuffer, replaceAll?: boolean) => Promise<ImportResult>;
  clearAllProjects: () => boolean;
  addCustomLaw: (name: string) => boolean;
  runFunnelAdvance: (force?: boolean) => Promise<FunnelAdvanceResult>;
  sendDailyReportEmail: (pdfBase64?: string, filename?: string) => Promise<{
    log?: NotificationLog;
    summary?: any;
    success?: boolean;
    emailSent?: boolean;
    mailError?: string;
    message?: string;
  }>;
  resetToDefault: () => void;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'quest_deadline_control_projects_v6';

// Normaliza colunas e garante alocação correta para concluídos e tratativa
function normalizeColumn(col: string, isCompleted?: boolean, isInTreaty?: boolean): KanbanColumnId {
  if (isCompleted || col === 'col_completed') return 'col_completed';
  if ((isInTreaty || col === 'col_treaty') && !isCompleted) return 'col_treaty';
  if (col === 'col_30') return 'col_45';
  if (col === 'col_32') return 'col_risk';
  if (col === 'col_90' || col === 'col_60' || col === 'col_45' || col === 'col_risk' || col === 'col_treaty' || col === 'col_accountability' || col === 'col_completed') return col as KanbanColumnId;
  return 'col_90';
}

export const ProjectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const activeUserId = user?.id || null;
  const getActiveUserName = useCallback(() => user?.name || 'Equipe Quest', [user]);

  // Carregamento inicial síncrono para SSR / Hidratação rápida
  const [projects, setProjects] = useState<Project[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map((p: Project) => ({
              ...p,
              columnId: normalizeColumn(p.columnId, p.isCompleted, p.isInTreaty),
            }));
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar do cache local:', err);
      }
    }
    return (initialProjectsData as Project[]).map((p) => ({
      ...p,
      columnId: normalizeColumn(p.columnId, p.isCompleted, p.isInTreaty),
    }));
  });

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'syncing' : 'local'
  );
  const [selectedMechanism, setSelectedMechanism] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [treatyFilter, setTreatyFilter] = useState<TreatyFilter>('ALL');
  const [historyLogs, setHistoryLogs] = useState<NotificationLog[]>([]);
  const [isAdvancingFunnel, setIsAdvancingFunnel] = useState<boolean>(false);
  const [activeToast, setActiveToast] = useState<NotificationLog | null>(null);

  // =========================================================================
  // INTEGRAÇÃO SUPABASE: Carregamento Inicial + Assinatura Realtime Multi-User
  // =========================================================================
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSyncStatus('local');
      return;
    }

    // A rota /api/projects exige login: só busca depois que o usuário entrou.
    // (Antes buscava ao abrir a página, falhava sem sessão e não tentava de novo após o login.)
    if (!activeUserId) {
      setSyncStatus('syncing');
      return;
    }

    let isMounted = true;
    setSyncStatus('syncing');

    // 1. Busca dados centralizados no Supabase PostgreSQL
    ProjectService.fetchAllProjects()
      .then(async ({ data, error }) => {
        if (!isMounted) return;

        if (error) {
          console.warn('[Supabase] Falha ao consultar tabela projects:', error.message);
          setSyncStatus('error');
          return;
        }

        if (Array.isArray(data) && data.length > 0) {
          setProjects(
            data.map((p) => ({
              ...p,
              columnId: normalizeColumn(p.columnId, p.isCompleted, p.isInTreaty),
            }))
          );
          setSyncStatus('synced');
        } else {
          // Se o banco estiver vazio, faz auto-seed da base padrão Quest Consult
          console.log('[Supabase] Tabela vazia detectada. Executando seed inicial automático...');
          const initialNormalized = (initialProjectsData as Project[]).map((p) => ({
            ...p,
            columnId: normalizeColumn(p.columnId, p.isCompleted, p.isInTreaty),
          }));

          const res = await ProjectService.saveProjectsBatch(initialNormalized);
          if (isMounted) {
            if (res.success) {
              setProjects(initialNormalized);
              setSyncStatus('synced');
            } else {
              setSyncStatus('error');
            }
          }
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.error('[Supabase] Erro de rede ou credenciais:', err);
          setSyncStatus('error');
        }
      });

    // 2. Conecta ao canal Realtime do Supabase (escuta mudanças feitas por outros membros)
    const unsubscribeRealtime = ProjectService.subscribeToRealtimeChanges((change) => {
      if (!isMounted) return;

      if (change.eventType === 'DELETE' && change.oldId) {
        setProjects((prev) => prev.filter((p) => p.id !== change.oldId));
      } else if (change.project) {
        const incoming = {
          ...change.project,
          columnId: normalizeColumn(change.project.columnId, change.project.isCompleted, change.project.isInTreaty),
        };
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === incoming.id);
          if (exists) {
            return prev.map((p) => (p.id === incoming.id ? incoming : p));
          } else {
            return [incoming, ...prev];
          }
        });
      }
    });

    return () => {
      isMounted = false;
      if (unsubscribeRealtime) unsubscribeRealtime();
    };
  }, [activeUserId]);

  // Mantém backup local no localStorage sempre atualizado
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(projects));
      } catch (err) {
        console.warn('Erro ao salvar no localStorage:', err);
      }
    }
  }, [projects]);

  // Registra ouvinte do serviço de notificações
  useEffect(() => {
    const unsubscribe = notificationService.subscribe((log) => {
      setHistoryLogs((prev) => [log, ...prev].slice(0, 50));
      setActiveToast(log);
    });
    return unsubscribe;
  }, []);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  // =========================================================================
  // LEIS DE INCENTIVO (Adicionar, Excluir com validação de projetos vinculados)
  // =========================================================================
  const INCENTIVE_LAWS_STORAGE_KEY = 'quest_incentive_laws_v3';
  const [storedIncentiveLaws, setStoredIncentiveLaws] = useState<string[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_INCENTIVE_LAWS;
    try {
      const saved = localStorage.getItem(INCENTIVE_LAWS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_INCENTIVE_LAWS;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(INCENTIVE_LAWS_STORAGE_KEY, JSON.stringify(storedIncentiveLaws));
      } catch (err) {
        console.warn('Erro ao salvar leis no localStorage:', err);
      }
    }
  }, [storedIncentiveLaws]);

  // Lista consolidada de Leis de Incentivo (cadastradas + existentes em projetos)
  const incentiveLaws = useMemo(() => {
    const set = new Set<string>(storedIncentiveLaws);
    projects.forEach((p) => {
      if (p.amendmentType && p.amendmentType.trim()) {
        set.add(p.amendmentType.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [storedIncentiveLaws, projects]);

  const [selectedIncentiveLaw, setSelectedIncentiveLaw] = useState<string>('Todas');

  // Conta projetos vinculados a uma lei
  const getProjectsCountByLaw = useCallback(
    (name: string): number => {
      const lower = name.trim().toLowerCase();
      return projects.filter(
        (p) => (p.amendmentType || '').trim().toLowerCase() === lower
      ).length;
    },
    [projects]
  );

  // Cadastrar nova Lei de Incentivo
  const addIncentiveLaw = useCallback(
    (name: string): { success: boolean; error?: string } => {
      const trimmed = name.trim();
      if (!trimmed || trimmed.toLowerCase() === 'todas' || trimmed.toLowerCase() === 'todos') {
        return { success: false, error: 'O nome da Lei de Incentivo não pode ser vazio ou genérico.' };
      }
      const alreadyExists = incentiveLaws.some(
        (l) => l.toLowerCase() === trimmed.toLowerCase()
      );
      if (alreadyExists) {
        return { success: false, error: `A Lei de Incentivo "${trimmed}" já está cadastrada.` };
      }
      setStoredIncentiveLaws((prev) => Array.from(new Set([...prev, trimmed])));
      return { success: true };
    },
    [incentiveLaws]
  );

  // Excluir Lei de Incentivo (apenas se nenhum projeto vinculado)
  const deleteIncentiveLaw = useCallback(
    (name: string): { success: boolean; error?: string } => {
      const trimmed = name.trim();
      const count = getProjectsCountByLaw(trimmed);
      if (count > 0) {
        return {
          success: false,
          error: `Não é possível excluir a Lei de Incentivo "${trimmed}" pois existem ${count} projeto(s) vinculados a ela. Altere ou remova os projetos antes de excluir.`,
        };
      }
      setStoredIncentiveLaws((prev) =>
        prev.filter((l) => l.toLowerCase() !== trimmed.toLowerCase())
      );
      if (selectedIncentiveLaw.toLowerCase() === trimmed.toLowerCase()) {
        setSelectedIncentiveLaw('Todas');
      }
      return { success: true };
    },
    [getProjectsCountByLaw, selectedIncentiveLaw]
  );

  // Tabelas customizadas cadastradas pelo usuário (persistidas localmente)
  const CUSTOM_LAWS_STORAGE_KEY = 'quest_custom_laws_v1';
  const [customLaws, setCustomLaws] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(CUSTOM_LAWS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CUSTOM_LAWS_STORAGE_KEY, JSON.stringify(customLaws));
      } catch (err) {
        console.warn('Erro ao salvar tabelas no localStorage:', err);
      }
    }
  }, [customLaws]);

  // Extrai lista única de Tabelas (projetos + tabelas customizadas)
  const availableMechanisms = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.lawMechanism && p.lawMechanism !== 'Sem informação Migrada') {
        set.add(p.lawMechanism);
      }
    });
    customLaws.forEach((law) => {
      if (law && law.trim()) {
        set.add(law.trim());
      }
    });
    return ['Todos', ...Array.from(set).sort()];
  }, [projects, customLaws]);

  // Conta projetos vinculados a uma Tabela
  const getProjectsCountByTable = useCallback(
    (name: string): number => {
      const lower = name.trim().toLowerCase();
      if (lower === 'todos' || lower === 'todas') return projects.length;
      return projects.filter(
        (p) => (p.lawMechanism || '').trim().toLowerCase() === lower
      ).length;
    },
    [projects]
  );

  // Cadastrar nova Tabela de projetos
  const addTable = useCallback(
    (name: string): { success: boolean; error?: string } => {
      const trimmed = name.trim();
      if (!trimmed || trimmed.toLowerCase() === 'todos' || trimmed.toLowerCase() === 'todas') {
        return { success: false, error: 'O nome da Tabela não pode ser vazio ou genérico.' };
      }
      const alreadyExists = availableMechanisms.some(
        (m) => m.toLowerCase() === trimmed.toLowerCase()
      );
      if (alreadyExists) {
        return { success: false, error: `A Tabela "${trimmed}" já está cadastrada.` };
      }
      setCustomLaws((prev) => Array.from(new Set([...prev, trimmed])));
      return { success: true };
    },
    [availableMechanisms]
  );

  // Manter compatibilidade com addCustomLaw
  const addCustomLaw = useCallback(
    (name: string): boolean => {
      return addTable(name).success;
    },
    [addTable]
  );

  // Excluir Tabela de projetos (permite exclusão direta se 0 projetos, ou migração segura de projetos vinculados)
  const deleteTable = useCallback(
    async (
      name: string,
      targetTableForProjects?: string
    ): Promise<{ success: boolean; error?: string }> => {
      const trimmed = name.trim();
      if (!trimmed || trimmed.toLowerCase() === 'todos' || trimmed.toLowerCase() === 'todas') {
        return { success: false, error: 'Não é possível excluir esta opção reservada do sistema.' };
      }

      const linkedProjects = projects.filter(
        (p) => (p.lawMechanism || '').trim().toLowerCase() === trimmed.toLowerCase()
      );

      // Se houver projetos e nenhuma tabela de destino foi indicada
      if (linkedProjects.length > 0 && !targetTableForProjects) {
        return {
          success: false,
          error: `Não é possível excluir a Tabela "${trimmed}" pois existem ${linkedProjects.length} projeto(s) vinculados a ela. Mova os projetos para outra tabela antes de excluir.`,
        };
      }

      // Se houver projetos e foi indicada tabela de destino
      if (linkedProjects.length > 0 && targetTableForProjects) {
        const destTrimmed = targetTableForProjects.trim();
        if (destTrimmed.toLowerCase() === trimmed.toLowerCase()) {
          return { success: false, error: 'A tabela de destino deve ser diferente da tabela a ser excluída.' };
        }

        const now = new Date().toISOString();
        const updatedLinkedProjects = linkedProjects.map((p) => ({
          ...p,
          lawMechanism: destTrimmed,
          updatedAt: now,
          history: [
            ...(p.history || []),
            {
              id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              timestamp: now,
              user: 'Sistema',
              action: `Transferência de Tabela de "${trimmed}" para "${destTrimmed}"`,
              details: `Projeto migrado automaticamente para "${destTrimmed}" devido à exclusão da tabela original.`,
            },
          ],
        }));

        setProjects((prev) =>
          prev.map((p) => {
            if ((p.lawMechanism || '').trim().toLowerCase() === trimmed.toLowerCase()) {
              return {
                ...p,
                lawMechanism: destTrimmed,
                updatedAt: now,
              };
            }
            return p;
          })
        );

        // Salva projetos atualizados no banco (Supabase)
        try {
          await ProjectService.saveProjectsBatch(updatedLinkedProjects);
        } catch (err: any) {
          console.error('[ProjectContext] Erro ao sincronizar migração de projetos no Supabase:', err);
        }
      }

      // Remove de customLaws
      setCustomLaws((prev) =>
        prev.filter((l) => l.trim().toLowerCase() !== trimmed.toLowerCase())
      );

      // Se a tabela excluída estava selecionada no filtro, volta para "Todos"
      if (selectedMechanism.trim().toLowerCase() === trimmed.toLowerCase()) {
        setSelectedMechanism('Todos');
      }

      return { success: true };
    },
    [projects, selectedMechanism]
  );

  // Filtra projetos por Tabela, Lei de Incentivo, Status de Tratativa e Termo de Busca
  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qPlain = q.normalize('NFD').replace(new RegExp('[\u0300-\u036f]', 'g'), '');
    return projects.filter((p) => {
      // 1. Filtro por Tabela (Abas de Origem)
      if (selectedMechanism !== 'Todos' && selectedMechanism !== 'Todas' && p.lawMechanism !== selectedMechanism) {
        return false;
      }
      // 2. Filtro por Lei de Incentivo
      if (selectedIncentiveLaw !== 'Todas' && selectedIncentiveLaw !== 'Todos') {
        if ((p.amendmentType || '').trim().toLowerCase() !== selectedIncentiveLaw.trim().toLowerCase()) {
          return false;
        }
      }
      // 3. Filtro de Tratativa / Concluídos
      if (treatyFilter === 'ACTIVE' && (p.isCompleted || (p.isInTreaty && !p.status.includes('Prorrogação')))) {
        return false;
      }
      if (treatyFilter === 'TREATY' && (!p.isInTreaty || p.isCompleted)) {
        return false;
      }
      if (treatyFilter === 'COMPLETED' && !p.isCompleted) {
        return false;
      }
      // 4. Termo de Busca
      if (!q) return true;
      const matchName = (p.name || '').toLowerCase().includes(q);
      const matchCode = (p.code || '').toLowerCase().includes(q);
      const matchClient = (p.client || '').toLowerCase().includes(q);
      const matchSponsor = (p.sponsor || '').toLowerCase().includes(q);
      const matchResponsible = (p.responsible || '').toLowerCase().includes(q);
      const matchStatus = (p.status || '').toLowerCase().includes(q);
      const matchLaw = (p.amendmentType || '').toLowerCase().includes(q);
      const matchNotes = (p.notes || '').toLowerCase().includes(q);
      const matchReadeq = (p.readequationNotes || '').toLowerCase().includes(q);
      const matchFundraising =
        q.length >= 4 && 'em captacao de recursos'.includes(qPlain) && isProjectInFundraising(p);
      return matchFundraising || matchName || matchCode || matchClient || matchSponsor || matchResponsible || matchStatus || matchLaw || matchNotes || matchReadeq;
    });
  }, [projects, selectedMechanism, selectedIncentiveLaw, treatyFilter, searchQuery]);

  // Movimentação de Card (Drag and Drop ou Manual) com persistência em nuvem
  const moveCard = useCallback(
    async (cardId: string, toColumn: KanbanColumnId, reason?: string) => {
      const normalizedTo = normalizeColumn(toColumn);
      const project = projects.find((p) => p.id === cardId);
      if (!project || project.columnId === normalizedTo) return;

      const fromColumn = project.columnId;
      const isMovingToCompleted = normalizedTo === 'col_completed';
      const isMovingToTreaty = normalizedTo === 'col_treaty';
      const now = new Date().toISOString();

      const historyEntry: ProjectHistoryEntry = {
        id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        timestamp: now,
        user: getActiveUserName(),
        action: `Movido de "${fromColumn}" para "${normalizedTo}"`,
        details: reason || 'Movimentação manual no quadro Kanban',
      };

      const updatedProject: Project = {
        ...project,
        columnId: normalizedTo,
        isCompleted: isMovingToCompleted,
        isInTreaty: isMovingToCompleted ? false : (isMovingToTreaty ? true : false),
        tags: isMovingToTreaty ? project.tags : (project.tags || []).filter((t) => t !== 'Projetos em Tratativa'),
        daysRemaining: isMovingToCompleted ? null : project.daysRemaining,
        isManualColumn: true,
        history: [historyEntry, ...(project.history || [])],
        updatedAt: now,
      };

      // Atualização otimista local
      setProjects((prev) => prev.map((p) => (p.id === cardId ? updatedProject : p)));

      // Persistência no Supabase
      const saving = isSupabaseConfigured ? ProjectService.saveProject(updatedProject) : null;

      // Alerta imediato (enviado pelo servidor) para catelani@questconsult.com.br se entrou em tratativa
      if (isMovingToTreaty && !project.isInTreaty) {
        requestTreatyAlert(updatedProject.id, saving);
      }

      const moveEvent: CardMoveEvent = {
        cardId,
        projectName: project.name,
        fromColumn,
        toColumn: normalizedTo,
        timestamp: now,
        movedBy: `${getActiveUserName()} (Painel Kanban Quest)`,
        reason: reason || 'Movimentação manual de ajuste operacional',
      };

      await notificationService.onCardMove(moveEvent);
    },
    [projects, getActiveUserName]
  );

  // Atualização rápida de KV / Arte Digital
  const updateKvStatus = useCallback((cardId: string, status: KvStatus) => {
    const now = new Date().toISOString();
    let updatedProj: Project | null = null;

    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== cardId) return p;
        const sent = status !== 'nao_enviado';
        const historyEntry: ProjectHistoryEntry = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: now,
          user: getActiveUserName(),
          action: 'Atualização de KV / Arte Digital',
          details: `Status alterado de "${p.kvStatus || 'nao_enviado'}" para "${status}"`,
        };
        updatedProj = {
          ...p,
          kvStatus: status,
          kvSent: sent,
          history: [historyEntry, ...(p.history || [])],
          updatedAt: now,
        };
        return updatedProj;
      })
    );

    if (updatedProj && isSupabaseConfigured) {
      ProjectService.saveProject(updatedProj);
    }
  }, [getActiveUserName]);

  // Alternar sinalização PROAC ICMS (Agenda Viva ou Sistema PROAC)
  const toggleProacField = useCallback((cardId: string, field: 'agendaViva' | 'proacSystem') => {
    const now = new Date().toISOString();
    let updatedProj: Project | null = null;

    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== cardId) return p;
        const isAgenda = field === 'agendaViva';
        const newVal = isAgenda ? !p.agendaVivaRegistered : !p.proacSystemRegistered;
        const fieldName = isAgenda ? 'Agenda Viva' : 'Sistema PROAC';
        const historyEntry: ProjectHistoryEntry = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: now,
          user: getActiveUserName(),
          action: `PROAC: ${fieldName}`,
          details: `${fieldName} marcado como ${newVal ? 'Cadastrado' : 'Pendente'}`,
        };
        updatedProj = {
          ...p,
          agendaVivaRegistered: isAgenda ? newVal : p.agendaVivaRegistered,
          proacSystemRegistered: !isAgenda ? newVal : p.proacSystemRegistered,
          history: [historyEntry, ...(p.history || [])],
          updatedAt: now,
        };
        return updatedProj;
      })
    );

    if (updatedProj && isSupabaseConfigured) {
      ProjectService.saveProject(updatedProj);
    }
  }, [getActiveUserName]);

  // Alternar se projeto está em tratativa
  const toggleTreaty = useCallback((cardId: string) => {
    const now = new Date().toISOString();
    let updatedProj: Project | null = null;

    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== cardId) return p;
        const newInTreaty = !p.isInTreaty;
        let newTags = [...p.tags];
        if (newInTreaty && !newTags.includes('Projetos em Tratativa')) {
          newTags.push('Projetos em Tratativa');
        } else if (!newInTreaty) {
          newTags = newTags.filter((t) => t !== 'Projetos em Tratativa');
        }
        const historyEntry: ProjectHistoryEntry = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: now,
          user: getActiveUserName(),
          action: newInTreaty ? 'Marcado como Em Tratativa' : 'Removido de Tratativa',
          details: newInTreaty ? 'Prorrogação solicitada / em análise no órgão' : 'Retornado ao fluxo normal',
        };
        // A coluna acompanha a marca: entrar leva para "Em Tratativa"; sair devolve à janela de prazo
        // (antes a coluna ficava presa em col_treaty e o cartão continuava na Tratativa).
        const newColumn: KanbanColumnId = newInTreaty
          ? 'col_treaty'
          : p.columnId === 'col_treaty'
            ? (p.targetDate ? determineKanbanColumn(calculateDaysRemaining(p.targetDate)) : 'col_90')
            : p.columnId;
        updatedProj = {
          ...p,
          isInTreaty: newInTreaty,
          columnId: newColumn,
          isManualColumn: newInTreaty ? true : p.columnId === 'col_treaty' ? false : p.isManualColumn,
          tags: newTags,
          history: [historyEntry, ...(p.history || [])],
          updatedAt: now,
        };
        return updatedProj;
      })
    );

    const saving = updatedProj && isSupabaseConfigured ? ProjectService.saveProject(updatedProj) : null;

    // Só alerta quando o projeto ACABOU de entrar em tratativa
    if (updatedProj && (updatedProj as Project).isInTreaty) {
      requestTreatyAlert((updatedProj as Project).id, saving);
    }
  }, [getActiveUserName]);

  // Alternar se projeto está concluído
  const toggleCompleted = useCallback((cardId: string) => {
    const now = new Date().toISOString();
    let updatedProj: Project | null = null;

    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== cardId) return p;
        const newCompleted = !p.isCompleted;
        const newColumn: KanbanColumnId = newCompleted ? 'col_completed' : 'col_90';
        const historyEntry: ProjectHistoryEntry = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: now,
          user: getActiveUserName(),
          action: newCompleted ? 'Conclusão de Projeto' : 'Reabertura de Projeto',
          details: newCompleted 
            ? 'Movido para Concluídos / Finalizados (Prestação de Contas Apresentada)' 
            : 'Removido de Concluídos e retornado para fluxo de prazos',
        };
        updatedProj = {
          ...p,
          isCompleted: newCompleted,
          isInTreaty: newCompleted ? false : p.isInTreaty,
          daysRemaining: newCompleted ? null : p.daysRemaining,
          columnId: newColumn,
          history: [historyEntry, ...(p.history || [])],
          updatedAt: now,
        };
        return updatedProj;
      })
    );

    if (updatedProj && isSupabaseConfigured) {
      ProjectService.saveProject(updatedProj);
    }
  }, [getActiveUserName]);

  // Adicionar anotação manual ao histórico do projeto E atualizar status/observação
  const addProjectHistoryNote = useCallback((cardId: string, noteText: string, newStatus?: string) => {
    if (!noteText.trim() && !newStatus?.trim()) return;
    const now = new Date().toISOString();
    let updatedProj: Project | null = null;
    const trimmedNote = noteText.trim();
    const trimmedStatus = newStatus?.trim();

    const actionText = trimmedStatus 
      ? `Atualização de Status: "${trimmedStatus}"` 
      : 'Nova Anotação / Atualização de Acompanhamento';

    const historyEntry: ProjectHistoryEntry = {
      id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: now,
      user: getActiveUserName(),
      action: actionText,
      details: trimmedNote || actionText,
    };

    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== cardId) return p;
        updatedProj = {
          ...p,
          notes: trimmedNote || p.notes,
          status: trimmedStatus || p.status,
          history: [historyEntry, ...(p.history || [])],
          updatedAt: now,
        };
        return updatedProj;
      })
    );

    if (updatedProj && isSupabaseConfigured) {
      ProjectService.saveProject(updatedProj);
    }
  }, [getActiveUserName]);

  // Adicionar novo projeto manualmente
  const addProject = useCallback(
    (newProjData: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newId = `proj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const historyEntry: ProjectHistoryEntry = {
        id: `hist_${Date.now()}_init`,
        timestamp: now,
        user: getActiveUserName(),
        action: 'Criação do Projeto',
        details: 'Projeto cadastrado manualmente no sistema',
      };
      const newProj: Project = {
        ...newProjData,
        columnId: normalizeColumn(newProjData.columnId, newProjData.isCompleted),
        id: newId,
        history: [historyEntry],
        createdAt: now,
        updatedAt: now,
      };

      setProjects((prev) => [newProj, ...prev]);

      if (isSupabaseConfigured) {
        ProjectService.saveProject(newProj);
      }
    },
    [getActiveUserName]
  );

  // Editar projeto existente com registro detalhado de histórico
  const updateProject = useCallback((id: string, updates: Partial<Project>, logNote?: string) => {
    const now = new Date().toISOString();
    let updatedProj: Project | null = null;
    let enteredTreaty = false;

    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;

        let targetCol = updates.columnId || p.columnId;
        if (updates.isCompleted === true) {
          targetCol = 'col_completed';
          updates.isInTreaty = false;
          updates.daysRemaining = null;
        } else if (updates.isCompleted === false && targetCol === 'col_completed') {
          targetCol = 'col_90';
        }

        // Mantém a marca de tratativa coerente com a coluna quando ela muda pelo formulário
        // (antes, tirar um projeto da coluna "Em Tratativa" pela edição deixava isInTreaty preso em true).
        if (updates.isInTreaty === undefined && updates.columnId && updates.columnId !== p.columnId) {
          if (targetCol === 'col_treaty') updates.isInTreaty = true;
          else if (p.columnId === 'col_treaty') updates.isInTreaty = false;
        }
        // Mesma coisa para Concluídos: sair da coluna pelo formulário desmarca o concluído
        if (updates.isCompleted === undefined && updates.columnId && updates.columnId !== p.columnId) {
          if (targetCol === 'col_completed') {
            updates.isCompleted = true;
            updates.isInTreaty = false;
            updates.daysRemaining = null;
          } else if (p.isCompleted || p.columnId === 'col_completed') {
            updates.isCompleted = false;
          }
        }
        // Prestação de contas enviada não é tratativa
        if (targetCol === 'col_accountability') updates.isInTreaty = false;
        enteredTreaty = !p.isInTreaty && (updates.isInTreaty === true || (targetCol === 'col_treaty' && p.columnId !== 'col_treaty'));

        const changes: { field: string; from: any; to: any }[] = [];
        (Object.keys(updates) as (keyof Project)[]).forEach((key) => {
          if (key !== 'updatedAt' && key !== 'history' && updates[key] !== undefined && updates[key] !== (p as any)[key]) {
            changes.push({ field: key, from: (p as any)[key], to: updates[key] });
          }
        });

        // Só registra no histórico o que mudou de verdade (tags iguais, dias restantes etc. não contam)
        const readable = summarizeChanges(changes);
        const shouldLog = Boolean(logNote) || readable.visible.length > 0;

        const historyEntry: ProjectHistoryEntry = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: now,
          user: getActiveUserName(),
          action: logNote || readable.action,
          details: readable.details,
          changes: readable.visible,
        };

        updatedProj = {
          ...p,
          ...updates,
          columnId: targetCol,
          history: shouldLog ? [historyEntry, ...(p.history || [])] : (p.history || []),
          updatedAt: now,
        };
        return updatedProj;
      })
    );

    const saving = updatedProj && isSupabaseConfigured ? ProjectService.saveProject(updatedProj) : null;

    // Antes alertava a cada edição de um projeto que já estava em tratativa; agora só na entrada
    if (updatedProj && enteredTreaty) {
      requestTreatyAlert((updatedProj as Project).id, saving);
    }
  }, [getActiveUserName]);

  // Excluir projeto
  const deleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (isSupabaseConfigured) {
      ProjectService.deleteProject(id);
    }
  }, []);

  // Importar Planilha Excel (.xlsx / .csv) com opção de substituir base
  const importSpreadsheet = useCallback(
    async (buffer: ArrayBuffer, replaceAll: boolean = false): Promise<ImportResult> => {
      // Sempre mescla contra o estado ATUAL do banco (e não o cache local do navegador),
      // evitando que uma importação feita com dados desatualizados recrie projetos já existentes.
      let baseProjects: Project[] = replaceAll ? [] : projects;
      if (!replaceAll && isSupabaseConfigured) {
        const { data, error } = await ProjectService.fetchAllProjects();
        if (error || !data) {
          throw new Error(
            `Não foi possível ler a base atual no Supabase antes de importar (${error?.message || 'sem dados'}). Importação cancelada para evitar duplicidades.`
          );
        }
        baseProjects = data;
      }
      const { projects: updatedList, result } = parseSpreadsheetBuffer(buffer, baseProjects);

      // Sincronização obrigatória e estrita com o Supabase: sem fallback
      if (isSupabaseConfigured) {
        if (replaceAll) {
          const clearRes = await ProjectService.clearAllProjects();
          if (!clearRes.success) {
            throw new Error(clearRes.error || 'Falha ao limpar base anterior no Supabase.');
          }
        }
        const saveRes = await ProjectService.saveProjectsBatch(updatedList);
        if (!saveRes.success) {
          throw new Error(saveRes.error || 'Falha ao sincronizar dados com o Supabase.');
        }
      }

      setProjects(updatedList);
      
      if (typeof window !== 'undefined') {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedList));
      }

      return result;
    },
    [projects]
  );

  // Limpar toda a base de projetos para importação limpa (Exclusivo Administrador Bruno Britto)
  const clearAllProjects = useCallback((): boolean => {
    const isBrunoAdmin = user?.email?.toLowerCase().includes('bruno.britto') || user?.id === 'usr_bruno';
    if (!isBrunoAdmin) {
      alert('Acesso negado: O recurso "Limpar Base" é restrito exclusivamente ao Administrador Bruno Britto.');
      return false;
    }

    if (confirm('Atenção Administrador Bruno Britto:\n\nTem certeza de que deseja limpar todos os projetos cadastrados? A base ficará zerada para você importar a planilha atualizada.')) {
      setProjects([]);
      if (typeof window !== 'undefined') {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([]));
      }
      if (isSupabaseConfigured) {
        ProjectService.clearAllProjects();
      }
      return true;
    }
    return false;
  }, [user]);

  // Executar Avanço Automático do Funil
  const runFunnelAdvance = useCallback(
    async (force: boolean = false): Promise<FunnelAdvanceResult> => {
      setIsAdvancingFunnel(true);
      try {
        const { updatedProjects, result } = await FunnelService.checkAndAdvanceFunnel(projects, force);
        setProjects(updatedProjects);
        if (isSupabaseConfigured) {
          // Grava somente os projetos que de fato mudaram. Regravar a lista inteira do navegador
          // podia reinserir projetos excluídos ou sobrescrever edições de outros usuários.
          const originalById = new Map(projects.map((p) => [p.id, p]));
          const changed = updatedProjects.filter((u) => {
            const o = originalById.get(u.id);
            return (
              !o ||
              o.columnId !== u.columnId ||
              o.daysRemaining !== u.daysRemaining ||
              o.isCompleted !== u.isCompleted ||
              o.isInTreaty !== u.isInTreaty
            );
          });
          await ProjectService.saveProjectsBatch(changed);
        }
        return result;
      } finally {
        setIsAdvancingFunnel(false);
      }
    },
    [projects]
  );

  // Disparo de Relatório Geral Diário por e-mail para os 4 destinatários com anexo PDF
  const sendDailyReportEmail = useCallback(async (pdfBase64?: string, filename?: string) => {
    try {
      const response = await fetch('/api/send-daily-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projects,
          pdfBase64,
          filename,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        return data;
      }
    } catch (err) {
      console.error('Erro ao chamar /api/send-daily-report:', err);
    }
    return await notificationService.sendDailySummaryReport(projects);
  }, [projects]);

  // Restaurar dados originais da planilha Quest Consult
  const resetToDefault = useCallback(() => {
    if (confirm('Deseja restaurar a base de dados original da planilha Quest Consult?')) {
      const fresh = (initialProjectsData as Project[]).map((p) => ({
        ...p,
        columnId: normalizeColumn(p.columnId, p.isCompleted, p.isInTreaty),
      }));
      setProjects(fresh);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(LOCAL_STORAGE_KEY);
      }
      if (isSupabaseConfigured) {
        ProjectService.clearAllProjects().then(() => {
          ProjectService.saveProjectsBatch(fresh);
        });
      }
    }
  }, []);

  return (
    <ProjectContext.Provider
      value={{
        projects,
        columns: KANBAN_COLUMNS,
        // Tabelas (Abas de Origem)
        selectedMechanism,
        setSelectedMechanism,
        selectedTable: selectedMechanism,
        setSelectedTable: setSelectedMechanism,
        availableTables: availableMechanisms,
        availableMechanisms,
        addTable,
        deleteTable,
        getProjectsCountByTable,
        // Leis de Incentivo
        incentiveLaws,
        selectedIncentiveLaw,
        setSelectedIncentiveLaw,
        addIncentiveLaw,
        deleteIncentiveLaw,
        getProjectsCountByLaw,
        searchQuery,
        setSearchQuery,
        treatyFilter,
        setTreatyFilter,
        filteredProjects,
        historyLogs,
        isAdvancingFunnel,
        activeToast,
        dismissToast,
        syncStatus,
        isSupabaseConnected: isSupabaseConfigured && syncStatus === 'synced',
        moveCard,
        updateKvStatus,
        toggleProacField,
        toggleTreaty,
        toggleCompleted,
        addProjectHistoryNote,
        addProject,
        updateProject,
        deleteProject,
        importSpreadsheet,
        clearAllProjects,
        addCustomLaw,
        runFunnelAdvance,
        sendDailyReportEmail,
        resetToDefault,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
};

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProjects deve ser utilizado dentro de um ProjectProvider');
  }
  return context;
};
