/**
 * Project Service - Integração Supabase PostgreSQL & Realtime
 * Quest Deadline Control • Quest Consult
 */

import { Project, KanbanColumnId, KvStatus, LawMechanism } from '@/types';
import { isSupabaseConfigured } from '@/lib/supabase';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

export interface DbProjectRow {
  id: string;
  code: string;
  name: string;
  client: string;
  sponsor: string;
  responsible: string;
  start_date: string | null;
  target_date: string | null;
  days_remaining: number | null;
  status: string;
  law_mechanism: string;
  column_id: string;
  is_manual_column: boolean;
  notes: string;
  tags: any;
  kv_status: string;
  kv_sent: boolean;
  agenda_viva_registered: boolean;
  proac_system_registered: boolean;
  is_in_treaty: boolean;
  is_completed: boolean;
  readequation_date: string | null;
  readequation_notes: string;
  original_status_col_c: string;
  amendment_type?: string | null;
  last_treaty_alert_at?: string | null;
  history: any;
  created_at: string;
  updated_at: string;
}

/**
 * Formata mensagens de erro do Supabase de forma explícita e legível
 */
function formatSupabaseError(error: any): string {
  if (!error) return 'Erro desconhecido no Supabase';
  const msg = error.message || String(error);
  if (error.code === 'PGRST204' || msg.includes('schema cache') || msg.includes('amendment_type') || msg.includes('last_treaty_alert_at')) {
    return `[Erro de Schema no Supabase] Coluna ausente ou não reconhecida na tabela 'projects' (${msg}). Execute a migração SQL necessária no painel do Supabase.`;
  }
  return msg;
}

/**
 * Converte registro do banco (snake_case) para a entidade de domínio Project (camelCase)
 */
