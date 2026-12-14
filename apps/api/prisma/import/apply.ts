import { PrismaClient, SubscriptionStatus } from '@prisma/client';
import { generateQrToken } from '../../src/modules/qr-codes/qr-token.util';
import type { ImportResult } from './validate';

export interface ImportOutcome {
  restaurantId: string;
  categories: number;
  created: number;
  updated: number;
  hidden: number;
  tables: { name: string; qrPath: string }[];
}

/**
 * Makes the database match the validated files, in one transaction. Re-running is safe:
 * dishes match on category + name, existing QR codes are kept, and dishes no longer in
 * the file are hidden rather than deleted because old orders refer to them.
 */
export async function applyImport(
  prisma: PrismaClient,
  { restaurant, items }: ImportResult['data'],
  imageUrls: Map<string, string>,
): Promise<ImportOutcome> {
  return prisma.$transaction(
    async (tx) => {
      const { tables, slug, ...profile } = restaurant;
      const { id: restaurantId } = await tx.restaurant.upsert({
        where: { slug },
        create: { slug, ...profile, settings: { create: {} } },
        update: profile,
      });

      if (!(await tx.subscription.findFirst({ where: { restaurantId } }))) {
        const plan = await tx.subscriptionPlan.findFirstOrThrow({ where: { slug: 'standard' } });
        const trialEndsAt = new Date(Date.now() + plan.trialDays * 24 * 60 * 60 * 1000);
        await tx.subscription.create({
          data: { restaurantId, planId: plan.id, status: SubscriptionStatus.TRIAL, trialEndsAt },
        });
      }

      const categoryIds = new Map<string, string>();
      const keptItemIds: string[] = [];
      let created = 0;

      for (const [index, item] of items.entries()) {
        let categoryId = categoryIds.get(item.category);
        if (!categoryId) {
          const where = { restaurantId, name: item.category, deletedAt: null };
          const existing = await tx.menuCategory.findFirst({ where });
          const data = { sortOrder: item.categoryOrder, isActive: true };
          categoryId = existing
            ? (await tx.menuCategory.update({ where: { id: existing.id }, data })).id
            : (await tx.menuCategory.create({ data: { restaurantId, name: item.category, ...data } })).id;
          categoryIds.set(item.category, categoryId);
        }

        const data = {
          description: item.description,
          basePrice: item.price,
          isAvailable: item.isAvailable,
          dietaryType: item.dietaryType,
          imageUrl: item.image ? imageUrls.get(item.image.file) : null,
          featuredWeight: item.featuredWeight,
          isFeatured: item.featuredWeight > 1,
          sortOrder: index,
          isActive: true,
        };
        const existing = await tx.menuItem.findFirst({
          where: { restaurantId, categoryId, name: item.name, deletedAt: null },
        });
        if (existing) await tx.menuItem.update({ where: { id: existing.id }, data });
        const id =
          existing?.id ??
          (await tx.menuItem.create({ data: { restaurantId, categoryId, name: item.name, ...data } })).id;
        if (!existing) created += 1;
        keptItemIds.push(id);
      }

      const hidden = await tx.menuItem.updateMany({
        where: { restaurantId, id: { notIn: keptItemIds }, isActive: true },
        data: { isActive: false },
      });

      const tableResults: ImportOutcome['tables'] = [];
      for (const [sortOrder, name] of tables.entries()) {
        const table =
          (await tx.restaurantTable.findFirst({ where: { restaurantId, name, deletedAt: null } })) ??
          (await tx.restaurantTable.create({ data: { restaurantId, name, sortOrder } }));
        const qr =
          (await tx.qrCode.findFirst({ where: { tableId: table.id, isActive: true } })) ??
          (await tx.qrCode.create({
            data: { restaurantId, tableId: table.id, token: generateQrToken() },
          }));
        tableResults.push({ name, qrPath: `/q/${qr.token}` });
      }

      return {
        restaurantId,
        categories: categoryIds.size,
        created,
        updated: items.length - created,
        hidden: hidden.count,
        tables: tableResults,
      };
    },
    { timeout: 60_000 },
  );
}
