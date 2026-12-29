import { useEffect, useState, type CSSProperties } from 'react';

interface CelebrationBurstProps {
  /** Increment this counter to trigger a fresh ~1s celebration burst */
  burstId: number;
}

interface Particle {
  id: string;
  kind: 'confetti' | 'sparkle';
  color: string;
  leftPct: number;
  tx: number;
  ty: number;
  rot: number;
  delay: number;
  dur: number;
  size: number;
  isRibbon?: boolean;
}

const PALETTE = [
  '#0F766E', // Sekop brand teal-emerald
  '#10B981', // Emerald
  '#34D399', // Soft mint emerald
  '#F59E0B', // Warm amber
  '#FBBF24', // Gold
  '#FDE68A', // Soft champagne gold
];

const PARTICLES: Particle[] = [
  // Left spray
  { id: 'p1', kind: 'confetti', color: PALETTE[0], leftPct: 44, tx: -120, ty: -48, rot: -210, delay: 0, dur: 980, size: 7, isRibbon: true },
  { id: 'p2', kind: 'sparkle', color: PALETTE[4], leftPct: 46, tx: -88, ty: -72, rot: 120, delay: 40, dur: 920, size: 14 },
  { id: 'p3', kind: 'confetti', color: PALETTE[3], leftPct: 47, tx: -68, ty: -34, rot: 190, delay: 70, dur: 940, size: 6 },
  { id: 'p4', kind: 'confetti', color: PALETTE[2], leftPct: 48, tx: -145, ty: -22, rot: -260, delay: 30, dur: 1020, size: 6, isRibbon: true },
  { id: 'p5', kind: 'sparkle', color: PALETTE[1], leftPct: 49, tx: -42, ty: -82, rot: 90, delay: 80, dur: 880, size: 11 },
  { id: 'p6', kind: 'confetti', color: PALETTE[5], leftPct: 45, tx: -98, ty: -56, rot: 220, delay: 110, dur: 960, size: 6 },
  // Center crown
  { id: 'p7', kind: 'sparkle', color: PALETTE[4], leftPct: 50, tx: -10, ty: -92, rot: 180, delay: 10, dur: 950, size: 16 },
  { id: 'p8', kind: 'confetti', color: PALETTE[1], leftPct: 50, tx: 16, ty: -78, rot: -180, delay: 20, dur: 980, size: 7, isRibbon: true },
  { id: 'p9', kind: 'confetti', color: PALETTE[3], leftPct: 50, tx: -26, ty: -62, rot: 240, delay: 60, dur: 940, size: 6 },
  { id: 'p10', kind: 'sparkle', color: PALETTE[0], leftPct: 51, tx: 28, ty: -86, rot: 110, delay: 95, dur: 900, size: 12 },
  // Right spray
  { id: 'p11', kind: 'confetti', color: PALETTE[4], leftPct: 52, tx: 66, ty: -42, rot: 215, delay: 15, dur: 960, size: 7, isRibbon: true },
  { id: 'p12', kind: 'sparkle', color: PALETTE[2], leftPct: 53, tx: 96, ty: -68, rot: -135, delay: 50, dur: 930, size: 14 },
  { id: 'p13', kind: 'confetti', color: PALETTE[0], leftPct: 54, tx: 132, ty: -38, rot: 250, delay: 25, dur: 1010, size: 6, isRibbon: true },
  { id: 'p14', kind: 'confetti', color: PALETTE[5], leftPct: 55, tx: 82, ty: -20, rot: -200, delay: 90, dur: 920, size: 6 },
  { id: 'p15', kind: 'sparkle', color: PALETTE[3], leftPct: 52, tx: 148, ty: -52, rot: 150, delay: 65, dur: 940, size: 12 },
  { id: 'p16', kind: 'confetti', color: PALETTE[1], leftPct: 56, tx: 108, ty: -64, rot: 290, delay: 105, dur: 980, size: 6 },
];

export function CelebrationBurst({ burstId }: CelebrationBurstProps) {
  const [activeKey, setActiveKey] = useState<number>(0);

  useEffect(() => {
    if (burstId <= 0) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    setActiveKey(burstId);
    const timer = window.setTimeout(() => {
      setActiveKey((prev) => (prev === burstId ? 0 : prev));
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [burstId]);

  if (activeKey === 0) return null;

  return (
    <div
      key={activeKey}
      className="no-print pointer-events-none fixed inset-x-0 top-14 z-[120] h-48 overflow-hidden print:hidden"
      aria-hidden="true"
    >
      {PARTICLES.map((p) => {
        const style = {
          left: `${p.leftPct}%`,
          top: '84px',
          '--tx': `${p.tx}px`,
          '--ty': `${p.ty}px`,
          '--rot': `${p.rot}deg`,
          '--delay': `${p.delay}ms`,
          '--dur': `${p.dur}ms`,
        } as CSSProperties;

        if (p.kind === 'sparkle') {
          return (
            <svg
              key={p.id}
              viewBox="0 0 24 24"
              fill={p.color}
              width={p.size}
              height={p.size}
              style={style}
              className="animate-sekop-sparkle absolute -translate-x-1/2 -translate-y-1/2"
            >
              <path d="M12 1.5l2.35 7.15L21.5 12l-7.15 2.35L12 22.5l-2.35-8.15L2.5 12l7.15-3.35L12 1.5z" />
            </svg>
          );
        }

        return (
          <span
            key={p.id}
            style={{
              ...style,
              backgroundColor: p.color,
              width: p.isRibbon ? `${p.size * 1.65}px` : `${p.size}px`,
              height: p.isRibbon ? `${Math.max(4, p.size * 0.65)}px` : `${p.size}px`,
            }}
            className={`animate-sekop-confetti absolute -translate-x-1/2 -translate-y-1/2 ${
              p.isRibbon ? 'rounded-[2px]' : 'rounded-full'
            }`}
          />
        );
      })}
    </div>
  );
}
