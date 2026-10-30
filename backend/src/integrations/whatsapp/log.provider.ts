import type { SendResult, WhatsAppProvider } from "../notify/types.js";

/** Records the message only; the admin dashboard offers wa.me links instead. */
export class LogWhatsAppProvider implements WhatsAppProvider {
  readonly name = "log";

  async send(): Promise<SendResult> {
    return { status: "SKIPPED", reason: "WhatsApp provider not configured (log mode)" };
  }
}
