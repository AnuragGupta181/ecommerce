import type { Prisma, Role } from "../../generated/prisma/client.js";
import type { PaginationQuery } from "../../shared/utils/pagination.js";

export type AuditActor = { id: string; role: Role; vendorId?: string };

export type AuditEntry = {
  action: string;
  entity: string;
  entityId?: string;
  /** Target vendor, so a vendor's history can be filtered even when an admin acted. */
  vendorId?: string | null;
  data?: Prisma.InputJsonValue;
};

export type AuditQuery = PaginationQuery & { vendorId?: string; actorId?: string; entity?: string; from?: Date; to?: Date };
