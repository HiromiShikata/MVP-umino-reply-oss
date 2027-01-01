export const isAllowedParentOrigin = (allowedOrigins: readonly string[], parentOrigin: string | null): boolean => {
  if (parentOrigin === null || parentOrigin === '') {
    return false;
  }
  const normalized = originOf(parentOrigin);
  if (normalized === null) {
    return false;
  }
  return allowedOrigins.some((allowed) => originOf(allowed) === normalized);
};

const originOf = (value: string): string | null => {
  try {
    const url = new URL(value);
    return url.origin === 'null' ? null : url.origin;
  } catch {
    return null;
  }
};
