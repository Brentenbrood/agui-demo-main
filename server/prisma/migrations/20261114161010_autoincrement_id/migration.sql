-- Product-ids worden numeriek en auto-increment (1, 2, 3, ...).
-- De tabel wordt leeggemaakt; de seed vult hem daarna opnieuw met de ids uit src/data/products.ts.
DELETE FROM "products";

-- DropIndex
DROP INDEX "products_position_key";

-- AlterTable
ALTER TABLE "products" DROP CONSTRAINT "products_pkey",
DROP COLUMN "position",
DROP COLUMN "id",
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");
