import "server-only";
import crypto from "node:crypto";

export interface WhatsAppSendInput {
  to: string; // +91XXXXXXXXXX
  text: string;
}

export interface WhatsAppSendResult {
  delivered: boolean;
  providerMessageId?: string;
  fallbackUrl: string;
  reason?: string;
}

export interface WhatsAppProvider {
  verifySignature(rawBody: string, signatureHeader: string | null): boolean;
  sendMessage(input: WhatsAppSendInput): Promise<WhatsAppSendResult>;
}

/**
 * Default WhatsApp Cloud API provider adapter.
 * TODO: Set WHATSAPP_API_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_WEBHOOK_SECRET
 * in server environment variables (never in client code or app_settings).
 */
class MetaWhatsAppProvider implements WhatsAppProvider {
  verifySignature(rawBody: string, signatureHeader: string | null): boolean {
    const secret = process.env.WHATSAPP_WEBHOOK_SECRET;
    if (!secret || !signatureHeader) return false;
    const expected = `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
    const a = Buffer.from(expected);
    const b = Buffer.from(signatureHeader);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  async sendMessage(input: WhatsAppSendInput): Promise<WhatsAppSendResult> {
    const digits = input.to.replace(/\D/g, "");
    const fallbackUrl = `https://wa.me/${digits}?text=${encodeURIComponent(input.text)}`;

    const token = process.env.WHATSAPP_API_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) {
      return {
        delivered: false,
        fallbackUrl,
        reason: "WHATSAPP_API_TOKEN / WHATSAPP_PHONE_NUMBER_ID not configured; use wa.me fallback.",
      };
    }

    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: digits,
        type: "text",
        text: { body: input.text },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "Provider error");
      return { delivered: false, fallbackUrl, reason: errText };
    }

    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    return {
      delivered: true,
      providerMessageId: json.messages?.[0]?.id,
      fallbackUrl,
    };
  }
}

export function getWhatsAppProvider(): WhatsAppProvider {
  return new MetaWhatsAppProvider();
}
