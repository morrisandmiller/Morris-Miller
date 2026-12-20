CREATE TABLE "SaleEvent" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "discountPercent" INTEGER NOT NULL,
    "productIds" TEXT[] NOT NULL DEFAULT '{}',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaleEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SaleEvent_startAt_idx" ON "SaleEvent"("startAt");
CREATE INDEX "SaleEvent_endAt_idx" ON "SaleEvent"("endAt");
