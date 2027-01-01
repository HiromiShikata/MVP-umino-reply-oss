export interface OrganizationCsvRow {
  readonly name: string;
  readonly parent: string | null;
}
export interface OrganizationCsvError {
  readonly row: number;
  readonly reason: string;
}
export const parseOrganizationCsv = (csv: string): OrganizationCsvRow[] => {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (ch === '"') {
      if (quoted && csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && csv[i + 1] === '\n') i++;
      row.push(cell);
      lines.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    lines.push(row);
  }
  const data = lines.slice(1);
  return data.map((cols) => ({ name: (cols[0] ?? '').trim(), parent: (cols[1] ?? '').trim() || null }));
};
export const validateOrganizationRows = (rows: readonly OrganizationCsvRow[]): OrganizationCsvError[] => {
  const errors: OrganizationCsvError[] = [];
  const names = new Set<string>();
  rows.forEach((row, index) => {
    const number = index + 2;
    if (row.name.length < 1) errors.push({ row: number, reason: '組織名なし' });
    if (row.name.length > 60) errors.push({ row: number, reason: '組織名は60文字まで' });
    if (names.has(row.name)) errors.push({ row: number, reason: '組織名が重複しています。' });
    names.add(row.name);
    if (row.parent === row.name) errors.push({ row: number, reason: '親組織を自分自身にできません。' });
  });
  return errors;
};
export const registeredOrganizationRows = (
  rows: readonly OrganizationCsvRow[],
  existingNames: ReadonlySet<string>,
): number[] => rows.flatMap((row, index) => (existingNames.has(row.name) ? [index + 2] : []));
export const missingParentErrors = (
  rows: readonly OrganizationCsvRow[],
  existingNames: ReadonlySet<string>,
): OrganizationCsvError[] => {
  const names = new Set(existingNames);
  return rows.flatMap((row, index) => {
    const missing = row.name !== '' && row.parent !== null && !names.has(row.parent);
    names.add(row.name);
    return missing ? [{ row: index + 2, reason: '親組織が見つかりません。' }] : [];
  });
};
