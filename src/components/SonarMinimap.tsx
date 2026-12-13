import React from 'react';
import { RadarBlip } from '../game/types';
import { WORLD_RADIUS } from '../game/world';

interface SonarMinimapProps {
  blips: RadarBlip[];
  headingDeg: number;
  posX: number;
  posZ: number;
  nearBoundary: boolean;
}

const RADAR_RANGE = 95; // meters visible on radar radius

export const SonarMinimap: React.FC<SonarMinimapProps> = ({
  blips,
  headingDeg,
  posX,
  posZ,
  nearBoundary,
}) => {
  const rad = (headingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-[#031324]/92 p-2.5 shadow-lg">
      <div className="flex w-full items-center justify-between text-[11px] font-medium text-cyan-200/85">
        <span className="font-display tracking-wide">SONAR XARITA</span>
        <span className="font-mono-tech text-cyan-300">
          {Math.round(posX)}, {Math.round(posZ)}
        </span>
      </div>

      <div className="relative h-28 w-28 overflow-hidden rounded-full border border-cyan-400/35 bg-[#020c18]">
        <svg viewBox="-50 -50 100 100" className="h-full w-full">
          {/* Concentric range rings */}
          <circle
            cx="0"
            cy="0"
            r="46"
            fill="none"
            stroke="rgba(34,211,238,0.18)"
            strokeWidth="0.7"
          />
          <circle
            cx="0"
            cy="0"
            r="28"
            fill="none"
            stroke="rgba(34,211,238,0.16)"
            strokeWidth="0.7"
            strokeDasharray="2 2"
          />
          <circle
            cx="0"
            cy="0"
            r="12"
            fill="none"
            stroke="rgba(34,211,238,0.22)"
            strokeWidth="0.7"
          />
          {/* Crosshairs */}
          <line
            x1="-48"
            y1="0"
            x2="48"
            y2="0"
            stroke="rgba(34,211,238,0.14)"
            strokeWidth="0.6"
          />
          <line
            x1="0"
            y1="-48"
            x2="0"
            y2="48"
            stroke="rgba(34,211,238,0.14)"
            strokeWidth="0.6"
          />

          {/* Submarine forward vision cone (always points UP on relative radar) */}
          <path
            d="M 0 0 L -18 -42 A 45 45 0 0 1 18 -42 Z"
            fill="rgba(6,182,212,0.14)"
          />

          {/* Relative blips rotated by submarine heading */}
          {blips.map((b) => {
            // Rotate world (dx, dz) into submarine local space where -Z (forward) is UP (-Y in SVG)
            const lx = b.dx * cos + b.dz * sin;
            const lz = -b.dx * sin + b.dz * cos;
            const dist = Math.hypot(lx, lz);
            const clamped = Math.min(dist, RADAR_RANGE);
            const scale = dist > 0.001 ? (clamped / RADAR_RANGE) * 44 / dist : 0;
            const sx = lx * scale;
            const sy = lz * scale;

            const fill = b.discovered
              ? '#64748b'
              : b.category === 'relic'
                ? '#f59e0b'
                : b.category === 'geology'
                  ? '#22d3ee'
                  : b.category === 'flora'
                    ? '#34d399'
                    : '#f43f5e';

            return (
              <circle
                key={b.id}
                cx={sx}
                cy={sy}
                r={b.discovered ? 1.7 : 2.5}
                fill={fill}
                opacity={dist > RADAR_RANGE ? 0.5 : 0.95}
              />
            );
          })}

          {/* Player submarine center triangle */}
          <polygon points="0,-4.5 3.2,3.5 -3.2,3.5" fill="#facc15" />
        </svg>

        {/* Cardinal N indicator rotated relative to heading */}
        <div
          className="pointer-events-none absolute inset-0 flex items-start justify-center pt-0.5 text-[9px] font-bold text-amber-400"
          style={{ transform: `rotate(${-headingDeg}deg)` }}
        >
          SH
        </div>
      </div>

      <div className="flex w-full items-center justify-between text-[10px] text-slate-400">
        <span>Chegara: {Math.round(Math.hypot(posX, posZ))}/{WORLD_RADIUS}m</span>
        {nearBoundary && (
          <span className="font-semibold text-amber-400">Chegara!</span>
        )}
      </div>
    </div>
  );
};
