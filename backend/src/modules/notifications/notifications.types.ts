import type { DeliveryStatus, NotificationChannel } from "../../generated/prisma/client.js";
import type { PaginationQuery } from "../../shared/utils/pagination.js";

export type LogQuery = PaginationQuery & { status?: DeliveryStatus; channel?: NotificationChannel; orderId?: string };
