import "server-only";

export interface EmailSendInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

export interface EmailSendResult {
  delivered: boolean;
  providerMessageId?: string;
  reason?: string;
}

export interface EmailProvider {
  sendEmail(input: EmailSendInput): Promise<EmailSendResult>;
}

/**
 * Default Resend email provider adapter.
 * TODO: Set RESEND_API_KEY and EMAIL_FROM in server environment variables
 * (never store API keys in browser settings or app_settings).
 */
class ResendEmailProvider implements EmailProvider {
  async sendEmail(input: EmailSendInput): Promise<EmailSendResult> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM || "SLV Properties <noreply@slvproperties.in>";
    if (!apiKey) {
      return {
        delivered: false,
        reason: "RESEND_API_KEY is not configured in server environment variables.",
      };
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(input.to) ? input.to : [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "Email send failed");
      return { delivered: false, reason: errText };
    }

    const json = (await res.json().catch(() => ({}))) as { id?: string };
    return { delivered: true, providerMessageId: json.id };
  }
}

export function getEmailProvider(): EmailProvider {
  return new ResendEmailProvider();
}
