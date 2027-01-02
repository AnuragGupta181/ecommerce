# 0017. A staging copy of the sites, and a button that releases to production

- Status: Accepted
- Date: 2027-01-02
- Deciders: repository owner

## Context

Every push to `main` went live at once, on the same database the owner used for testing. Shops now enter real products on the live portal, so
tests must not touch their data, and the owner wants to see each feature before customers do.

## Decision

- Two long-lived branches. `staging` deploys to `staging.`, `staging-admin.` and `staging-api.groloindia.com` with the Neon branch `launch-test`.
  `main` is what customers use, with the Neon branch `production`.
- The owner releases by running "Release to production" in GitHub Actions. It merges `staging` into `main`, and CI tests, migrates and deploys.
- Migrations run in CI before each deploy, one database per branch.
- Staging uses a custom environment in each Vercel project, not extra projects.

## Consequences

- Good: nobody tests on real data, and a broken feature stops at staging.
- Good: a migration is always tried on `launch-test` first.
- Bad: everything on `staging` is released together. Keep one feature there at a time.
- Bad: each feature is tested twice in CI. Standard runners are free while the repository is public.
- Dependabot still merges small updates straight to `main`; they go live with the next deploy, after passing CI.

## Alternatives considered

- **Promote the same Vercel deployment from staging to production:** the staging build carries staging addresses and keys.
- **Separate Vercel projects for staging:** settings drift apart, and Pro already includes one custom environment per project.
- **A database branch for every feature:** more moving parts than one person testing by hand needs.
- **GitHub approval on the production environment:** also free for public repositories, but it asks for approval on every push to `main`. A button the owner presses is simpler.
