# 0007. Smart search: LLM tags, BGE-M3 vectors and Typesense

- Status: Proposed
- Date: 2026-10-31
- Deciders: repository owner

## Context

Product search is Postgres `contains` on name, brand and category plus an exact tag match. It misses
typos, Devanagari, Hinglish ("aata", "chini"), Bhojpuri and village names ("karua tel") and partial
words. The customer app search bar and the admin/vendor product search both need fast, typo-tolerant,
multilingual results. Old products have no useful tags.

## Decision

1. **Generated tags.** An LLM writes per-product tags in English, Hindi (Devanagari), Hinglish (roman)
   and Bhojpuri/local names, plus synonyms and common misspellings. Languages are a config list.
   Tags go live at once; admins edit them per language and their edits are locked against regeneration.
   Vendors can edit tags only on products they created. Existing products are backfilled by a script.
2. **Vectors.** BGE-M3 (1024-dim, multilingual) embeds each product and long queries, served by
   OpenRouter (`baai/bge-m3`) today; any OpenAI-compatible host (HF, self-hosted TEI) is a config change.
3. **Typesense** is the search index: keyword prefix + typo search on every keystroke (no AI call). On
   submit or voice, a query with fewer than 3 keyword hits is retried as hybrid keyword + vector search
   (cosine distance under 0.5). Measured on the dev catalog: keyword search takes 10-20 ms, a query
   embedding about 1 s from OpenRouter, and BGE-M3 is weak on short Hinglish words, so tags carry
   the ranking and the vector is only a safety net. Docker locally, Typesense Cloud in
   production, self-host later. It is a **derived, rebuildable index**: Postgres stays the source of
   truth, and search falls back to the old Postgres query when Typesense is down. Typesense only ranks
   ids; prices, stock and offers are always read live from Postgres.
4. **One OpenAI-compatible client for every AI provider** (`backend/src/integrations/ai/`). Providers
   are declared by name in env (`AI_PROVIDERS=groq,groq_qwen,openrouter`, then `<NAME>_BASE_URL`,
   `<NAME>_API_KEYS`, `<NAME>_CHAT_MODEL`, `<NAME>_EMBED_MODEL`). Each task has a fallback chain
   (`AI_TAG_CHAIN`, `AI_EMBED_CHAIN`). Comma-separated keys rotate round robin; 401/403 remove a key for
   24 h, 402 (no credit) for 1 h, 429 for `Retry-After`. Key health is shared through Redis by key hash,
   never the key. Model output is validated with Zod, and invalid output counts as that provider failing.
5. **No LangChain / LangGraph.** The work is one structured JSON call and one embedding call; a thin
   `fetch` client is smaller and faster to start on Vercel. Revisit if a multi-step agent is needed.
6. **Redis** (ADR 0002 rules, loss is harmless): per-product tag lock, query embedding cache,
   suggestion cache keyed by a `search` version bumped on every index write, AI key health, trending
   and zero-result counters (sorted set per IST day, rolled into Postgres daily), new-arrival ids for
   the search screen. Never prices, stock or carts. No indexing queue: Postgres `PENDING` plus the
   daily cron already recover a lost `inBackground` job, so a Redis list would duplicate it.

## Consequences

- Good: typo-tolerant, multilingual search with the same API shape for both clients; provider or
  model swaps (Groq, OpenRouter, Ollama, self-hosted Gemma 3) need no code; expired keys do not stop work.
- Bad or risky: a new hosted service (Typesense Cloud) and paid AI calls; free-tier token limits slow the
  backfill (roughly 100 products per Groq account per day on `openai/gpt-oss-120b`); embeddings have one
  provider today, so an OpenRouter outage leaves keyword search only.
- Update, 2027-01-01: the launch products use hand-written, locked tags loaded from a file, because the generated ones had
  wrong words. Generation stays on for products added later.
- Update, 2027-01-01: the Typesense Cloud cluster is gone, so Postgres is the live search for now. It reads the same tags, matches
  half-typed words and ranks names above tags above misspellings. It has no vectors and no guessing of unlisted typos.
- Follow-up tasks: Phase 20 in [PLAN.md](../PLAN.md).

## Alternatives considered

- Postgres `pg_trgm` + `tsvector`: no Devanagari/Hinglish understanding, no vectors, weaker typo handling.
- pgvector in Neon: works for vectors but still needs a separate keyword/typo engine.
- Algolia / Meilisearch: Algolia costs per request; Meilisearch has weaker hybrid search controls.
- LangChain: extra dependency and cold start for two calls.
