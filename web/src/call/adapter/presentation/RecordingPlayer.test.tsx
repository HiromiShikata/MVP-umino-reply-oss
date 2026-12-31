import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecordingPlayer } from './RecordingPlayer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const playRejectingWith = async (error: DOMException) => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(error);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  render(<RecordingPlayer src="/r.wav" downloadUrl="/r.wav" captionsUrl="/r.vtt" durationSeconds={10} />);
  fireEvent.click(screen.getByRole('button', { name: '再生' }));
  await play.mock.results[0]?.value.catch(() => undefined);
  await Promise.resolve();
};

describe('RecordingPlayer', () => {
  it('shows no error when playback is interrupted', async () => {
    await playRejectingWith(new DOMException('interrupted', 'AbortError'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an error when the recording cannot be played', async () => {
    await playRejectingWith(new DOMException('unsupported', 'NotSupportedError'));
    expect(await screen.findByRole('alert')).toHaveTextContent('録音を再生できませんでした');
  });
});
