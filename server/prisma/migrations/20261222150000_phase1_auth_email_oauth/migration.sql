-- AlterTable: allow passwordless Google accounts, add Google OAuth ID and email verification timestamp
-- Existing rows intentionally remain email_verified_at = NULL so unverified accounts must verify at next sign-in.
ALTER TABLE "users"
  ALTER COLUMN "password_hash" DROP NOT NULL,
  ADD COLUMN "google_id" TEXT,
  ADD COLUMN "email_verified_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

-- CreateTable: hashed 6-digit email verification OTPs
CREATE TABLE "email_verification_otps" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_verification_otps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_verification_otps_user_id_created_at_idx" ON "email_verification_otps"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "email_verification_otps"
  ADD CONSTRAINT "email_verification_otps_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
