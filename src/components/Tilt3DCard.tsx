import { ReactNode, useRef, useState } from 'react';

interface Tilt3DCardProps {
  children: ReactNode;
  className?: string;
  maxTiltDeg?: number;
  glareOpacity?: number;
  interactive?: boolean;
}

interface TiltState {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
  active: boolean;
}

const INITIAL_TILT: TiltState = {
  rotateX: 0,
  rotateY: 0,
  glareX: 50,
  glareY: 50,
  active: false,
};

/**
 * GPU-accelerated 3D perspective tilt wrapper with cursor-tracking glare.
 * Automatically disables tilt on touch/coarse pointers or reduced-motion
 * preferences so mobile scrolling stays smooth and predictable.
 */
export function Tilt3DCard({
  children,
  className = '',
  maxTiltDeg = 8,
  glareOpacity = 0.14,
  interactive = true,
}: Tilt3DCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<TiltState>(INITIAL_TILT);

  const shouldEnableTilt = (): boolean => {
    if (!interactive || typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    return !coarse && !reduced;
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!shouldEnableTilt() || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;

    const rotateY = (px - 0.5) * maxTiltDeg * 2;
    const rotateX = (0.5 - py) * maxTiltDeg * 2;

    setTilt({
      rotateX,
      rotateY,
      glareX: px * 100,
      glareY: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    if (tilt.active) {
      setTilt(INITIAL_TILT);
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative preserve-3d ${className}`}
      style={{
        transform: `perspective(1100px) rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg) scale3d(${tilt.active ? 1.012 : 1}, ${tilt.active ? 1.012 : 1}, 1)`,
        transition: tilt.active
          ? 'transform 90ms ease-out'
          : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {children}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: tilt.active ? glareOpacity : 0,
          background: `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.9), transparent 60%)`,
        }}
      />
    </div>
  );
}