export function projectFromDb(row: DbProjectRow): Project {
  return {
    id: row.id,
    code: row.code || 'Sem informação Migrada',
    name: row.name || 'Sem informação Migrada',
    client: row.client || 'Sem informação Migrada',
    sponsor: row.sponsor || 'Sem informação Migrada',
    responsible: row.responsible || 'Quest Consult',
    startDate: row.start_date || null,
    targetDate: row.target_date || null,
    daysRemaining: typeof row.days_remaining === 'number' ? row.days_remaining : null,
    status: row.status || 'Em Execução',
    lawMechanism: (row.law_mechanism || 'Geral') as LawMechanism,
    columnId: (row.column_id || 'col_90') as KanbanColumnId,
    isManualColumn: Boolean(row.is_manual_column),
    notes: row.notes || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    kvStatus: (row.kv_status || 'nao_enviado') as KvStatus,
    kvSent: Boolean(row.kv_sent),
    agendaVivaRegistered: Boolean(row.agenda_viva_registered),
    proacSystemRegistered: Boolean(row.proac_system_registered),
    isInTreaty: Boolean(row.is_in_treaty),
    isCompleted: Boolean(row.is_completed),
    readequationDate: row.readequation_date || null,
    readequationNotes: row.readequation_notes || '',
    originalStatusColC: row.original_status_col_c || '',
    amendmentType: row.amendment_type || (row.law_mechanism?.includes('Emenda') ? row.law_mechanism : undefined),
    lastTreatyAlertAt: row.last_treaty_alert_at || undefined,
    history: Array.isArray(row.history) ? row.history : [],
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

/**
 * Converte entidade de domínio Project (camelCase) para o formato do Supabase (snake_case)
 */
export function projectToDb(p: Project): DbProjectRow {
  return {
    id: p.id,
    code: p.code || 'Sem informação Migrada',
    name: p.name || 'Sem informação Migrada',
    client: p.client || 'Sem informação Migrada',
    sponsor: p.sponsor || 'Sem informação Migrada',
    responsible: p.responsible || 'Quest Consult',
    start_date: p.startDate || null,
    target_date: p.targetDate || null,
    days_remaining: typeof p.daysRemaining === 'number' ? p.daysRemaining : null,
    status: p.status || 'Em Execução',
    law_mechanism: p.lawMechanism || 'Geral',
    column_id: p.columnId || 'col_90',
    is_manual_column: Boolean(p.isManualColumn),
    notes: p.notes || '',
    tags: Array.isArray(p.tags) ? p.tags : [],
    kv_status: p.kvStatus || 'nao_enviado',
    kv_sent: Boolean(p.kvSent),
    agenda_viva_registered: Boolean(p.agendaVivaRegistered),
    proac_system_registered: Boolean(p.proacSystemRegistered),
    is_in_treaty: Boolean(p.isInTreaty),
    is_completed: Boolean(p.isCompleted),
    readequation_date: p.readequationDate || null,
    readequation_notes: p.readequationNotes || '',
    original_status_col_c: p.originalStatusColC || '',
    amendment_type: p.amendmentType || null,
    last_treaty_alert_at: p.lastTreatyAlertAt || null,
    history: Array.isArray(p.history) ? p.history : [],
    created_at: p.createdAt || new Date().toISOString(),
    updated_at: p.updatedAt || new Date().toISOString(),
  };
}

/** Chamada à rota protegida /api/projects (o navegador não acessa mais o Supabase direto). */
async function callProjectsApi(
  method: 'GET' | 'POST' | 'DELETE',
  query = '',
  body?: unknown
): Promise<{ ok: boolean; data: any; error?: string }> {
  try {
    const res = await fetch(`/api/projects${query}`, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { ok: false, data, error: formatSupabaseError({ message: data?.error || `Erro ${res.status}` }) };
    }
    return { ok: true, data };
  } catch (err: any) {
    return { ok: false, data: null, error: err?.message || 'Falha de rede' };
  }
}

const POLL_INTERVAL_MS = 20_000;

export class ProjectService {
  /**
   * Busca todos os projetos (via servidor, exige login)
   */
  public static async fetchAllProjects(): Promise<{ data: Project[] | null; error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { data: null, error: new Error('Supabase não configurado') };
    }
    const res = await callProjectsApi('GET');
    if (!res.ok || !Array.isArray(res.data?.projects)) {
      console.error('[ProjectService] Erro ao buscar projetos:', res.error);
      return { data: null, error: new Error(res.error || 'Resposta inválida do servidor') };
    }
    return { data: res.data.projects as Project[], error: null };
  }

  /**
   * Salva ou atualiza um único projeto
   */
  public static async saveProject(project: Project): Promise<{ success: boolean; error?: string }> {
    const res = await this.saveProjectsBatch([project]);
    return { success: res.success, error: res.error };
  }

  /**
   * Salva múltiplos projetos em lote (em blocos, para não estourar o limite de tamanho da requisição)
   */
  public static async saveProjectsBatch(
    projects: Project[]
  ): Promise<{ success: boolean; insertedOrUpdated: number; error?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, insertedOrUpdated: 0, error: 'Supabase não configurado' };
    }
    if (projects.length === 0) {
      return { success: true, insertedOrUpdated: 0 };
    }

    const CHUNK_SIZE = 100;
    let total = 0;
    for (let i = 0; i < projects.length; i += CHUNK_SIZE) {
      const chunk = projects.slice(i, i + CHUNK_SIZE);
      const res = await callProjectsApi('POST', '', { projects: chunk });
      if (!res.ok) {
        console.error(`[ProjectService] Erro ao salvar bloco ${i / CHUNK_SIZE}:`, res.error);
        return { success: false, insertedOrUpdated: total, error: res.error };
      }
      total += chunk.length;
    }
    return { success: true, insertedOrUpdated: total };
  }

  /**
   * Exclui um projeto
   */
  public static async deleteProject(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await callProjectsApi('DELETE', `?id=${encodeURIComponent(id)}`);
    if (!res.ok) console.error('[ProjectService] Erro ao excluir projeto:', res.error);
    return { success: res.ok, error: res.error };
  }

  /**
   * Limpa todos os projetos do banco de dados
   */
  public static async clearAllProjects(): Promise<{ success: boolean; error?: string }> {
    const res = await callProjectsApi('DELETE', '?all=1');
    return { success: res.ok, error: res.error };
  }

  /**
   * Acompanha mudanças feitas por outros usuários.
   * Antes era o Realtime do Supabase (exigia leitura pública da tabela); agora consulta o servidor
   * a cada 20 segundos e quando a aba volta a ficar visível, avisando só o que mudou desde a última consulta.
   */
  public static subscribeToRealtimeChanges(
    onRemoteChange: (change: {
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      project?: Project;
      oldId?: string;
    }) => void
  ): (() => void) | null {
    if (!isSupabaseConfigured || typeof window === 'undefined') return null;

    let stopped = false;
    let running = false;
    let snapshot: Map<string, string> | null = null;

    const poll = async () => {
      if (stopped || running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        const { data } = await this.fetchAllProjects();
        if (stopped || !data) return;
        const next = new Map(data.map((p) => [p.id, p.updatedAt || '']));
        if (snapshot) {
          for (const p of data) {
            const before = snapshot.get(p.id);
            if (before === undefined) onRemoteChange({ eventType: 'INSERT', project: p });
            else if (before !== (p.updatedAt || '')) onRemoteChange({ eventType: 'UPDATE', project: p });
          }
          snapshot.forEach((_, id) => {
            if (!next.has(id)) onRemoteChange({ eventType: 'DELETE', oldId: id });
          });
        }
        snapshot = next;
      } finally {
        running = false;
      }
    };

    poll();
    const timer = window.setInterval(poll, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') poll();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }

  // ==========================================
  // MÉTODOS DE SERVIDOR (SERVER-SIDE / ADMIN)
  // ==========================================

  /**
   * Busca projetos no servidor (para API routes / cron)
   */
  public static async serverFetchAllProjects(): Promise<Project[]> {
    const admin = getSupabaseAdmin();
    if (!admin) return [];

    try {
      const { data, error } = await admin
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      if (error || !data) {
        console.error('[ServerProjectService] Erro ao buscar no servidor:', error);
        return [];
      }

      return (data as DbProjectRow[]).map(projectFromDb);
    } catch (err) {
      console.error('[ServerProjectService] Falha inesperada:', err);
      return [];
    }
  }

  /**
   * Salva múltiplos projetos no servidor (para API routes / cron)
   */
  public static async serverSaveProjectsBatch(projects: Project[]): Promise<boolean> {
    const admin = getSupabaseAdmin();
    if (!admin || projects.length === 0) return false;

    try {
      const rows = projects.map(projectToDb);
      const CHUNK_SIZE = 100;

      for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
        const chunk = rows.slice(i, i + CHUNK_SIZE);
        const { error } = await admin
          .from('projects')
          .upsert(chunk, { onConflict: 'id' });

        if (error) {
          console.error('[ServerProjectService] Erro ao salvar bloco:', formatSupabaseError(error), error);
          return false;
        }
      }

      return true;
    } catch (err) {
      console.error('[ServerProjectService] Falha ao salvar no servidor:', formatSupabaseError(err), err);
      return false;
    }
  }
}

