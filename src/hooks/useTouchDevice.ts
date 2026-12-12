import { useEffect, useState } from 'react';

/**
 * Detects touch-first / coarse-pointer viewports (mobile & tablets) so the
 * dropzone copy automatically adapts between "Tap to select a file" and
 * "Drag & drop your file here".
 */
export function useTouchDevice(): boolean {
  const getIsTouch = (): boolean => {
    if (typeof window === 'undefined') return false;
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const hasTouchPoints = (navigator.maxTouchPoints ?? 0) > 0;
    const mobileViewport = window.innerWidth < 640;
    return coarsePointer || ('ontouchstart' in window && mobileViewport) || (hasTouchPoints && mobileViewport);
  };

  const [isTouch, setIsTouch] = useState<boolean>(getIsTouch);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(pointer: coarse)');
    const handleChange = () => setIsTouch(getIsTouch());

    window.addEventListener('resize', handleChange);
    mediaQuery?.addEventListener?.('change', handleChange);

    return () => {
      window.removeEventListener('resize', handleChange);
      mediaQuery?.removeEventListener?.('change', handleChange);
    };
  }, []);

  return isTouch;
}
