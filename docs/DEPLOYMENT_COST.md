# Haat: Deployment Cost Report

> **Prepared:** 10 Nov 2026 · **Updated:** 31 Dec 2026 · **Target:** 500 DAU · **Planning rate:** ₹95 = $1
> (the market rate was ₹93.63 on 30 Dec 2026)
>
> AWS and Azure prices come from their public price lists for Mumbai and Central India, using 730 hours a
> month. How to build the AWS setup: [AWS.md](AWS.md).

**In short**

- **Now (owner decision, 31 Dec 2026): Vercel Pro and Neon Launch**, about **$32 a month** or ₹3,587 with GST
  at December 2026 usage. The apps already run there, so there is nothing to move.
- **Later: AWS**, one 4 GB server and RDS, about $43 a month or ₹4,819 with GST. The Terraform is already
  written on the branch `feat/aws-phase-1` ([AWS.md](AWS.md)). When to move: "Vercel and Neon now" in section 2.
- **AWS beats Azure** for this app: $43 against $47 for the same setup, and the code already supports S3.

**What the November version got wrong**

- It showed Azure at about half the price of AWS. It compared a small Azure setup with a larger AWS setup
  that had three containers and a load balancer. Like for like, AWS is slightly cheaper.
- It said RDS is free for 12 months. Accounts opened after 15 July 2025 get credits instead.
- It left out the customer web store as a separate app.

---

## 1. What Needs to Be Deployed

| Component | Tech | Notes |
|---|---|---|
| **Backend API** | Node.js 22, Express 5, Prisma 7 | 293 endpoints, 66 DB models |
| **Admin/Vendor Portal** | Next.js 16 (SSR, Server Actions) | BFF pattern, httpOnly sessions |
| **Mobile App** | Expo SDK 57 (React Native) | iOS + Android via EAS Build |
| **PostgreSQL** | Neon (serverless) | About 63 MB of data on 31 Dec 2026 |
| **Redis** | Upstash | Caching, rate limits, key health |
| **Search Engine** | Postgres search at launch | Typesense is optional and skipped for now (owner decision, 31 Dec 2026) |
| **Image Storage** | Cloudinary (current) or S3/R2 | Multi-driver support built in. There is no Azure Blob driver |
| **AI/LLM** | Groq / OpenRouter | Search tags, product suggestions |
| **Notifications** | Email (SMTP), WhatsApp (Meta API) | Background, post-commit |
| **Cron Jobs** | Daily at 18:00 IST + pickup sweep | Subscription reminders, tag retry, etc. |

---

## 2. Deployment Options Compared

### Like for like: one server and a managed database

Both run the API, web store, portal and Redis on one 2 vCPU, 4 GB server, with Cloudflare Free in front.
**No option in this report includes Typesense**, so the totals compare the same features.

| Component | AWS Mumbai | Azure Central India |
|---|---|---|
| Server | `t4g.medium` $16.35 | `B2pls v2` $16.35 |
| Server disk | 30 GB gp3 $2.74 | 32 GB E4 SSD $2.64 |
| PostgreSQL | `db.t4g.micro`, 20 GB $17.95 | `B1ms`, 32 GB $22.08 |
| Public IPv4 | $3.65 | $3.65 |
| Logs, registry, email (estimate) | $2.30 | $2.30 |
| **Total before GST** | **$42.99 (₹4,084)** | **$47.02 (₹4,467)** |
| **Total with 18% GST** | **$50.73 (₹4,819)** | **$55.48 (₹5,271)** |
| With a 1-year commitment and GST | $39.80 (₹3,781) | $47.60 (₹4,522) |

The Azure commitment covers only the server. Its price list has no reserved price for `B1ms`.

### Other ways to run it

| Option | Before GST | With GST | Notes |
|---|---|---|---|
| **Vercel Pro and Neon Launch** | **$32** | **₹3,587** | Current hosts. $20 plus about $12 at December usage. No server work |
| AWS Lightsail, 4 GB server and 1 GB database | $41 | ₹4,630 | Fixed price, no commitment. Harder to grow than EC2 |
| Azure App Service, one Linux `B2` plan for all three apps | $51 | ₹5,679 | Managed. Redis must run elsewhere |
| AWS for everything except the portal, which stays on Vercel Pro | $63 | ₹7,061 | $20 more for one low-traffic app. The free Vercel plan does not allow business use |
| AWS with load balancer and AWS WAF | $69 | ₹7,762 | Same single server. Adds cost, not a second server |
| Azure with Front Door Standard | $82 | ₹9,194 | Managed firewall rules need Front Door Premium, $330 a month |
| AWS ECS Fargate, three ARM tasks and a load balancer | $88 | ₹9,838 | Worth it only when two or more servers are needed |

### Credits for new accounts

