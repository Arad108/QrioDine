-- Staff can take an order without a QR code. Expand-only: code built against 0003 keeps working
-- until the first such order, which older code cannot read as having no QR code.
--
-- Rollback (fails once staff have taken orders):
--   ALTER TABLE "orders" DROP COLUMN "placed_by_id";
--   ALTER TABLE "orders" ALTER COLUMN "qr_code_id" SET NOT NULL;

ALTER TABLE "orders" ALTER COLUMN "qr_code_id" DROP NOT NULL;

ALTER TABLE "orders" ADD COLUMN "placed_by_id" UUID;
ALTER TABLE "orders" ADD CONSTRAINT "orders_placed_by_id_fkey" FOREIGN KEY ("placed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
