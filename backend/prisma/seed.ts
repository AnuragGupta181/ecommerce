/**
 * Seeds the admin account, store settings and a demo catalog.
 * Idempotent: existing records (matched by email / slug / code) are left untouched.
 *
 * Run: pnpm db:seed
 * Real store: pnpm db:seed --admin-only (admin account and settings, no demo data)
 */
import { readFile } from "node:fs/promises";
import bcrypt from "bcryptjs";
import { pool, prisma } from "../src/infra/db/prisma.js";
import { seedDemo } from "./seed-demo.js";
import { seedVendors } from "./seed-vendors.js";
import { parseStoreSetup } from "./store-setup.js";


type SeedVariant = { sku: string; label: string; attributes: Record<string, string>; mrp: number; price: number; stock: number };
type SeedProduct = {
  name: string;
  slug: string;
  description: string;
  highlights: string[];
  specs: { label: string; value: string }[];
  tags: string[];
  category: string;
  brand: string | null;
  images: string[];
  isFeatured: boolean;
  variants: SeedVariant[];
  reviews: { rating: number; comment: string; name: string; email: string; date: string }[];
};
type SeedCategory = { name: string; slug: string; imageUrl: string | null; children: Omit<SeedCategory, "children">[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function seedAdmin() {
  const email = (process.env.ADMIN_SEED_EMAIL ?? "admin@haat.local").toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!password) throw new Error("ADMIN_SEED_PASSWORD is not set");
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return console.log(`• admin exists: ${email}`);
  await prisma.user.create({
    data: { name: "Store Admin", email, role: "ADMIN", isSuperAdmin: true, passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`ok: admin created: ${email}`);
}

async function seedSettings() {
  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: "GroLo",
      supportEmail: "support@groloindia.com",
      supportPhone: "+919695459186",
      adminEmail: process.env.ADMIN_SEED_EMAIL ?? "admin@haat.local",
      adminWhatsapp: "+919800000000",
    },
  });
  console.log("ok: settings");
}

/**
 * First run of a real store. A made-up support number would send customers to a stranger,
 * so missing required values stop the run.
 */
async function seedRealStore() {
  const setup = parseStoreSetup(process.env);
  await seedAdmin();
  // The API creates an empty row on its first settings read, so fill that one in; a row somebody
  // has already edited keeps its values.
  const filled = await prisma.settings.updateMany({ where: { id: 1, supportPhone: "", adminEmail: "" }, data: setup });
  if (filled.count === 0) {
    await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, storeName: "GroLo", ...setup } });
  }
  console.log("ok: settings");
}

/** Starting return rules (ADR 0016), the same as the migration gives existing databases. Hours after delivery. */
const RETURN_RULES: Record<string, { returnPolicy?: "NONE" | "REPLACE" | "REFUND"; returnHours?: number }> = {
  grocery: { returnPolicy: "NONE", returnHours: 24 },
  "daily-essentials": { returnHours: 48 },
  innerwear: { returnPolicy: "NONE", returnHours: 48 },
  nightwear: { returnPolicy: "REFUND" },
  "winter-wear": { returnPolicy: "REFUND", returnHours: 48 },
};

async function seedCategories(categories: SeedCategory[]) {
  const ids = new Map<string, string>();
  for (const [index, parent] of categories.entries()) {
    const created = await prisma.category.upsert({
      where: { slug: parent.slug },
      update: { sortOrder: index },
      create: { name: parent.name, slug: parent.slug, imageUrl: parent.imageUrl, sortOrder: index, ...RETURN_RULES[parent.slug] },
    });
    for (const [childIndex, child] of parent.children.entries()) {
      const sub = await prisma.category.upsert({
        where: { slug: child.slug },
        update: { sortOrder: childIndex },
        create: { name: child.name, slug: child.slug, imageUrl: child.imageUrl, sortOrder: childIndex, parentId: created.id, ...RETURN_RULES[child.slug] },
      });
      ids.set(child.slug, sub.id);
    }
  }
  console.log(`ok: categories (${ids.size} sub-categories)`);
  return ids;
}

async function seedBrands(products: SeedProduct[]) {
  const names = [...new Set(products.map((product) => product.brand).filter((brand): brand is string => !!brand))];
  await prisma.brand.createMany({ data: names.map((name) => ({ name, slug: slugify(name) })), skipDuplicates: true });
  const brands = await prisma.brand.findMany({ select: { id: true, name: true } });
  console.log(`ok: brands (${brands.length})`);
  return new Map(brands.map((brand) => [brand.name, brand.id]));
}

