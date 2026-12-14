-- QR experience vertical slice. Expand-only: code built against 0001 keeps working.
--
-- Rollback:
--   DROP INDEX "idx_qr_codes_one_active_per_table";
--   ALTER TABLE "menu_items" DROP COLUMN "featured_weight";
--   UPDATE "menu_items" SET "dietary_type" = 'veg' WHERE "dietary_type" IS NULL;  -- lossy: review first
--   ALTER TABLE "menu_items" ALTER COLUMN "dietary_type" SET DEFAULT 'veg', ALTER COLUMN "dietary_type" SET NOT NULL;

-- A table has at most one live QR. Fails loudly if existing data violates this.
CREATE UNIQUE INDEX "idx_qr_codes_one_active_per_table" ON "qr_codes"("table_id") WHERE "is_active" = true;

-- Unknown dietary status must stay unknown instead of silently becoming "veg".
ALTER TABLE "menu_items" ALTER COLUMN "dietary_type" DROP NOT NULL;
ALTER TABLE "menu_items" ALTER COLUMN "dietary_type" DROP DEFAULT;

-- Relative odds of a dish being chosen for the QR reveal.
ALTER TABLE "menu_items" ADD COLUMN "featured_weight" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_featured_weight_check" CHECK ("featured_weight" BETWEEN 0 AND 100);
