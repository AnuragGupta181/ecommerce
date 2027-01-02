import { SOLD_STATUSES } from "../orders/order-status.js";
import { returnedFrom } from "../returns/returned-totals.js";
import type { Prisma, VendorStatus } from "../../generated/prisma/client.js";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";
import { hashPassword } from "../../shared/utils/password.js";
import { toE164 } from "../../shared/utils/phone.js";
import { cacheKeys } from "../../infra/cache/cache-keys.js";
import { bumpVersion, cached } from "../../infra/cache/cached.js";
import { markRevoked } from "../../infra/cache/revocation.js";
import { prisma, type Db } from "../../infra/db/prisma.js";
import { slugify } from "../../shared/utils/slug.js";
import { uniqueSlug } from "../../shared/utils/unique-slug.js";
import { inBackground, sendNotice } from "../../integrations/notify/index.js";
import { emails } from "../../integrations/notify/templates.js";
import { audit } from "../audit/audit.service.js";
import type { AuditActor } from "../audit/audit.types.js";
import { createBranchFor } from "../branches/branch.service.js";
import type { Point } from "../geo/geo.types.js";
import { assertGstReady } from "../gst/gst.service.js";
import { describeShop, offerBranchSelect } from "../listings/offers.service.js";
import { getSettings } from "../settings/settings.service.js";
import type { AdminCreateVendorInput, AdminVendorUpdate, StaffInput, VendorListQuery, VendorProfileUpdate, VendorSignupInput, VendorStatusAction } from "./vendors.schema.js";
import type { NewVendor } from "./vendors.types.js";

const vendorSlugTaken = async (slug: string) => (await prisma.vendor.count({ where: { slug } })) > 0;

async function assertLoginFree(db: Db, email: string, phone: string) {
  const clash = await db.user.findFirst({ where: { OR: [{ email }, { phone }] }, select: { email: true } });
  if (clash) throw AppError.conflict(clash.email === email ? "An account with this email already exists" : "An account with this phone number already exists");
}

async function createVendorWithOwner(input: NewVendor, actor: AuditActor | null) {
  const ownerEmail = input.owner.email;
  const ownerPhone = toE164(input.owner.phone);
  const slug = await uniqueSlug(slugify(input.shop.shopName), vendorSlugTaken);
  const passwordHash = await hashPassword(input.owner.password);

  const created = await prisma.$transaction(async (tx) => {
    await assertLoginFree(tx, ownerEmail, ownerPhone);
    const vendor = await tx.vendor.create({
      data: {
        ...input.shop,
        phone: toE164(input.shop.phone),
        slug,
        status: input.status,
        commissionBps: input.commissionBps,
        subscriptionsEnabled: input.subscriptionsEnabled,
        approvedAt: input.status === "APPROVED" ? new Date() : null,
      },
    });
    await tx.user.create({
      data: { name: input.owner.name, email: ownerEmail, phone: ownerPhone, passwordHash, role: "VENDOR", vendorId: vendor.id, vendorRole: "OWNER" },
    });
    await createBranchFor(tx, vendor.id, slug, input.branch);
    await audit(tx, actor, { action: "vendor.create", entity: "vendor", entityId: vendor.id, vendorId: vendor.id, data: { status: input.status } });
    return vendor;
  });
  if (created.status === "APPROVED") await bumpVersion("shops");
  return created;
}

/** Self-service signup: the shop waits for the admin's approval before customers can see it. */
export async function signupVendor(input: VendorSignupInput) {
  const vendor = await createVendorWithOwner({ ...input, status: "PENDING" }, null);
  inBackground(async () => {
    const settings = await getSettings();
    await sendNotice({
      recipientType: "ADMIN",
      to: settings.adminEmail,
      email: emails.shops.vendorSignupAdmin({ shopName: vendor.shopName, ownerName: input.owner.name, ownerPhone: input.owner.phone, address: vendor.address }, `${env.PORTAL_URL}/vendors/${vendor.id}`),
    });
    await sendNotice({ recipientType: "VENDOR", to: input.owner.email, email: emails.shops.vendorSignupReceived(vendor.shopName) });
  });
  return { id: vendor.id, slug: vendor.slug, shopName: vendor.shopName, status: vendor.status };
}

