# AWS infrastructure and migration plan

> **Status: for later (owner decision, 31 Dec 2026).** The apps stay on Vercel Pro and Neon Launch for now. The
> reasons and the signs that it is time to move are in [DEPLOYMENT_COST.md](DEPLOYMENT_COST.md) §2. Nothing exists on AWS yet.
>
> **The Terraform is ready on the branch
> [`feat/aws-phase-1`](https://github.com/AnuragGupta181/ecommerce/tree/feat/aws-phase-1)** (commit `b431b9b`, no pull
> request yet). See "The saved branch" below. The live apps still run on Vercel and Neon
> ([DEPLOYMENT.md](DEPLOYMENT.md) §0). Prices were read from the AWS price list for Mumbai
> (`ap-south-1`) on 31 Dec 2026. Costs and the Azure comparison are in
> [DEPLOYMENT_COST.md](DEPLOYMENT_COST.md).

## 1. The decision in short

- **AWS, not Azure.** The same small setup costs about $43 a month on AWS and $47 on Azure, before GST.
  The code already has an S3 storage driver and has no Azure Blob driver.
- **One EC2 server running Docker Compose, plus RDS.** No ECS, load balancer or NAT gateway at the start.
- **Cloudflare Free in front** for DNS, HTTPS, CDN, DDoS protection and basic firewall rules.
- **No Typesense at launch** (owner decision, 31 Dec 2026). Search uses the built-in Postgres fallback. It
  misses spelling mistakes and many Hindi and Hinglish words. Add Typesense if customers complain.
- **After the move, everything runs on AWS:** API, customer store, admin portal, Redis and
  database. Vercel is removed after the move. Cloudinary stays for images and Cloudflare stays in front.
- **Terraform defines the setup**, and sizes can be changed later (§5).
- **Domain:** `groloindia.com`, owned by the company and already on Cloudflare (§3).
- Decision record: [ADR 0012](adr/0012-aws-hosting-terraform.md).

The $100 AWS sign-up credit expires 12 months after the account is opened, so open the account only
when the move is about to start.

### The saved branch

`feat/aws-phase-1` holds phase 1 (§7). It is written but has never been applied to an AWS account.

| Part | Where on the branch |
|---|---|
| Terraform: network, server, database, roles, registry, alarms, budget | `infra/terraform/` |
| Production Compose file and deploy script | `infra/compose/` |
| Step-by-step setup | `infra/README.md` |
| Dockerfiles | `backend/`, `web/`, `frontend/` |
| Workflows: Terraform checks, and an AWS deploy started by hand | `.github/workflows/terraform.yml`, `aws-deploy.yml` |
| App changes: database health check, `db:seed --admin-only`, app version check, Cloudflare client IP | `backend/`, `mobile/`, `web/` |

To use it later:

1. Merge the latest `main` into the branch and fix conflicts. This file, `PLAN.md` and ADR 0012 changed after it
   was made, so expect conflicts there.
2. Update the Terraform and AWS provider versions, check the prices again, and run all tests.
3. Open a pull request, then follow `infra/README.md` and continue from phase 2 in §7.

Do not delete the branch. Until it is merged, §5 and §6 below describe `main`, where these files do not exist.

## 2. Target setup

```
Shoppers, shops, admins, mobile app
                │ HTTPS
                ▼
        Cloudflare (Free plan)
   DNS, certificates, CDN, firewall
                │ Cloudflare Tunnel (the server calls out; no open ports)
                ▼
┌──────── EC2 t4g.medium, Mumbai, Docker Compose ────────┐
│ cloudflared ─┬─► web     :3001  (customer store)       │
│              ├─► portal  :3000  (admin and shops)      │      ┌──────────────────────┐
│              └─► api     :4000  (Express) ─────────────┼─────►│ RDS PostgreSQL       │
│                    └─► redis-http ─► redis             │ 5432 │ db.t4g.micro, private│
│                                                        │      └──────────────────────┘
└────────────────────────────────────────────────────────┘
                     │
                     ├─► Cloudinary (images)
                     └─► SMTP, WhatsApp, AI providers
```

### Resources

| Resource | Choice | $/month | Reason |
|---|---|---|---|
| Server | EC2 `t4g.medium`, 2 vCPU, 4 GB, ARM | 16.35 | Room for all containers. $10.37 with a 1-year commitment |
| Disk | 30 GB gp3, encrypted | 2.74 | System, Docker images, logs |
| Public IPv4 | 1 address | 3.65 | Outbound traffic only. A NAT gateway would cost about $41 |
| Database | RDS PostgreSQL 17, `db.t4g.micro`, 20 GB gp3, single AZ | 17.95 | Managed backups. $12.05 + $2.62 with a 1-year commitment |
| Small services | ECR images, CloudWatch, Parameter Store, email | about 2.30 | Planning estimate |
| **Total** | | **about 43** | **about $51 with 18% GST** |

