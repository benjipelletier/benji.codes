import { addSound, keep, type Kept } from './device';

export interface Recording {
  kept: Kept;
  stream: MediaStream;
  /** Resolves once the last of the sound is on the device. */
  stop(): Promise<void>;
  /** Called if it ends by itself, e.g. a phone call takes the microphone. */
  onEnd?: () => void;
}

const dayName = (d: Date) => `${d.toLocaleDateString('en-US', { weekday: 'long' })} practice`;

export async function record(): Promise<Recording> {
  // The processing phones do for speech wrecks music.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 128_000 });
  const now = new Date();
  const kept: Kept = { id: crypto.randomUUID(), name: dayName(now), recordedAt: now.toISOString(), type: (type ?? recorder.mimeType).split(';')[0] };
  await keep(kept);
  let writing = Promise.resolve();
  recorder.ondataavailable = (e) => {
    if (e.data.size) writing = writing.then(() => addSound(kept.id, e.data));
  };

  // A locked phone stops recording, so ask the screen to stay on.
  let lock: WakeLockSentinel | null = null;
  const stayOn = () => {
    if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {});
  };
  stayOn();
  document.addEventListener('visibilitychange', stayOn);

  const out: Recording = {
    kept,
    stream,
    stop: async () => {
      if (recorder.state !== 'inactive') recorder.stop();
      await ended;
    },
  };
  const ended = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => {
      document.removeEventListener('visibilitychange', stayOn);
      void lock?.release();
      stream.getTracks().forEach((t) => t.stop());
      writing.then(resolve, reject);
      out.onEnd?.();
    };
  });
  recorder.start(4000);
  return out;
}

/** Keeps a chosen file on the device in the same way. */
export async function keepFile(file: File): Promise<Kept> {
  const at = new Date(file.lastModified || Date.now());
  const type = file.type || ({ m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav' } as Record<string, string>)[file.name.split('.').pop()!.toLowerCase()] || 'audio/mp4';
  const kept: Kept = { id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), recordedAt: at.toISOString(), type };
  await keep(kept);
  await addSound(kept.id, file);
  return kept;
}
