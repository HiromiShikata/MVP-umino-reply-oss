const measuredAlone = new Set(['speed-product-owned', 'rate-limit']);

export const planPhases = (items) => {
  const last = items.filter((item) => measuredAlone.has(item.name));
  const rest = items.filter((item) => !measuredAlone.has(item.name));
  const stages = [rest.filter((item) => !item.needsRecords), rest.filter((item) => item.needsRecords)];
  const phases = stages.flatMap((stage) => {
    const together = stage.filter((item) => !item.serial);
    const alone = stage.filter((item) => item.serial);
    return [
      ...(together.length > 0 ? [{ concurrent: true, items: together }] : []),
      ...alone.map((item) => ({ concurrent: false, items: [item] })),
    ];
  });
  return [...phases, ...last.map((item) => ({ concurrent: false, items: [item] }))];
};