### Why these choices

- **Admin portal on the same server:** it adds no hosting cost. On Vercel it would need the Pro plan, $20 a
  month, because the free plan does not allow business use.
- **EC2 and not ECS Fargate:** three Fargate tasks with a load balancer cost about $67 before the
  database, against $23 for this server. The same images run on ECS later without changes.
- **Not S3 for the frontends:** `web/` and `frontend/` need a running Node server for cookies, Server
  Actions and server rendering. S3 only serves fixed files.
- **`db.t4g.micro` is the starting size, subject to the phase 2 load test:** the whole database was about
  63 MB on 31 Dec 2026, so it fits in memory today. The backend opens at
  most 10 connections per process (the `pg` pool default).
- **PostgreSQL 17:** CI already tests on 17, and AWS documents it for `db.t4g`. Neon runs 18. That only
  matters if data is copied across; see phase 3.
- **Images need a new plan before the move:** since 2027-01-01 photos are on Vercel Blob and Vercel resizes them
  ([ADR 0014](adr/0014-product-photos-vercel-blob.md)). Both end with Vercel. Where this page says Cloudinary, choose
  between Cloudinary and S3 with resizing first. See §8.

### Known limits

- One server means downtime while it restarts or if it fails. A load balancer in front of a single
  server does not fix that.
- 4 GB for every container is an estimate and has not been load-tested. Measure it in phase 2.

## 3. Network and access

| Item | Setting |
|---|---|
| VPC | Two subnets for the server and two private subnets for RDS, in two zones (RDS needs two) |
| Server security group | **No inbound rules.** Outbound allowed |
| Database security group | Inbound 5432 only from the server's security group. Public access off |
| Shell access | AWS Session Manager with an IAM role (`AmazonSSMManagedInstanceCore`). No SSH port or keys |
| Root account | MFA on, no access keys, not used for daily work |
| GitHub Actions | OIDC role limited to this repository's `main` branch. No long-lived AWS keys |
| Secrets | Parameter Store (SecureString), written to the server's env file at deploy. Never in git or images |

### Domain and DNS

Checked on 31 Dec 2026: `groloindia.com` is registered until 30 Dec 2029 and uses Cloudflare's name servers.
Its website address points to an old or empty server today: `www` returns Cloudflare error 525.

| Hostname | Goes to |
|---|---|
| `groloindia.com` | Customer store. `www` redirects here |
| `admin.groloindia.com` | Admin and shop portal |
| `api.groloindia.com` | API |
| `app.groloindia.com` | Expo web build, only if it is kept |
| `staging.`, `admin-staging.`, `api-staging.` | Staging. One level deep, because Cloudflare's free certificate does not cover names like `api.staging.groloindia.com` |

**Do not touch the email records.** Company email runs at GoDaddy. Keep the `MX`, `autodiscover`, SPF and
`_dmarc` records as they are when the website records change.

**App emails need setup first.** The domain's DMARC policy is `reject`, so mail servers can refuse order and
login emails sent as `@groloindia.com` by any provider that is not set up for the domain. Before `MAIL_FROM` uses this
domain:

1. Add the email provider's DKIM records in Cloudflare.
2. If the provider needs SPF, add it to the existing record. There must be only one SPF record.
3. Send test emails to Gmail and Outlook, and check that DMARC passes.

## 4. Containers

| Service | Image | Public hostname | Memory limit to start with |
|---|---|---|---|
| `api` | built from `backend/` | `api.groloindia.com` | 768 MB |
| `web` | built from `web/` | `groloindia.com` | 640 MB |
| `portal` | built from `frontend/` | `admin.groloindia.com` | 512 MB |
| `redis` | `redis:7-alpine` | none | 128 MB |
| `redis-http` | `hiett/serverless-redis-http` | none | 128 MB |
| `cloudflared` | `cloudflare/cloudflared` | none | 128 MB |

All of these images are published for ARM. Pin exact versions in the production Compose file. The limits
add up to about 2.3 GB, which leaves room for the system.

The Expo web build (`mobile/`, `haat-web`) must also leave Vercel. It is a set of fixed files, so a small web
server container can serve it at `app.groloindia.com`. If the customer store has replaced it, retire it instead.

### Environment changes from Vercel

