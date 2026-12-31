# 0014. Product photos on Vercel Blob instead of Cloudinary

- Status: Accepted (owner's "go" on 2027-01-01)
- Date: 2027-01-01
- Deciders: repository owner

## Context

Uploads go to Cloudinary's free plan today, and the 26 launch products still link to photos on Pexels. The apps
run on Vercel Pro, and a move to AWS is planned for later ([0012](0012-aws-hosting-terraform.md)). The owner asked
which storage to use, whether it fits in the $20 Pro credit, and whether everything can move to AWS afterwards.

## Decision

Use **Vercel Blob** in the `khaira-digital` team, with the store `grolo-photos` in Mumbai (`bom1`). Move now, while there are only 26 photos.

| | Vercel Blob | Cloudinary |
|---|---|---|
| Cost at launch | Inside the $20 monthly Pro credit | Free |
| When the shop grows | Rises a little at a time | Jumps to $99 a month ($89 billed yearly) past 25 credits in 30 days |
| Over the limit | Extra usage is billed, photos keep working | Warnings, then the account is disabled and photos stop. Files may be deleted after 90 days |
| Resizing | Needs a change in `web/lib/image-loader.ts` | Works today |
| Move to AWS later | Script | Script |

Cloudinary stays the better choice only if the project does not stay on Vercel Pro.

## Costs (official pages, checked 2026-12-31)

- Pro costs $20 a month and includes $20 of usage credit, **shared** by the API, the websites and Blob. It expires
  each month. The team had used $0.29 of it on 2026-12-31.
- Data transfer is **not** free by default. **Flat Rate CDN** must be switched on in Billing. Its first tier is
  included with Pro and covers 1 million CDN requests and 1 TB a month. It looks switched off today.
- Every photo load is one request, so requests run out long before 1 TB. If use stays above the tier, Vercel moves
  the team to the next one ($20 a month, 10 million requests).
- A spending budget only sends alerts. "Pause production" does stop the spending, but it also takes the site down.

Estimate for photos only (our assumption: 40 photos a visit, 40 KB each):

| Visits a day | Requests a month | Flat Rate off | Flat Rate on | Cloudinary |
|---|---|---|---|---|
| 100 | 120,000 | $1 to $2 | under $1 | Free |
| 1,000 | 1.2 million | $12 to $14 | $1 to $2, plus $20 if use stays above the 1 million tier | Over the free plan |

## Progress

Done on 2027-01-01:

1. Public store `grolo-photos` created and connected to `haat-api` (Production and Development).
2. The 26 photos copied as WebP under `products/launch/`. Links updated on both Neon branches (`production`,
   `launch-test`) and in `backend/prisma/seed-data/catalog-grocery.json`.
3. `STORAGE_DRIVER=vercel-blob` and `BLOB_READ_WRITE_TOKEN` set on `haat-api`. **This starts with the next CI deploy of the
   API.** `vercel redeploy` reuses the old build and its old variables, so it does not apply the change.
4. The web store resizes Blob photos through Vercel's optimizer (`web/lib/image-loader.ts`). The optimizer accepts this
   store only, because every resize is billed. A new store needs its host in `BLOB_HOST` there.

Still to do:

5. Owner: turn on Flat Rate CDN ("Included with Pro") and a $20 spending alert ([DEPLOYMENT.md](../DEPLOYMENT.md) §0b).
6. Upload one test photo from the admin portal and check it on the store. The mobile app loads full-size photos, as before; check it on a phone.

Keep the Cloudinary account until no database row links to it.

## Moving to AWS later

Both moves run as scripts. Nobody has to download files by hand.

- **Photos, Blob to S3:** copy every file, then rewrite the links in the database. The S3 driver exists. Resizing
  must be replaced, because Vercel's optimizer is gone after the move.
- **Database, Neon to RDS:** `pg_dump` and `pg_restore` with the direct (not pooled) Neon URL. Accounts, passwords and orders carry over.
- Use **RDS PostgreSQL 18**, because Neon runs 18. AWS lists version 18; whether Mumbai offers it on `db.t4g.micro` is not checked yet.
- Stop orders for a short time during the switch, so that none is lost. Steps: [AWS.md](../AWS.md) phase 3.

## Alternatives considered

- Start on Cloudinary and move when the credits run out: free at first, but the move then happens with many photos and live orders.
- Cloudinary for good: the first paid step is $99 a month.
- S3 or Cloudflare R2 now: cheap storage, but another account to run and resizing would have to be built.

## Sources

[Vercel Pro](https://vercel.com/docs/plans/pro-plan),
[Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing),
[Mumbai rates](https://vercel.com/docs/pricing/regional-pricing/bom1),
[Flat Rate CDN](https://vercel.com/docs/pricing/flat-rate-cdn),
[Spend Management](https://vercel.com/docs/spend-management),
[Cloudinary billing](https://cloudinary.com/documentation/billing_and_plans),
[Neon migration](https://neon.com/docs/import/migrate-from-neon),
[RDS versions](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-release-calendar.html)
