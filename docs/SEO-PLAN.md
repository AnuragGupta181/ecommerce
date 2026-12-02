# SEO plan: web store (`web/`)

Living plan for search visibility of the customer web store. Scope is `web/` only; the mobile
app gets app links and a Play Store listing once it is published (see "Later").

Audit baseline: live site `https://haat-store-omega.vercel.app`, 3 December 2026.

## 1. Where we started

Already in place before this plan:

| Area | State |
|---|---|
| `robots.txt` | Allows the catalog, blocks `/api/`, account, cart, checkout and auth pages |
| `sitemap.xml` | Home, categories, products, offers, about, every category, product and shop (329 URLs) |
| Metadata | Title template, description, canonical, Open Graph and Twitter cards on every public page |
| Structured data | `Organization` + `WebSite` (with `SearchAction`) on home, `Product` + `BreadcrumbList` on product pages, shop schema on shop pages |
| Noindex | Search, filtered, sorted and paged listings are `noindex, follow` |
| Fonts | `next/font` with `display: swap`, self-hosted, no layout shift |
| LCP | First banner and first two product photos load with high priority |

## 2. Gaps found

| # | Gap | Why it matters | Fix |
|---|---|---|---|
| 1 | Line-art illustrations (header rider, page sides, footer) are in the first HTML. The top ones sit in the viewport, so `loading="lazy"` does not delay them and they compete with product photos | Slower LCP, and LCP is a ranking signal | Render them only after the page has loaded and the browser is idle, then fade in |
| 2 | They go through the image optimizer with a 640 px `srcset` for a drawing shown at most 160 px wide | Extra bytes, extra optimizer work | Serve the 320 px source file as is (`unoptimized`), with `fetchPriority="low"` |
| 3 | Category pages live at `/products?category=x&title=Y` | Query URLs are weaker landing pages. The `title` parameter also lets anyone put any heading on an indexable URL | Clean `/category/<slug>` pages with the name from the backend, and a 308 redirect from the old URL |
| 4 | Category pages have no breadcrumb schema | No breadcrumb trail in results | `BreadcrumbList` on category pages |
| 5 | `priority` on `next/image` is deprecated in Next 16 | Future warning or break | `loading="eager"` + `fetchPriority="high"`, the form the Next 16 docs recommend |
| 6 | The site runs on a `vercel.app` subdomain | Weakest trust signal of all; a shared domain is hard to rank | Buy the GroLo domain, set `SITE_URL`, redeploy (see section 4) |

## 3. Work in this change

- [x] Deferred decoration: `components/decor/after-content.tsx` mounts the line art after the
  `load` event plus an idle callback (2 s cap). Skipped entirely when the shopper has Data
  Saver on. Fades in, and does not move when `prefers-reduced-motion` is set.
- [x] Illustrations served unoptimized at their 320 px source size, `fetchPriority="low"`.
- [x] `/category/[slug]` page: name, parent and children from `GET /categories/:slug`, unique
  title and description, canonical, Open Graph, `BreadcrumbList` JSON-LD, 404 for unknown slugs.
  Paging stays on the clean URL (`/category/dairy?page=2`, `noindex`).
- [x] `listingHref` returns `/category/<slug>` when the only filter is a category, so every link
  (home, categories, search panel, banners, product breadcrumbs, similar products) moves over.
  Filters and sorts still go to `/products?...` (`noindex`).
- [x] `proxy.ts` answers old `/products?category=x[&title=Y]` URLs with a 308 to `/category/x`,
  so links already shared or indexed keep their value.
- [x] Sitemap lists `/category/<slug>`.
- [x] `priority` replaced with `loading="eager"` + `fetchPriority="high"`.
- [x] Unit and e2e tests updated for the new URLs.

## 4. When the custom domain arrives

1. Add the domain to the `haat-store` Vercel project. Make the bare domain or `www` primary and
   redirect the other one to it.
2. Set `SITE_URL=https://<domain>` in Vercel production env, then redeploy (run CI on `main`).
   Canonicals, sitemap, robots, Open Graph and JSON-LD all read it from `web/lib/site.ts`.
3. Redirect `haat-store-omega.vercel.app` to the new domain (Vercel domain redirect, 308).
4. Google Search Console: add a Domain property, verify through DNS, submit
   `https://<domain>/sitemap.xml`, request indexing for the home page.
5. Bing Webmaster Tools: import from Search Console.

## 5. Off-site work (no code, biggest ranking effect)

| Task | Why |
|---|---|
| Google Business Profile for the store, with the same name, phone and address as `/about` | Map pack and "near me" searches |
| List the store in local directories (Justdial, IndiaMART, Sulekha) with identical details | Citations confirm the business is real |
| Ask delivered customers for Google reviews | Reviews drive local ranking and clicks |
| Product descriptions written by shops, not one line each | Thin pages rank poorly; unique text per product |
| A short intro paragraph per top category (set in admin) | Category pages are the main landing pages for searches like "dairy delivery near me" |

## 6. How we know it works

| Check | Target | Where |
|---|---|---|
| LCP (mobile, 75th percentile) | under 2.5 s | PageSpeed Insights, Search Console Core Web Vitals |
| INP | under 200 ms | same |
| CLS | under 0.1 | same |
| Indexed pages | categories, products and shops all indexed within 4 weeks of the domain | Search Console, Pages report |
| Rich results | Product and Breadcrumb valid, no errors | Search Console, Enhancements; Rich Results Test |
| Old category URLs | answer 308 to `/category/<slug>` | `curl -I "<site>/products?category=dairy"` |

If LCP does not improve after this change, the illustrations were not the bottleneck: look at
the first banner image size and backend response time next.

## 7. Later

- Mobile app: Android App Links (`/.well-known/assetlinks.json` on the web domain) and the Play
  Store listing text, once the app is published.
- Hindi pages with `hreflang` if Hindi-language search traffic shows up in Search Console.
- Category intro text field in admin (backend + portal), shown on `/category/<slug>`.
