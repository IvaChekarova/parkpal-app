-- DropForeignKey
ALTER TABLE "parking_locations" DROP CONSTRAINT "parking_locations_ownerId_fkey";

-- AlterTable
ALTER TABLE "parking_locations" ADD COLUMN     "availableSpots" INTEGER,
ALTER COLUMN "ownerId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "parking_locations" ADD CONSTRAINT "parking_locations_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
