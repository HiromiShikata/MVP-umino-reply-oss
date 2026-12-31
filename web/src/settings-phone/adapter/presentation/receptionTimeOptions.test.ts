import { describe, expect, it } from 'vitest';
import { receptionTimeOptions } from './PhoneSettingsForm';

describe('receptionTimeOptions', () => {
  it('offers every half hour from 00:00 to 23:30', () => {
    const options = receptionTimeOptions('09:00');
    expect(options).toHaveLength(48);
    expect(options[0]).toBe('00:00');
    expect(options[47]).toBe('23:30');
    expect(options).toContain('22:00');
  });

  it('keeps a stored time that is not on a half hour as the first option', () => {
    const options = receptionTimeOptions('09:15');
    expect(options[0]).toBe('09:15');
    expect(options).toHaveLength(49);
  });
});
