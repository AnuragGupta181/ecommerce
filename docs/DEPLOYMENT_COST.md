# Haat — Deployment Cost Report

> **Prepared:** 10 Nov 2026 · **Target:** 500 DAU · **Currency:** INR (₹95 = $1 USD)

---

## 1. What Needs to Be Deployed

| Component | Tech | Notes |
|---|---|---|
| **Backend API** | Node.js 22, Express 5, Prisma 7 | 293 endpoints, 66 DB models |
| **Admin/Vendor Portal** | Next.js 16 (SSR, Server Actions) | BFF pattern, httpOnly sessions |
| **Mobile App** | Expo SDK 57 (React Native) | iOS + Android via EAS Build |
| **PostgreSQL** | Neon (serverless) | 1,976-line schema |
| **Redis** | Upstash | Caching, rate limits, key health |
| **Search Engine** | Typesense Cloud | Full-text product search |
| **Image Storage** | Cloudinary (current) or S3/R2 | Multi-driver support built in |
| **AI/LLM** | Groq / OpenRouter | Search tags, product suggestions |
| **Notifications** | Email (SMTP), WhatsApp (Meta API) | Background, post-commit |
| **Cron Jobs** | Daily at 18:00 IST + pickup sweep | Subscription reminders, tag retry, etc. |

---

## 2. Deployment Options Compared

### Option A — AWS ECS Fargate (Mumbai `ap-south-1`)

> Production-grade, auto-scaling, enterprise-ready. A 2-by-day / 1-by-night container strategy works natively with ECS Service Auto Scaling (scheduled scaling policies).

| Component | Service | Monthly Cost |
|---|---|---|
| Backend API (0.5 vCPU, 1GB) — 2 tasks day / 1 night | ECS Fargate | $31 (₹2,945) |
| Frontend Portal (0.5 vCPU, 1GB) — 1 task 24/7 | ECS Fargate | $19 (₹1,805) |
| Load Balancer | ALB + public IPv4 | $23 (₹2,185) |
| Container Registry | ECR | $0.20 (₹19) |
| Database | RDS PostgreSQL db.t4g.micro | $19 (₹1,805) |
| Image Storage (10 GB) | S3 | $0.35 (₹33) |
| CDN | CloudFront (20 GB transfer) | $4 (₹380) |
| DNS | Route 53 | $0.70 (₹67) |
| SSL Certificates | ACM | **FREE** |
| Transactional Email | SES (~5K emails/mo) | $0.50 (₹48) |
| **AWS Subtotal** | | **~$98/mo (~₹9,310)** |

> **First 12 months:** RDS has a free tier (db.t4g.micro). Drops total to **~$79/mo (~₹7,505)**.

---

### Option B — Azure (Central India)

| Component | Service | Monthly Cost |
|---|---|---|
| Backend API | App Service B1 (1 vCPU, 1.75 GB) | $15 (₹1,425) |
| Frontend Portal | App Service B1 | $15 (₹1,425) |
| Database | PostgreSQL Flexible B1ms + 32 GB | $22 (₹2,090) |
| Image Storage (10 GB) | Blob Storage (Hot/LRS) | $0.25 (₹24) |
| CDN | Use Cloudflare free (Azure CDN = $35 / ₹3,325!) | **FREE** |
| DNS | Azure DNS | $0.50 (₹48) |
| SSL | Free with App Service | **FREE** |
| Email | SendGrid free tier (100/day) | **FREE** |
| **Azure Subtotal** | | **~$53/mo (~₹5,035)** |

> Azure App Service B1 is **flat-rate** (no per-hour billing). Cheaper for always-on workloads, but **no auto-scaling** on B1 — S1 ($73/mo each) is needed for autoscaling rules. For 500 DAU, B1 is sufficient.

---

### Option C — Budget Platforms

| Platform | Setup | Monthly Cost | Pros | Cons |
|---|---|---|---|---|
| **Render** | 2× Starter ($7) + PG ($7) | **$21 (~₹1,995)** | Flat rate, simple | Cold starts, limited regions |
| **Railway** | 2 services + metered PG | **$20–35 (~₹1,900–₹3,325)** | Great DX, metered | Can spike with traffic |
| **Fly.io** | 2 machines + self-managed PG | **$10–20 (~₹950–₹1,900)** | Cheapest compute | PG is DIY |
| **Google Cloud Run** | 2 services + Neon free | **$5–10 (~₹475–₹950)** | Scale-to-zero, 2M req/mo free | Cold starts |
| **DigitalOcean** | 2 containers + managed DB | **$22–35 (~₹2,090–₹3,325)** | Generous bandwidth | Fewer regions |

> **Google Cloud Run + Neon free tier** is the cheapest at ~$5–10/mo for compute. But cold starts (2–5s) can hurt e-commerce UX. Render/Railway are the sweet spot for cost vs reliability.

---

### Option D — Stay on Vercel (Upgraded)

The project is **currently on Vercel Hobby** (free, non-commercial). For a commercial e-commerce app:

