import type { Prisma } from "../../generated/prisma/client.js";

import { pageMeta, toSkipTake } from "../../shared/utils/pagination.js";

import { prisma, type Db } from "../../infra/db/prisma.js";
import type { AuditActor, AuditEntry, AuditQuery } from "./audit.types.js";

/** Records who did what. Call inside the business transaction so the log matches what committed. */
export async function audit(db: Db, actor: AuditActor | null, entry: AuditEntry) {
  await db.auditLog.create({
    data: {
      actorId: actor?.id,
      actorRole: actor?.role,
      vendorId: entry.vendorId ?? actor?.vendorId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      data: entry.data,
    },
  });
}

export async function listAudit(query: AuditQuery) {
  const where: Prisma.AuditLogWhereInput = {
    vendorId: query.vendorId,
    actorId: query.actorId,
    entity: query.entity,
    createdAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toSkipTake(query),
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { items: rows, meta: pageMeta(query, total) };
}
