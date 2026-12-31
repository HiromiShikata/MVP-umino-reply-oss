const SAMPLE_RATE_HZ = 8000;

export const mulawToPcm16 = (byte: number): number => {
  const complement = ~byte & 0xff;
  const sign = complement & 0x80;
  const exponent = (complement >> 4) & 0x07;
  const mantissa = complement & 0x0f;
  const magnitude = (((mantissa << 3) + 0x84) << exponent) - 0x84;
  return sign === 0 ? magnitude : -magnitude;
};

export const mulawRecordingToWav = (mulaw: Uint8Array): Uint8Array => {
  const dataSize = mulaw.length * 2;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);
  const writeText = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) out[offset + index] = text.charCodeAt(index);
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE_HZ, true);
  view.setUint32(28, SAMPLE_RATE_HZ * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);
  mulaw.forEach((byte, index) => {
    view.setInt16(44 + index * 2, mulawToPcm16(byte), true);
  });
  return out;
};