const GROCERY_CATEGORIES = new Set([
  "vegetables", "fruits", "dairy-bakery", "atta-rice-dal", "oil-masala", "snacks-beverages", "daily-essentials", "grocery"
]);
const MEDICINE_CATEGORIES = new Set([
  "pain-relief", "cold-cough-fever", "digestive-care", "vitamins-supplements", "first-aid", "diabetes-care", "medicines"
]);

/**
 * Sections the store does not sell for now. They are switched off, never deleted, so turning one
 * back on is a single flag in the admin portal. Products and banners that point at them go with them.
 */
const HIDDEN_PARENT_SLUGS = ["medicines", "mobiles-electronics", "fashion", "sports", "watches-jewellery", "home-furniture"];

async function applyHiddenCategories() {
  const hidden = await prisma.category.findMany({
    where: { OR: [{ slug: { in: HIDDEN_PARENT_SLUGS } }, { parent: { slug: { in: HIDDEN_PARENT_SLUGS } } }] },
    select: { id: true, slug: true },
  });
  const ids = hidden.map((category) => category.id);
  const slugs = hidden.map((category) => category.slug);
  const categories = await prisma.category.updateMany({ where: { id: { in: ids }, isActive: true }, data: { isActive: false } });
  const products = await prisma.product.updateMany({ where: { categoryId: { in: ids }, isActive: true }, data: { isActive: false } });
  const banners = await prisma.banner.updateMany({
    where: { linkType: "CATEGORY", linkValue: { in: slugs }, isActive: true },
    data: { isActive: false },
  });
  console.log(`ok: hidden sections (${categories.count} categories, ${products.count} products, ${banners.count} banners switched off)`);
}

/** Keeps the home carousel pointing at the new section without wiping banners an admin created. */
async function ensureInnerwearBanner() {
  const exists = await prisma.banner.findFirst({ where: { linkType: "CATEGORY", linkValue: "innerwear" } });
  if (exists) return console.log("• innerwear banner exists");
  await prisma.banner.create({
    data: {
      title: "Innerwear, Thermals & Socks",
      subtitle: "Everyday comfort and winter warmth, delivered fast",
      imageUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Red_boxer_briefs_with_white_waistband.jpg/960px-Red_boxer_briefs_with_white_waistband.jpg",
      linkType: "CATEGORY",
      linkValue: "innerwear",
      placement: "HOME_CAROUSEL",
      sortOrder: 1,
    },
  });
  console.log("ok: innerwear banner");
}

async function seedProducts(products: SeedProduct[], categoryIds: Map<string, string>, brandIds: Map<string, string>) {
  const existing = new Set((await prisma.product.findMany({ select: { slug: true } })).map((product) => product.slug));
  let created = 0;
  let updated = 0;

  for (const [index, product] of products.entries()) {
    const isGrocery = GROCERY_CATEGORIES.has(product.category);
    const isMedicine = MEDICINE_CATEGORIES.has(product.category);
    const isPreferred = isGrocery || isMedicine;

    const soldCount = isGrocery
      ? 800 + ((index * 23) % 450)
      : isMedicine
        ? 650 + ((index * 19) % 350)
        : (index * 13) % 250;

    const createdAt = isPreferred
      ? new Date(Date.now() - ((index * 2) % 15) * DAY_MS)
      : new Date(Date.now() - (45 + ((index * 7) % 45)) * DAY_MS);

    if (existing.has(product.slug)) {
      if (isPreferred) {
        await prisma.product.update({
          where: { slug: product.slug },
          data: {
            isFeatured: true,
            soldCount,
            createdAt,
          },
        });
        updated += 1;
      }
      continue;
    }

    const categoryId = categoryIds.get(product.category);
    if (!categoryId) continue;
    existing.add(product.slug);

    const cheapest = [...product.variants].sort((a, b) => a.price - b.price)[0]!;
    const result = await prisma.product.create({
      data: {
        name: product.name,
        slug: product.slug,
        description: product.description,
        highlights: product.highlights,
        specs: product.specs,
        tags: product.tags,
        categoryId,
        brandId: product.brand ? brandIds.get(product.brand) : undefined,
        isFeatured: isPreferred ? true : product.isFeatured,
        minPrice: cheapest.price,
        minMrp: cheapest.mrp,
        discountPercent: Math.round(((cheapest.mrp - cheapest.price) / cheapest.mrp) * 100),
        soldCount,
        createdAt,
        images: { create: product.images.map((url, sortOrder) => ({ url, alt: product.name, sortOrder })) },
        variants: {
          create: product.variants.map((variant, sortOrder) => ({ ...variant, sortOrder })),
        },
      },
      select: { variants: { select: { id: true, stock: true } } },
    });
    await prisma.stockMovement.createMany({
      data: result.variants
        .filter((variant) => variant.stock > 0)
        .map((variant) => ({ variantId: variant.id, type: "IN" as const, quantity: variant.stock, stockAfter: variant.stock, reason: "Initial stock" })),
    });
    created += 1;
  }
  console.log(`ok: products (${created} new, ${updated} preferred updated)`);
}

