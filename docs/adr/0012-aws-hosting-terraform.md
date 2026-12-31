# 0012. Host everything on AWS, managed with Terraform

- Status: Proposed (deferred on 2026-12-31: Vercel Pro and Neon Launch now, AWS later)
- Date: 2026-12-31
- Deciders: repository owner

## Context

The apps run on Vercel's free plan, which does not allow business use, and on Neon's free plan, whose quota
ran out on 29 Dec 2026 and took the live site down. We compared AWS, Azure, and paid Vercel with Neon
([DEPLOYMENT_COST.md](../DEPLOYMENT_COST.md)). The owner wants the apps and database in one place in India,
with sizes that can change later.

## Decision

Run the API, customer store, admin portal and Redis as containers on one EC2 `t4g.medium` (4 GB) in Mumbai,
with RDS PostgreSQL `db.t4g.micro`. Cloudflare Free sits in front, and images stay on Cloudinary. Terraform
defines every AWS resource, and sizes are variables. Typesense is not used at launch. Vercel is removed after
the move. Details: [AWS.md](../AWS.md).

**Deferred by the owner on 2026-12-31.** The apps stay on Vercel Pro and Neon Launch, which cost about $32 a month
against $43 and need no migration or server work. This decision is the plan for when we move. The Terraform and
the other phase 1 files are kept on the branch `feat/aws-phase-1`, not merged and not applied. When to move:
[DEPLOYMENT_COST.md](../DEPLOYMENT_COST.md) section 2.

## Consequences

- Good: one bill of about $43 a month before GST, a scheduler that runs all day, data in India, and a setup
  that can be rebuilt from code.
- Bad or risky: one server means downtime when it restarts or fails. We now manage server updates, alerts and
  deploys ourselves. It costs about $11 a month more than Vercel Pro with Neon Launch. Postgres search misses
  spelling mistakes.
- Follow-up tasks: the Deployment list in [PLAN.md](../PLAN.md). ADR 0002 and ADR 0007 still describe the
  code: Redis runs in a container instead of at Upstash, and Typesense stays switched off.

## Alternatives considered

- Vercel Pro and Neon Launch: cheapest and least work, but not in India for the database. **In use for now.**
- Admin portal on Vercel, the rest on AWS: $20 a month more for one low-traffic app.
- Azure: slightly dearer for the same setup, and the code has no Azure Blob driver.
- ECS Fargate with a load balancer: about twice the total cost. Worth it when two servers are needed.
- Creating resources by hand in the console: quick to start, but hard to review, repeat or rebuild.
