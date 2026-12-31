import { describe, expect, it } from 'vitest';
import { findBreakingChanges } from './breakingChanges';
import type { EndpointDefinition } from './endpoints';

const endpoint = (overrides: Partial<EndpointDefinition> = {}): EndpointDefinition => ({
  id: 'account.read',
  method: 'GET',
  path: '/account',
  auth: { kind: 'signedIn' },
  screens: [20],
  implemented: true,
  request: null,
  response: 'AccountReadResponse',
  ...overrides,
});

describe('findBreakingChanges', () => {
  it('does not report request or response shape changes for an unimplemented base endpoint', () => {
    const base = [endpoint({ implemented: false }), endpoint({ id: 'account.profile', implemented: false })];
    const current = [
      endpoint({ implemented: false, request: 'AccountRequest' }),
      endpoint({ id: 'account.profile', implemented: false, response: 'ProfileResponse' }),
    ];

    expect(findBreakingChanges(base, current)).toEqual([]);
  });

  it.each([
    ['method', { method: 'POST' }],
    ['path', { path: '/profile' }],
    ['auth', { auth: { kind: 'public' } }],
  ] as const)("reports an unimplemented base endpoint's %s change", (_change, override) => {
    const changes = findBreakingChanges(
      [endpoint({ implemented: false })],
      [endpoint({ implemented: false, ...override })],
    );

    expect(changes).toHaveLength(1);
    expect(changes[0]).toContain('account.read');
  });

  it('reports removal of an unimplemented base endpoint', () => {
    const changes = findBreakingChanges([endpoint({ implemented: false })], []);

    expect(changes).toHaveLength(1);
    expect(changes[0]).toContain('removed');
  });

  it.each([
    ['request', { request: 'AccountRequest' }],
    ['response', { response: 'ProfileResponse' }],
    ['method', { method: 'POST' }],
    ['path', { path: '/profile' }],
    ['auth', { auth: { kind: 'public' } }],
    ['removal', null],
    ['no longer implemented', { implemented: false }],
  ] as const)("reports an implemented base endpoint's %s change", (_change, override) => {
    const changes = findBreakingChanges([endpoint()], override === null ? [] : [endpoint(override)]);

    expect(changes).toHaveLength(1);
    expect(changes[0]).toContain('account.read');
  });

  it('does not report additions or unchanged endpoints', () => {
    const base = [endpoint()];
    const current = [endpoint(), endpoint({ id: 'account.update', path: '/account/update' })];

    expect(findBreakingChanges(base, current)).toEqual([]);
  });

  it.each([
    ['removed', [endpoint()], []],
    ['method changed', [endpoint()], [endpoint({ method: 'POST' })]],
    ['path changed', [endpoint()], [endpoint({ path: '/profile' })]],
    ['request type changed', [endpoint()], [endpoint({ request: 'AccountRequest' })]],
    ['response type changed', [endpoint()], [endpoint({ response: 'ProfileResponse' })]],
    ['auth changed', [endpoint()], [endpoint({ auth: { kind: 'public' } })]],
    ['implemented endpoint became unimplemented', [endpoint()], [endpoint({ implemented: false })]],
  ] as const)('reports %s as breaking and includes the endpoint id', (_name, base, current) => {
    const changes = findBreakingChanges(base, current);

    expect(changes).toHaveLength(1);
    expect(changes[0]).toContain('account.read');
  });

  it('does not report additions, implementations, screen changes, or unchanged endpoints', () => {
    const base = [endpoint(), endpoint({ id: 'account.password.change', implemented: false })];
    const current = [
      endpoint({ screens: [2, 20] }),
      endpoint({ id: 'account.password.change', implemented: true }),
      endpoint({ id: 'account.update', path: '/account', method: 'PUT' }),
    ];

    expect(findBreakingChanges(base, current)).toEqual([]);
  });
});
