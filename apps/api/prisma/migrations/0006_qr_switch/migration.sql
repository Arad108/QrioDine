-- Turns a table's QR code off and on again without replacing the printed code. Expand-only.
--
-- Rollback: ALTER TABLE "tables" DROP COLUMN "qr_enabled";

ALTER TABLE "tables" ADD COLUMN "qr_enabled" BOOLEAN NOT NULL DEFAULT true;
