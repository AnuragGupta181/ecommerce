# Azure cost summary

> Updated 31 Dec 2026 at ₹95 = $1. Hosting includes 18% GST. **Azure is not the recommended host:** the same
> setup is cheaper on AWS ([AWS.md](AWS.md)). Full comparison and sources:
> [DEPLOYMENT_COST.md](DEPLOYMENT_COST.md).

| Azure Central India, before GST | Server and Postgres | App Service |
|---|---|---|
| Apps | `B2pls v2` server $16.35 | One Linux `B2` plan $26.28 |
| Disk and public IP | $6.29 | Included |
| PostgreSQL `B1ms`, 32 GB | $22.08 | $22.08 |
| Logs, registry, email (estimate) | $2.30 | $2.30 |
| **Total** | **$47.02** | **$50.66** |

## 1st month cost

| | Server and Postgres | App Service |
|---|---|---|
| Hosting with GST | ₹5,271 | ₹5,679 |
| Domain, Play Store, Apple Developer | ₹12,920 | ₹12,920 |
| **Total** | **₹18,191** | **₹18,599** |

## 2nd month cost

| | Server and Postgres | App Service |
|---|---|---|
| **Total** | **₹5,271** | **₹5,679** |

## 1 year cost

| | Server and Postgres | App Service |
|---|---|---|
| **Total** | **₹76,172** | **₹81,068** |

## Before choosing Azure

- The backend has no Azure Blob driver. Images would stay on Cloudinary, or someone must write one.
- The owner was not offered the free Azure credit at sign-up.
- App Service cannot run Redis beside the apps. Use Upstash.
- No total here includes Typesense. The launch plan uses the built-in Postgres search.
