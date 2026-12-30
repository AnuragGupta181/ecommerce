# Infrastructure

Everything needed to run Haat on one AWS server. The design and the reasons are in
[docs/AWS.md](../docs/AWS.md). **Nothing here has been applied to AWS yet.**

| Folder | What it is |
|---|---|
| `terraform/envs/account` | Things an AWS account has once: GitHub login, budget alert. Apply first |
| `terraform/envs/staging`, `envs/prod` | One server and one database each, from the same module |
| `terraform/modules/haat` | Network, server, database, image registry, permissions, alarms |
| `compose/compose.yml` | The production containers |
| `compose/compose.local.yml`, `compose/local/` | The same containers on a laptop, with made-up settings |
| `compose/deploy.sh` | Runs on the server for each release |

## Which AWS account

Only the GroLo company account. Never someone else's, even for a test.

- Every folder needs the account number, and Terraform stops if the login belongs to another account.
- The login is the named profile `grolo`, never the computer's default one.
- **On a shared or borrowed computer, use AWS CloudShell instead** (the terminal icon in the AWS console,
  signed in as GroLo). Nothing is then saved on that computer. In CloudShell set `aws_profile = null` in
  `account.auto.tfvars` and leave `profile` out of `backend.hcl`.

## Try the containers on a laptop

Needs Docker and about 15 GB of free disk. No AWS or Cloudflare account. Run from `infra/compose`:

```bash
alias haat='docker compose --env-file local/compose.env -f compose.yml -f compose.local.yml'
haat --profile tools build
haat run --rm migrate
haat run --rm migrate node_modules/.bin/tsx prisma/seed.ts --admin-only
haat up -d --wait api web portal redis-http
```

Store http://localhost:3401, portal http://localhost:3400, API http://localhost:4400/api/v1/health. The portal
login is in `local/api.env`. For demo products, run the seed again without `--admin-only`.
Remove it all, including its database, with `haat --profile tools down --volumes --rmi all`.

## First setup on AWS

### 1. Account (in the AWS console)

1. Open the account on the **Paid plan**, turn on MFA for root, and create an admin login for daily use.
2. Create the state bucket in Mumbai (`ap-south-1`): private, versioning on, encryption on. For example
   `grolo-terraform-state-<account number>`.

### 2. Fill in the settings files

```bash
cd infra/terraform
cp backend.hcl.example backend.hcl
for env in account staging prod; do cp envs/$env/account.auto.tfvars.example envs/$env/account.auto.tfvars; done
```

Fill in the account number, bucket and alert email. Git ignores the copies.

### 3. Add the database password

Before the first apply, in **Parameter Store**, create `/haat/staging/db/master_password` as a `SecureString`:
at least 30 letters and digits, no symbols, because it also goes into a URL.

### 4. Apply

```bash
cd envs/account   # then envs/staging, and later envs/prod
terraform init -backend-config=../../backend.hcl
terraform plan -out=tfplan      # read it: `destroy` or `must be replaced` on the server or database means stop
terraform apply tfplan
```

Open the confirmation link AWS emails you, or no alarm will arrive.

### 5. Add the other settings

In Parameter Store, all as `SecureString`. `<env>` is `staging` or `prod`, and the two must never share a value.

| Path | Names |
|---|---|
| `/haat/<env>/compose/` | `TUNNEL_TOKEN` (from Cloudflare), `REDIS_HTTP_TOKEN`, `WEB_PROXY_SECRET` (32 characters or more) |
| `/haat/<env>/api/` | `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CRON_SECRET`, `PUBLIC_URL`, `PORTAL_URL`, `CORS_ORIGINS`, `STORAGE_DRIVER=cloudinary`, `CLOUDINARY_URL`, `ENABLE_SCHEDULER=true`, `SMTP_*`, `MAIL_FROM`, `WHATSAPP_*`, `AI_*` if used |
| `/haat/<env>/web/` | `SITE_URL`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAMES` |

Skip a name you do not use: Parameter Store does not accept empty values. Make a random value with
`openssl rand -hex 32`. The database URLs use the `database_host` output:

```
DATABASE_URL  postgresql://haat:<password>@<database_host>:5432/haat?sslmode=verify-full&sslrootcert=/certs/global-bundle.pem
DIRECT_URL    postgresql://haat:<password>@<database_host>:5432/haat?sslmode=require
```

### 6. Cloudflare Tunnel

In Cloudflare (Zero Trust, Networks, Tunnels) create one tunnel per environment. Put its token in
`TUNNEL_TOKEN` and add three public hostnames. **Do not touch the email records.**

| Production | Staging | Service |
|---|---|---|
| `groloindia.com` | `staging.groloindia.com` | `http://web:3001` |
| `admin.groloindia.com` | `admin-staging.groloindia.com` | `http://portal:3000` |
| `api.groloindia.com` | `api-staging.groloindia.com` | `http://api:4000` |

### 7. Deploy

1. `terraform output -raw github_variable`, saved in GitHub as the repository **variable** `AWS_STAGING` or
   `AWS_PROD` (Settings, Secrets and variables, Actions, Variables). It holds no secret.
2. GitHub: Actions, **AWS deploy**, Run workflow on `main`.

To roll back, run it again with an earlier release name. The database is not rolled back.

### 8. Create the admin (once per environment)

A new database is empty. Open the server with Session Manager and run this once. It creates the admin login
and the store settings, and **no demo data**. Never run the plain seed or `--catalog-only` on a real store.

```bash
sudo -i
cd /opt/haat/current
read -rsp "Admin password (12+ characters): " ADMIN_SEED_PASSWORD; echo; export ADMIN_SEED_PASSWORD
docker compose --env-file compose.env -f compose.yml run --rm -e ADMIN_SEED_PASSWORD \
  -e ADMIN_SEED_EMAIL=you@groloindia.com -e STORE_SUPPORT_EMAIL=help@groloindia.com \
  -e STORE_SUPPORT_PHONE=+91XXXXXXXXXX -e STORE_ADMIN_WHATSAPP=+91XXXXXXXXXX \
  migrate node_modules/.bin/tsx prisma/seed.ts --admin-only
```

## Looking after it

- **Changed a setting in Parameter Store:** deploy again, with the current release name to skip the build.
- **Changed the database password:** update Parameter Store (`master_password` and both URLs), raise
  `db_password_version` on the module, apply, then deploy.
- **Logs:** Session Manager, then `sudo docker logs --tail 200 haat-api-1`.
- **Disk:** old releases are **not** removed automatically. An alarm emails at 80%. Each deploy also leaves a
  folder in `/opt/haat/releases` that contains that release's secrets, readable by root only.
- **Snapshots:** each production deploy makes one, and they are not removed automatically either.
- **Rebuilding the server:** changes to the base image or `server-setup.sh.tftpl` are ignored on a running
  server. To rebuild, turn off termination protection, then
  `terraform apply -replace=module.haat.aws_instance.server`. The database is not affected.
- **Pausing staging:** stop the server and the database in the console. AWS starts a stopped database again
  after 7 days.
