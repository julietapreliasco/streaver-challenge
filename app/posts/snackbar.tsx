import { useCallback, useEffect, useState } from "react";

// Long enough to read two sentences. Hovering or focusing the message pauses it.
export const SNACKBAR_MS = 6_000;

// id tells two equal messages apart, so the same text shown again restarts the timer.
type Message = { id: number; text: string };

// One message at a time: a new one replaces the one on screen.
export function useSnackbar() {
  const [message, setMessage] = useState<Message | null>(null);

  function announce(text: string) {
    setMessage((current) => ({ id: (current?.id ?? 0) + 1, text }));
  }

  // Stable, so the message's timer does not restart on every render of the page.
  const dismiss = useCallback(() => setMessage(null), []);

  return { message, announce, dismiss };
}

type MessageProps = { text: string; onDismiss: () => void };

// Keyed by the message id, so each message starts with its own timer and pause state.
function SnackbarMessage({ text, onDismiss }: MessageProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(onDismiss, SNACKBAR_MS);
    return () => clearTimeout(timer);
  }, [paused, onDismiss]);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="pointer-events-auto flex max-w-[560px] items-center gap-4 rounded-xl bg-ink py-3 pr-3 pl-5 text-sm leading-normal text-on-dark shadow-lg"
    >
      <p>{text}</p>
      <button
        type="button"
        aria-label="Dismiss message"
        onClick={onDismiss}
        className="shrink-0 rounded-lg px-2 py-1 font-bold hover:bg-on-dark/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-dark"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}

type SnackbarProps = { message: Message | null; onDismiss: () => void };

// The result of a delete that ends outside the dialog. Not a role="status": the page already
// has one for the list. The live region is always in the page, so screen readers announce a
// message as soon as it appears. It has no actions: Undo and Retry live on the card.
export function Snackbar({ message, onDismiss }: SnackbarProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center px-5 pb-5"
    >
      {message && <SnackbarMessage key={message.id} text={message.text} onDismiss={onDismiss} />}
    </div>
  );
}
