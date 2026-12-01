/**
 * AgentMail & WhatsApp Notification Service
 * Quest Deadline Control • Quest Consult
 * 
 * Integração com a API AgentMail (https://docs.agentmail.to/api-reference)
 * Disparo de alertas de projetos em Tratativa (72h em 72h para catelani@questconsult.com.br)
 * e alertas diários / WhatsApp (11992434262) para projetos a vencer.
 */

import { Project } from '@/types';
import { isProjectCompleted } from './spreadsheetService';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

// Somente servidor (o navegador não importa mais este arquivo).
// A chave e a caixa vêm só das variáveis de ambiente (Vercel). Nunca colocar a chave no código:
// o repositório é público.
const AGENTMAIL_API_KEY = process.env.AGENTMAIL_API_KEY || '';
const AGENTMAIL_INBOX_ID = process.env.AGENTMAIL_INBOX_ID || '';

const TREATY_ALERT_RECIPIENT = 'catelani@questconsult.com.br';
const WHATSAPP_ALERT_PHONE = '5511992434262';

export interface SendMailAttachment {
  content: string; // base64
  filename: string;
  content_type: string;
}

export interface SendMailParams {
  to: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: SendMailAttachment[];
}

export interface SendMailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export class AgentMailService {
  /**
   * Envia e-mail através da API REST do AgentMail e grava o resultado em notification_logs,
   * para que seja possível conferir depois se cada alerta saiu (ou por que falhou).
   */
  public static async sendEmail(params: SendMailParams): Promise<SendMailResult> {
    let result = await this.deliver(params);
    if (result.success && result.messageId && (await this.isRepeatedMessageId(result.messageId))) {
      console.error('[AgentMailService] message_id repetido (resposta reaproveitada, e-mail não saiu):', result.messageId);
      result = { success: false, messageId: result.messageId, error: 'message_id repetido: envio não confirmado' };
    }
    await this.logDelivery(params, result);
    return result;
  }

  /** Cada e-mail enviado de verdade recebe um message_id novo; repetido indica resposta reaproveitada. */
  private static async isRepeatedMessageId(messageId: string): Promise<boolean> {
    const admin = getSupabaseAdmin();
    if (!admin) return false;
    try {
      const { data } = await admin
        .from('notification_logs')
        .select('id')
        .eq('status', 'SENT')
        .eq('event_data->>messageId', messageId)
        .limit(1);
      return Boolean(data && data.length > 0);
    } catch {
      return false;
    }
  }

  private static async logDelivery(params: SendMailParams, result: SendMailResult): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    try {
      const { error } = await admin.from('notification_logs').insert({
        id: `mail_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        timestamp: new Date().toISOString(),
        recipients: params.to,
        subject: params.subject,
        preview: params.text.slice(0, 500),
        status: result.success ? 'SENT' : 'FAILED',
        event_data: {
          channel: 'agentmail',
          inbox: AGENTMAIL_INBOX_ID || null,
          messageId: result.messageId || null,
          error: result.error || null,
          attachments: (params.attachments || []).map((a) => a.filename),
        },
      });
      if (error) console.error('[AgentMailService] Falha ao gravar log de envio:', error);
    } catch (err) {
      console.error('[AgentMailService] Falha ao gravar log de envio:', err);
    }
  }

  private static async deliver({
    to,
    subject,
    text,
    html,
    attachments,
  }: SendMailParams): Promise<SendMailResult> {
    if (!AGENTMAIL_API_KEY || !AGENTMAIL_INBOX_ID) {
      console.error('[AgentMailService] AGENTMAIL_API_KEY / AGENTMAIL_INBOX_ID não configurados no ambiente.');
      return { success: false, error: 'AgentMail não configurado (variáveis de ambiente ausentes)' };
    }
    try {
      const payload: Record<string, any> = {
        to,
        subject,
        text,
        html,
        labels: ['quest-deadline-control', 'prazos'],
      };

      if (attachments && attachments.length > 0) {
        payload.attachments = attachments;
      }

      const response = await fetch(
        `https://api.agentmail.to/v0/inboxes/${AGENTMAIL_INBOX_ID}/messages/send`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${AGENTMAIL_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          // Sem isto o Next.js guarda a resposta e, com o mesmo texto, devolve o envio antigo
          // sem mandar nada (foi o que aconteceu com o Relatório 72H depois de 14/11).
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        console.error('[AgentMailService] Erro ao enviar:', data);
        return { success: false, error: data?.message || 'Erro na API AgentMail' };
      }

      if (!data?.message_id) {
        console.error('[AgentMailService] Resposta sem message_id:', data);
        return { success: false, error: 'AgentMail respondeu sem message_id (envio não confirmado)' };
      }

      return {
        success: true,
        messageId: data.message_id,
      };
    } catch (err: any) {
      console.error('[AgentMailService] Falha de conexão com AgentMail:', err);
      return { success: false, error: err?.message || 'Falha de rede com AgentMail' };
    }
  }

