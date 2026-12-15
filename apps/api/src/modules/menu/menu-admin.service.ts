import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode } from '../../common/constants/error-codes';
import { conflict, notFound, unprocessable } from '../../common/utils/errors.util';
import { ACTIVE_RECORD_FILTER, BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  CreateCategoryDto,
  CreateItemDto,
  OptionGroupDto,
  UpdateCategoryDto,
  UpdateItemDto,
} from './dto/menu.dto';
import { ITEM_OPTIONS, MenuItemWithOptions, toOptionGroups } from './menu-options';

type Tx = Prisma.TransactionClient;
const DISPLAY_ORDER = [{ sortOrder: 'asc' as const }, { name: 'asc' as const }];

/** Menu editing for the restaurant dashboard. */
@Injectable()
export class MenuAdminService extends BaseRepository {
  constructor(
    prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
  ) {
    super(prisma);
  }

  /** The whole menu, including hidden and sold-out dishes. */
  async getMenu(restaurantId: string) {
    const where = this.buildTenantWhere(restaurantId, { ...ACTIVE_RECORD_FILTER });
    const [restaurant, categories, items] = await Promise.all([
      this.prisma.restaurant.findUniqueOrThrow({
        where: { id: restaurantId },
        select: { currency: true },
      }),
      this.prisma.menuCategory.findMany({ where, orderBy: DISPLAY_ORDER }),
      this.prisma.menuItem.findMany({ where, orderBy: DISPLAY_ORDER, include: ITEM_OPTIONS }),
    ]);
    return {
      currency: restaurant.currency,
      categories: categories.map(({ id, name, description, isActive }) => ({
        id,
        name,
        description,
        isActive,
        items: items.filter((item) => item.categoryId === id).map(toAdminItem),
      })),
    };
  }

