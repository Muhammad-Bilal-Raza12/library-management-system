import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SentEmailRecord extends EmailMessage {
  from: string;
  sentAt: Date;
}

let transporter: Transporter | null = null;
const testOutbox: SentEmailRecord[] = [];

export function getTestOutbox(): SentEmailRecord[] {
  return [...testOutbox];
}

export function clearTestOutbox(): void {
  testOutbox.length = 0;
}

function getTransporter(): Transporter | null {
  if (transporter) return transporter;

  if (env.IS_SMTP_CONFIGURED && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    // Google displays App Passwords in 4-character groups with spaces; strip whitespace safely.
    const cleanPass = env.SMTP_PASS.replace(/\s+/g, '');
    const port = env.SMTP_PORT ?? (env.SMTP_HOST === 'smtp.gmail.com' ? 465 : 587);
    const secure = env.SMTP_SECURE ?? port === 465;

    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure,
      auth: {
        user: env.SMTP_USER,
        pass: cleanPass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    return transporter;
  }

  return null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBrandedEmailHtml(opts: {
  heading: string;
  greeting?: string;
  bodyLines: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  highlightCode?: string;
  footerNote?: string;
}): string {
  const safeHeading = escapeHtml(opts.heading);
  const safeGreeting = opts.greeting ? `<p style="margin:0 0 12px;color:#1e293b;font-size:15px;">${escapeHtml(opts.greeting)}</p>` : '';
  const paragraphs = opts.bodyLines
    .map((line) => `<p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(line)}</p>`)
    .join('');
  const codeBlock = opts.highlightCode
    ? `<div style="margin:20px 0;padding:16px 20px;background:#101826;border:1px solid #f5b841;border-radius:8px;text-align:center;">
         <span style="font-family:'Courier New',monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#f5b841;">${escapeHtml(opts.highlightCode)}</span>
       </div>`
    : '';
  const ctaBlock =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:22px 0;">
           <a href="${escapeHtml(opts.ctaUrl)}" style="display:inline-block;padding:12px 24px;background:#f5b841;color:#101826;text-decoration:none;border-radius:6px;font-weight:700;font-size:15px;">${escapeHtml(opts.ctaLabel)}</a>
         </div>
         <p style="margin:0 0 12px;color:#64748b;font-size:13px;word-break:break-all;">Or copy and open this link: ${escapeHtml(opts.ctaUrl)}</p>`
      : '';
  const footer = opts.footerNote
    ? `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-size:13px;line-height:1.5;">${escapeHtml(opts.footerNote)}</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
      <tr>
        <td style="padding:20px 28px;background:#101826;color:#eef1f7;">
          <p style="margin:0;font-size:18px;font-weight:700;letter-spacing:-0.01em;">Alder &amp; Oak <span style="color:#f5b841;">Library</span></p>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 16px;color:#0f172a;font-size:22px;line-height:1.3;">${safeHeading}</h1>
          ${safeGreeting}
          ${paragraphs}
          ${codeBlock}
          ${ctaBlock}
          ${footer}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  if (env.NODE_ENV === 'test') {
    testOutbox.push({
      ...message,
      from: env.EMAIL_FROM,
      sentAt: new Date(),
    });
    return;
  }

  const transport = getTransporter();
  if (!transport) {
    if (env.NODE_ENV === 'development') {
      console.log('[Email Dev Log — SMTP not configured]', {
        from: env.EMAIL_FROM,
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
      return;
    }

    const err = new Error(
      'Email service is not configured. Set SMTP_HOST (or leave for smtp.gmail.com), SMTP_PORT, SMTP_USER, and SMTP_PASS (Gmail App Password).',
    );
    console.error('[Email Send Error]', {
      to: message.to,
      subject: message.subject,
      reason: err.message,
    });
    throw err;
  }

  try {
    const info = await transport.sendMail({
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });

    if (env.NODE_ENV === 'development') {
      console.log('[Email Sent]', {
        to: message.to,
        subject: message.subject,
        messageId: info.messageId,
      });
    }
  } catch (err) {
    const smtpErr = err as { code?: string; command?: string; responseCode?: number; message?: string };
    console.error('[Email Send Error]', {
      to: message.to,
      subject: message.subject,
      code: smtpErr?.code,
      command: smtpErr?.command,
      responseCode: smtpErr?.responseCode,
      message: smtpErr?.message ?? String(err),
    });
    throw err;
  }
}
