# Architecture Decision Records

Short notes that explain why a technical decision was made. Keep them small.

## When to write one

- A new dependency or tool.
- A schema or API shape change that is hard to undo.
- A change to auth, pricing, order status or stock rules.
- A change to the agent write policy (`.cursor/hooks/policy.json`).

Do not write one for routine bug fixes or small refactors.

## How

1. Copy the template below to `docs/adr/NNNN-short-title.md`. Use the next free number (`0001`, `0002`, ...).
2. Set status to `Proposed`. The repository owner sets it to `Accepted`.
3. Never edit an accepted ADR to change its decision. Add a new ADR and mark the old one `Superseded by NNNN`.
4. Link the ADR from the doc or code comment it affects.

## Statuses

`Proposed`, `Accepted`, `Rejected`, `Superseded by NNNN`

## Template

```markdown
# NNNN. Title

- Status: Proposed
- Date: YYYY-MM-DD
- Deciders: names

## Context

What problem or force led to this decision? Two to five lines.

## Decision

What we will do. One short paragraph.

## Consequences

- Good:
- Bad or risky:
- Follow-up tasks:

## Alternatives considered

- Option and why it was not chosen.
```

## Index

| No. | Title | Status |
|---|---|---|
| [0001](0001-backend-feature-structure.md) | Backend feature-based structure | Proposed |
| [0002](0002-redis-upstash.md) | Redis (Upstash) as an optional shared cache | Proposed |
| [0003](0003-stock-batches.md) | Shop stock held in batches (FEFO) | Proposed |
| [0005](0005-counter-pos.md) | Counter POS: loose goods, GST bills, coins and pickup | Proposed |
| [0006](0006-customer-trust-and-membership.md) | Customer trust: pay-later risk, tags and shop memberships | Proposed |
| [0007](0007-smart-search-typesense-ai.md) | Smart search: LLM tags, BGE-M3 vectors and Typesense | Proposed |
| [0008](0008-customer-web-store.md) | Customer web store as a separate Next.js app with a same-origin API pass-through | Accepted |
| [0009](0009-icons-lucide-no-emoji.md) | Icons: Lucide, Icons8 as a fallback, no emoji in code | Accepted |
| [0010](0010-grolo-brand.md) | Customer-facing brand: GroLo India, staged rollout | Accepted |
| [0011](0011-blue-theme.md) | Blue theme for web and mobile | Accepted |
| [0012](0012-aws-hosting-terraform.md) | Host everything on AWS, managed with Terraform | Proposed (deferred) |
| [0013](0013-online-payments-razorpay.md) | Online payments with Razorpay: straight to shops, or through the company | Accepted (direction) |
| [0014](0014-product-photos-vercel-blob.md) | Product photos on Vercel Blob instead of Cloudinary | Accepted |
| [0015](0015-maps-openfreemap.md) | Shop maps with OpenFreeMap and MapLibre, not Google Maps | Accepted |
| [0016](0016-return-policy-by-category.md) | Return policy by category, settled at the shop counter | Accepted, built 2027-01-02 (Razorpay refunds later) |
| [0017](0017-staging-and-release-button.md) | A staging copy of the sites, and a button that releases to production | Accepted |
| [0018](0018-typescript-7-oxlint.md) | TypeScript 7 and Oxlint in every app | Accepted |
