export const SAMPLE_PRODUCT_NAME = 'Stellar Dune Reply';

export const productNameOf = (configured: string | undefined): string => {
  const trimmed = configured?.trim() ?? '';
  return trimmed === '' ? SAMPLE_PRODUCT_NAME : trimmed;
};
