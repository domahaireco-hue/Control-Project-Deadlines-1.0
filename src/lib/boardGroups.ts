/**
 * Regras de agrupamento do quadro (colunas, cartões de totais e lista).
 * Mesma lógica que o quadro usava antes, num lugar só para que
 * os totais, o Kanban e a Lista mostrem sempre os mesmos números.
 */

import { KanbanColumnId, Project } from '@/types';
import { isProjectInFundraising } from '@/services/spreadsheetService';

export type FocusGroup = 'all' | KanbanColumnId | 'fundraising';

/** Em que coluna do quadro o projeto aparece. */
export function boardColumnOf(p: Project): KanbanColumnId {
  if (p.isCompleted || p.columnId === 'col_completed') return 'col_completed';
  if (p.isInTreaty || p.columnId === 'col_treaty') return 'col_treaty';
  if (p.columnId === 'col_accountability') return 'col_accountability';
  if ((p.columnId as string) === 'col_30') return 'col_45';
  if ((p.columnId as string) === 'col_32') return 'col_risk';
  return p.columnId;
}

export function projectInGroup(p: Project, group: FocusGroup): boolean {
  if (group === 'all') return true;
  if (group === 'fundraising') return isProjectInFundraising(p);
  return boardColumnOf(p) === group;
}

export interface GroupTheme {
  fg: string;
  bg: string;
  border: string;
  dot: string;
}

export const GROUP_THEME: Record<string, GroupTheme> = {
  all: { fg: '#0F172A', bg: '#FFFFFF', border: '#E2E8F0', dot: '#64748B' },
  col_90: { fg: '#047857', bg: '#ECFDF5', border: '#A7F3D0', dot: '#10B981' },
  col_60: { fg: '#1D4ED8', bg: '#EFF6FF', border: '#BFDBFE', dot: '#3B82F6' },
  col_45: { fg: '#B45309', bg: '#FFFBEB', border: '#FDE68A', dot: '#F59E0B' },
  col_risk: { fg: '#B91C1C', bg: '#FEF2F2', border: '#FECACA', dot: '#EF4444' },
  fundraising: { fg: '#A16207', bg: '#FEFCE8', border: '#FEF08A', dot: '#EAB308' },
  col_treaty: { fg: '#7E22CE', bg: '#FAF5FF', border: '#E9D5FF', dot: '#A855F7' },
  col_accountability: { fg: '#475569', bg: '#F1F5F9', border: '#CBD5E1', dot: '#64748B' },
  col_completed: { fg: '#0F766E', bg: '#F0FDFA', border: '#99F6E4', dot: '#14B8A6' },
};

export function themeOf(group: string): GroupTheme {
  return GROUP_THEME[group] || GROUP_THEME.all;
}

export const KV_LABELS: Record<string, { label: string; fg: string; bg: string }> = {
  nao_enviado: { label: 'Não enviada', fg: '#475569', bg: '#F1F5F9' },
  em_aprovacao: { label: 'Em aprovação', fg: '#B45309', bg: '#FFFBEB' },
  aprovada: { label: 'Aprovada', fg: '#047857', bg: '#ECFDF5' },
  reprovada: { label: 'Reprovada', fg: '#B91C1C', bg: '#FEF2F2' },
};

/** Valor vazio vindo da planilha. */
export function isBlank(v?: string | null): boolean {
  if (!v) return true;
  const t = v.trim();
  return !t || t === 'Sem informação Migrada';
}

export function formatDateBR(iso?: string | null): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
}

/** Texto curto do prazo, igual para cartão e lista. */
export function deadlineLabel(p: Project): { text: string; fg: string; bg: string } {
  const col = boardColumnOf(p);
  if (col === 'col_completed') return { text: 'Concluído', ...pick('col_completed') };
  if (col === 'col_accountability') return { text: 'PC enviada', ...pick('col_accountability') };
  if (col === 'col_treaty') return { text: 'Em tratativa', ...pick('col_treaty') };
  if (isProjectInFundraising(p)) return { text: 'Em captação', ...pick('fundraising') };
  const d = p.daysRemaining;
  if (d === null || d === undefined) return { text: 'Sem prazo', fg: '#64748B', bg: '#F1F5F9' };
  if (d <= 0) return { text: `Vencido há ${Math.abs(d)}d`, ...pick('col_risk') };
  if (d <= 32) return { text: `${d} dias`, ...pick('col_risk') };
  if (d <= 45) return { text: `${d} dias`, ...pick('col_45') };
  if (d <= 60) return { text: `${d} dias`, ...pick('col_60') };
  return { text: `${d} dias`, ...pick('col_90') };
}

function pick(group: string) {
  const t = themeOf(group);
  return { fg: t.fg, bg: t.bg };
}

/** Dias desde a última alteração (para o aviso de projeto parado). */
export function daysSinceUpdate(p: Project): number | null {
  const s = p.updatedAt || p.createdAt;
  if (!s) return null;
  const t = new Date(s).getTime();
  if (isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86_400_000);
}

export function relativeUpdate(p: Project): string {
  const d = daysSinceUpdate(p);
  if (d === null) return '—';
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  return `há ${d} dias`;
}