| | AWS | Azure |
|---|---|---|
| Sign-up credit | $100, plus up to $100 for setup tasks. Expires after 12 months | $200 for 30 days, only if the person never had an Azure subscription |
| Free database | Paid from the credit | `B1ms` for 12 months with a free account |
| Startup programme | Activate: $1,000 for eligible self-funded startups | Up to $5,000 after business checks, but it expires in about 9 months |
| What it covers here | About 2 to 4.5 months from the sign-up credit | About $420 of real use before the startup credit expires |

The owner tried Azure and was offered pay-as-you-go with no credit. The usual reason is an earlier Azure
subscription, or a card or phone number already used for one.

### Budget platforms

> Not re-checked in the 31 Dec 2026 update.

| Platform | Setup | Monthly cost | Drawback |
|---|---|---|---|
| **Render** | 2 Starter services and Postgres | $21 (~₹1,995) | Limited regions |
| **Railway** | 2 services and metered Postgres | $20–35 (~₹1,900–₹3,325) | Can rise with traffic |
| **Fly.io** | 2 machines and self-managed Postgres | $10–20 (~₹950–₹1,900) | You manage the database |
| **Google Cloud Run** | 2 services and Neon | $5–10 (~₹475–₹950) | Slow first request after idle time |
| **DigitalOcean** | 2 containers and managed database | $22–35 (~₹2,090–₹3,325) | Fewer regions |

### Vercel and Neon now

Vercel's free Hobby plan does not allow commercial use ([terms](https://vercel.com/legal/terms), section 4), so a
real store needs **Pro at $20 a month**. That includes one deploying seat and $20 of usage. More usage is billed
on top.

**Usage on 31 Dec 2026** (Vercel dashboard, every project in the account): 12 h 7 min of active CPU against a
normal Hobby limit of 4 h, 22.76 GB of origin transfer against 10 GB, and 4.4K of 5K image transformations. At
Singapore rates the CPU is about $1.94 and the origin transfer about $6.15, which fits in the $20 credit. Memory,
builds and other usage come on top and were not measured.

| | Vercel Pro | Neon Launch |
|---|---|---|
| Price | $20 a month | No minimum. $0.106 per CU-hour, $0.35 per GB a month |
| Included | $20 usage credit, 1 seat, 1 TB transfer and 1M CDN requests | 500 GB transfer, 10 branches |
| Security | 40 custom firewall rules and 40 IP blocks per project (Hobby: 3 and 10) | Protected branches. IP allow list needs Scale |
| Recovery | Instant rollback (also on Hobby) | Restore to any point in up to 7 days, $0.20 per GB a month (Free: 6 hours) |
| Uptime guarantee | **None.** 99.99% is Enterprise only | **None.** Only Scale has an SLA, with credits below 99.95% |

**Settings to use**

- Neon: Launch, scale-to-zero on, autoscaling capped at 1 CU, and a spending alert.
- Vercel: one seat, monthly. Lower the default $200 on-demand budget to about $10. An alert does not stop
  charges. The optional automatic pause does, but it also takes the site offline.

**Move to AWS when** the Vercel and Neon bill stays above about $45 for two months, an always-on server is
needed, or the data must be stored in India.

---

## 3. Third-Party Services

These come on top of the hosting cost.

| Service | Provider | Monthly cost | Notes |
|---|---|---|---|
| **PostgreSQL** | Neon Launch | **about $12** at December usage, about $19 if always awake | $0.106 per CU-hour and $0.35 per GB. Not needed with RDS |
| **PostgreSQL** | Neon Free | **$0** | 100 CU-hours, 1 GB, 5 GB transfer. **Ran out on 29 Dec 2026 and took the live site down** |
| **Redis** | Upstash | **$0–5** (₹0–₹475) | Free on AWS or an Azure server: it runs in a container |
| **Search** | Typesense Cloud, 0.5 GB | **about $22** (₹2,090) | Optional. Search falls back to Postgres. Runs in a container on AWS or an Azure server |
| **Images, before Blob** | Cloudinary Free | **$0** | 25 credits. Also resizes photos for the web store |
| **Images** | Vercel Blob | **about $1–2** at 100 visits a day | Inside the $20 Pro credit. Estimates and limits: [ADR 0014](adr/0014-product-photos-vercel-blob.md) |
| **Images, if outgrown** | S3 with CloudFront, 10 GB | **about $0.25** (₹24) | Needs resizing at upload first |
| **Images, if outgrown** | Cloudflare R2 | **$0** for the first 10 GB, then $0.0185 per GB (from 1 Jan 2027 for new subscriptions, 15 Mar 2027 for existing ones; $0.015 before that) | No transfer fees. Works with the same S3 driver |
| **AI/LLM** | See section 4 | **$0–3** | Search tags and product suggestions |
| **WhatsApp** | Meta Cloud API | **$0–10** (₹0–₹950) | Not re-checked |
| **Push notifications** | Firebase | **Free** | |

