import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Compass, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { EncyclopediaModal } from './components/EncyclopediaModal';
import { HudOverlay } from './components/HudOverlay';
import { TouchControls } from './components/TouchControls';
import { soundFX } from './game/audio';
import { DISCOVERABLES, MISSIONS } from './game/catalog';
import { clearRunProgress, loadProgress, saveProgress } from './game/storage';
import { SubmarineEngine } from './game/SubmarineEngine';
import {
  GameStatus,
  GraphicsQuality,
  SavedProgress,
  SpeedGear,
  TelemetryState,
  ToastNotice,
} from './game/types';

const INITIAL_TELEMETRY: TelemetryState = {
  depth: 24,
  maxDepth: 24,
  speedKnots: 0,
  energy: 100,
  hull: 100,
  headingDeg: 0,
  posX: 0,
  posY: -24,
  posZ: 0,
  gear: 2,
  cameraMode: 'chase',
  nearBoundary: false,
  collisionFlash: 0,
  scanningProgress: 0,
  scanningTargetName: null,
  nearestTarget: null,
  radarBlips: [],
  recharging: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SubmarineEngine | null>(null);

  const [progress, setProgress] = useState<SavedProgress>(() => {
    const loaded = loadProgress();
    soundFX.setMuted(loaded.muted);
    return loaded;
  });
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [status, setStatus] = useState<GameStatus>('title');
  const statusRef = useRef(status);
  statusRef.current = status;

  const [telemetry, setTelemetry] = useState<TelemetryState>(INITIAL_TELEMETRY);
  const [modalTab, setModalTab] = useState<'collection' | 'missions' | 'settings' | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const toastCounter = useRef(1);

  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const hasTouch =
      'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
    setIsTouchDevice(hasTouch && window.innerWidth < 1024);
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastNotice, 'id'>) => {
      const id = toastCounter.current++;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = progressRef.current;
    const engine = new SubmarineEngine(
      container,
      {
        onTelemetry: (t) => setTelemetry(t),
        onDiscover: (specId, pointsEarned, isFirstTime) => {
          const spec = DISCOVERABLES.find((d) => d.id === specId);
          setProgress((prev) => {
            const discoveredIds = isFirstTime
              ? [...new Set([...prev.discoveredIds, specId])]
              : prev.discoveredIds;
            const score = prev.score + pointsEarned;
            const highScore = Math.max(prev.highScore, score);
            const next = { ...prev, discoveredIds, score, highScore };
            saveProgress(next);
            return next;
          });
          pushToast({
            title: isFirstTime
              ? `Yangi kashfiyot: ${spec?.name ?? specId}`
              : `Qayta skanerlandi: ${spec?.name ?? specId}`,
            subtitle: isFirstTime
              ? 'Ensiklopediyaga qo‘shildi!'
              : 'Qo‘shimcha ilmiy ma’lumot qayd etildi.',
            points: pointsEarned,
            tone: 'discovery',
          });
        },
        onMissionComplete: (missionId, rewardPoints) => {
          const mission = MISSIONS.find((m) => m.id === missionId);
          setProgress((prev) => {
            const completedMissionIds = [
              ...new Set([...prev.completedMissionIds, missionId]),
            ];
            const score = prev.score + rewardPoints;
            const highScore = Math.max(prev.highScore, score);
            const next = { ...prev, completedMissionIds, score, highScore };
            saveProgress(next);
            return next;
          });
          pushToast({
            title: `Missiya bajarildi: ${mission?.title ?? missionId}`,
            subtitle: 'Tadqiqot mukofoti hisobingizga qo‘shildi!',
            points: rewardPoints,
            tone: 'mission',
          });
        },
        onDepthRecord: (depth) => {
          setProgress((prev) => {
            if (depth <= prev.maxDepthReached) return prev;
            const next = { ...prev, maxDepthReached: depth };
            saveProgress(next);
            return next;
          });
        },
        onWarning: (title, subtitle) => {
          pushToast({ title, subtitle, tone: 'warning' });
        },
      },
      {
        discoveredIds: initial.discoveredIds,
        completedMissionIds: initial.completedMissionIds,
        maxDepthReached: initial.maxDepthReached,
        quality: initial.graphicsQuality,
      },
    );

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushToast]);

  // Sync status to Three.js engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStatus(modalTab ? 'paused' : status);
  }, [status, modalTab]);

  // Keyboard shortcuts for Pause / Encyclopedia
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (modalTab) {
          setModalTab(null);
          return;
        }
        if (statusRef.current === 'playing') {
          setStatus('paused');
        } else if (statusRef.current === 'paused') {
          setStatus('playing');
        }
      } else if (e.code === 'KeyM' && statusRef.current !== 'title') {
        setModalTab((prev) => (prev ? null : 'collection'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalTab]);

  const handleStartGame = () => {
    soundFX.playClick();
    setStatus('playing');
  };

  const handleRestartSubmarine = () => {
    soundFX.playClick();
    engineRef.current?.resetSubmarine();
    setStatus('playing');
  };

  const handleResetAllProgress = () => {
    soundFX.playClick();
    const fresh = clearRunProgress(true);
    setProgress(fresh);
    engineRef.current?.syncProgress([], [], 0);
    engineRef.current?.resetSubmarine();
    setModalTab(null);
    setStatus('playing');
  };

  const handleChangeQuality = (q: GraphicsQuality) => {
    soundFX.playClick();
    setProgress((prev) => {
      const next = { ...prev, graphicsQuality: q };
      saveProgress(next);
      return next;
    });
    engineRef.current?.applyGraphicsQuality(q);
  };

  const handleToggleMute = () => {
    setProgress((prev) => {
      const muted = !prev.muted;
      soundFX.setMuted(muted);
      const next = { ...prev, muted };
      saveProgress(next);
      return next;
    });
  };

  const handleToggleTouch = () => {
    soundFX.playClick();
    setProgress((prev) => {
      const next = { ...prev, forceTouchControls: !prev.forceTouchControls };
      saveProgress(next);
      return next;
    });
  };

  const handleScanHold = (active: boolean) => {
    if (active) {
      engineRef.current?.triggerSingleScanFeedback();
    }
    engineRef.current?.setTouchScanning(active);
  };

  const showTouchControls =
    status === 'playing' &&
    !modalTab &&
    (isTouchDevice || progress.forceTouchControls);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#020d1a]">
      {/* Dedicated WebGL Mount Container (never unmounted by UI state) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Active Gameplay HUD */}
      {status !== 'title' && (
        <HudOverlay
          telemetry={telemetry}
          progress={progress}
          toasts={toasts}
          onSetGear={(g: SpeedGear) => {
            soundFX.playClick();
            engineRef.current?.setGear(g);
          }}
          onCycleCamera={() => {
            soundFX.playClick();
            engineRef.current?.cycleCameraMode();
          }}
          onScanHold={handleScanHold}
          onOpenModal={(tab) => {
            soundFX.playClick();
            setModalTab(tab);
          }}
          onToggleMute={handleToggleMute}
          onTogglePause={() => {
            soundFX.playClick();
            setStatus((s) => (s === 'playing' ? 'paused' : 'playing'));
          }}
        />
      )}

      {/* Touch / Mobile Controls */}
      {showTouchControls && (
        <TouchControls
          onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
          onVertical={(up, down) => engineRef.current?.setTouchVertical(up, down)}
          onScanHold={handleScanHold}
          onCycleGear={() => {
            soundFX.playClick();
            const nextGear = ((telemetry.gear % 3) + 1) as SpeedGear;
            engineRef.current?.setGear(nextGear);
          }}
          gear={telemetry.gear}
          canScan={Boolean(telemetry.nearestTarget?.inRange)}
        />
      )}

      {/* Title Screen Overlay */}
      {status === 'title' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#020e1c]/65 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-cyan-500/35 bg-[#031324]/95 p-7 text-center shadow-2xl sm:p-9">
            <p className="text-xs font-semibold tracking-widest text-cyan-400">
              OKEAN TUBI EKSPEDITSIYASI
            </p>
            <h1 className="font-display mt-2 text-3xl font-bold tracking-wide text-white sm:text-5xl">
              SUBMARINE EXPLORER
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              Suvosti tadqiqot kemasini boshqarib, marjon riflari, chuqur jarliklar,
              dengiz jonzotlari va cho‘kkan kemalarni skanerlang.
            </p>

            {/* Saved stats preview if returning player */}
            {(progress.score > 0 || progress.discoveredIds.length > 0) && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-4 border-y border-slate-800 py-3 text-xs text-slate-300">
                <span>
                  Rekord:{' '}
                  <strong className="font-mono-tech text-amber-400">
                    {progress.highScore} ball
                  </strong>
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  Kashfiyotlar:{' '}
                  <strong className="font-mono-tech text-cyan-300">
                    {progress.discoveredIds.length}/{DISCOVERABLES.length}
                  </strong>
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  Chuqurlik:{' '}
                  <strong className="font-mono-tech text-white">
                    {progress.maxDepthReached} m
                  </strong>
                </span>
              </div>
            )}

            {/* Quick Controls Cheat Sheet */}
            <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#020c18] p-3.5 text-left text-xs text-slate-300">
              <div>
                <span className="font-mono-tech font-semibold text-cyan-300">WASD / ↑↓←→</span>{' '}
                — Harakat
              </div>
              <div>
                <span className="font-mono-tech font-semibold text-cyan-300">Space / Shift</span>{' '}
                — Ko‘tarilish / Sho‘ng‘ish
              </div>
              <div>
                <span className="font-mono-tech font-semibold text-cyan-300">F</span>{' '}
                — Obyektni skanerlash
              </div>
              <div>
                <span className="font-mono-tech font-semibold text-cyan-300">C / Sichqoncha</span>{' '}
                — Kamera burchagi
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleStartGame}
                className="flex items-center gap-2 rounded-xl bg-cyan-500 px-7 py-3 font-display text-sm font-bold tracking-wide text-slate-950 transition-colors hover:bg-cyan-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {progress.discoveredIds.length > 0
                    ? 'Ekspeditsiyani davom ettirish'
                    : 'Sho‘ng‘ishni boshlash'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setStatus('playing');
                  setModalTab('settings');
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-400 hover:text-white"
              >
                <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
                <span>Sozlamalar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {status === 'paused' && !modalTab && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-cyan-500/35 bg-[#031324] p-6 text-center shadow-2xl">
            <Compass className="mx-auto h-9 w-9 text-cyan-400" />
            <h2 className="font-display mt-2 text-2xl font-bold text-white">
              O‘yin Pauzada
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Chuqurlik: {telemetry.depth.toFixed(1)} m · Ball: {progress.score}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setStatus('playing');
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Davom ettirish</span>
              </button>

              <button
                type="button"
                onClick={handleRestartSubmarine}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-sm font-semibold text-slate-200 hover:border-cyan-400"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Kemani boshlang‘ich nuqtaga qaytarish</span>
              </button>

              <button
                type="button"
                onClick={() => setModalTab('missions')}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-sm font-semibold text-slate-200 hover:border-cyan-400"
              >
                <Award className="h-4 w-4 text-amber-400" />
                <span>Missiyalar va Ensiklopediya</span>
              </button>

              <button
                type="button"
                onClick={() => setModalTab('settings')}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-sm font-semibold text-slate-200 hover:border-cyan-400"
              >
                <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
                <span>Grafika va Sozlamalar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Encyclopedia / Missions / Settings Modal */}
      {modalTab && (
        <EncyclopediaModal
          initialTab={modalTab}
          progress={progress}
          currentDepth={telemetry.depth}
          onClose={() => {
            soundFX.playClick();
            setModalTab(null);
          }}
          onChangeQuality={handleChangeQuality}
          onToggleMute={handleToggleMute}
          onToggleTouch={handleToggleTouch}
          onResetProgress={handleResetAllProgress}
        />
      )}
    </div>
  );
}
