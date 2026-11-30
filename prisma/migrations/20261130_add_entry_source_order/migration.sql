-- AlterTable: admin-set number of a piece in its source study (orders pieces of the same type in the Archive Explorer)
ALTER TABLE "LiteratureEntry" ADD COLUMN IF NOT EXISTS "sourceOrder" INTEGER;
