-- AlterTable: add ranking metrics, cover quality flag, and mature (18+) flag
ALTER TABLE "books"
  ADD COLUMN "average_rating" DOUBLE PRECISION,
  ADD COLUMN "ratings_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "quality_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "has_proper_cover" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mature" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex: fast mature-last sorting across catalog orders and filters
CREATE INDEX "books_mature_archived_quality_score_idx" ON "books"("mature", "archived", "quality_score");
CREATE INDEX "books_mature_quality_score_idx" ON "books"("mature", "quality_score");
