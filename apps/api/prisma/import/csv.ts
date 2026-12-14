/** RFC 4180 CSV → one object per row, keyed by header. Handles quotes, commas and newlines in cells. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // Excel adds a BOM

  const endRow = () => {
    row.push(cell);
    cell = '';
    if (row.some((value) => value.trim() !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  if (quoted) throw new Error('CSV has an unclosed quote');
  endRow();

  const [header = [], ...body] = rows;
  const keys = header.map((key) => key.trim());
  return body.map((values, index) => {
    if (values.length > keys.length) {
      throw new Error(`CSV data row ${index + 1} has more cells than the header (unquoted comma?)`);
    }
    return Object.fromEntries(keys.map((key, i) => [key, (values[i] ?? '').trim()]));
  });
}
