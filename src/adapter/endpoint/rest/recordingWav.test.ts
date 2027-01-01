import { describe, expect, it } from 'vitest';
import { mulawRecordingToWav, mulawToPcm16 } from './recordingWav';

describe('mulawToPcm16', () => {
  it.each([
    { name: 'silence (0xff) is zero', byte: 0xff, expected: 0 },
    { name: 'the largest positive code', byte: 0x80, expected: 32124 },
    { name: 'the largest negative code', byte: 0x00, expected: -32124 },
  ])('decodes $name', ({ byte, expected }) => {
    expect(mulawToPcm16(byte)).toBe(expected);
  });
});

describe('mulawRecordingToWav', () => {
  it('writes a 16-bit mono 8 kHz PCM WAV with one sample per input byte', () => {
    const wav = mulawRecordingToWav(new Uint8Array([0xff, 0x80]));
    const text = (start: number, length: number) => String.fromCharCode(...wav.slice(start, start + length));
    const view = new DataView(wav.buffer);
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 4)).toBe('WAVE');
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(text(36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(4);
    expect([view.getInt16(44, true), view.getInt16(46, true)]).toEqual([0, 32124]);
    expect(wav.length).toBe(48);
  });
});
