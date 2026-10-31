import { z } from "zod";

export type AiTask = "tags" | "embed";

export interface ProviderConfig {
  name: string;
  baseUrl: string;
  /** Empty for keyless local servers (Ollama, self-hosted vLLM/TEI). */
  keys: string[];
  chatModel?: string;
  embedModel?: string;
  /** Extra JSON merged into every chat request, e.g. `{"reasoning_effort":"low"}` for gpt-oss. */
  extraBody: Record<string, unknown>;
}

export interface AiConfig {
  providers: Map<string, ProviderConfig>;
  /** Fallback order per task; the first healthy provider wins. */
  chains: Record<AiTask, ProviderConfig[]>;
}

type EnvSource = Record<string, string | undefined>;

const csv = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    // Tolerates `"k1","k2"`, a common way to paste several keys into .env.
    .map((part) => part.trim().replace(/^["']|["']$/g, "").trim())
    .filter(Boolean);

const extraBodySchema = z.record(z.string(), z.unknown());

function parseExtraBody(name: string, raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    return extraBodySchema.parse(JSON.parse(raw));
  } catch {
    throw new Error(`${name.toUpperCase()}_EXTRA_BODY must be a JSON object`);
  }
}

const providerName = z.string().regex(/^[a-z][a-z0-9_]*$/, "provider names are lowercase letters, digits and _");

/**
 * Providers are declared by name, not hard-coded: `AI_PROVIDERS=groq,openrouter` reads
 * `GROQ_BASE_URL`, `GROQ_API_KEYS`, `GROQ_CHAT_MODEL`, `GROQ_EMBED_MODEL`, `GROQ_EXTRA_BODY` and so on. Every one of
 * them speaks the OpenAI-compatible API, so adding a host (or moving to a self-hosted Gemma) is env only.
 */
export function parseAiConfig(source: EnvSource): AiConfig {
  const providers = new Map<string, ProviderConfig>();
  for (const name of csv(source.AI_PROVIDERS)) {
    providerName.parse(name);
    const prefix = name.toUpperCase();
    const baseUrl = source[`${prefix}_BASE_URL`];
    if (!baseUrl) throw new Error(`AI provider "${name}" needs ${prefix}_BASE_URL`);
    z.url().parse(baseUrl);
    providers.set(name, {
      name,
      baseUrl: baseUrl.replace(/\/+$/, ""),
      keys: [...new Set(csv(source[`${prefix}_API_KEYS`]))],
      chatModel: source[`${prefix}_CHAT_MODEL`] || undefined,
      embedModel: source[`${prefix}_EMBED_MODEL`] || undefined,
      extraBody: parseExtraBody(name, source[`${prefix}_EXTRA_BODY`]),
    });
  }

  const chain = (variable: string, needs: "chatModel" | "embedModel") =>
    csv(source[variable]).map((name) => {
      const provider = providers.get(name);
      if (!provider) throw new Error(`${variable} names "${name}", which is not in AI_PROVIDERS`);
      if (!provider[needs]) throw new Error(`${variable} uses "${name}" but ${name.toUpperCase()}_${needs === "chatModel" ? "CHAT" : "EMBED"}_MODEL is empty`);
      return provider;
    });

  return { providers, chains: { tags: chain("AI_TAG_CHAIN", "chatModel"), embed: chain("AI_EMBED_CHAIN", "embedModel") } };
}

let config: AiConfig | undefined;

/** Parsed once per process; a misconfigured provider fails loudly on first use (and at boot, see bootstrap). */
export function aiConfig(): AiConfig {
  config ??= parseAiConfig(process.env);
  return config;
}

export function aiEnabled(task: AiTask): boolean {
  return aiConfig().chains[task].length > 0;
}

/** Tests inject a config without touching process.env. */
export function setAiConfig(next: AiConfig | undefined) {
  config = next;
}