  /**
   * Dispara o Relatório Oficial com o arquivo PDF paisagem em anexo
   * (semanal: Catelani e Bruno Britto; mensal, dia 15: TK e Lucas).
   */
  public static async sendReportWithPdfAttachment({
    pdfBase64,
    filename,
    recipients,
    monthly = false,
  }: {
    pdfBase64: string;
    filename?: string;
    recipients?: string[];
    monthly?: boolean;
  }): Promise<SendMailResult> {
    // Semanal: Catelani e Bruno Britto. TK e Lucas recebem só o mensal (dia 15).
    const to = recipients && recipients.length > 0
      ? recipients
      : ['catelani@questconsult.com.br', 'bruno.britto@questconsult.com.br'];

    const dateFormatted = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const subject = monthly
      ? `[QUEST CONSULT - ${dateFormatted}] Relatório Mensal de Prazos Vencidos / Vincendos`
      : `[QUEST CONSULT - ${dateFormatted}] Relatório de Prazos Vencidos / Vincendos`;

    const text = `Prezados,

Atualização:
Segue anexo relatório de prazos vencidos/vincendos referente aos projetos em questão. Qualquer dúvida devemos alinhar os próximos passos, fico à disposição.

Att: Bruno Britto
Quest Consult • Gestão de Prazos & Compliance`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #0f172a, #1e293b); padding: 18px 24px; border-radius: 8px; color: #ffffff; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 800; letter-spacing: -0.5px;">QUEST CONSULT • CONTROLE DE PRAZOS</h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">Relatório de Prazos Vencidos / Vincendos</p>
        </div>

        <p style="font-size: 14px; color: #334155; line-height: 1.6; margin: 0 0 16px 0;">
          Prezados,
        </p>

        <p style="font-size: 14px; color: #334155; line-height: 1.6; margin: 0 0 16px 0;">
          <strong>Atualização:</strong><br />
          Segue anexo relatório de prazos vencidos/vincendos referente aos projetos em questão. Qualquer dúvida devemos alinhar os próximos passos, fico à disposição.
        </p>

        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin: 20px 0; font-size: 13px; color: #475569;">
          📎 <strong>Arquivo Anexo:</strong> ${filename || `Quest_Consult_Relatorio_Prazos_${new Date().toISOString().split('T')[0]}.pdf`} (Formato Paisagem)
        </div>

        <p style="font-size: 13px; color: #334155; line-height: 1.5; margin: 20px 0 0 0;">
          Att:<br />
          <strong>Bruno Britto</strong><br />
          <span style="color: #64748b; font-size: 12px;">Quest Consult • Gestão de Prazos & Compliance</span>
        </p>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">
          Quest Consult • Gestão Inteligente de Prazos e Compliance
        </p>
      </div>
    `;

    return this.sendEmail({
      to,
      subject,
      text,
      html,
      attachments: [
        {
          content: pdfBase64,
          filename: filename || `Quest_Consult_Relatorio_Prazos_${new Date().toISOString().split('T')[0]}.pdf`,
          content_type: 'application/pdf',
        },
      ],
    });
  }

  /**
   * Alerta imediato disparado quando um projeto entra em Tratativa (Prorrogação solicitada)
   */
  public static async sendTreatyImmediateAlert(
    project: Project,
    triggeredBy: string = 'Equipe Quest'
  ): Promise<SendMailResult> {
    const subject = `⚠️ [TRATATIVA] Projeto em Prorrogação/Tratativa: ${project.name}`;

    const text = `QUEST CONSULT • CONTROLE DE PRAZOS
Alerta de Projeto em Tratativa

O projeto abaixo acabou de ser marcado como "Em Tratativa / Prorrogação":

Projeto: ${project.name}
Código / PRONAC: ${project.code || 'Sem informação'}
Mecanismo: ${project.lawMechanism} ${project.amendmentType ? `(${project.amendmentType})` : ''}
Data de Entrega: ${project.targetDate || 'Não definida'}
Status Atual: ${project.status || 'Em Execução'}
Última Anotação: ${project.notes || 'Nenhuma observação registrada'}
Responsável pela Ação: ${triggeredBy}

Acompanhamento periódico ativado (avaliação a cada 72 horas).`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #7e22ce, #4338ca); padding: 18px 24px; border-radius: 8px; color: #ffffff; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 800; letter-spacing: -0.5px;">QUEST CONSULT • CONTROLE DE PRAZOS</h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">Alerta Executivo: Projeto em Tratativa de Prorrogação</p>
        </div>

        <p style="font-size: 14px; color: #334155; line-height: 1.5;">
          Olá <strong>Thiago Catelani</strong>,
        </p>
        <p style="font-size: 14px; color: #334155; line-height: 1.5;">
          O projeto abaixo foi registrado em <strong>Tratativa / Prorrogação Solicitada</strong> no sistema Quest Deadline Control:
        </p>

        <div style="background-color: #faf5ff; border: 1px solid #e9d5ff; border-radius: 8px; padding: 16px; margin: 16px 0;">
          <h3 style="margin: 0 0 10px 0; font-size: 16px; color: #6b21a8;">${project.name}</h3>
          <table style="width: 100%; font-size: 13px; color: #475569; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; font-weight: bold; width: 140px;">Código / PRONAC:</td>
              <td style="padding: 4px 0;">${project.code || 'Sem informação'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Mecanismo:</td>
              <td style="padding: 4px 0;">${project.lawMechanism} ${project.amendmentType ? `<span style="background: #f3e8ff; color: #7e22ce; padding: 2px 6px; border-radius: 4px; font-weight: bold;">${project.amendmentType}</span>` : ''}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Data de Entrega:</td>
              <td style="padding: 4px 0;">${project.targetDate || 'Sem data definida'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Status Atual:</td>
              <td style="padding: 4px 0; font-weight: 600; color: #0f172a;">${project.status || 'Em Execução'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Observações / Readeq:</td>
              <td style="padding: 4px 0; color: #334155;">${project.notes || project.readequationNotes || 'Sem observações'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Alterado por:</td>
              <td style="padding: 4px 0; color: #64748b;">${triggeredBy}</td>
            </tr>
          </table>
        </div>

        <p style="font-size: 12px; color: #64748b; line-height: 1.4;">
          ℹ️ Este projeto será acompanhado com reavaliação a cada <strong>72 horas (3 dias) às 08:00 AM</strong> até que a prorrogação seja deferida ou concluída.
        </p>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">
          Quest Consult • Gestão Inteligente de Prazos e Compliance
        </p>
      </div>
    `;

    return this.sendEmail({
      to: [TREATY_ALERT_RECIPIENT],
      subject,
      text,
      html,
    });
  }

