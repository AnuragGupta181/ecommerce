import { toE164 } from "../../shared/utils/phone.js";
import type { SendResult, WhatsAppProvider } from "../notify/types.js";
import { REQUEST_TIMEOUT_MS, readError } from "./whatsapp.http.js";
import type { FetchResponse } from "./whatsapp.http.js";

/** Meta WhatsApp Cloud API. Free-form text only works inside the 24h customer window; use templates beyond that. */
export class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly name = "meta";

  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
  ) {}

  async send(to: string, body: string): Promise<SendResult> {
    const response = (await fetch(`https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toE164(to).slice(1),
        type: "text",
        text: { body, preview_url: false },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })) as unknown as FetchResponse;
    if (!response.ok) return { status: "FAILED", error: await readError(response) };
    const json = (await response.json()) as { messages?: { id: string }[] };
    return { status: "SENT", providerRef: json.messages?.[0]?.id };
  }
}
