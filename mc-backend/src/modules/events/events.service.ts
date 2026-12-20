import type { SaleEvent } from "@prisma/client";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { CreateSaleEventInput } from "./events.schemas";

export interface SaleEventDto {
  id: string;
  title: string;
  posterUrl: string | null;
  discountPercent: number;
  productIds: string[];
  startAt: string;
  endAt: string;
  createdAt: string;
  updatedAt: string;
}

export function serializeSaleEvent(row: SaleEvent): SaleEventDto {
  return {
    id: row.id,
    title: row.title,
    posterUrl: row.posterUrl,
    discountPercent: row.discountPercent,
    productIds: row.productIds,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

export async function cleanupExpiredSaleEvents(): Promise<number> {
  const result = await prisma.saleEvent.deleteMany({
    where: { endAt: { lte: new Date() } }
  });
  return result.count;
}

export async function getActiveSaleEvents(
  client: Pick<typeof prisma, "saleEvent"> = prisma
): Promise<SaleEventDto[]> {
  const rows = await client.saleEvent.findMany({
    where: {
      startAt: { lte: new Date() },
      endAt: { gt: new Date() }
    },
    orderBy: [{ discountPercent: "desc" }, { createdAt: "desc" }]
  });
  return rows.map(serializeSaleEvent);
}

export function getBestActiveSaleEvent(
  events: SaleEventDto[],
  productId: string
): SaleEventDto | undefined {
  return events.find((event) => event.productIds.includes(productId));
}

export function getDiscountedPrice(
  originalPrice: number,
  discountPercent: number
): number {
  return Math.max(
    0,
    Math.round(originalPrice * (100 - discountPercent) / 100)
  );
}

export async function adminListSaleEvents(): Promise<SaleEventDto[]> {
  await cleanupExpiredSaleEvents();
  const rows = await prisma.saleEvent.findMany({
    orderBy: [{ startAt: "desc" }, { createdAt: "desc" }]
  });
  return rows.map(serializeSaleEvent);
}

export async function adminCreateSaleEvent(
  input: CreateSaleEventInput
): Promise<SaleEventDto> {
  const productIds = Array.from(new Set(input.productIds));
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true }
  });
  if (products.length !== productIds.length) {
    throw new HttpError(400, "One or more selected products were not found.");
  }

  const created = await prisma.saleEvent.create({
    data: {
      title: input.title,
      posterUrl: input.posterUrl,
      discountPercent: input.discountPercent,
      productIds,
      startAt: input.startAt,
      endAt: input.endAt
    }
  });
  return serializeSaleEvent(created);
}

export async function adminDeleteSaleEvent(id: string): Promise<void> {
  await prisma.saleEvent.delete({ where: { id } });
}
