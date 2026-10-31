import type { z } from "zod";
import { logger } from "../../infra/logging/logger.js";
import { AppError } from "../../shared/errors/app-error.js";
import { aiConfig, type AiTask, type ProviderConfig } from "./ai-config.js";
import { keysToTry, reportKey, verdictFor } from "./key-pool.js";

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export interface AiResult<T> {
  data: T;
  provider: string;
  model: string;
}

interface CallOptions {
  timeoutMs?: number;
}

/**
 * Sent with every chat call. Without it some hosts (OpenRouter) reserve the model's whole context
 * against the credit balance and refuse with 402; reasoning models spend part of it thinking.
 */
const DEFAULT_MAX_TOKENS = 2_000;

/** One line per failed attempt, for logs and the final error. Never contains a key. */
type Attempt = { provider: string; keyIndex?: number; error: string };

/** The provider cannot serve this request at all (bad model, bad request, all keys out). */
class ProviderUnusable extends Error {}

/** 400/404/422 are about the request or the model name, so another key of the same provider would fail too. */
const REQUEST_ERRORS = new Set([400, 404, 405, 413, 422]);

async function post(provider: ProviderConfig, path: string, body: unknown, timeoutMs: number, attempts: Attempt[]): Promise<unknown> {
  const slots = await keysToTry(provider);
  if (slots.length === 0) {
    attempts.push({ provider: provider.name, error: "every key is cooling down or expired" });
    throw new ProviderUnusable("every key is cooling down");
  }

  for (const slot of slots) {
    let response: Response;
    try {
      response = await fetch(`${provider.baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(slot.key ? { authorization: `Bearer ${slot.key}` } : {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      attempts.push({ provider: provider.name, keyIndex: slot.index, error: error instanceof Error ? error.name : "network" });
      continue;
    }
    if (response.ok) return response.json();

    const detail = (await response.text().catch(() => "")).slice(0, 200);
    attempts.push({ provider: provider.name, keyIndex: slot.index, error: `HTTP ${response.status} ${detail}` });
    if (REQUEST_ERRORS.has(response.status)) throw new ProviderUnusable(`HTTP ${response.status}`);
    await reportKey(provider, slot, verdictFor(response.status, response.headers.get("retry-after")));
  }
  throw new ProviderUnusable("no key succeeded");
}

/** Walks the task's provider chain until one provider's `call` succeeds. */
async function runChain<T>(task: AiTask, call: (provider: ProviderConfig, attempts: Attempt[]) => Promise<AiResult<T>>): Promise<AiResult<T>> {
  const chain = aiConfig().chains[task];
  if (chain.length === 0) throw AppError.serviceUnavailable(`No AI provider configured for ${task}`);

  const attempts: Attempt[] = [];
  for (const provider of chain) {
    try {
      return await call(provider, attempts);
    } catch (error) {
      if (!(error instanceof ProviderUnusable)) attempts.push({ provider: provider.name, error: error instanceof Error ? error.message.slice(0, 200) : String(error) });
    }
  }
  logger.error({ task, attempts }, "Every AI provider failed");
  throw new AppError("SERVICE_UNAVAILABLE", `AI providers unavailable for ${task}`, { attempts });
}

const chatResponse = (raw: unknown) => (raw as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content;

/**
 * Asks for a JSON object and validates it with `schema`. Output that fails validation counts as
 * that provider failing, so the next provider in the chain gets a turn.
 */
export async function generateJson<S extends z.ZodType>(
  task: AiTask,
  schema: S,
  messages: ChatMessage[],
  options: CallOptions = {},
): Promise<AiResult<z.infer<S>>> {
  return runChain(task, async (provider, attempts) => {
    const model = provider.chatModel!;
    const raw = await post(
      provider,
      "/chat/completions",
      { temperature: 0.2, max_tokens: DEFAULT_MAX_TOKENS, ...provider.extraBody, model, messages, response_format: { type: "json_object" } },
      options.timeoutMs ?? 45_000,
      attempts,
    );
    const content = chatResponse(raw);
    if (typeof content !== "string") throw new Error("response had no message content");
    // Some models wrap JSON in a ```json fence even in JSON mode.
    const json: unknown = JSON.parse(content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""));
    return { data: schema.parse(json), provider: provider.name, model };
  });
}

/** Dense vectors, one per input, in input order. */
export async function embed(texts: string[], options: CallOptions = {}): Promise<AiResult<number[][]>> {
  return runChain("embed", async (provider, attempts) => {
    const model = provider.embedModel!;
    const raw = (await post(provider, "/embeddings", { model, input: texts }, options.timeoutMs ?? 15_000, attempts)) as {
      data?: { index?: number; embedding?: unknown }[];
    };
    const rows = [...(raw.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const vectors = rows.map((row) => row.embedding);
    if (vectors.length !== texts.length || !vectors.every((v): v is number[] => Array.isArray(v) && v.length > 0)) {
      throw new Error("embedding response did not match the inputs");
    }
    return { data: vectors, provider: provider.name, model };
  });
}
