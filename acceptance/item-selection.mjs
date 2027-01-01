export const selectItems = (items, only) => {
  if (only === undefined) return { selected: [...items], leftOut: [] };
  const selected = items.filter((item) => only.includes(item.name));
  const leftOut = items
    .filter((item) => !only.includes(item.name))
    .map((item) => ({ ...item, status: 'NOT RUN', detail: 'not selected by --only' }));
  return { selected, leftOut };
};
