import React, { useEffect, useRef, useState } from 'react';

interface RealisticDice3DProps {
  value: number | null;
  rolling: boolean;
  disabled?: boolean;
  accentHex?: string;
  onRoll: () => void;
  label?: string;
  variant?: 'default' | 'boardCenter';
}

const FACE_TARGET_ROTATION: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 },
  5: { x: 0, y: 90 },
  6: { x: 0, y: 180 },
};

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({
  num,
  transform,
  compact = false,
}: {
  num: number;
  transform: string;
  compact?: boolean;
}) {
  const pips = PIP_POSITIONS[num] || [4];
  return (
    <div
      style={{
        transform,
        backfaceVisibility: 'hidden',
      }}
      className={`absolute inset-0 bg-gradient-to-br from-white via-stone-50 to-stone-200 border border-stone-400/90 shadow-inner grid grid-cols-3 grid-rows-3 place-items-center ${
        compact ? 'rounded-lg p-1.5' : 'rounded-2xl border-2 p-2.5'
      }`}
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const active = pips.includes(idx);
        return (
          <span
            key={idx}
            className={
              active
                ? `rounded-full shadow-inner ${
                    compact
                      ? num === 1
                        ? 'bg-rose-600 ring-1 ring-rose-300 w-2.5 h-2.5'
                        : 'bg-slate-900 w-2 h-2'
                      : num === 1
                        ? 'bg-rose-600 ring-2 ring-rose-200 w-3.5 h-3.5'
                        : 'bg-slate-900 w-3 h-3'
                  }`
                : 'w-1 h-1 opacity-0'
            }
          />
        );
      })}
    </div>
  );
}

export const RealisticDice3D: React.FC<RealisticDice3DProps> = ({
  value,
  rolling,
  disabled = false,
  accentHex = '#047857',
  onRoll,
  label = 'ارمِ النرد',
  variant = 'default',
}) => {
  const [rot, setRot] = useState<{ x: number; y: number; z: number }>({
    x: -12,
    y: 18,
    z: 0,
  });
  const [airborne, setAirborne] = useState(false);
  const spinCyclesRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const face = value && value >= 1 && value <= 6 ? value : 1;
    const target = FACE_TARGET_ROTATION[face];

    if (rolling) {
      setAirborne(true);
      spinCyclesRef.current.x += 2;
      spinCyclesRef.current.y += 3;
      setRot({
        x: spinCyclesRef.current.x * 360 + target.x + 210,
        y: spinCyclesRef.current.y * 360 + target.y - 165,
        z: 180,
      });
    } else {
      setAirborne(false);
      setRot({
        x: spinCyclesRef.current.x * 360 + target.x - 8,
        y: spinCyclesRef.current.y * 360 + target.y + 10,
        z: 0,
      });
    }
  }, [value, rolling]);

  if (variant === 'boardCenter') {
    const canClick = !disabled && !rolling;
    return (
      <button
        type="button"
        onClick={onRoll}
        disabled={disabled || rolling}
        aria-label={label}
        title={label}
        className={`relative w-full h-full flex items-center justify-center rounded-lg transition-transform active:scale-95 ${
          canClick ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        {/* Active turn halo behind center die */}
        {canClick && (
          <span
            className="absolute inset-1.5 rounded-full animate-pulse pointer-events-none"
            style={{
              boxShadow: `0 0 0 3px ${accentHex}, 0 0 18px ${accentHex}`,
              backgroundColor: 'rgba(15, 23, 42, 0.35)',
            }}
          />
        )}

        {/* 3D Perspective Stage scaled cleanly for the 3x3 board center */}
        <div
          className="relative w-10 h-10 sm:scale-125 flex items-center justify-center"
          style={{ perspective: '460px' }}
        >
          {/* Drop shadow on the center goal */}
          <div
            className="absolute -bottom-1 w-9 h-2 rounded-full bg-black/55 blur-[3px] transition-all duration-300"
            style={{
              transform: airborne ? 'scale(0.6)' : 'scale(1)',
              opacity: airborne ? 0.35 : 0.85,
            }}
          />

          {/* Cube: 40px -> half = 20px */}
          <div
            className="relative w-10 h-10 transition-transform"
            style={{
              transformStyle: 'preserve-3d',
              transitionDuration: rolling ? '520ms' : '400ms',
              transitionTimingFunction: rolling
                ? 'cubic-bezier(0.25, 0.85, 0.35, 1)'
                : 'cubic-bezier(0.18, 1.25, 0.4, 1)',
              transform: `translateY(${airborne ? '-18px' : '0px'}) scale(${
                airborne ? 1.28 : canClick ? 1.05 : 0.96
              }) rotateX(${rot.x}deg) rotateY(${rot.y}deg) rotateZ(${rot.z}deg)`,
            }}
          >
            <DiceFace num={1} compact transform="rotateY(0deg) translateZ(20px)" />
            <DiceFace num={6} compact transform="rotateY(180deg) translateZ(20px)" />
            <DiceFace num={2} compact transform="rotateY(90deg) translateZ(20px)" />
            <DiceFace num={5} compact transform="rotateY(-90deg) translateZ(20px)" />
            <DiceFace num={3} compact transform="rotateX(90deg) translateZ(20px)" />
            <DiceFace num={4} compact transform="rotateX(-90deg) translateZ(20px)" />
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={disabled || rolling}
      className="group relative flex flex-col items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-emerald-950/90 hover:bg-emerald-900 disabled:opacity-60 border-2 border-amber-400/50 shadow-xl transition-all active:scale-95 min-w-[132px]"
      style={{
        boxShadow: disabled ? undefined : `0 10px 25px -5px ${accentHex}55`,
      }}
    >
      <div
        className="relative w-20 h-20 flex items-center justify-center"
        style={{ perspective: '680px' }}
      >
        <div
          className="absolute -bottom-1.5 w-14 h-3 rounded-full bg-black/45 blur-[4px] transition-all duration-300"
          style={{
            transform: airborne ? 'scale(0.65)' : 'scale(1)',
            opacity: airborne ? 0.35 : 0.75,
          }}
        />

        <div
          className="relative w-16 h-16 transition-transform"
          style={{
            transformStyle: 'preserve-3d',
            transitionDuration: rolling ? '520ms' : '420ms',
            transitionTimingFunction: rolling
              ? 'cubic-bezier(0.25, 0.85, 0.35, 1)'
              : 'cubic-bezier(0.18, 1.25, 0.4, 1)',
            transform: `translateY(${airborne ? '-18px' : '0px'}) scale(${
              airborne ? 1.12 : 1
            }) rotateX(${rot.x}deg) rotateY(${rot.y}deg) rotateZ(${rot.z}deg)`,
          }}
        >
          <DiceFace num={1} transform="rotateY(0deg) translateZ(32px)" />
          <DiceFace num={6} transform="rotateY(180deg) translateZ(32px)" />
          <DiceFace num={2} transform="rotateY(90deg) translateZ(32px)" />
          <DiceFace num={5} transform="rotateY(-90deg) translateZ(32px)" />
          <DiceFace num={3} transform="rotateX(90deg) translateZ(32px)" />
          <DiceFace num={4} transform="rotateX(-90deg) translateZ(32px)" />
        </div>
      </div>

      <span className="text-xs sm:text-sm font-extrabold text-amber-300 whitespace-nowrap">
        {rolling ? 'جاري الرمي...' : label}
      </span>
    </button>
  );
};
