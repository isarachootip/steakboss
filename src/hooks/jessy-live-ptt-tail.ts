export const PTT_TAIL_CAPTURE_MS = 280;

export interface PttTailController {
  scheduleRelease: (onFinalize: () => void, delayMs?: number) => void;
  cancel: () => void;
  hasPending: () => boolean;
}

export function createPttTailController(): PttTailController {
  let timerId: number | null = null;

  const cancel = () => {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleRelease = (
    onFinalize: () => void,
    delayMs: number = PTT_TAIL_CAPTURE_MS
  ) => {
    cancel();
    timerId = window.setTimeout(() => {
      timerId = null;
      onFinalize();
    }, delayMs);
  };

  const hasPending = () => timerId !== null;

  return { scheduleRelease, cancel, hasPending };
}