---

## 4. AI/LLM: API vs Self-Hosted

> Not re-checked in the 31 Dec 2026 update.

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

> Not re-checked in the 31 Dec 2026 update.

| Item | Cost | Type |
|---|---|---|
| **Google Play Store** developer account | **$25 (₹2,375)** | One-time |
| **Apple Developer Program** | **$99/year (₹9,405/year)** | Annual |
| **.com domain** | **$12/year (₹1,140/year)** | Annual |
| **.in domain** | **$8/year (₹760/year)** | Annual |
| **SSL Certificate** | **FREE** | Let's Encrypt / Cloud provider |
| **EAS Build (Expo)** | **$0–15/mo** | Free tier includes 30 builds/mo |

---

## 6. Monthly Breakdown

Hosting figures include 18% GST. One-time costs do not. Upstash or self-hosted Redis, Cloudinary, AI,
WhatsApp and Firebase are counted at ₹0, which assumes their free plans are enough.

| | Vercel and Neon | AWS (EC2 and RDS) | Azure (server and Postgres) | Azure App Service |
|---|---|---|---|---|
| Hosting and database | ₹3,587 | ₹4,819 | ₹5,271 | ₹5,679 |
| Domain (.com) | ₹1,140 | ₹1,140 | ₹1,140 | ₹1,140 |
| Play Store, one time | ₹2,375 | ₹2,375 | ₹2,375 | ₹2,375 |
| Apple Developer, yearly | ₹9,405 | ₹9,405 | ₹9,405 | ₹9,405 |
| **Month 1** | **₹16,507** | **₹17,739** | **₹18,191** | **₹18,599** |
| **Month 2 onwards** | **₹3,587** | **₹4,819** | **₹5,271** | **₹5,679** |

Typesense is left out of every column. If it is added later, Typesense Cloud costs about ₹2,090 a month before
GST on any platform. On the AWS or Azure server it can run in a container at no extra cost if memory allows.

---

## 7. First Year

| | Hosting, 12 months | One-time and yearly | **Year 1** |
|---|---|---|---|
| **Vercel and Neon** (now) | ₹43,044 | ₹12,920 | **₹55,964** |
| **AWS**, 3 months on demand then a 1-year commitment | ₹48,486 | ₹12,920 | **₹61,406** |
| **AWS**, on demand all year | ₹57,828 | ₹12,920 | **₹70,748** |
| **Azure server and Postgres** | ₹63,252 | ₹12,920 | **₹76,172** |
| **Azure App Service** | ₹68,148 | ₹12,920 | **₹81,068** |

No credits are included. The $100 AWS sign-up credit is worth ₹9,500. We have not confirmed whether
credits also pay the GST.

---

## 8. Cost Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Neon Free quota runs out again | **The site goes down until the month resets** | Neon Launch, and find what keeps the database awake |
| Database awake all day on Neon Launch | About $19 a month instead of $12 | Stop unneeded polling |
| AWS credits finish unnoticed | The card is charged | Budget alerts at $25, $50 and $75 |
| 1-year commitment bought too early | You pay even if you leave | Wait for 2 to 3 stable months |
| RDS outgrows 1 GB RAM | +$15.33 a month | Alerts in [AWS.md](AWS.md) §8 |
| Outgrowing Cloudinary free tier | $99 a month, or $89 billed yearly (Plus plan, checked 31 Dec 2026) | Vercel Blob ([ADR 0014](adr/0014-product-photos-vercel-blob.md)), later S3 or R2 |
| SMS gateway costs (OTP) | +₹6,100–8,500 a month (not re-checked) | WhatsApp OTP or email verification |
| Apple Developer fee | ₹9,405 a year | Required to keep the iOS app on the App Store |

## 9. Sources

[Azure price API](https://prices.azure.com/api/retail/prices) ·
[AWS EC2](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/ap-south-1/index.csv) ·
[AWS RDS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/ap-south-1/index.csv) ·
[AWS Lightsail](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonLightsail/current/ap-south-1/index.csv) ·
[AWS free tier](https://aws.amazon.com/rds/faqs/) ·
[AWS Activate](https://aws.amazon.com/startups/credits) ·
[Azure free account](https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account) ·
[Microsoft for Startups](https://learn.microsoft.com/en-us/startups/microsoft-for-startups/mfs-faqs) ·
[Neon plans](https://neon.com/docs/introduction/plans.md) ·
[Vercel pricing](https://vercel.com/pricing) ·
[Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines) ·
[Vercel terms](https://vercel.com/legal/terms) ·
[Vercel SLA](https://vercel.com/legal/sla) ·
[Vercel firewall limits](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing) ·
[Neon SLA](https://neon.com/sla) ·
[Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) ·
[Typesense price (third party)](https://aiproductivity.ai/pricing/typesense/)
