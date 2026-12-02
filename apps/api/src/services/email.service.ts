import nodemailer from 'nodemailer';
import type { SupportedLocale } from '@aua/shared';
import { getConfig } from '../config';
import { getDb } from '../db/adapter';
import { randomId } from '../security/crypto-vault';

export async function sendLocalizedNotification(params: {
  tenantId: string;
  userId?: string | null;
  recipientEmail?: string | null;
  auditId?: string | null;
  locale: SupportedLocale;
  subjectByLocale: Record<SupportedLocale, string>;
  bodyByLocale: Record<SupportedLocale, string>;
  severity?: 'critical' | 'high' | 'medium' | 'low' | 'info';
  sendEmail?: boolean;
}): Promise<{ inAppId: string; emailStatus?: string }> {
  const db = await getDb();
  const cfg = getConfig();
  const locale = params.locale || 'en';
  const subject = params.subjectByLocale[locale] || params.subjectByLocale.en;
  const bodyText = params.bodyByLocale[locale] || params.bodyByLocale.en;
  const nowIso = new Date().toISOString();

  const inAppId = randomId('notif');
  await db.execute(
    `INSERT INTO notifications
     (id, tenant_id, user_id, audit_id, channel, locale, recipient_email, subject, body_text, severity, delivery_status, is_read, created_at)
     VALUES ($1, $2, $3, $4, 'in_app', $5, $6, $7, $8, $9, 'delivered', $10, $11)`,
    [
      inAppId,
      params.tenantId,
      params.userId || null,
      params.auditId || null,
      locale,
      params.recipientEmail || null,
      subject,
      bodyText,
      params.severity || 'info',
      false,
      nowIso
    ]
  );

  if (!params.sendEmail || !params.recipientEmail) {
    return { inAppId };
  }

  let emailStatus: 'sent_smtp' | 'stored_outbox' | 'failed' = 'stored_outbox';

  if (cfg.smtpHost && cfg.smtpUser && cfg.smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpSecure,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass }
      });
      await transporter.sendMail({
        from: cfg.smtpFrom,
        to: params.recipientEmail,
        subject,
        text: bodyText
      });
      emailStatus = 'sent_smtp';
    } catch {
      emailStatus = 'failed';
    }
  }

  await db.execute(
    `INSERT INTO notifications
     (id, tenant_id, user_id, audit_id, channel, locale, recipient_email, subject, body_text, severity, delivery_status, is_read, created_at)
     VALUES ($1, $2, $3, $4, 'email', $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      randomId('mail'),
      params.tenantId,
      params.userId || null,
      params.auditId || null,
      locale,
      params.recipientEmail,
      subject,
      bodyText,
      params.severity || 'info',
      emailStatus,
      false,
      nowIso
    ]
  );

  return { inAppId, emailStatus };
}
