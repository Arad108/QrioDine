export const trimmed = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Empty text from a cleared form field means "no value". */
export const blankToNull = (value: unknown): unknown => {
  const text = trimmed(value);
  return text === '' ? null : text;
};
