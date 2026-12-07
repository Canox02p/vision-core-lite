-- Catálogo ligero de la página pública (armazones, lentes de sol, micas y lentes de contacto).

-- CreateEnum
CREATE TYPE "CatalogCategory" AS ENUM ('FRAME', 'SUNGLASSES', 'LENS', 'CONTACT_LENS');

-- CreateTable
CREATE TABLE "CatalogItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "CatalogCategory" NOT NULL,
    "brand" TEXT,
    "colors" TEXT[],
    "priceCents" INTEGER NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "inStock" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CatalogItem_active_category_idx" ON "CatalogItem"("active", "category");
