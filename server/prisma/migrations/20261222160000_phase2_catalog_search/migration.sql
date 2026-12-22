-- AlterTable: add normalized ISBN-10, source marker, and genres metadata for goodbooks-10k catalog
ALTER TABLE "books"
  ADD COLUMN "isbn_10" TEXT,
  ADD COLUMN "source" TEXT NOT NULL DEFAULT 'curated',
  ADD COLUMN "genres" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "books_isbn_10_key" ON "books"("isbn_10");
CREATE INDEX "books_archived_title_idx" ON "books"("archived", "title");

-- Ensure pg_trgm extension and GIN trigram indexes for fast real-time partial search across 10k+ titles
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "books_isbn_trgm_idx" ON "books" USING GIN ("isbn" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "books_isbn_10_trgm_idx" ON "books" USING GIN ("isbn_10" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "books_genres_trgm_idx" ON "books" USING GIN ("genres" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "categories_name_trgm_idx" ON "categories" USING GIN ("name" gin_trgm_ops);
