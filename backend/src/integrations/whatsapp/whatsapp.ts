import { env } from "../../config/env.js";
import type { SendResult, WhatsAppProvider } from "../notify/types.js";
import { LogWhatsAppProvider } from "./log.provider.js";
import { MetaWhatsAppProvider } from "./meta.provider.js";
import { TwilioWhatsAppProvider } from "./twilio.provider.js";

function createProvider(): WhatsAppProvider {
  if (env.WHATSAPP_PROVIDER === "meta" && env.WHATSAPP_META_TOKEN && env.WHATSAPP_META_PHONE_ID) {
    return new MetaWhatsAppProvider(env.WHATSAPP_META_TOKEN, env.WHATSAPP_META_PHONE_ID);
  }
  if (
    env.WHATSAPP_PROVIDER === "twilio" &&
    env.TWILIO_ACCOUNT_SID &&
    env.TWILIO_AUTH_TOKEN &&
    env.TWILIO_WHATSAPP_FROM
  ) {
    return new TwilioWhatsAppProvider(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN, env.TWILIO_WHATSAPP_FROM);
  }
  return new LogWhatsAppProvider();
}

export const whatsapp = createProvider();

export async function sendWhatsApp(to: string, body: string): Promise<SendResult> {
  try {
    return await whatsapp.send(to, body);
  } catch (error) {
    return { status: "FAILED", error: error instanceof Error ? error.message : String(error) };
  }
}
