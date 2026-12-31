export const summarizeImportRows = (
  rows: readonly { readonly result: string }[],
): { validCount: number; invalidCount: number } => ({
  validCount: rows.filter((row) => row.result === 'valid' || row.result === 'invited').length,
  invalidCount: rows.filter((row) => row.result === 'invalid').length,
});
