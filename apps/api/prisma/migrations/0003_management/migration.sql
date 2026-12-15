-- Dashboard, ordering and admin. Expand-only: code built against 0002 keeps working.
--
-- Rollback:
--   DROP TABLE "media_assets"; DROP TABLE "order_counters";
--   ALTER TABLE "access_keys" DROP COLUMN "duration_days";
--   DROP INDEX "orders_restaurant_id_order_number_key";
--   CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");  -- fails once two restaurants share a number

-- Order numbers restart daily in each restaurant, so they are only unique within one.
DROP INDEX "orders_order_number_key";
CREATE UNIQUE INDEX "orders_restaurant_id_order_number_key" ON "orders"("restaurant_id", "order_number");

CREATE TABLE "order_counters" (
    "restaurant_id" UUID NOT NULL,
    "day" CHAR(8) NOT NULL,
    "last_number" INTEGER NOT NULL,
    CONSTRAINT "order_counters_pkey" PRIMARY KEY ("restaurant_id", "day")
);
ALTER TABLE "order_counters" ADD CONSTRAINT "order_counters_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "media_assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurant_id" UUID NOT NULL,
    "content_type" VARCHAR(50) NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_media_assets_restaurant_id" ON "media_assets"("restaurant_id");
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "access_keys" ADD COLUMN "duration_days" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "access_keys" ADD CONSTRAINT "access_keys_duration_days_check" CHECK ("duration_days" BETWEEN 1 AND 3660);
