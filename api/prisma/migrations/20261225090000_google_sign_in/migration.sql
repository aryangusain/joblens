-- Fails if any users exist, because they have no Google id to fill in. That is
-- intended: accounts made with a password have to be removed on purpose first.

-- AlterTable
ALTER TABLE "users" DROP COLUMN "password_hash",
ADD COLUMN     "google_id" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");