export async function adminCreateVendor(input: AdminCreateVendorInput, actor: AuditActor) {
  assertGstReady({ gstScheme: input.shop.gstScheme ?? "UNREGISTERED", gstin: input.shop.gstin ?? null, gstEnrolmentNo: input.shop.gstEnrolmentNo ?? null });
  const vendor = await createVendorWithOwner({ ...input, status: "APPROVED" }, actor);
  inBackground(() => sendNotice({ recipientType: "VENDOR", to: input.owner.email, email: emails.shops.vendorStatus("approve", vendor.shopName, null, env.PORTAL_URL) }));
  return getVendorAdmin(vendor.id);
}

// ───────────────────────── vendor self-service ─────────────────────────

export async function getVendorProfile(vendorId: string) {
  const vendor = await prisma.vendor.findUnique({
    where: { id: vendorId },
    include: { branches: { select: offerBranchSelect, orderBy: { createdAt: "asc" } } },
  });
  if (!vendor) throw AppError.notFound("Vendor");
  // The PIN hash and its lock state never leave the server.
  const { branches, ownerPinHash, pinFailedCount: _tries, pinLockedUntil: _lock, ...profile } = vendor;
  return { ...profile, pinSet: ownerPinHash !== null, branches: branches.map((branch) => describeShop(branch, null)) };
}

export async function updateVendorProfile(vendorId: string, input: VendorProfileUpdate, actor: AuditActor) {
  // Staff limits are the owner's to set, or staff could lift their own.
  if ((input.staffMaxDiscountBps !== undefined || input.counterReturnDays !== undefined) && actor.role === "VENDOR" && !(await isOwner(actor.id, vendorId))) {
    throw AppError.forbidden("Only the owner can change staff limits");
  }
  await prisma.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id: vendorId }, data: { ...input, phone: input.phone ? toE164(input.phone) : undefined } });
    await audit(tx, actor, { action: "vendor.profile", entity: "vendor", entityId: vendorId, vendorId, data: input });
  });
  // Shop name and logo appear in the cached shop list.
  await bumpVersion("shops");
  return getVendorProfile(vendorId);
}

/** Approved vendors can trade; pending ones can set up their shop; rejected and suspended ones cannot act. */
export async function assertVendorCanTrade(vendorId: string) {
  // Checked on every vendor write. Staleness: a status change bites within seconds via the version bump, 60 s at worst.
  const vendor = await cached(
    cacheKeys.data("vendor-status", vendorId),
    { ttlSeconds: 60, l1Seconds: 5, versions: [`vendor:${vendorId}`] },
    () => prisma.vendor.findUnique({ where: { id: vendorId }, select: { status: true } }),
  );
  if (!vendor) throw AppError.notFound("Vendor");
  if (vendor.status === "SUSPENDED") throw AppError.forbidden("Your shop is suspended. Contact the platform admin.");
  if (vendor.status === "REJECTED") throw AppError.forbidden("Your shop application was not approved.");
  return vendor;
}

// ───────────────────────── staff ─────────────────────────

export async function listStaff(vendorId: string) {
  return prisma.user.findMany({
    where: { vendorId },
    orderBy: [{ vendorRole: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, email: true, phone: true, vendorRole: true, isBlocked: true, createdAt: true },
  });
}

export async function addStaff(vendorId: string, input: StaffInput, actor: AuditActor) {
  if (!(await isOwner(actor.id, vendorId))) throw AppError.forbidden("Only the shop owner can add staff");
  const phone = toE164(input.phone);
  const passwordHash = await hashPassword(input.password);
  return prisma.$transaction(async (tx) => {
    await assertLoginFree(tx, input.email, phone);
    const user = await tx.user.create({
      data: { name: input.name, email: input.email, phone, passwordHash, role: "VENDOR", vendorId, vendorRole: "STAFF" },
      select: { id: true, name: true, email: true, phone: true, vendorRole: true },
    });
    await audit(tx, actor, { action: "vendor.staff.add", entity: "user", entityId: user.id, vendorId });
    return user;
  });
}

export async function removeStaff(vendorId: string, userId: string, actor: AuditActor) {
  if (!(await isOwner(actor.id, vendorId))) throw AppError.forbidden("Only the shop owner can remove staff");
  const staff = await prisma.user.findFirst({ where: { id: userId, vendorId, vendorRole: "STAFF" } });
  if (!staff) throw AppError.notFound("Staff member");
  await prisma.$transaction(async (tx) => {
    // Blocking keeps their history intact and ends every session.
    await tx.user.update({ where: { id: userId }, data: { isBlocked: true } });
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, actor, { action: "vendor.staff.remove", entity: "user", entityId: userId, vendorId });
  });
  await markRevoked(userId);
}

