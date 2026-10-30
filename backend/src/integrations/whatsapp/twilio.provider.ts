import { toE164 } from "../../shared/utils/phone.js";
import type { SendResult, WhatsAppProvider } from "../notify/types.js";
import { REQUEST_TIMEOUT_MS, readError } from "./whatsapp.http.js";
import type { FetchResponse } from "./whatsapp.http.js";

export class TwilioWhatsAppProvider implements WhatsAppProvider {
  readonly name = "twilio";

  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly from: string,
  ) {}

  async send(to: string, body: string): Promise<SendResult> {
    const form = new URLSearchParams({
      From: `whatsapp:${toE164(this.from)}`,
      To: `whatsapp:${toE164(to)}`,
      Body: body,
    });
    const auth = Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64");
    const response = (await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
      {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: form,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    )) as unknown as FetchResponse;
    if (!response.ok) return { status: "FAILED", error: await readError(response) };
    const json = (await response.json()) as { sid?: string };
    return { status: "SENT", providerRef: json.sid };
  }
}
