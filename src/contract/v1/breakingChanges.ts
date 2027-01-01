import type { EndpointDefinition } from './endpoints';

export const findBreakingChanges = (
  base: readonly EndpointDefinition[],
  current: readonly EndpointDefinition[],
): string[] => {
  const currentById = new Map(current.map((endpoint) => [endpoint.id, endpoint]));
  return base.flatMap((before) => {
    const after = currentById.get(before.id);
    if (after === undefined) {
      return [`${before.id}: removed`];
    }
    const changes = (['method', 'path', 'request', 'response'] as const)
      .filter((key) => before[key] !== after[key] && (before.implemented || !['request', 'response'].includes(key)))
      .map((key) => `${before.id}: ${key} changed from ${before[key]} to ${after[key]}`);
    if (JSON.stringify(before.auth) !== JSON.stringify(after.auth)) {
      changes.push(`${before.id}: auth changed`);
    }
    if (before.implemented && !after.implemented) {
      changes.push(`${before.id}: no longer implemented`);
    }
    return changes;
  });
};