| App | Variable | Value on AWS |
|---|---|---|
| api | `NODE_ENV` | `production` |
| api | `DATABASE_URL` | RDS endpoint with `?sslmode=verify-full&sslrootcert=/certs/global-bundle.pem` |
| api | `DIRECT_URL` | Same database with `?sslmode=require`, for migrations. RDS has no separate pooled address |
| api | `MAIL_FROM` | An `@groloindia.com` address, after the email setup in §3 |
| api | `ENABLE_SCHEDULER` | `true`. Runs the daily job at 18:00 IST and the pickup sweep every 10 minutes |
| api | `UPSTASH_REDIS_REST_URL`, `_TOKEN` | `http://redis-http:80` and a long random token |
| api | `TYPESENSE_URL`, `TYPESENSE_API_KEY` | Empty. This turns on Postgres search |
| api | `STORAGE_DRIVER` | `cloudinary` |
| api | `PUBLIC_URL`, `PORTAL_URL`, `CORS_ORIGINS` | `https://api.groloindia.com`, `https://admin.groloindia.com`, and the store and portal addresses |
| web, portal | `API_URL` | `http://api:4000/api/v1`, inside the Docker network |
| web, api | `WEB_PROXY_SECRET` | The same value in both |
| web | `SITE_URL` | `https://groloindia.com`. The Vercel fallback does not exist here |
| web | `TURNSTILE_HOSTNAMES` | `groloindia.com` |
| mobile | `EXPO_PUBLIC_API_URL` | `https://api.groloindia.com/api/v1`. It is built into the app, so phones need an update |

RDS for PostgreSQL 15 and later refuses connections without TLS, so the RDS certificate bundle must be in
the API image. The runtime driver (`pg`) and Prisma's migration engine read TLS options differently. Test
both URLs in phase 2.

### Keep production and staging apart

The live site and local development share one Neon database today. That must end before the first real order.

| Item | Production | Staging | Local development |
|---|---|---|---|
| Database | Its own RDS instance | A separate small database, never a copy with real customer data | Local Docker Postgres |
| Database user and password | Own | Own | Own |
| JWT, cron and proxy secrets | Own | Own | Own |
| Secrets path | `/haat/prod/` | `/haat/staging/` | `.env` |
| Redis | Own | Own | Own |
| Images | Own Cloudinary folder or account | Separate | Local files |
| Email and WhatsApp | Real | Test inbox, and `WHATSAPP_PROVIDER=log` | Mailpit, `log` |
| Test accounts and demo seed | **Never** | Allowed | Allowed |

The staging server must not be able to read production secrets or reach the production database. Stop or
delete staging when it is not in use, because it costs money too.

## 5. Terraform

All AWS resources are written in Terraform, so the setup can be reviewed, changed and rebuilt. Nothing is
created by hand in the AWS console, except the account, MFA and the bucket that stores Terraform's state.

### Layout

```
infra/terraform/
  modules/haat/        network, server, database, roles, registry, secrets paths, alerts, budget
  envs/staging/        main.tf, backend.tf, terraform.tfvars
  envs/prod/           main.tf, backend.tf, terraform.tfvars
```

Production and staging use the same module with separate state files. A change is tried on staging first.

`infra/` is not in the write allow list (`.cursor/hooks/policy.json`). The owner must approve adding
`infra/**` before an agent can create these files.

### Settings that can change later

Sizes live in `terraform.tfvars`, not in the resource code. Production starts with:

| Variable | Start value | What happens when it changes |
|---|---|---|
| `instance_type` | `t4g.medium` (4 GB) | The server stops and starts. A few minutes of downtime |
| `root_volume_gb` | `30` | Can grow while running. Cannot shrink |
| `db_instance_class` | `db.t4g.micro` | The database restarts. Short downtime |
| `db_storage_gb` | `20` | Can grow. Cannot shrink |
| `db_max_storage_gb` | `50` | Upper limit for automatic growth |
| `db_backup_days` | `7` | No downtime |
| `db_multi_az` | `false` | `true` adds a standby and about doubles the database cost |
| `budget_usd` | `75` | No downtime |

Example: to move to 8 GB, set `instance_type = "t4g.large"`, run `terraform plan`, read it, then apply at a
quiet hour. Stay in the ARM (`t4g`) family. An Intel or AMD type needs a new server image and new Docker
images. Do not buy the 1-year commitment until the size has settled.

### Rules

- **Read every plan before applying it.** If it says `destroy` or `must be replaced` for the database or the
  server, stop.
