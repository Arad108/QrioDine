-- Licence keys unlock the restaurant software on each computer. Expand-only.
--
-- Rollback:
--   DROP TABLE "licensed_devices";
--   ALTER TABLE "access_keys" DROP COLUMN "max_devices";

ALTER TABLE "access_keys" ADD COLUMN "max_devices" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "access_keys" ADD CONSTRAINT "access_keys_max_devices_check" CHECK ("max_devices" BETWEEN 1 AND 500);

CREATE TABLE "licensed_devices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "activated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(6),
    CONSTRAINT "licensed_devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "licensed_devices_token_hash_key" ON "licensed_devices"("token_hash");
CREATE INDEX "idx_licensed_devices_restaurant_id" ON "licensed_devices"("restaurant_id");
ALTER TABLE "licensed_devices" ADD CONSTRAINT "licensed_devices_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
