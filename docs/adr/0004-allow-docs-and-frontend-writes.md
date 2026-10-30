# 0004. Agents may write docs and the portal

- Status: Accepted
- Date: 2026-11-01
- Deciders: repository owner

## Context

The stock batch work (ADR 0003) needs `docs/DATABASE.md`, `docs/API.md` and `docs/MARKETPLACE.md`
kept in sync, and its later phases add portal screens in `frontend/`. Both were outside the agent
write allowlist.

## Decision

The owner approved adding `docs/**` and `frontend/**` to `write.allow` in
`.cursor/hooks/policy.json`. `.env` files stay denied everywhere, including `frontend/.env.local`.
The owner also allowed committing this work directly on `main`.

## Consequences

- Good: docs and the portal can change in the same commit as the backend they describe.
- Bad or risky: a wider surface for agent mistakes; review portal diffs before deploy.
- Follow-up tasks: none. Root config and `README.md` stay blocked.

## Amendment, 2026-11-02

The owner added `mobile/**` to `write.allow` themselves, so checkout can send `expectedPayable`
(ADR 0003). `.env` files stay denied, including `mobile/.env`.

## Alternatives considered

- Ask per file: slows every phase and the docs drift.
