import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

/** Development mailbox: without SMTP, emails are kept in memory and shown at /dev/mailbox (never in production). */
export const devMailbox = [];
export const smtpConfigured = Boolean(env.SMTP_HOST);

const transport = smtpConfigured
  ? nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined })
  : null;

export async function deliverEmail({ to, subject, text, html }) {
  if (transport) {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject, text, html });
    logger.info("email sent", { to, subject });
    return;
  }
  if (env.isProd) throw new Error("SMTP is not configured");
  devMailbox.unshift({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), to, subject, text, html, at: new Date().toISOString() });
  devMailbox.length = Math.min(devMailbox.length, 50);
  logger.info("email captured in dev mailbox", { to, subject });
}

const shell = (title, body, cta) => `<!doctype html><html><body style="margin:0;background:#f6f7fb;font-family:Arial,sans-serif;color:#172033">
<div style="max-width:520px;margin:32px auto;background:#fff;border:1px solid #e4e7ee;border-radius:14px;padding:32px">
<div style="font-weight:700;font-size:18px;color:#0f7b8a;margin-bottom:20px">WorkSphere</div>
<h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
<div style="font-size:15px;line-height:1.6;color:#344054">${body}</div>
${cta ? `<p style="margin:28px 0 8px"><a href="${cta.url}" style="background:#0f7b8a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">${cta.label}</a></p>` : ""}
</div></body></html>`;

export const templates = {
  invitation: ({ orgName, inviterName, role, url }) => ({
    subject: `${inviterName} invited you to ${orgName} on WorkSphere`,
    text: `${inviterName} invited you to join ${orgName} as ${role}.\nAccept the invitation: ${url}\nThis link expires in 7 days.`,
    html: shell(`Join ${orgName}`, `${inviterName} invited you to join <b>${orgName}</b> as <b>${role}</b>. This link expires in 7 days.`, { url, label: "Accept invitation" }),
  }),
  passwordReset: ({ name, url }) => ({
    subject: "Reset your WorkSphere password",
    text: `Hi ${name},\nReset your password: ${url}\nThis link expires in 30 minutes. If you did not ask for it, ignore this email.`,
    html: shell("Reset your password", `Hi ${name}, use the button below to choose a new password. This link expires in 30 minutes. If you did not ask for it, you can ignore this email.`, { url, label: "Choose a new password" }),
  }),
  notification: ({ title, body, url }) => ({
    subject: title,
    text: `${title}\n${body}\n${url}`,
    html: shell(title, body, { url, label: "Open in WorkSphere" }),
  }),
};
