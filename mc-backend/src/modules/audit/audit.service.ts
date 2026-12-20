import type { ActivityEntity, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export interface AuditActor {
  id: string;
  name: string;
}

export type DbClient = PrismaClient | Prisma.TransactionClient;

export async function recordAuditLog(
  db: DbClient,
  actor: AuditActor,
  action: string,
  entity: ActivityEntity,
  entityId?: string,
  detail?: string
) {
  return db.activityLog.create({
    data: {
      adminId: actor.id,
      adminName: actor.name,
      action,
      entity,
      entityId: entityId ?? null,
      detail: detail ?? null
    }
  });
}

export async function listAuditLogs(limit = 500) {
  const rows = await prisma.activityLog.findMany({
    orderBy: { at: "desc" },
    take: Math.min(Math.max(1, limit), 500)
  });

  return rows.map((row) => ({
    id: row.id,
    at: row.at.toISOString(),
    adminId: row.adminId,
    adminName: row.adminName,
    action: row.action,
    entity: row.entity,
    ...(row.entityId ? { entityId: row.entityId } : {}),
    ...(row.detail ? { detail: row.detail } : {})
  }));
}