- **Protect the database:** `deletion_protection = true`, `prevent_destroy`, and a final snapshot.
- **Keep the server from being replaced by accident:** ignore changes to the base image, and leave
  `user_data_replace_on_change` off.
- **State:** a private, versioned, encrypted S3 bucket with `use_lockfile = true`. DynamoDB locking is
  deprecated. Never commit state files.
- **Secrets:** no secret values in `.tf` or `.tfvars` files, because Terraform can write them to its state.
  Terraform creates the roles and paths; the owner adds the values in Parameter Store. Set the database
  password with `password_wo`, which is not stored in state (Terraform 1.11 or later).
- **Versions:** pin Terraform and the AWS provider, and commit `.terraform.lock.hcl`. The current versions on
  31 Dec 2026 were Terraform 1.17.3 and AWS provider 6.75.0.
- **Pull requests** run `fmt`, `validate` and `plan`. Only the owner approves `apply` for production.
- **Terraform does not deploy the apps.** GitHub Actions does (§8), so an app release never touches servers
  or the database.

## 6. Code changes needed first

| Change | Why |
|---|---|
| Dockerfiles for `backend/`, `web/` and `frontend/`, built for `linux/arm64` | None exist today |
| Production Compose file with health checks, memory limits and log rotation | `docker-compose.yml` is for development only |
| A seed mode that creates only the admin and settings | **`pnpm db:seed` adds demo data, and `--catalog-only` still adds demo shops.** Neither is safe for a real store |
| `web/lib/server/context.ts` must read `CF-Connecting-IP` | It takes the first `X-Forwarded-For` value. Behind Cloudflare a visitor can fake that and avoid rate limits |
| `/api/v1/health` must check the database | On 31 Dec 2026 it returned `ok` while every product request failed |
| Mobile: call `https://api.groloindia.com` from the first store release, and add a minimum-version check | The API address is built into the app. See phase 3 |
| Deploy workflow for AWS | `vercel-deploy.yml` only knows Vercel |

The API itself needs no change for client IPs: it trusts one proxy hop and reads the last
`X-Forwarded-For` value, which Cloudflare writes. Confirm it with a test in phase 2.

## 7. How we get there

Each phase ends with a check. Do not start the next one until it passes.

### Phase 0: before AWS
1. Upgrade Neon to Launch, or wait for the quota reset on 1 January. The live site is down until then.
2. Done: `groloindia.com` is on Cloudflare. Confirm the owner can log in to both GoDaddy and Cloudflare, and
   turn on two-factor login for both. This also unblocks the top item in [PLAN.md](PLAN.md).
3. Find out what keeps the Neon database awake.

**Check:** the live products endpoint returns 200, and both accounts are accessible.

### Phase 1: make the apps portable
1. Make the code changes in §6.
2. Run the whole stack on a laptop with the production Compose file and a local Postgres 17.

3. Write the Terraform files (§5) and run `fmt` and `validate`. Neither needs an AWS account.

**Check:** `tests/smoke/run.mjs` passes against the local containers, and `terraform validate` passes. No
AWS cost so far.

### Phase 2: build staging on AWS
1. Open the AWS account and choose the **Paid plan**. It gets the same $100 credit. The Free plan does not
   allow `t4g.medium` and closes after 6 months or when the credit runs out.
2. Turn on MFA and create a budget alert at $25, $50 and $75.
3. Apply for AWS Activate ($1,000 for eligible self-funded startups).
4. Create the state bucket, then run `terraform plan` and `apply` for staging. Add the secret values in
   Parameter Store.
5. Connect the tunnel to the staging hostnames in §3 and deploy. Set up app email and test it.
6. Load-test, and record memory and CPU for each container.

**Check:** smoke test passes on staging, memory stays under 80%, a restored RDS snapshot opens,
`terraform plan` shows no changes after an apply, and a
fake `X-Forwarded-For` header does not change the rate-limit bucket.

### Phase 3: move production
The live site uses the seeded development database with public test accounts, so **start with a fresh
production database**:

1. Apply Terraform for production, then run `pnpm db:deploy` against RDS.
2. Create the admin and settings with the new seed mode, then add the real catalogue and shops.
3. **Close the old way in.** Make the old Vercel API forward every request to `https://api.groloindia.com`, and
   remove its Neon credentials. Old app versions and the Expo web build then write to RDS, never to Neon.
4. Point `groloindia.com`, `www`, `admin` and `api` at the tunnel, leave the email records alone, and publish the mobile update.
5. Keep the forwarding until old app versions are no longer in use.

