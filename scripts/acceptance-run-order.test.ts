import { describe, expect, it } from 'vitest';

describe('acceptance run order', () => {
  it('places record-dependent and serial items in safe phases', async () => {
    const { planPhases } = await import('../acceptance/run-order.mjs');
    const items: ReadonlyArray<{ name: string; serial?: boolean; needsRecords?: boolean }> = [
      { name: 'permissions', needsRecords: true },
      { name: 'screens' },
      { name: 'viewable' },
      { name: 'phone-own-processing', serial: true },
      { name: 'consent', needsRecords: true },
      { name: 'press' },
      { name: 'web-own-processing', serial: true },
      { name: 'rate-limit', serial: true },
    ];
    const phases = planPhases(items);
    expect(phases.flatMap((phase) => phase.items.map(({ name }) => name)).sort()).toEqual(
      items.map(({ name }) => name).sort(),
    );
    const phaseOf = (name: string) => phases.findIndex((phase) => phase.items.some((item) => item.name === name));
    for (const name of ['permissions', 'consent']) expect(phaseOf(name)).toBeGreaterThan(phaseOf('screens'));
    expect(phaseOf('consent')).toBeGreaterThan(phaseOf('phone-own-processing'));
    for (const phase of phases) {
      if (phase.items.some((item) => item.serial)) expect(phase.concurrent).toBe(false);
    }
    for (const item of items.filter(({ name }) => name !== 'web-own-processing' && name !== 'rate-limit')) {
      expect(phaseOf('web-own-processing')).toBeGreaterThan(phaseOf(item.name));
      expect(phaseOf('rate-limit')).toBeGreaterThan(phaseOf(item.name));
    }
  });
});
