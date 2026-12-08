/**
 * Formatação legível do histórico dos cards.
 * Troca nomes técnicos (targetDate, columnId, col_risk...) por português,
 * esconde campos que não mudaram de verdade (ex.: tags iguais) e campos calculados (dias restantes).
 */

import { ProjectHistoryEntry } from '@/types';

type Change = { field: string; from: any; to: any };

const FIELD_LABELS: Record<string, string> = {
  code: 'Código / PRONAC',
  name: 'Nome do projeto',
  client: 'Proponente',
  sponsor: 'Patrocinador',
  responsible: 'Responsável',
  startDate: 'Data de início',
  targetDate: 'Data de entrega',
  status: 'Status',
  lawMechanism: 'Tabela',
  columnId: 'Coluna',
  notes: 'Observações',
  tags: 'Etiquetas',
  kvStatus: 'KV / Arte',
  agendaVivaRegistered: 'Agenda Viva',
  proacSystemRegistered: 'Sistema PROAC',
  isInTreaty: 'Em tratativa',
  isCompleted: 'Concluído',
  readequationDate: 'Data da readequação',
  readequationNotes: 'Anotações da readequação',
  amendmentType: 'Lei de incentivo',
};

/** Campos calculados ou internos que só poluem a leitura. */
const HIDDEN_FIELDS = new Set([
  'daysRemaining',
  'isManualColumn',
  'kvSent',
  'originalStatusColC',
  'lastTreatyAlertAt',
  'createdAt',
  'updatedAt',
  'history',
  'id',
]);

/** Campos de texto longo: mostra só o texto novo (o anterior está nos registros de baixo). */
const SHOW_ONLY_NEW = new Set(['notes', 'readequationNotes']);

const COLUMN_LABELS: Record<string, string> = {
  col_90: '90 Dias',
  col_60: '60 Dias',
  col_45: '45 Dias',
  col_30: '45 Dias',
  col_32: '32 Dias (Risco)',
  col_risk: '32 Dias (Risco)',
  col_treaty: 'Em Tratativa',
  col_accountability: 'Prestação de Contas Enviada',
  col_completed: 'Concluídos',
};

const KV_LABELS: Record<string, string> = {
  nao_enviado: 'Não enviado',
  em_aprovacao: 'Em aprovação',
  aprovada: 'Aprovada',
  reprovada: 'Reprovada',
};

const EMPTY_MARKERS = new Set(['', 'vazio', 'null', 'undefined', 'sem informação migrada']);

function isEmpty(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (Array.isArray(v)) return v.length === 0;
  return EMPTY_MARKERS.has(String(v).trim().toLowerCase());
}

function toList(v: any): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (isEmpty(v)) return [];
  return String(v).split(',').map((s) => s.trim()).filter(Boolean);
}

function sameValue(field: string, a: any, b: any): boolean {
  if (field === 'tags') {
    const x = toList(a).sort().join('|');
    const y = toList(b).sort().join('|');
    return x === y;
  }
  if (isEmpty(a) && isEmpty(b)) return true;
  return String(a ?? '').trim() === String(b ?? '').trim();
}

function formatDate(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

function formatValue(field: string, v: any): string {
  if (isEmpty(v)) return 'vazio';
  if (field === 'columnId') return COLUMN_LABELS[String(v)] || String(v);
  if (field === 'kvStatus') return KV_LABELS[String(v)] || String(v);
  if (typeof v === 'boolean' || v === 'true' || v === 'false') {
    const b = v === true || v === 'true';
    if (field === 'agendaVivaRegistered' || field === 'proacSystemRegistered') return b ? 'Cadastrado' : 'Pendente';
    return b ? 'Sim' : 'Não';
  }
  if (/date/i.test(field)) return formatDate(String(v));
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

function describeChange(c: Change): string | null {
  if (HIDDEN_FIELDS.has(c.field)) return null;
  if (sameValue(c.field, c.from, c.to)) return null;
  const label = FIELD_LABELS[c.field] || c.field;

  if (c.field === 'tags') {
    const before = toList(c.from);
    const after = toList(c.to);
    const added = after.filter((t) => !before.includes(t));
    const removed = before.filter((t) => !after.includes(t));
    const parts: string[] = [];
    if (added.length) parts.push(`adicionada(s): ${added.join(', ')}`);
    if (removed.length) parts.push(`removida(s): ${removed.join(', ')}`);
    return parts.length ? `${label} ${parts.join('; ')}` : null;
  }

  if (SHOW_ONLY_NEW.has(c.field)) {
    return isEmpty(c.to) ? `${label}: apagadas` : `${label}:\n${String(c.to).trim()}`;
  }

  return `${label}: ${formatValue(c.field, c.from)} ➔ ${formatValue(c.field, c.to)}`;
}

/** Monta o título e o detalhe legíveis a partir da lista de alterações de uma edição. */
export function summarizeChanges(changes: Change[]): { action: string; details: string; visible: Change[] } {
  const visible = changes.filter((c) => describeChange(c) !== null);
  const labels = visible.map((c) => FIELD_LABELS[c.field] || c.field);
  return {
    visible,
    action: labels.length > 0 ? `Atualizou: ${labels.join(', ')}` : 'Card salvo sem alterar dados',
    details: visible.map((c) => describeChange(c)).filter(Boolean).join('\n'),
  };
}

/** Traduz códigos que aparecem em textos livres de registros antigos. */
function translateCodes(text: string): string {
  return text
    .replace(/\bcol_(90|60|45|30|32|risk|treaty|accountability|completed)\b/g, (m) => COLUMN_LABELS[m] || m)
    .replace(/"(nao_enviado|em_aprovacao|aprovada|reprovada)"/g, (_m, k) => `"${KV_LABELS[k]}"`);
}

/** Versão para exibir na aba de histórico (funciona também para registros gravados antes desta correção). */
export function formatHistoryEntry(entry: ProjectHistoryEntry): { action: string; details: string } {
  if (Array.isArray(entry.changes) && entry.changes.length > 0) {
    const s = summarizeChanges(entry.changes);
    const isAutoTitle = !entry.action || entry.action.startsWith('Atualizou:');
    return {
      action: isAutoTitle ? s.action : translateCodes(entry.action),
      details: s.details,
    };
  }
  return {
    action: translateCodes(entry.action || ''),
    details: translateCodes(entry.details || ''),
  };
}
