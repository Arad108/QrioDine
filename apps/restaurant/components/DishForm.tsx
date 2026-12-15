'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import {
  Form,
  messageOf,
  Modal,
  SelectField,
  TextareaField,
  TextField,
  Toggle,
  useAction,
  useFeedback,
  useSession,
} from '@qriodine/ui/portal';
import { photoUrl } from '@/lib/config';
import { shrinkPhoto } from '@/lib/photo';
import { Category, DietaryType, Dish, ME, OptionGroup } from '@/lib/types';

export const DIETARY: Record<DietaryType, string> = {
  veg: 'Veg',
  non_veg: 'Non-veg',
  vegan: 'Vegan',
  egg: 'Egg',
};

const replaceAt = <T,>(list: T[], index: number, value: T) =>
  list.map((entry, position) => (position === index ? value : entry));
const removeAt = <T,>(list: T[], index: number) => list.filter((_, position) => position !== index);

export function DishForm({
  dish,
  categoryId,
  categories,
  onClose,
  onSaved,
}: {
  dish: Dish | null;
  categoryId: string;
  categories: Category[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { api } = useSession();
  const { confirm, toast } = useFeedback();
  const { run, busy } = useAction();
  const [form, setForm] = useState({
    categoryId,
    name: dish?.name ?? '',
    price: dish?.price.replace(/\.00$/, '') ?? '',
    description: dish?.description ?? '',
    imageUrl: dish?.imageUrl ?? null,
    dietaryType: dish?.dietaryType ?? null,
    isAvailable: dish?.isAvailable ?? true,
    isSpecial: dish?.isSpecial ?? false,
    isActive: dish?.isActive ?? true,
    featuredWeight: dish?.featuredWeight ?? 0,
    variantGroups: dish?.variantGroups ?? [],
    addonGroups: dish?.addonGroups ?? [],
  });
  const set = (change: Partial<typeof form>) => setForm((old) => ({ ...old, ...change }));
  const url = `${ME}/menu/items`;

  return (
    <Modal title={dish ? 'Edit dish' : 'Add dish'} width="42rem" onClose={onClose}>
      <Form
        submitLabel="Save dish"
        onCancel={onClose}
        onSubmit={async () => {
          if (dish) await api.patch(`${url}/${dish.id}`, form);
          else await api.post(url, form);
          await onSaved();
          toast('Dish saved');
          onClose();
        }}
      >
        <PhotoField imageUrl={form.imageUrl} onChange={(imageUrl) => set({ imageUrl })} />
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="flex-[2]">
            <TextField
              label="Name"
              required
              maxLength={255}
              value={form.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </div>
          <PriceField label="Price" value={form.price} onChange={(price) => set({ price })} />
        </div>
        <TextareaField
          label="Description (optional)"
          maxLength={1000}
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
        <div className="flex flex-col gap-4 sm:flex-row">
          <SelectField
            label="Category"
            value={form.categoryId}
            onChange={(event) => set({ categoryId: event.target.value })}
            options={categories.map(({ id, name }) => ({ value: id, label: name }))}
          />
          <SelectField
            label="Food type"
            value={form.dietaryType ?? ''}
            onChange={(event) => set({ dietaryType: (event.target.value || null) as DietaryType | null })}
            options={[
              { value: '', label: 'Not stated' },
              ...Object.entries(DIETARY).map(([value, label]) => ({ value, label })),
            ]}
          />
        </div>
        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <Toggle
            label="Available"
            hint="Turn off when it is sold out."
            checked={form.isAvailable}
            onChange={(isAvailable) => set({ isAvailable })}
          />
          <Toggle
            label="Show on the menu"
            hint="Turn off to hide it completely."
            checked={form.isActive}
            onChange={(isActive) => set({ isActive })}
          />
          <Toggle
            label="Today’s special"
            checked={form.isSpecial}
            onChange={(isSpecial) => set({ isSpecial })}
          />
          <Toggle
            label="Star of the QR opening"
            hint="Guests may see this dish fly in when they scan. It needs a photo."
            checked={form.featuredWeight > 0}
            onChange={(isStar) => set({ featuredWeight: isStar ? 10 : 0 })}
          />
        </div>
        <Groups
          title="Choices"
          hint="For sizes or styles, such as Half and Full. Prices are added to the dish price."
          addLabel="Add a choice"
          blank={{ name: '', minSelect: 1, maxSelect: 1, options: [{ name: '', price: '0' }] }}
          groups={form.variantGroups}
          onChange={(variantGroups) => set({ variantGroups })}
        />
        <Groups
          title="Extras"
          hint="For add-ons a guest may want, such as extra cheese."
          addLabel="Add extras"
          blank={{ name: 'Extras', minSelect: 0, maxSelect: 1, options: [{ name: '', price: '0' }] }}
          groups={form.addonGroups}
          onChange={(addonGroups) => set({ addonGroups })}
        />
      </Form>
      {dish && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 !px-0 text-[#FF9B9B]"
          disabled={busy}
          onClick={async () => {
            const isSure = await confirm({
              title: `Delete ${dish.name}?`,
              text: 'It disappears from the menu. Past orders keep it.',
              action: 'Delete dish',
            });
            if (!isSure) return;
            const isDeleted = await run(async () => {
              await api.delete(`${url}/${dish.id}`);
              await onSaved();
            }, 'Dish deleted');
            if (isDeleted) onClose();
          }}
        >
          Delete dish
        </Button>
      )}
    </Modal>
  );
}

const PriceField = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) => (
  <TextField
    label={label}
    required
    inputMode="decimal"
    pattern="\d{1,7}(\.\d{1,2})?"
    title="A price such as 120 or 120.50"
    value={value}
    onChange={(event) => onChange(event.target.value)}
  />
);

function PhotoField({
  imageUrl,
  onChange,
}: {
  imageUrl: string | null;
  onChange: (url: string | null) => void;
}) {
  const { api } = useSession();
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  async function choose(file: File | undefined) {
    if (!file) return;
    setState({ busy: true, error: null });
    try {
      onChange((await api.upload(`${ME}/media`, await shrinkPhoto(file))).url);
      setState({ busy: false, error: null });
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  }

  return (
    <div className="flex items-center gap-4">
      {imageUrl ? (
        <img
          src={photoUrl(imageUrl)}
          alt="Current photo"
          className="h-24 w-24 shrink-0 rounded-xl object-cover"
        />
      ) : (
        <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-white/5 text-sm text-[var(--color-soft-gray)]">
          No photo
        </span>
      )}
      <div className="space-y-2 text-sm">
        <label className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-[var(--color-qrio-teal)] px-4 font-medium text-[var(--color-qrio-teal)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-qrio-teal)]">
          {state.busy ? 'Uploading…' : imageUrl ? 'Change photo' : 'Add photo'}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={state.busy}
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
        {imageUrl && (
          <button
            type="button"
            className="ml-3 text-[var(--color-soft-gray)] underline"
            onClick={() => onChange(null)}
          >
            Remove
          </button>
        )}
        {state.error && (
          <p role="alert" className="text-[#FF9B9B]">
            {state.error}
          </p>
        )}
      </div>
    </div>
  );
}

function Groups({
  title,
  hint,
  addLabel,
  blank,
  groups,
  onChange,
}: {
  title: string;
  hint: string;
  addLabel: string;
  blank: OptionGroup;
  groups: OptionGroup[];
  onChange: (groups: OptionGroup[]) => void;
}) {
  return (
    <fieldset className="border-t border-white/10 pt-4">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-sm text-[var(--color-soft-gray)]">{hint}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="shrink-0"
          onClick={() => onChange([...groups, structuredClone(blank)])}
        >
          {addLabel}
        </Button>
      </div>
      {groups.map((group, index) => {
        const update = (change: Partial<OptionGroup>) =>
          onChange(replaceAt(groups, index, { ...group, ...change }));
        return (
          <div key={group.id ?? index} className="mt-4 space-y-3 rounded-xl bg-white/5 p-4">
            <div className="flex items-end gap-3">
              <TextField
                label="Name shown to guests"
                placeholder="Size"
                required
                maxLength={100}
                value={group.name}
                onChange={(event) => update({ name: event.target.value })}
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mb-1.5"
                onClick={() => onChange(removeAt(groups, index))}
              >
                Remove
              </Button>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <SelectField
                label="Guest must choose"
                value={group.minSelect > 0 ? 'yes' : 'no'}
                onChange={(event) =>
                  update({ minSelect: event.target.value === 'yes' ? Math.max(1, group.minSelect) : 0 })
                }
                options={[
                  { value: 'yes', label: 'Yes' },
                  { value: 'no', label: 'No, optional' },
                ]}
              />
              <TextField
                label="Choose up to"
                type="number"
                min={Math.max(1, group.minSelect)}
                max={20}
                required
                value={group.maxSelect}
                onChange={(event) => update({ maxSelect: Number(event.target.value) })}
              />
            </div>
            {group.options.map((option, place) => {
              const change = (fields: Partial<typeof option>) =>
                update({ options: replaceAt(group.options, place, { ...option, ...fields }) });
              return (
                <div key={option.id ?? place} className="flex items-end gap-3">
                  <TextField
                    label={`Option ${place + 1}`}
                    required
                    maxLength={100}
                    value={option.name}
                    onChange={(event) => change({ name: event.target.value })}
                  />
                  <div className="w-24">
                    <PriceField
                      label="Adds"
                      value={option.price.replace(/\.00$/, '')}
                      onChange={(price) => change({ price })}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove option ${place + 1}`}
                    disabled={group.options.length === 1}
                    className="mb-1 h-10 w-8 text-lg text-[var(--color-soft-gray)] disabled:opacity-25"
                    onClick={() => update({ options: removeAt(group.options, place) })}
                  >
                    ×
                  </button>
                </div>
              );
            })}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="!px-0 text-[var(--color-aqua-teal)]"
              onClick={() => update({ options: [...group.options, { name: '', price: '0' }] })}
            >
              Add another option
            </Button>
          </div>
        );
      })}
    </fieldset>
  );
}