async function isOwner(userId: string, vendorId: string) {
  return (await prisma.user.count({ where: { id: userId, vendorId, vendorRole: "OWNER" } })) > 0;
}

// ───────────────────────── admin ─────────────────────────

export async function listVendorsAdmin(query: VendorListQuery) {
  const and: Prisma.VendorWhereInput[] = [];
  if (query.status) and.push({ status: query.status });
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" as const };
    and.push({ OR: [{ shopName: contains }, { email: contains }, { phone: { contains: query.q } }] });
  }
  const where: Prisma.VendorWhereInput = { AND: and };
  const [rows, total] = await Promise.all([
    prisma.vendor.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      ...toSkipTake(query),
      include: { _count: { select: { branches: true, orders: true, plans: true } } },
    }),
    prisma.vendor.count({ where }),
  ]);
  return {
    items: rows.map(({ _count, ownerPinHash: _pin, pinFailedCount: _tries, pinLockedUntil: _lock, ...vendor }) => ({ ...vendor, branchCount: _count.branches, orderCount: _count.orders, planCount: _count.plans })),
    meta: pageMeta(query, total),
  };
}

export async function getVendorAdmin(id: string) {
  const vendor = await prisma.vendor.findUnique({
    where: { id },
    include: {
      branches: { select: { ...offerBranchSelect, address: true, city: true } },
      members: { select: { id: true, name: true, email: true, phone: true, vendorRole: true, isBlocked: true } },
    },
  });
  if (!vendor) throw AppError.notFound("Vendor");
  const [orders, delivered, listings, openTickets, returned] = await Promise.all([
    prisma.order.count({ where: { vendorId: id } }),
    prisma.order.aggregate({ where: { vendorId: id, status: { in: SOLD_STATUSES } }, _sum: { itemsTotal: true, commissionAmount: true, vendorEarning: true } }),
    prisma.branchVariantStock.count({ where: { branch: { vendorId: id } } }),
    prisma.ticket.count({ where: { vendorId: id, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    returnedFrom({ vendorId: id, status: { in: SOLD_STATUSES } }),
  ]);
  const { branches, ownerPinHash, pinFailedCount: _tries, pinLockedUntil: _lock, ...rest } = vendor;
  return {
    ...rest,
    pinSet: ownerPinHash !== null,
    branches: branches.map((branch) => ({ ...describeShop(branch, null), address: branch.address, city: branch.city, lat: branch.lat, lng: branch.lng })),
    stats: {
      orders,
      listings,
      openTickets,
      deliveredSales: (delivered._sum.itemsTotal ?? 0) - returned.goods,
      commissionEarned: (delivered._sum.commissionAmount ?? 0) - returned.commission,
      vendorEarnings: (delivered._sum.vendorEarning ?? 0) - (returned.goods - returned.commission),
    },
  };
}

export async function updateVendorAdmin(id: string, input: AdminVendorUpdate, actor: AuditActor) {
  const before = await prisma.vendor.findUnique({ where: { id }, select: { commissionBps: true } });
  if (!before) throw AppError.notFound("Vendor");
  await prisma.$transaction(async (tx) => {
    await tx.vendor.update({ where: { id }, data: { ...input, phone: input.phone ? toE164(input.phone) : undefined } });
    await audit(tx, actor, {
      action: input.commissionBps !== undefined && input.commissionBps !== before.commissionBps ? "vendor.commission" : "vendor.update",
      entity: "vendor",
      entityId: id,
      vendorId: id,
      data: { ...input, previousCommissionBps: before.commissionBps },
    });
  });
  await bumpVersion("shops");
  return getVendorAdmin(id);
}

const nextStatus: Record<VendorStatusAction["action"], { from: VendorStatus[]; to: VendorStatus }> = {
  approve: { from: ["PENDING", "REJECTED"], to: "APPROVED" },
  reject: { from: ["PENDING"], to: "REJECTED" },
  suspend: { from: ["APPROVED"], to: "SUSPENDED" },
  reactivate: { from: ["SUSPENDED"], to: "APPROVED" },
};

export async function setVendorStatus(id: string, { action, reason }: VendorStatusAction, actor: AuditActor) {
  const vendor = await prisma.vendor.findUnique({ where: { id }, select: { status: true, shopName: true, email: true, gstScheme: true, gstin: true, gstEnrolmentNo: true } });
  if (!vendor) throw AppError.notFound("Vendor");
  const rule = nextStatus[action];
  if (!rule.from.includes(vendor.status)) throw new AppError("INVALID_TRANSITION", `A ${vendor.status.toLowerCase()} shop cannot be ${action}d`);
  if ((action === "reject" || action === "suspend") && !reason) throw AppError.badRequest("Give a reason; the vendor will see it");

  if (action === "approve") assertGstReady(vendor);

  await prisma.$transaction(async (tx) => {
    await tx.vendor.update({
      where: { id },
      data: {
        status: rule.to,
        rejectionReason: action === "reject" || action === "suspend" ? reason : null,
        approvedAt: rule.to === "APPROVED" ? new Date() : undefined,
      },
    });
    await audit(tx, actor, { action: `vendor.${action}`, entity: "vendor", entityId: id, vendorId: id, data: { from: vendor.status, to: rule.to, reason: reason ?? null } });
  });
  // Status decides both what the vendor may do and whether shoppers see the shop.
  await bumpVersion(`vendor:${id}`, "shops");

  inBackground(() => sendNotice({ recipientType: "VENDOR", to: vendor.email, email: emails.shops.vendorStatus(action, vendor.shopName, reason, env.PORTAL_URL) }));
  return getVendorAdmin(id);
}

// ───────────────────────── public shop page ─────────────────────────

export async function getShop(slug: string, point: Point | null) {
  const vendor = await prisma.vendor.findFirst({
    where: { slug, status: "APPROVED" },
    select: {
      id: true,
      slug: true,
      shopName: true,
      description: true,
      logoUrl: true,
      phone: true,
      address: true,
      subscriptionsEnabled: true,
      branches: { where: { isActive: true }, select: { ...offerBranchSelect, address: true, city: true, state: true, pincode: true } },
      _count: { select: { plans: { where: { isActive: true } } } },
    },
  });
  if (!vendor) throw AppError.notFound("Shop");
  const { branches, _count, ...shop } = vendor;
  const [listingCount, ratings, membershipPlans] = await Promise.all([
    prisma.branchVariantStock.count({ where: { isAvailable: true, branch: { vendorId: vendor.id, isActive: true } } }),
    prisma.order.count({ where: { vendorId: vendor.id, status: "DELIVERED" } }),
    // What a customer can buy at the counter; the shop's own members and balances stay private.
    prisma.membershipPlan.findMany({ where: { vendorId: vendor.id, isActive: true }, orderBy: { deposit: "asc" }, select: { id: true, name: true, deposit: true, bonus: true, durationDays: true } }),
  ]);
  return {
    ...shop,
    // Where to go: for the address, the map and directions on the shop page.
    branches: branches
      .map((branch) => ({ ...describeShop(branch, point), address: branch.address, city: branch.city, state: branch.state, pincode: branch.pincode, lat: branch.lat, lng: branch.lng }))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0)),
    listingCount,
    deliveredOrders: ratings,
    planCount: _count.plans,
    membershipPlans,
  };
}
