import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Gauge, Radar } from 'lucide-react';
import { SpeedGear } from '../game/types';

interface TouchControlsProps {
  onJoystick: (x: number, y: number) => void;
  onVertical: (ascend: boolean, descend: boolean) => void;
  onScanHold: (active: boolean) => void;
  onCycleGear: () => void;
  gear: SpeedGear;
  canScan: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onJoystick,
  onVertical,
  onScanHold,
  onCycleGear,
  gear,
  canScan,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const vertState = useRef({ up: false, down: false });

  const maxRadius = 42;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onJoystick(dx / maxRadius, -dy / maxRadius);
  };

  const resetStick = () => {
    activePointer.current = null;
    setKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  const setVert = (dir: 'up' | 'down', active: boolean) => {
    vertState.current[dir] = active;
    onVertical(vertState.current.up, vertState.current.down);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex items-end justify-between px-4 sm:px-6">
      {/* Left Virtual Joystick */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          activePointer.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointer.current !== e.pointerId) return;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-cyan-400/40 bg-[#04182d]/85 shadow-lg"
        aria-label="Yo‘nalish joystigi"
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-cyan-500/25" />
        <div
          className="pointer-events-none h-11 w-11 rounded-full border border-cyan-200/70 bg-cyan-500/80 shadow-md"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Touch Action Buttons */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setVert('up', true);
            }}
            onPointerUp={() => setVert('up', false)}
            onPointerLeave={() => setVert('up', false)}
            onPointerCancel={() => setVert('up', false)}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-400/40 bg-[#04182d]/90 text-cyan-200 active:bg-cyan-600/60"
            aria-label="Yuqoriga ko‘tarilish"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setVert('down', true);
            }}
            onPointerUp={() => setVert('down', false)}
            onPointerLeave={() => setVert('down', false)}
            onPointerCancel={() => setVert('down', false)}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-400/40 bg-[#04182d]/90 text-cyan-200 active:bg-cyan-600/60"
            aria-label="Pastga tushish"
          >
            <ArrowDown className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCycleGear();
            }}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-slate-500/50 bg-[#04182d]/90 px-3 text-xs font-semibold text-slate-100 active:bg-slate-700"
          >
            <Gauge className="h-4 w-4 text-amber-400" />
            <span>{gear}x</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onScanHold(true);
            }}
            onPointerUp={() => onScanHold(false)}
            onPointerLeave={() => onScanHold(false)}
            onPointerCancel={() => onScanHold(false)}
            className={`flex h-14 w-24 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${
              canScan
                ? 'border-cyan-300 bg-cyan-500 text-slate-950 active:bg-cyan-400'
                : 'border-cyan-500/35 bg-[#04182d]/90 text-cyan-300/75'
            }`}
          >
            <Radar className="h-4 w-4" />
            <span>Skan</span>
          </button>
        </div>
      </div>
    </div>
  );
};
