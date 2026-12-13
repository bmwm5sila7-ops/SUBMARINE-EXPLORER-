import React, { useState } from 'react';
import {
  Award,
  BatteryCharging,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Pause,
  Radar,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DISCOVERABLES, MISSIONS } from '../game/catalog';
import {
  CameraMode,
  SavedProgress,
  SpeedGear,
  TelemetryState,
  ToastNotice,
} from '../game/types';
import { SonarMinimap } from './SonarMinimap';

interface HudOverlayProps {
  telemetry: TelemetryState;
  progress: SavedProgress;
  toasts: ToastNotice[];
  onSetGear: (g: SpeedGear) => void;
  onCycleCamera: () => void;
  onScanHold: (active: boolean) => void;
  onOpenModal: (tab: 'collection' | 'missions' | 'settings') => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
}

function getCardinalLabel(deg: number): string {
  const dirs = ['SH', 'SHQ', 'Q', 'JQ', 'J', 'JG‘', 'G‘', 'SHG‘'];
  return dirs[Math.round(deg / 45) % 8];
}

function getDepthZone(depth: number): string {
  if (depth < 50) return 'Yorug‘ zona';
  if (depth < 105) return 'Alaqorong‘i zona';
  return 'Tubsiz jarlik';
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Tashqi kamera',
  cockpit: 'Kabina ichi',
  orbit: 'Keng orbita',
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  telemetry,
  progress,
  toasts,
  onSetGear,
  onCycleCamera,
  onScanHold,
  onOpenModal,
  onToggleMute,
  onTogglePause,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const nextMission = MISSIONS.find(
    (m) => !progress.completedMissionIds.includes(m.id),
  );

  const target = telemetry.nearestTarget;
  const energyLow = telemetry.energy < 20;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Subtle collision border flash */}
      {telemetry.collisionFlash > 0.05 && (
        <div
          className="pointer-events-none fixed inset-0 border-4 border-rose-500/70"
          style={{ opacity: telemetry.collisionFlash * 0.7 }}
        />
      )}

      {/* Cockpit subtle HUD vignette when in Cockpit View */}
      {telemetry.cameraMode === 'cockpit' && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            boxShadow: 'inset 0 0 90px rgba(2, 16, 32, 0.75)',
          }}
        />
      )}

      {/* TOP BAR: 3-zone header */}
      <header className="pointer-events-auto flex items-center justify-between gap-4 border-b border-cyan-500/20 bg-[#031222]/90 px-4 py-2.5 sm:px-6">
        {/* Zone 1: Brand + Score */}
        <div className="flex items-center gap-4 shrink-0">
          <span className="font-display text-sm font-bold tracking-wider text-white sm:text-base whitespace-nowrap">
            SUBMARINE EXPLORER
          </span>
          <div className="hidden items-center gap-2 text-xs text-slate-300 md:flex whitespace-nowrap">
            <span className="font-mono-tech font-semibold text-amber-400">
              {progress.score} ball
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">
              Topilmalar: {progress.discoveredIds.length}/{DISCOVERABLES.length}
            </span>
          </div>
        </div>

        {/* Zone 2: Live Heading Compass */}
        <div className="flex items-center gap-2.5 rounded-lg border border-cyan-500/25 bg-[#020c18] px-3 py-1">
          <span className="font-display text-xs font-bold text-cyan-400">
            {getCardinalLabel(telemetry.headingDeg)}
          </span>
          <span className="text-slate-600">|</span>
          <span className="font-mono-tech text-xs font-semibold text-slate-100">
            {String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°
          </span>
        </div>

        {/* Zone 3: Primary Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenModal('collection')}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-[#061a30] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400 hover:text-white"
            title="Topilmalar to‘plami (M)"
          >
            <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Ensiklopediya</span>
            <span className="font-mono-tech text-[11px] text-cyan-300">
              {progress.discoveredIds.length}/{DISCOVERABLES.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('missions')}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-[#061a30] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400 hover:text-white"
            title="Tadqiqot missiyalari"
          >
            <Award className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">Missiyalar</span>
            <span className="font-mono-tech text-[11px] text-amber-300">
              {progress.completedMissionIds.length}/{MISSIONS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#061a30] text-slate-300 transition-colors hover:border-cyan-400 hover:text-white"
            aria-label="Sozlamalar"
            title="Sozlamalar va Grafika"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#061a30] text-slate-300 transition-colors hover:border-cyan-400 hover:text-white"
            aria-label={progress.muted ? 'Ovozni yoqish' : 'Ovozni o‘chirish'}
          >
            {progress.muted ? (
              <VolumeX className="h-4 w-4 text-slate-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-500 px-3 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            <Pause className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pauza</span>
          </button>
        </div>
      </header>

      {/* Active Mission Reminder (compact 1-line strip top-left) */}
      {nextMission && !dockCollapsed && (
        <div className="pointer-events-auto mt-3 ml-4 inline-flex max-w-xs items-center gap-2 rounded-lg border border-cyan-500/25 bg-[#031324]/88 px-3 py-1.5 text-xs text-slate-200 sm:ml-6">
          <Award className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate">
            <span className="font-semibold text-white">{nextMission.title}:</span>{' '}
            {nextMission.description}
          </span>
        </div>
      )}

      {/* Toasts (top-right under header) */}
      <div className="pointer-events-none fixed top-16 right-4 z-30 flex w-72 flex-col gap-2 sm:right-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border px-3.5 py-2.5 shadow-lg ${
              t.tone === 'mission'
                ? 'border-emerald-400/50 bg-[#05231b]/95 text-emerald-100'
                : t.tone === 'warning'
                  ? 'border-amber-400/50 bg-[#271804]/95 text-amber-100'
                  : 'border-cyan-400/50 bg-[#041a2e]/95 text-cyan-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold">{t.title}</span>
              {typeof t.points === 'number' && (
                <span className="font-mono-tech text-xs font-bold text-amber-400">
                  +{t.points} ball
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">{t.subtitle}</p>
          </div>
        ))}
      </div>

      {/* 3D World-Projected Target Reticle */}
      {target && target.visibleOnScreen && (
        <div
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${target.screenX}px`, top: `${target.screenY}px` }}
        >
          <div
            className={`flex flex-col items-center rounded-lg border px-2.5 py-1 text-center ${
              target.inRange
                ? 'border-cyan-400/80 bg-[#031629]/88 text-cyan-100'
                : 'border-slate-500/60 bg-[#031222]/80 text-slate-300'
            }`}
          >
            <span className="font-display text-[11px] font-bold whitespace-nowrap">
              {target.name}
            </span>
            <span className="font-mono-tech text-[10px]">
              {target.distance.toFixed(1)} m
              <span className="mx-1 text-slate-500">·</span>
              {target.inRange
                ? target.discovered
                  ? 'Skanerlangan [F]'
                  : '[F] Skanerlash'
                : `Yaqinroq boring (≤${target.maxScanRange}m)`}
            </span>
          </div>
        </div>
      )}

      {/* Scanning Progress Bar (center-bottom above dock) */}
      {telemetry.scanningProgress > 0.02 && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-20 w-64 -translate-x-1/2 rounded-xl border border-cyan-400/50 bg-[#031528]/95 p-3 shadow-lg">
          <div className="flex items-center justify-between text-xs font-semibold text-cyan-200">
            <span>Skanerlanmoqda...</span>
            <span className="font-mono-tech">
              {Math.round(telemetry.scanningProgress * 100)}%
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full bg-cyan-400"
              style={{ width: `${Math.min(100, telemetry.scanningProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Sonar Minimap (top-right on small screens, bottom-right on desktop) */}
      {!dockCollapsed && (
        <div className="fixed right-4 bottom-24 hidden lg:block">
          <SonarMinimap
            blips={telemetry.radarBlips}
            headingDeg={telemetry.headingDeg}
            posX={telemetry.posX}
            posZ={telemetry.posZ}
            nearBoundary={telemetry.nearBoundary}
          />
        </div>
      )}

      {/* COLLAPSIBLE BOTTOM CONTROL DOCK */}
      <div
        className={`pointer-events-auto fixed bottom-4 left-1/2 z-20 w-[min(940px,95vw)] -translate-x-1/2 transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-16px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse Toggle Tab */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1 rounded-t-lg border border-b-0 border-cyan-500/30 bg-[#031324]/92 px-3 py-1 text-[11px] font-medium text-cyan-200 hover:text-white"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Boshqaruv panelini ochish</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Panelni yashirish</span>
              </>
            )}
          </button>
        </div>

        {/* Main Instrument Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/35 bg-[#031324]/92 px-4 py-2.5 shadow-xl">
          {/* Depth Gauge */}
          <div className="min-w-[110px]">
            <div className="text-[10px] font-medium text-slate-400">
              Chuqurlik · {getDepthZone(telemetry.depth)}
            </div>
            <div className="font-mono-tech text-lg font-bold text-cyan-300">
              {telemetry.depth.toFixed(1)} <span className="text-xs font-normal text-slate-400">m</span>
            </div>
          </div>

          {/* Energy Gauge */}
          <div className="min-w-[130px] flex-1 max-w-[180px]">
            <div className="flex items-center justify-between text-[10px] font-medium">
              <span className="flex items-center gap-1 text-slate-400">
                {telemetry.recharging && (
                  <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
                )}
                Energiya
              </span>
              <span
                className={`font-mono-tech font-semibold ${
                  energyLow
                    ? 'text-rose-400'
                    : telemetry.recharging
                      ? 'text-emerald-400'
                      : 'text-slate-200'
                }`}
              >
                {Math.round(telemetry.energy)}%
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-900">
              <div
                className={`h-full transition-all ${
                  energyLow
                    ? 'bg-rose-500'
                    : telemetry.recharging
                      ? 'bg-emerald-400'
                      : 'bg-cyan-400'
                }`}
                style={{ width: `${telemetry.energy}%` }}
              />
            </div>
          </div>

          {/* Speed & Gear Control */}
          <div className="flex items-center gap-2.5">
            <div>
              <div className="text-[10px] font-medium text-slate-400">Tezlik</div>
              <div className="font-mono-tech text-sm font-bold text-white">
                {telemetry.speedKnots.toFixed(1)} <span className="text-[11px] font-normal text-slate-400">kn</span>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
              {([1, 2, 3] as SpeedGear[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSetGear(g)}
                  className={`rounded-md px-2 py-1 font-mono-tech text-xs font-semibold transition-colors ${
                    telemetry.gear === g
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {g}x
                </button>
              ))}
            </div>
          </div>

          {/* Camera & Scan Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCycleCamera}
              className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400 hover:text-white"
              title="Kamera burchagini almashtirish (C)"
            >
              <Camera className="h-3.5 w-3.5 text-cyan-400" />
              <span>{CAMERA_LABELS[telemetry.cameraMode]}</span>
            </button>

            <button
              type="button"
              onPointerDown={() => onScanHold(true)}
              onPointerUp={() => onScanHold(false)}
              onPointerLeave={() => onScanHold(false)}
              onPointerCancel={() => onScanHold(false)}
              className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-bold transition-colors ${
                target?.inRange
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
              title="Yaqin obyektni skanerlash (F tugmasini ushlab turing)"
            >
              <Radar className="h-3.5 w-3.5" />
              <span>Skanerlash</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
