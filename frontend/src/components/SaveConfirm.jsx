import { useCallback, useEffect, useRef, useState } from 'react';

export function useSaveFeedback(durationMs = 2600) {
  const [feedback, setFeedback] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const markSaved = useCallback(
    (id, label = 'Saved', tone = 'success') => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setFeedback({ id, label, tone });
      timerRef.current = setTimeout(() => {
        setFeedback(null);
      }, durationMs);
    },
    [durationMs]
  );

  return {
    savedId: feedback?.id ?? null,
    savedLabel: feedback?.label ?? 'Saved',
    savedTone: feedback?.tone ?? 'success',
    markSaved,
  };
}

export default function SaveConfirm({ visible, label = 'Saved', tone = 'success' }) {
  if (!visible) return null;

  return (
    <span className={`save-confirm ${tone === 'neutral' ? 'is-neutral' : ''}`} role="status" aria-live="polite">
      {tone !== 'neutral' && (
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
      <span>{label}</span>
    </span>
  );
}