| Plan | Cost | What You Get |
|---|---|---|
| **Vercel Pro** | $20/mo per seat (~₹1,900) | Commercial use allowed, 100 cron jobs, multi-region |
| Backend as Serverless | Included in Pro | But: 60s timeout, limited for long operations |
| Frontend SSR | Included in Pro | Excellent Next.js support |

> **Vercel Hobby plan prohibits commercial use.** Upgrading to Pro ($20/mo) is mandatory if remaining on Vercel. Also, Express on serverless has limitations: no WebSockets, no in-process scheduler, cron limited to 2/day on Hobby. For a cron-heavy backend, a long-running container (Render/Railway/ECS) is better.

---

## 3. Third-Party Services (Required Regardless of Platform)

These costs apply **on top of** whichever compute platform is chosen:

| Service | Provider | Monthly Cost | Notes |
|---|---|---|---|
| **PostgreSQL** | Neon Free → Launch | **$0–27** (₹0–₹2,565) | Free: 1 GB, 100 CU-hrs. Launch: ~$27/mo |
| **Redis** | Upstash PAYG | **$0–5** (₹0–₹475) | Free: 500K commands. PAYG: $0.20/100K commands |
| **Search** | Typesense Cloud (0.5 GB) | **$22–32** (₹2,090–₹3,040) | Smallest cluster. Unlimited searches |
| **Images** | Cloudinary Free | **$0** | 25 credits (≈25 GB bandwidth OR 25K transforms) |
| **Images (if outgrow free)** | Cloudflare R2 (10 GB) | **$0.15** (₹14) | No egress fees; recommended S3 alternative |
| **AI/LLM** | See AI section below | **$5–15** (₹475–₹1,425) | For search tags + product suggestions |
| **WhatsApp** | Meta Cloud API | **$0–10** (₹0–₹950) | 1,000 free conversations/mo |
| **Push Notifications** | Firebase Cloud Messaging | **FREE** | No limits |

---

## 4. AI/LLM: API vs Self-Hosted

### Current AI Usage in Haat
- **Search tag generation** — multilingual product tags (English, Hindi, Hinglish, Bhojpuri)
- **Product suggestions** — auto-draft description, highlights, category from name
- **Embeddings** — vector embeddings for semantic search
- Configured providers: **Groq** and **OpenRouter**

### Estimated AI Volume at 500 DAU
- ~50 new/updated products per day × tag generation = ~1,500 requests/mo
- ~20 vendor product suggestions per day = ~600 requests/mo
- Embeddings: ~2,100 embed calls/mo
- **Total: ~4,200 AI requests/month** (~500 tokens avg each)
- **Monthly tokens: ~2.1M**

### API Pricing Comparison

| Provider | Model | Input $/1M | Output $/1M | **Monthly Cost** | INR |
|---|---|---|---|---|---|
| **Groq** | Llama 3.3 70B | $0.59 | $0.79 | **~$1.50** | ₹143 |
| **Groq** | Gemma 2 9B | $0.20 | $0.20 | **~$0.42** | ₹40 |
| **OpenAI** | GPT-4o-mini | $0.15 | $0.60 | **~$0.79** | ₹75 |
| **Anthropic** | Claude Haiku 5.5 | $0.10 | $0.50 | **~$0.63** | ₹60 |
| **Google** | Gemini Flash Lite | $0.30 | $2.50 | **~$2.94** | ₹279 |
| **xAI** | Grok Fast | $0.20 | $0.50 | **~$0.74** | ₹70 |
| **OpenRouter** | Mixtral 8x7B | $0.24 | $0.24 | **~$0.50** | ₹48 |

> At 500 DAU, **AI API costs are under $3/month (₹285/mo)** with any provider. The Groq free tier (14,400 requests/day) alone covers the volume at zero cost.

### Self-Hosted Gemma 3 Cost Analysis

| Gemma 3 Size | GPU Required | Cloud GPU Cost/mo | Recommendation |
|---|---|---|---|
| 4B (INT4) | 1× T4 (16 GB) | **$130–300** (₹12,350–₹28,500) | Not viable (100× API cost) |
| 12B (INT8) | 1× A10G (24 GB) | **$350–550** (₹33,250–₹52,250) | Unnecessary expense |
| 27B (INT4) | 1× L40S (48 GB) | **$430–660** (₹40,850–₹62,700) | High volume only |
| 27B (BF16) | 1× A100 (80 GB) | **$1,300–1,500** (₹123,500–₹142,500) | Enterprise only |

```
API cost at 500 DAU:        ₹40–280/month   <-- Recommended
Self-hosted Gemma 3 4B:     ₹12,350+/month  <-- 50-300x more expensive
```

> **Self-hosting an LLM is not cost-effective at 500 DAU.** It only makes sense at 1M+ daily requests or strict internal data residency mandates.

---

## 5. App Store & One-Time Costs

| Item | Cost | Type |
|---|---|---|
| **Google Play Store** developer account | **$25 (₹2,375)** | One-time |
| **Apple Developer Program** | **$99/year (₹9,405/year)** | Annual |
| **.com domain** | **$12/year (₹1,140/year)** | Annual |
| **.in domain** | **$8/year (₹760/year)** | Annual |
| **SSL Certificate** | **FREE** | Let's Encrypt / Cloud provider |
| **EAS Build (Expo)** | **$0–15/mo** | Free tier includes 30 builds/mo |