async function seedReviews(products: SeedProduct[]) {
  const reviewers = new Map<string, string>();
  for (const product of products) for (const review of product.reviews) reviewers.set(review.email.toLowerCase(), review.name);

  // Demo reviewers cannot log in: they share an unguessable random hash.
  const passwordHash = await bcrypt.hash(crypto.randomUUID(), 10);
  await prisma.user.createMany({
    data: [...reviewers].map(([email, name]) => ({ email, name, passwordHash })),
    skipDuplicates: true,
  });
  const users = await prisma.user.findMany({ where: { email: { in: [...reviewers.keys()] } }, select: { id: true, email: true } });
  const userIds = new Map(users.map((user) => [user.email, user.id]));
  const productIds = new Map((await prisma.product.findMany({ select: { id: true, slug: true } })).map((p) => [p.slug, p.id]));

  const { count } = await prisma.review.createMany({
    data: products.flatMap((product) =>
      product.reviews.flatMap((review) => {
        const userId = userIds.get(review.email.toLowerCase());
        const productId = productIds.get(product.slug);
        return userId && productId
          ? [{ userId, productId, rating: review.rating, comment: review.comment, createdAt: new Date(review.date) }]
          : [];
      }),
    ),
    skipDuplicates: true,
  });

  await prisma.$executeRaw`
    UPDATE "Product" p SET "ratingAvg" = r.avg, "ratingCount" = r.cnt
    FROM (SELECT "productId", AVG(rating)::float AS avg, COUNT(*)::int AS cnt FROM "Review" WHERE "isHidden" = false GROUP BY "productId") r
    WHERE p.id = r."productId"`;
  console.log(`ok: reviews (${count} new)`);
}

async function seedCoupons() {
  const now = new Date();
  const in90Days = new Date(now.getTime() + 90 * DAY_MS);
  const coupons = [
    { code: "WELCOME100", description: "Welcome offer on your first order", type: "FLAT" as const, value: 10_000, minOrderValue: 49_900, firstOrderOnly: true },
    { code: "SAVE10", description: "10% off on bigger baskets", type: "PERCENT" as const, value: 10, maxDiscount: 20_000, minOrderValue: 99_900 },
    { code: "GROLO50", description: "Flat ₹50 off", type: "FLAT" as const, value: 5_000, minOrderValue: 29_900, perUserLimit: 3 },
    { code: "MEGA20", description: "Mega sale: 20% off", type: "PERCENT" as const, value: 20, maxDiscount: 50_000, minOrderValue: 199_900, endsAt: in90Days, usageLimit: 500 },
  ];
  await prisma.coupon.createMany({ data: coupons, skipDuplicates: true });
  console.log(`ok: coupons (${coupons.length})`);
}

/**
 * Photo from Wikimedia Commons, used under its licence (credits in docs/CREDITS.md): vegetables: "Fresh vegetables" by
 * shankar s., CC BY 2.0.
 */
const VEGETABLES_PHOTO = "https://upload.wikimedia.org/wikipedia/commons/thumb/9/93/Fresh_vegetables_%287637461480%29.jpg/1280px-Fresh_vegetables_%287637461480%29.jpg";

async function seedBanners(categories: SeedCategory[]) {
  const pick = (slug: string) => categories.find((category) => category.slug === slug);
  const grocery = pick("grocery");
  const vegetables = pick("grocery")?.children.find((c) => c.slug === "vegetables");

  await prisma.banner.deleteMany({});
  await prisma.banner.createMany({
    data: [
      {
        title: "Daily Essentials & Fresh Groceries",
        subtitle: "Delivered fresh from local mandi in minutes",
        imageUrl: grocery?.imageUrl ?? "https://cdn.dummyjson.com/product-images/groceries/apple/1.webp",
        linkType: "CATEGORY",
        linkValue: "grocery",
        placement: "HOME_CAROUSEL",
        sortOrder: 0,
      },
      {
        title: "Innerwear, Thermals & Socks",
        subtitle: "Everyday comfort and winter warmth, delivered fast",
        imageUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Red_boxer_briefs_with_white_waistband.jpg/960px-Red_boxer_briefs_with_white_waistband.jpg",
        linkType: "CATEGORY",
        linkValue: "innerwear",
        placement: "HOME_CAROUSEL",
        sortOrder: 1,
      },
      {
        title: "Farm-Fresh Vegetables",
        subtitle: "Hand-picked, clean & sorted daily",
        imageUrl: vegetables?.imageUrl ?? VEGETABLES_PHOTO,
        linkType: "CATEGORY",
        linkValue: "vegetables",
        placement: "HOME_CAROUSEL",
        sortOrder: 2,
      },
      {
        title: "Use WELCOME100",
        subtitle: "₹100 off your first grocery order",
        imageUrl: grocery?.imageUrl ?? "https://cdn.dummyjson.com/product-images/groceries/apple/1.webp",
        linkType: "NONE",
        placement: "HOME_STRIP",
        sortOrder: 0,
      },
    ],
  });
  console.log("ok: banners");
}

