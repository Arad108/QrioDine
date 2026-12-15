'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Badge,
  Empty,
  Form,
  formatMoney,
  Loaded,
  Modal,
  Page,
  TextareaField,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useLoad,
  useSession,
} from '@qriodine/ui/portal';
import { DIETARY, DishForm } from '@/components/DishForm';
import { photoUrl } from '@/lib/config';
import { Category, Dish, ME, Menu } from '@/lib/types';

export default function MenuPage() {
  const { isOwner } = useSession();
  const source = useLoad<Menu>(`${ME}/menu`);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ dish: Dish | null; categoryId: string } | null>(null);
  const [category, setCategory] = useState<Category | 'new' | null>(null);
  const text = search.trim().toLowerCase();
  const categories = source.data?.categories ?? [];

  return (
    <Page
      title="Menu"
      intro="Guests see changes the next time they open the menu."
      actions={
        isOwner && (
          <Button size="sm" variant="secondary" onClick={() => setCategory('new')}>
            Add category
          </Button>
        )
      }
    >
      <Loaded source={source}>
        {(menu) =>
          menu.categories.length === 0 ? (
            <Empty title="Your menu is empty">
              Start with a category such as Starters, then add dishes to it.
            </Empty>
          ) : (
            <>
              <div className="mb-6 max-w-sm">
                <TextField
                  label="Find a dish"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <div className="space-y-8">
                {menu.categories.map((entry, index) => {
                  const dishes = entry.items.filter(({ name }) => name.toLowerCase().includes(text));
                  if (text && dishes.length === 0) return null;
                  return (
                    <section key={entry.id}>
                      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <h2 className="font-heading text-lg font-semibold">{entry.name}</h2>
                        <span className="text-sm text-[var(--color-soft-gray)]">
                          {entry.items.length}
                        </span>
                        {!entry.isActive && <Badge tone="bad">Hidden</Badge>}
                        {isOwner && !text && (
                          <div className="ml-auto flex gap-1">
                            <MoveButtons
                              what={entry.name}
                              ids={menu.categories.map(({ id }) => id)}
                              index={index}
                              path={`${ME}/menu/categories/order`}
                              onSaved={source.reload}
                            />
                            <Button size="sm" variant="ghost" onClick={() => setCategory(entry)}>
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditing({ dish: null, categoryId: entry.id })}
                            >
                              Add dish
                            </Button>
                          </div>
                        )}
                      </div>
                      {dishes.length === 0 ? (
                        <p className="text-sm text-[var(--color-soft-gray)]">No dishes yet.</p>
                      ) : (
                        <ul className="divide-y divide-white/5 rounded-2xl bg-[var(--color-deep-navy)]">
                          {dishes.map((dish, place) => (
                            <DishRow
                              key={dish.id}
                              dish={dish}
                              currency={menu.currency}
                              onEdit={() => setEditing({ dish, categoryId: entry.id })}
                              onSaved={source.reload}
                              move={
                                !text && (
                                  <MoveButtons
                                    what={dish.name}
                                    ids={dishes.map(({ id }) => id)}
                                    index={place}
                                    path={`${ME}/menu/items/order`}
                                    onSaved={source.reload}
                                  />
                                )
                              }
                            />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )
        }
      </Loaded>
      {editing && (
        <DishForm
          {...editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={source.reload}
        />
      )}
      {category && (
        <CategoryForm
          category={category === 'new' ? null : category}
          onClose={() => setCategory(null)}
          onSaved={source.reload}
        />
      )}
    </Page>
  );
}

function DishRow({
  dish,
  currency,
  move,
  onEdit,
  onSaved,
}: {
  dish: Dish;
  currency: string;
  move: React.ReactNode;
  onEdit: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api, isOwner } = useSession();
  const { run, busy } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3 sm:flex-nowrap">
      <div className="flex min-w-0 flex-1 basis-60 items-center gap-4">
        {dish.imageUrl ? (
          <img
            src={photoUrl(dish.imageUrl)}
            alt=""
            loading="lazy"
            className="h-14 w-14 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/5 text-center text-[0.65rem] leading-tight text-[var(--color-soft-gray)]">
            No photo
          </span>
        )}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {dish.name}
            {!dish.isActive && <Badge tone="bad">Hidden</Badge>}
            {dish.isSpecial && <Badge tone="warn">Special</Badge>}
          </p>
          <p className="text-sm text-[var(--color-soft-gray)]">
            {formatMoney(dish.price, currency)}
            {dish.dietaryType && ` · ${DIETARY[dish.dietaryType]}`}
            {dish.variantGroups.length + dish.addonGroups.length > 0 && ' · has options'}
          </p>
        </div>
      </div>
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
        <Toggle
          label={dish.isAvailable ? 'Available' : 'Sold out'}
          checked={dish.isAvailable}
          disabled={busy}
          onChange={(isAvailable) =>
            void run(async () => {
              await api.patch(`${ME}/menu/items/${dish.id}/availability`, { isAvailable });
              await onSaved();
            })
          }
        />
        {isOwner && (
          <div className="flex gap-1">
            {move}
            <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${dish.name}`}>
              Edit
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function MoveButtons({
  what,
  ids,
  index,
  path,
  onSaved,
}: {
  what: string;
  ids: string[];
  index: number;
  path: string;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { run, busy } = useAction();
  const move = (by: 1 | -1) =>
    run(async () => {
      const next = [...ids];
      [next[index], next[index + by]] = [next[index + by]!, next[index]!];
      await api.put(path, { ids: next });
      await onSaved();
    });
  const style =
    'h-9 w-9 rounded-lg text-[var(--color-soft-gray)] hover:bg-white/5 hover:text-[var(--color-white)] disabled:opacity-25';
  return (
    <>
      <button
        type="button"
        className={style}
        disabled={busy || index === 0}
        aria-label={`Move ${what} up`}
        onClick={() => void move(-1)}
      >
        ↑
      </button>
      <button
        type="button"
        className={style}
        disabled={busy || index === ids.length - 1}
        aria-label={`Move ${what} down`}
        onClick={() => void move(1)}
      >
        ↓
      </button>
    </>
  );
}

function CategoryForm({
  category,
  onClose,
  onSaved,
}: {
  category: Category | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { confirm } = useFeedback();
  const { run, busy } = useAction();
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const url = `${ME}/menu/categories`;

  return (
    <Modal title={category ? 'Edit category' : 'Add category'} onClose={onClose}>
      <Form
        submitLabel="Save"
        onCancel={onClose}
        onSubmit={async () => {
          if (category) await api.patch(`${url}/${category.id}`, { name, description, isActive });
          else await api.post(url, { name, description });
          await onSaved();
          onClose();
        }}
      >
        <TextField
          label="Name"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <TextareaField
          label="Description (optional)"
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        {category && (
          <Toggle label="Show to guests" checked={isActive} onChange={setIsActive} />
        )}
      </Form>
      {category && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 !px-0 text-[#FF9B9B]"
          disabled={busy}
          onClick={async () => {
            const isSure = await confirm({
              title: `Delete ${category.name}?`,
              text: 'Only an empty category can be deleted.',
              action: 'Delete category',
            });
            if (!isSure) return;
            const isDeleted = await run(async () => {
              await api.delete(`${url}/${category.id}`);
              await onSaved();
            }, 'Category deleted');
            if (isDeleted) onClose();
          }}
        >
          Delete category
        </Button>
      )}
    </Modal>
  );
}
