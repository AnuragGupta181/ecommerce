import type { VendorStatus } from "../../generated/prisma/client.js";
import type { VendorSignupInput } from "./vendors.schema.js";

export type NewVendor = VendorSignupInput & { status: VendorStatus; commissionBps?: number; subscriptionsEnabled?: boolean };