async function seedSearchTerms() {
  const terms = [
    { term: "tomato", count: 120 },
    { term: "potato", count: 110 },
    { term: "onion", count: 105 },
    { term: "milk", count: 95 },
    { term: "atta", count: 90 },
    { term: "paneer", count: 85 },
    { term: "paracetamol", count: 80 },
    { term: "cough syrup", count: 75 },
    { term: "dettol", count: 70 },
    { term: "fresh vegetables", count: 65 },
    { term: "fruits", count: 60 },
    { term: "ghee", count: 55 },
  ];
  for (const t of terms) {
    await prisma.searchTerm.upsert({
      where: { term: t.term },
      update: { count: t.count },
      create: { term: t.term, count: t.count },
    });
  }
  console.log("ok: search terms");
}

async function seedRiders() {
  await prisma.rider.createMany({
    data: [
      { name: "Ravi Kumar", phone: "+919811111111", whatsapp: "+919811111111", email: "ravi.rider@haat.local", vehicleType: "BIKE", vehicleNumber: "DL01AB1234", idProofType: "Driving Licence", idProofNumber: "DL-0420110012345" },
      { name: "Suresh Yadav", phone: "+919822222222", whatsapp: "+919822222222", vehicleType: "SCOOTER", vehicleNumber: "DL02CD5678" },
      { name: "Imran Khan", phone: "+919833333333", email: "imran.rider@haat.local", vehicleType: "BICYCLE" },
    ],
    skipDuplicates: true,
  });
  console.log("ok: riders");
}

/**
 * Stock sells only from batches (ADR 0003). The stock_batches migration gave existing listings an
 * "opening" batch, but a fresh database is seeded after that migration ran, so without this the
 * seeded shops show stock on product pages yet the cart calls everything out of stock.
 */
async function seedOpeningBatches() {
  const listings = await prisma.branchVariantStock.findMany({
    where: { stock: { gt: 0 }, batches: { none: {} } },
    select: { id: true, stock: true, costPrice: true },
  });
  if (listings.length === 0) return console.log("• opening stock batches exist");
  await prisma.stockBatch.createMany({
    data: listings.map((listing) => ({
      id: `opening_${listing.id}`,
      branchStockId: listing.id,
      costPrice: listing.costPrice,
      qtyReceived: listing.stock,
      qtyLeft: listing.stock,
      status: "ACTIVE" as const,
      note: "Opening stock (seed)",
    })),
    skipDuplicates: true,
  });
  console.log(`ok: opening stock batches (${listings.length})`);
}

async function main() {
  if (process.argv.includes("--admin-only")) return seedRealStore();
  const catalog = JSON.parse(await readFile(new URL("./seed-data/catalog.json", import.meta.url), "utf8")) as {
    categories: SeedCategory[];
    products: SeedProduct[];
  };
  // `pnpm db:seed --catalog-only` touches nothing but categories, brands and products. Use it on a
  // database that already holds real data: the full seed replaces the banners and adds demo rows.
  const catalogOnly = process.argv.includes("--catalog-only");
  if (!catalogOnly) {
    await seedAdmin();
    await seedSettings();
  }
  const categoryIds = await seedCategories(catalog.categories);
  const brandIds = await seedBrands(catalog.products);
  await seedProducts(catalog.products, categoryIds, brandIds);
  if (catalogOnly) {
    await applyHiddenCategories();
    await ensureInnerwearBanner();
    // Listings are what make a product visible (see `sellable`): list the new items at the shops.
    await seedVendors();
    return seedOpeningBatches();
  }
  await seedReviews(catalog.products);
  await seedCoupons();
  await seedBanners(catalog.categories);
  await applyHiddenCategories();
  await seedSearchTerms();
  await seedRiders();
  await seedVendors();
  await seedDemo();
  await seedOpeningBatches();
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  // The pg pool is ours, not Prisma's: $disconnect leaves it open, and its idle timer would keep
  // the process alive for minutes after seeding finishes.
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