  /**
   * Resumo Periódico de 72h para todos os projetos atualmente em Tratativa
   */
  public static async sendTreatyRecurringDigest(
    projectsInTreaty: Project[]
  ): Promise<SendMailResult> {
    if (projectsInTreaty.length === 0) {
      return { success: true };
    }

    const count = projectsInTreaty.length;
    const subject = `📋 [RELATÓRIO 72H] ${count} Projeto(s) em Tratativa / Prorrogação • Quest Consult`;

    const projectRowsText = projectsInTreaty
      .map(
        (p, idx) =>
          `${idx + 1}. ${p.name} | Código: ${p.code || 'S/N'} | Mecanismo: ${p.lawMechanism} | Status: ${p.status} | Obs: ${p.notes || '-'}`
      )
      .join('\n');

    const text = `QUEST CONSULT • CONTROLE DE PRAZOS
Relatório Recorrente de Tratativas (a cada 72 horas - 08:00 AM)

Existem atualmente ${count} projeto(s) com pedido de prorrogação ou tratativa em andamento:

${projectRowsText}

Acesse o sistema para registrar despachos e atualizações.`;

    const projectRowsHtml = projectsInTreaty
      .map(
        (p, idx) => `
        <tr style="border-bottom: 1px solid #e2e8f0; ${idx % 2 === 0 ? 'background-color: #faf5ff;' : 'background-color: #ffffff;'}">
          <td style="padding: 10px 8px; font-weight: bold; font-size: 12px; color: #7e22ce;">${idx + 1}</td>
          <td style="padding: 10px 8px; font-size: 12px; color: #0f172a;">
            <strong>${p.name}</strong>
            <span style="display: block; font-size: 11px; color: #64748b;">${p.code ? `#${p.code.split('\n')[0]}` : ''} • ${p.lawMechanism} ${p.amendmentType ? `(${p.amendmentType})` : ''}</span>
          </td>
          <td style="padding: 10px 8px; font-size: 11px; color: #334155;">${p.status || 'Em Execução'}</td>
          <td style="padding: 10px 8px; font-size: 11px; color: #64748b;">${p.notes || p.readequationNotes || '—'}</td>
        </tr>
      `
      )
      .join('');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 680px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #7e22ce, #4338ca); padding: 18px 24px; border-radius: 8px; color: #ffffff; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 800;">QUEST CONSULT • CONTROLE DE PRAZOS</h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">Relatório Recorrente de 72 Horas • Projetos em Tratativa (${count})</p>
        </div>

        <p style="font-size: 14px; color: #334155; line-height: 1.5;">
          Olá <strong>Thiago Catelani</strong>,
        </p>
        <p style="font-size: 14px; color: #334155; line-height: 1.5;">
          Segue o panorama consolidado dos <strong>${count} projeto(s)</strong> que estão com prorrogação solicitada ou em análise nos órgãos competentes:
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
          <thead>
            <tr style="background-color: #6b21a8; color: #ffffff; font-size: 11px; text-align: left;">
              <th style="padding: 8px;">#</th>
              <th style="padding: 8px;">Projeto / Mecanismo</th>
              <th style="padding: 8px;">Status Atual</th>
              <th style="padding: 8px;">Última Observação</th>
            </tr>
          </thead>
          <tbody>
            ${projectRowsHtml}
          </tbody>
        </table>

        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 12px; color: #475569;">
          ⏰ <strong>Frequência de envio:</strong> Este resumo é disparado automaticamente a cada 72 horas às 08:00 AM via AgentMail para acompanhamento de prorrogações.
        </div>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">
          Quest Consult • Gestão Inteligente de Prazos e Compliance
        </p>
      </div>
    `;

    return this.sendEmail({
      to: [TREATY_ALERT_RECIPIENT],
      subject,
      text,
      html,
    });
  }

  /**
   * Alerta a cada 3 dias para o Catelani com os projetos de prazo estourado (crítico):
   * data de entrega já passou, não concluídos e fora de tratativa.
   */
  public static async sendOverdueDigest(
    overdue: { project: Project; daysLate: number }[]
  ): Promise<SendMailResult> {
    if (overdue.length === 0) {
      return { success: true };
    }

    const count = overdue.length;
    const dateFormatted = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const subject = `🚨 [PRAZO ESTOURADO - ${dateFormatted}] ${count} projeto(s) com prazo vencido • Quest Consult`;
    const fmtDate = (d: string | null) => {
      if (!d) return 'Sem data';
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
    };
    const cleanCode = (c: string) => (c && c !== 'Sem informação Migrada' ? c.split('\n')[0] : 'S/N');
    const cleanNotes = (n: string) => (n && n !== 'Sem informação Migrada' ? n : '—');

    const rowsText = overdue
      .map(
        ({ project: p, daysLate }, idx) =>
          `${idx + 1}. ${p.name} | Código: ${cleanCode(p.code)} | ${p.lawMechanism}${p.amendmentType ? ` (${p.amendmentType})` : ''} | Entrega: ${fmtDate(p.targetDate)} | Vencido há ${daysLate} dia(s)`
      )
      .join('\n');

    const text = `QUEST CONSULT • CONTROLE DE PRAZOS
Alerta de Prazo Estourado (a cada 3 dias - 08:00)

Olá Thiago Catelani,

Existem ${count} projeto(s) com a data de entrega vencida, que não estão concluídos nem em tratativa:

${rowsText}

Ação recomendada: pedir prorrogação, marcar como em tratativa ou registrar a conclusão no sistema.`;

    const rowsHtml = overdue
      .map(
        ({ project: p, daysLate }, idx) => `
        <tr style="border-bottom: 1px solid #fecaca; ${idx % 2 === 0 ? 'background-color: #fef2f2;' : 'background-color: #ffffff;'}">
          <td style="padding: 10px 8px; font-weight: bold; font-size: 12px; color: #b91c1c;">${idx + 1}</td>
          <td style="padding: 10px 8px; font-size: 12px; color: #0f172a;">
            <strong>${p.name}</strong>
            <span style="display: block; font-size: 11px; color: #64748b;">#${cleanCode(p.code)} • ${p.lawMechanism} ${p.amendmentType ? `(${p.amendmentType})` : ''}</span>
          </td>
          <td style="padding: 10px 8px; font-size: 12px; color: #334155; white-space: nowrap;">${fmtDate(p.targetDate)}</td>
          <td style="padding: 10px 8px; font-size: 12px; font-weight: bold; color: #dc2626; white-space: nowrap;">${daysLate} dia(s)</td>
          <td style="padding: 10px 8px; font-size: 11px; color: #64748b;">${cleanNotes(p.notes)}</td>
        </tr>
      `
      )
      .join('');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 720px; margin: 0 auto; padding: 24px; border: 1px solid #fecaca; border-radius: 12px; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #dc2626, #b91c1c); padding: 18px 24px; border-radius: 8px; color: #ffffff; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 800;">QUEST CONSULT • PRAZO ESTOURADO</h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">${count} projeto(s) com data de entrega vencida</p>
        </div>

        <p style="font-size: 14px; color: #334155; line-height: 1.5;">
          Olá <strong>Thiago Catelani</strong>,
        </p>
        <p style="font-size: 14px; color: #334155; line-height: 1.5;">
          Os projetos abaixo estão com a <strong>data de entrega vencida</strong> e não estão concluídos nem em tratativa:
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #fecaca;">
          <thead>
            <tr style="background-color: #b91c1c; color: #ffffff; font-size: 11px; text-align: left;">
              <th style="padding: 8px;">#</th>
              <th style="padding: 8px;">Projeto</th>
              <th style="padding: 8px;">Entrega</th>
              <th style="padding: 8px;">Vencido há</th>
              <th style="padding: 8px;">Última observação</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 12px; color: #475569;">
          <strong>Ação recomendada:</strong> pedir prorrogação, marcar como em tratativa ou registrar a conclusão no sistema.<br />
          ⏰ Este alerta é enviado automaticamente a cada 3 dias às 08:00 enquanto houver prazo estourado.
        </div>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">
          Quest Consult • Gestão Inteligente de Prazos e Compliance
        </p>
      </div>
    `;

    return this.sendEmail({
      to: [TREATY_ALERT_RECIPIENT],
      subject,
      text,
      html,
    });
  }

  /**
   * Alerta individual por e-mail quando um projeto estiver para vencer (<= 32 dias ou 45 dias)
   */
  public static async sendExpiringAlert(
    project: Project,
    recipientEmail: string = TREATY_ALERT_RECIPIENT
  ): Promise<SendMailResult> {
    // Projetos concluídos não geram alarme de vencimento
    if (isProjectCompleted(project)) {
      return { success: true };
    }

    const days = project.daysRemaining ?? 0;
    const isOverdue = days <= 0;
    const urgencyLabel = isOverdue
      ? `VENCIDO (${Math.abs(days)}d)`
      : `${days} dias restantes (Limite Legal 32d)`;

    const subject = `🚨 [URGÊNCIA] Vencimento de Projeto (${urgencyLabel}): ${project.name}`;

    const text = `QUEST CONSULT • ALERTA DE VENCIMENTO DE PROJETO
Projeto em fase crítica de prazo de execução:

Projeto: ${project.name}
Código / PRONAC: ${project.code || 'Sem informação'}
Prazo: ${urgencyLabel}
Data Prevista de Entrega: ${project.targetDate || 'Sem data'}
Mecanismo: ${project.lawMechanism}
Status: ${project.status || 'Em Execução'}
Observações: ${project.notes || 'Nenhuma'}

Ação recomendada: Solicitar prorrogação imediatamente ou concluir prestação de contas.`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #fecaca; border-radius: 12px; background-color: #ffffff;">
        <div style="background: linear-gradient(135deg, #dc2626, #b91c1c); padding: 18px 24px; border-radius: 8px; color: #ffffff; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 18px; font-weight: 800;">QUEST CONSULT • ALERTA CRÍTICO DE PRAZO</h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">Ação Imediata: Prazo Legal para Prorrogação</p>
        </div>

        <div style="background-color: #fef2f2; border: 1px solid #fca5a5; border-radius: 8px; padding: 16px; margin: 16px 0;">
          <h3 style="margin: 0 0 10px 0; font-size: 16px; color: #991b1b;">${project.name}</h3>
          <p style="margin: 0 0 12px 0; font-size: 14px; font-weight: bold; color: #dc2626;">
            ⚠️ Situação: ${urgencyLabel} (Data Limite: ${project.targetDate || 'Indefinida'})
          </p>
          <table style="width: 100%; font-size: 13px; color: #475569; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; font-weight: bold; width: 140px;">Código / PRONAC:</td>
              <td style="padding: 4px 0;">${project.code || 'Sem informação'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Mecanismo:</td>
              <td style="padding: 4px 0;">${project.lawMechanism} ${project.amendmentType ? `(${project.amendmentType})` : ''}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Status:</td>
              <td style="padding: 4px 0; font-weight: 600; color: #0f172a;">${project.status || 'Em Execução'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Observações:</td>
              <td style="padding: 4px 0; color: #334155;">${project.notes || project.readequationNotes || 'Sem observações'}</td>
            </tr>
          </table>
        </div>

        <div style="text-align: center; margin: 20px 0;">
          <a href="${this.generateWhatsAppUrl(project)}" style="display: inline-block; background-color: #16a34a; color: #ffffff; padding: 12px 20px; border-radius: 8px; font-size: 13px; font-weight: bold; text-decoration: none;">
            📲 Disparar Alerta via WhatsApp (11 99243-4262)
          </a>
        </div>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">
          Quest Consult • Gestão Inteligente de Prazos e Compliance
        </p>
      </div>
    `;

    return this.sendEmail({
      to: [recipientEmail],
      subject,
      text,
      html,
    });
  }

  /**
   * Gera o link direto de WhatsApp (wa.me) para envio com 1 clique para o número 11 99243-4262
   */
  public static generateWhatsAppUrl(project: Project): string {
    const days = project.daysRemaining ?? 0;
    const isOverdue = days <= 0;
    const deadlineTxt = isOverdue
      ? `🚨 *VENCIDO (${Math.abs(days)} DIAS)*`
      : `⚠️ *RESTAM ${days} DIAS (Prazo Limite Legal)*`;

    const codeTxt = project.code && project.code !== 'Sem informação Migrada'
      ? `\n🔖 *Código/PRONAC:* ${project.code.split('\n')[0]}`
      : '';

    const emendaTxt = project.amendmentType ? ` (${project.amendmentType})` : '';

    const text = 
`🚨 *QUEST CONSULT • ALERTA DE VENCIMENTO DE PROJETO*

📁 *Projeto:* ${project.name}${codeTxt}
⏳ *Prazo:* ${deadlineTxt}
📅 *Data Limite Prevista:* ${project.targetDate || 'Sem data definida'}
⚖️ *Mecanismo:* ${project.lawMechanism}${emendaTxt}
📌 *Status Atual:* ${project.status || 'Em Execução'}
📝 *Obs/Acompanhamento:* ${project.notes || project.readequationNotes || 'Sem anotações adicionais'}

⚠️ *Atenção:* Necessário verificar solicitação de prorrogação ou prestação de contas imediatamente!`;

    return `https://wa.me/${WHATSAPP_ALERT_PHONE}?text=${encodeURIComponent(text)}`;
  }
}

