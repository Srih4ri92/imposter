import { useEffect, useRef } from 'react';

/**
 * Calls onHide whenever the app loses visibility or focus so secret roles/words never linger
 * on screen if someone switches apps or locks the phone.
 */
export function usePrivacyGuard(onHide: () => void, active = true) {
  const cbRef = useRef(onHide);
  cbRef.current = onHide;

  useEffect(() => {
    if (!active) return;
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        cbRef.current();
      }
    };
    const handleBlur = () => {
      cbRef.current();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [active]);
}