If real orders exist in Neon by then, copy them instead: stop writes on every client, `pg_dump` from the direct Neon URL,
restore into RDS, compare row counts, then switch. Restoring a version 18 dump into version 17 is not
guaranteed, so use RDS 18 for this path. AWS lists version 18 for RDS (checked 2026-12-31); first confirm that it is
offered for `db.t4g.micro` in Mumbai. If photos have moved to Vercel Blob by then, copy them to S3 and rewrite their
links in the same pause ([ADR 0014](adr/0014-product-photos-vercel-blob.md)).

**Check:** a real order works from the web store and the phone app, and the 18:00 job runs once.

**Rollback:** the point of no return is the first real order on RDS.

| When | What to do |
|---|---|
| Before the first real order | Point DNS back to Vercel |
| After it, and the app is faulty | Start the previous image. **The database stays on RDS** |
| After it, and data is damaged | Stop writes, restore RDS to a point in time as a new instance, and re-enter anything lost since then |
| Server lost | Rebuild it from code and connect to the same RDS |

**Never go back to Neon after the first real order**, because later orders would be missing there. Go live at a
quiet hour, place test orders first, and open to customers only when they pass.

### Phase 4: settle and save
1. Remove the Vercel projects and stop paying for Neon.
2. After 2 to 3 stable months, commit to 1 year for EC2 and RDS. This saves about $9 a month.

## 8. Running it

**Deploys.** GitHub Actions runs the tests, builds ARM images, pushes them to ECR tagged with the commit,
then uses Systems Manager to pull and restart them. Run `pnpm db:deploy` before the new API starts. If the
health check fails, start the previous tag. Migrations must therefore work with the previous version too.

**Backups.** RDS automatic backups for 7 days, a manual snapshot before every migration, and a test restore
every three months. Redis needs no backup because it is a cache.

**Alerts**

| Watch | Act when | Usual fix |
|---|---|---|
| RDS free memory and swap | Memory falls while swap rises | Move to `db.t4g.small` (+$15.33 a month) |
| RDS `ReadIOPS` | Stays high under load | Same |
| RDS connections | Above 80% of the limit | Check for leaks, then size up |
| RDS free storage | Under 5 GB | Add storage. It cannot be reduced later |
| Server memory | Above 80% for 10 minutes | Find the container, then size up |
| Container memory | Above 85% of its limit | Raise the limit or fix the leak |
| Container restarts or out-of-memory kills | Any, outside a deploy | Read the logs, then raise the limit |
| CPU credits, server and RDS | Falling day after day | Size up |
| Server status check | Fails | Automatic recovery, then investigate |
| `/api/v1/health` from outside AWS | Two failures in a row | Check containers, then roll back |

EC2 does not report memory by default. Install the CloudWatch agent for server memory, and run a small
scheduled script that sends each container's memory and restart count.

**Bandwidth.** The API already compresses its responses (`backend/src/bootstrap/http.ts`). AWS gives 100 GB of
outbound traffic free each month, then charges $0.1093 per GB from Mumbai. Cloudinary serves the images, so
they do not use this allowance.

**Images later.** When Cloudinary's free plan is not enough, resize photos at upload, then set
`STORAGE_DRIVER=s3` with a private bucket behind CloudFront. The S3 driver already works with an IAM role,
so no keys are needed. 10 GB costs about $0.25 a month.

## 9. When to grow

| Sign | Next step | Extra cost |
|---|---|---|
| Database short of memory | `db.t4g.small` | +$15.33 |
| Server short of memory | `t4g.large`, 8 GB | about double the server price |
| Downtime is no longer acceptable | Load balancer with two servers or ECS, and RDS Multi-AZ | roughly $70 or more |

Before running two API containers, make sure Redis is shared by both. The daily job is already safe: only
one instance can claim each day's run.

## 10. Sources

[EC2 prices](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/ap-south-1/index.csv) ·
[RDS prices](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/ap-south-1/index.csv) ·
[Account plans](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) ·
[Credit terms](https://aws.amazon.com/free/terms/) ·
[Free plan server types](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html) ·
[RDS TLS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html) ·
[RDS engine support](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.DBInstanceClass.Support.html) ·
[RDS memory](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_BestPractices.html) ·
[Session Manager](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/connect-with-systems-manager-session-manager.html) ·
[Terraform S3 state](https://developer.hashicorp.com/terraform/language/backend/s3) ·
[Terraform RDS resource](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/db_instance) ·
[Terraform EC2 resource](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/instance) ·
[Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/) ·
[Cloudflare headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/) ·
[Neon regions](https://neon.com/docs/introduction/regions)
