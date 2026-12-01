import { NextRequest, NextResponse } from 'next/server';
import { AgentMailService } from '@/services/agentMailService';
import { ProjectService } from '@/services/projectService';
import { getOverdueDays } from '@/services/spreadsheetService';
import { isSupabaseAdminConfigured, getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { Project } from '@/types';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

/** O cron roda todo dia às 08:00; o e-mail só sai se o último envio tiver sido há 3 dias ou mais. */
const SUBJECT_MARKER = 'PRAZO ESTOURADO';
// 70h (e não 72h) porque o horário exato do cron varia alguns minutos de um dia para o outro.
const MIN_INTERVAL_MS = 70 * 60 * 60 * 1000;

/**
 * Alerta de prazo estourado (crítico) a cada 3 dias para catelani@questconsult.com.br.
 * Entra: data de entrega já passou, projeto não concluído e fora de tratativa.
 */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const force = request.nextUrl.searchParams.get('force') === 'true';
    const admin = getSupabaseAdmin();
    if (!isSupabaseAdminConfigured || !admin) {
      return NextResponse.json({ error: 'Banco de dados não configurado.' }, { status: 500 });
    }

    const now = new Date();

    if (!force) {
      const { data: lastSent, error: logError } = await admin
        .from('notification_logs')
        .select('timestamp')
        .eq('status', 'SENT')
        .ilike('subject', `%${SUBJECT_MARKER}%`)
        .order('timestamp', { ascending: false })
        .limit(1);
      if (logError) {
        console.error('[API /api/cron/overdue-alerts] Falha ao ler último envio:', logError);
        return NextResponse.json({ error: 'Falha ao ler o último envio.' }, { status: 500 });
      }
      const last = lastSent?.[0]?.timestamp ? new Date(lastSent[0].timestamp) : null;
      if (last && now.getTime() - last.getTime() < MIN_INTERVAL_MS) {
        return NextResponse.json({
          success: true,
          message: 'Intervalo de 3 dias ainda não completou desde o último alerta de prazo estourado.',
          lastSentAt: last.toISOString(),
        });
      }
    }

    const allProjects: Project[] = await ProjectService.serverFetchAllProjects();
    const overdue = allProjects
      .map((project) => ({ project, daysLate: getOverdueDays(project, now) }))
      .filter((o): o is { project: Project; daysLate: number } => o.daysLate !== null)
      .sort((a, b) => b.daysLate - a.daysLate);

    if (overdue.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'Nenhum projeto com prazo estourado. Nenhum e-mail necessário.',
        overdueCount: 0,
      });
    }

    const sendResult = await AgentMailService.sendOverdueDigest(overdue);
    if (!sendResult.success) {
      return NextResponse.json(
        { error: 'Falha ao disparar e-mail via AgentMail', details: sendResult.error },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Alerta de prazo estourado enviado para catelani@questconsult.com.br (${overdue.length} projetos).`,
      messageId: sendResult.messageId,
      overdueCount: overdue.length,
      projects: overdue.map((o) => ({ name: o.project.name, targetDate: o.project.targetDate, daysLate: o.daysLate })),
      sentAt: now.toISOString(),
    });
  } catch (err: unknown) {
    console.error('[API /api/cron/overdue-alerts] Erro ao processar:', err);
    return NextResponse.json(
      { error: 'Falha interna ao executar alerta de prazo estourado.' },
      { status: 500 }
    );
  }
}
