import { prisma } from "../../lib/prisma";
import type { AuthenticatedUser } from "../../middleware/auth";
import type { RecordVisitInput } from "./stats.schemas";

export interface LiveStatsDto {
  totalVisits: number;
  uniqueVisitors: number;
  memberVisits: number;
  activeNow: number;
  registeredMembers: number;
  totalOrders: number;
  totalReviews: number;
  averageRating: number;
  updatedAt: string;
}

const ACTIVE_WINDOW_MS = 5 * 60 * 1000;

export async function getLiveStats(): Promise<LiveStatsDto> {
  const activeSince = new Date(Date.now() - ACTIVE_WINDOW_MS);

  const siteStats = await prisma.siteStats.findUnique({ where: { id: "default" } });
  const activeNow = await prisma.siteVisitor.count({
    where: { lastSeenAt: { gte: activeSince } }
  });
  const registeredMembers = await prisma.user.count({ where: { role: "customer" } });
  const totalOrders = await prisma.order.count({ where: { status: { not: "cancelled" } } });
  const reviewAgg = await prisma.review.aggregate({
    where: { published: true },
    _count: { _all: true },
    _avg: { rating: true }
  });

  const totalReviews = reviewAgg._count._all;
  const averageRating =
    totalReviews > 0 && reviewAgg._avg.rating !== null
      ? Math.round(reviewAgg._avg.rating * 10) / 10
      : 0;

  return {
    totalVisits: siteStats?.totalVisits ?? 0,
    uniqueVisitors: siteStats?.uniqueVisitors ?? 0,
    memberVisits: siteStats?.memberVisits ?? 0,
    activeNow,
    registeredMembers,
    totalOrders,
    totalReviews,
    averageRating,
    updatedAt: new Date().toISOString()
  };
}

const STATS_TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 };

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

async function applySiteVisit(
  input: RecordVisitInput,
  now: Date,
  user?: AuthenticatedUser
): Promise<void> {
  const isMember = Boolean(user);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.siteVisitor.findUnique({
      where: { visitorId: input.visitorId }
    });

    if (!existing) {
      await tx.siteVisitor.create({
        data: {
          visitorId: input.visitorId,
          lastUserId: user?.id ?? null,
          visitCount: 1,
          firstVisitedAt: now,
          lastSeenAt: now
        }
      });

      await tx.siteStats.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          totalVisits: 1,
          uniqueVisitors: 1,
          memberVisits: isMember ? 1 : 0
        },
        update: {
          totalVisits: { increment: 1 },
          uniqueVisitors: { increment: 1 },
          ...(isMember ? { memberVisits: { increment: 1 } } : {})
        }
      });
      return;
    }

    const countVisit = Boolean(input.isNewSession);
    const countMemberVisit = Boolean(isMember && (input.isNewSession || input.isMemberLogin));

    await tx.siteVisitor.update({
      where: { visitorId: input.visitorId },
      data: {
        lastSeenAt: now,
        ...(user ? { lastUserId: user.id } : {}),
        ...(countVisit ? { visitCount: { increment: 1 } } : {})
      }
    });

    if (countVisit || countMemberVisit) {
      await tx.siteStats.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          totalVisits: countVisit ? 1 : 0,
          uniqueVisitors: 1,
          memberVisits: countMemberVisit ? 1 : 0
        },
        update: {
          ...(countVisit ? { totalVisits: { increment: 1 } } : {}),
          ...(countMemberVisit ? { memberVisits: { increment: 1 } } : {})
        }
      });
    }
  }, STATS_TX_OPTIONS);
}

export async function recordSiteVisit(
  input: RecordVisitInput,
  user?: AuthenticatedUser
): Promise<LiveStatsDto> {
  const now = new Date();

  try {
    await applySiteVisit(input, now, user);
  } catch (err) {
    // Retry once if a parallel request inserted the same visitorId concurrently.
    if (!isPrismaUniqueError(err)) {
      throw err;
    }
    await applySiteVisit(input, now, user);
  }

  return getLiveStats();
}
