import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play } from '@/shared/presentation/LucideIcons';

const clockLabel = (totalSeconds: number): string => {
  const whole = Math.floor(totalSeconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

export const RecordingPlayer = ({
  src,
  downloadUrl,
  captionsUrl,
  durationSeconds,
}: {
  readonly src: string;
  readonly downloadUrl: string;
  readonly captionsUrl: string;
  readonly durationSeconds: number;
}) => {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [playError, setPlayError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      audio.current?.pause();
    };
  }, []);

  const togglePlaying = () => {
    const element = audio.current;
    if (element === null) return;
    const next = !playing;
    setPlaying(next);
    if (next) {
      setPlayError(null);
      element.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setPlaying(false);
        setPlayError('録音を再生できませんでした。時間をおいて、もう一度お試しください。');
      });
    } else {
      element.pause();
    }
  };

  const seek = (seconds: number) => {
    if (audio.current !== null) audio.current.currentTime = seconds;
    setPosition(seconds);
  };

  return (
    <section
      aria-label="録音"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"
    >
      <button
        type="button"
        aria-label={playing ? '一時停止' : '再生'}
        onClick={togglePlaying}
        className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"
      >
        {playing ? <Pause aria-hidden="true" className="size-5" /> : <Play aria-hidden="true" className="size-5" />}
      </button>
      <input
        type="range"
        aria-label="再生位置"
        min={0}
        max={durationSeconds}
        step={0.1}
        value={position}
        onChange={(event) => seek(Number(event.currentTarget.value))}
        className="min-w-0 flex-1 accent-primary"
      />
      <span className="whitespace-nowrap text-[15px] tabular-nums text-muted">
        {clockLabel(position)} / {clockLabel(durationSeconds)}
      </span>
      <a
        href={downloadUrl}
        className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm text-primary underline"
      >
        <Download aria-hidden="true" className="size-4" />
        ダウンロード
      </a>
      <audio
        ref={audio}
        src={src}
        preload="none"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      >
        <track kind="captions" srcLang="ja" label="文字起こし" src={captionsUrl} default />
      </audio>
      {playError === null ? null : (
        <p role="alert" className="w-full text-sm text-destructive">
          {playError}
        </p>
      )}
    </section>
  );
};