---

## 6. The Final Monthly Breakdown

### Month 1 — Launch Month (One-Time + Monthly)

#### Recommended: Render/Railway Stack (Best Value)
| Category | Cost (INR) |
|---|---|
| **Compute** — Render (2 services + PG) | ₹1,995 |
| **Neon** — PostgreSQL (free tier) | ₹0 |
| **Upstash** — Redis (free tier) | ₹0 |
| **Typesense Cloud** — Search | ₹2,090 |
| **Cloudinary** — Images (free tier) | ₹0 |
| **AI/LLM** — Groq free tier | ₹0 |
| **WhatsApp** — Meta Cloud API (free tier) | ₹0 |
| **Firebase** — Push notifications | ₹0 |
| **Domain** — .com registration | ₹1,140 |
| **Play Store** — One-time registration | ₹2,375 |
| **Apple Developer** — Annual (month 1 of 12) | ₹9,405 |
| **EAS Build** — Expo builds (free tier) | ₹0 |
| **Month 1 Total** | **₹17,005 (~$179)** |

*(Includes ₹12,920 in one-time/annual store and domain costs).*

#### AWS ECS Fargate Stack (Production-Grade)
| Category | Cost (INR) |
|---|---|
| **ECS Fargate** — Backend (2 day / 1 night) | ₹2,945 |
| **ECS Fargate** — Frontend (1 task 24/7) | ₹1,805 |
| **ALB** — Load balancer + IPv4 | ₹2,185 |
| **RDS** — PostgreSQL (free tier yr 1) | ₹0 |
| **S3** — Image storage | ₹33 |
| **CloudFront** — CDN | ₹380 |
| **Route 53** — DNS | ₹67 |
| **SES** — Email | ₹48 |
| **ECR** — Container registry | ₹19 |
| **Upstash** — Redis (free tier) | ₹0 |
| **Typesense Cloud** | ₹2,090 |
| **Cloudinary** — Free tier | ₹0 |
| **AI/LLM** — Groq free | ₹0 |
| **Domain + App Stores** | ₹12,920 |
| **Month 1 Total** | **₹22,492 (~$237)** |

#### Azure Stack
| Category | Cost (INR) |
|---|---|
| **App Service** — Backend B1 | ₹1,425 |
| **App Service** — Frontend B1 | ₹1,425 |
| **PostgreSQL** — Flexible B1ms | ₹2,090 |
| **Blob Storage** — 10 GB | ₹24 |
| **Cloudflare** — CDN/DNS (free) | ₹0 |
| **Upstash** — Redis (free) | ₹0 |
| **Typesense Cloud** | ₹2,090 |
| **Cloudinary** — Free | ₹0 |
| **AI/LLM** — Groq free | ₹0 |
| **Domain + App Stores** | ₹12,920 |
| **Month 1 Total** | **₹20,022 (~$211)** |

---

### Month 2+ — Ongoing Monthly Cost

| Stack | Monthly (INR) | Monthly (USD) |
|---|---|---|
| **Render/Railway** (Recommended) | **₹4,085** | **$43** |
| **Azure App Service** | **₹7,102** | **$75** |
| **AWS ECS Fargate** (with RDS free tier) | **₹9,572** | **$101** |
| **AWS ECS Fargate** (after free tier) | **₹11,377** | **$120** |
| **Google Cloud Run** (ultra-budget) | **₹2,565** | **$27** |

---

## 7. 12-Month Cost Projection (Recommended Stack)

| Month | One-Time / Annual | Recurring | **Total** |
|---|---|---|---|
| **Month 1** | ₹12,920 (domain + store accounts) | ₹4,085 | **₹17,005** |
| **Month 2** | — | ₹4,085 | **₹4,085** |
| **Month 3** | — | ₹4,085 | **₹4,085** |
| **Month 4–6** | — | ₹4,085 × 3 | **₹12,255** |
| **Month 7–12** | — | ₹4,085 × 6 | **₹24,510** |
| **Year 1 Total** | **₹12,920** | **₹49,020** | **₹61,940 (~$652)** |
| **Year 2 Total** | **₹10,545** (Apple + domain renewals) | **₹49,020** | **₹59,565 (~$627)** |

---

## 8. Cost Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Outgrowing Cloudinary free tier | +₹8,455/mo (Plus plan) | Switch `STORAGE_DRIVER=s3` to Cloudflare R2 (zero egress, ₹14/mo) |
| Outgrowing Neon free tier | +₹2,565/mo | Upgrade to Neon Launch Plan or migrate to managed PG |
| Outgrowing Upstash free tier | +₹475/mo | Pay-as-you-go billing ($0.20/100K commands) |
| SMS gateway costs (OTP) | +₹6,100–8,500/mo | Primary driver of recurring cost; use WhatsApp OTP or email verification |
| Apple Developer fee | ₹9,405/year | Required annual fee ($99/yr) to keep iOS app active on App Store |