  async createCategory(restaurantId: string, dto: CreateCategoryDto) {
    await this.assertCategoryNameFree(restaurantId, dto.name);
    const last = await this.prisma.menuCategory.aggregate({
      where: this.buildTenantWhere(restaurantId, { ...ACTIVE_RECORD_FILTER }),
      _max: { sortOrder: true },
    });
    const { id } = await this.prisma.menuCategory.create({
      data: {
        restaurantId,
        name: dto.name,
        description: dto.description,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    return { id };
  }

  async updateCategory(restaurantId: string, categoryId: string, dto: UpdateCategoryDto) {
    if (dto.name) await this.assertCategoryNameFree(restaurantId, dto.name, categoryId);
    const { count } = await this.prisma.menuCategory.updateMany({
      where: this.buildTenantWhere(restaurantId, { id: categoryId, ...ACTIVE_RECORD_FILTER }),
      data: { name: dto.name, description: dto.description, isActive: dto.isActive },
    });
    if (count === 0) throw notFound('Category');
    return { id: categoryId };
  }

  async deleteCategory(restaurantId: string, categoryId: string): Promise<void> {
    const dishes = await this.prisma.menuItem.count({
      where: this.buildTenantWhere(restaurantId, { categoryId, ...ACTIVE_RECORD_FILTER }),
    });
    if (dishes > 0) {
      throw conflict(`Move or delete the ${dishes} dishes in this category first`);
    }
    if (!(await this.scopedDelete('menuCategory', restaurantId, { id: categoryId }, { soft: true }))) {
      throw notFound('Category');
    }
  }

  async reorderCategories(restaurantId: string, ids: string[]): Promise<void> {
    await this.prisma.$transaction(
      ids.map((id, sortOrder) =>
        this.prisma.menuCategory.updateMany({
          where: this.buildTenantWhere(restaurantId, { id }),
          data: { sortOrder },
        }),
      ),
    );
  }

  async reorderItems(restaurantId: string, ids: string[]): Promise<void> {
    await this.prisma.$transaction(
      ids.map((id, sortOrder) =>
        this.prisma.menuItem.updateMany({
          where: this.buildTenantWhere(restaurantId, { id }),
          data: { sortOrder },
        }),
      ),
    );
  }

  async createItem(restaurantId: string, dto: CreateItemDto) {
    await this.assertCategory(restaurantId, dto.categoryId);
    const total = await this.prisma.menuItem.count({
      where: this.buildTenantWhere(restaurantId, { ...ACTIVE_RECORD_FILTER }),
    });
    await this.subscriptions.assertLimit(restaurantId, 'maxMenuItems', total + 1);
    const last = await this.prisma.menuItem.aggregate({
      where: this.buildTenantWhere(restaurantId, { ...ACTIVE_RECORD_FILTER }),
      _max: { sortOrder: true },
    });

    const id = await this.prisma.$transaction(async (tx) => {
      const item = await tx.menuItem.create({
        data: {
          restaurantId,
          categoryId: dto.categoryId,
          name: dto.name,
          basePrice: dto.price,
          description: dto.description,
          imageUrl: dto.imageUrl,
          dietaryType: dto.dietaryType,
          isAvailable: dto.isAvailable,
          isSpecial: dto.isSpecial,
          isActive: dto.isActive,
          featuredWeight: dto.featuredWeight,
          sortOrder: (last._max.sortOrder ?? -1) + 1,
        },
      });
      await this.saveOptions(tx, restaurantId, item.id, dto);
      return item.id;
    });
    return this.getItem(restaurantId, id);
  }

  async updateItem(restaurantId: string, itemId: string, dto: UpdateItemDto) {
    if (dto.categoryId) await this.assertCategory(restaurantId, dto.categoryId);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.menuItem.updateMany({
        where: this.buildTenantWhere(restaurantId, { id: itemId, ...ACTIVE_RECORD_FILTER }),
        data: {
          categoryId: dto.categoryId,
          name: dto.name,
          basePrice: dto.price,
          description: dto.description,
          imageUrl: dto.imageUrl,
          dietaryType: dto.dietaryType,
          isAvailable: dto.isAvailable,
          isSpecial: dto.isSpecial,
          isActive: dto.isActive,
          featuredWeight: dto.featuredWeight,
        },
      });
      if (count === 0) throw notFound('Dish');
      await this.saveOptions(tx, restaurantId, itemId, dto);
    });
    return this.getItem(restaurantId, itemId);
  }

  async setAvailability(restaurantId: string, itemId: string, isAvailable: boolean) {
    const { count } = await this.prisma.menuItem.updateMany({
      where: this.buildTenantWhere(restaurantId, { id: itemId, ...ACTIVE_RECORD_FILTER }),
      data: { isAvailable },
    });
    if (count === 0) throw notFound('Dish');
    return { id: itemId, isAvailable };
  }

  async deleteItem(restaurantId: string, itemId: string): Promise<void> {
    if (!(await this.scopedDelete('menuItem', restaurantId, { id: itemId }, { soft: true }))) {
      throw notFound('Dish');
    }
  }

  private async getItem(restaurantId: string, itemId: string) {
    const item = await this.prisma.menuItem.findFirst({
      where: this.buildTenantWhere(restaurantId, { id: itemId, ...ACTIVE_RECORD_FILTER }),
      include: ITEM_OPTIONS,
    });
    if (!item) throw notFound('Dish');
    return toAdminItem(item);
  }

  private async assertCategory(restaurantId: string, categoryId: string): Promise<void> {
    const category = await this.prisma.menuCategory.findFirst({
      where: this.buildTenantWhere(restaurantId, { id: categoryId, ...ACTIVE_RECORD_FILTER }),
      select: { id: true },
    });
    if (!category) throw notFound('Category');
  }

  private async assertCategoryNameFree(restaurantId: string, name: string, exceptId?: string) {
    const clash = await this.prisma.menuCategory.findFirst({
      where: this.buildTenantWhere(restaurantId, {
        ...ACTIVE_RECORD_FILTER,
        name: { equals: name, mode: 'insensitive' as const },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      }),
      select: { id: true },
    });
    if (clash) throw conflict(`There is already a category called "${name}"`);
  }

  /**
   * Makes the dish's choices match the form. Options removed from the form are hidden
   * rather than deleted, because past orders and reports refer to them.
   */
  private async saveOptions(
    tx: Tx,
    restaurantId: string,
    itemId: string,
    { variantGroups, addonGroups }: Pick<CreateItemDto, 'variantGroups' | 'addonGroups'>,
  ): Promise<void> {
    if (variantGroups) {
      variantGroups.forEach(assertSelectable);
      const mine = { restaurantId, itemId };
      await tx.variant.updateMany({ where: { restaurantId, group: mine }, data: { isActive: false } });
      await tx.variantGroup.updateMany({ where: mine, data: { isActive: false } });
      for (const [sortOrder, group] of variantGroups.entries()) {
        const data = { ...groupFields(group), sortOrder };
        const known = group.id
          ? await tx.variantGroup.findFirst({ where: { id: group.id, ...mine } })
          : null;
        const { id: groupId } = known
          ? await tx.variantGroup.update({ where: { id: known.id }, data })
          : await tx.variantGroup.create({ data: { ...mine, ...data } });
        for (const [index, option] of group.options.entries()) {
          const fields = { name: option.name, priceDelta: option.price, sortOrder: index, isActive: true };
          const { count } = option.id
            ? await tx.variant.updateMany({ where: { id: option.id, groupId, restaurantId }, data: fields })
            : { count: 0 };
          if (count === 0) await tx.variant.create({ data: { restaurantId, groupId, ...fields } });
        }
      }
    }

    if (addonGroups) {
      addonGroups.forEach(assertSelectable);
      const mine = { restaurantId, itemId };
      await tx.addon.updateMany({ where: { restaurantId, group: mine }, data: { isActive: false } });
      await tx.addonGroup.updateMany({ where: mine, data: { isActive: false } });
      for (const [sortOrder, group] of addonGroups.entries()) {
        const data = { ...groupFields(group), sortOrder };
        const known = group.id
          ? await tx.addonGroup.findFirst({ where: { id: group.id, ...mine } })
          : null;
        const { id: groupId } = known
          ? await tx.addonGroup.update({ where: { id: known.id }, data })
          : await tx.addonGroup.create({ data: { ...mine, ...data } });
        for (const [index, option] of group.options.entries()) {
          const fields = { name: option.name, price: option.price, sortOrder: index, isActive: true };
          const { count } = option.id
            ? await tx.addon.updateMany({ where: { id: option.id, groupId, restaurantId }, data: fields })
            : { count: 0 };
          if (count === 0) await tx.addon.create({ data: { restaurantId, groupId, ...fields } });
        }
      }
    }
  }
}

const groupFields = ({ name, minSelect, maxSelect }: OptionGroupDto) => ({
  name,
  minSelect,
  maxSelect,
  isRequired: minSelect > 0,
  isActive: true,
});

function assertSelectable(group: OptionGroupDto): void {
  if (group.minSelect > group.maxSelect || group.minSelect > group.options.length) {
    throw unprocessable(
      ErrorCode.VALIDATION_ERROR,
      `"${group.name}" asks guests to choose more options than they can`,
    );
  }
}

function toAdminItem(item: MenuItemWithOptions) {
  return {
    id: item.id,
    categoryId: item.categoryId,
    name: item.name,
    description: item.description,
    price: item.basePrice.toFixed(2),
    imageUrl: item.imageUrl,
    dietaryType: item.dietaryType,
    isAvailable: item.isAvailable,
    isSpecial: item.isSpecial,
    isActive: item.isActive,
    featuredWeight: item.featuredWeight,
    ...toOptionGroups(item),
  };
}
