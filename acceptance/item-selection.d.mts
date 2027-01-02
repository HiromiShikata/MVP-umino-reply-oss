export declare const selectItems: <T extends { name: string }>(
  items: readonly T[],
  only?: readonly string[],
) => { selected: T[]; leftOut: Array<T & { status: 'NOT RUN'; detail: 'not selected by --only' }> };
