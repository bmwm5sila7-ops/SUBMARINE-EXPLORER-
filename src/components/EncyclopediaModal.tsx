import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, DISCOVERABLES, MISSIONS } from '../game/catalog';
import { GraphicsQuality, ObjectCategory, SavedProgress } from '../game/types';

interface EncyclopediaModalProps {
  initialTab: 'collection' | 'missions' | 'settings';
  progress: SavedProgress;
  currentDepth: number;
  onClose: () => void;
  onChangeQuality: (q: GraphicsQuality) => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onResetProgress: () => void;
}

export const EncyclopediaModal: React.FC<EncyclopediaModalProps> = ({
  initialTab,
  progress,
  currentDepth,
  onClose,
  onChangeQuality,
  onToggleMute,
  onToggleTouch,
  onResetProgress,
}) => {
  const [tab, setTab] = useState<'collection' | 'missions' | 'settings'>(initialTab);
  const [catFilter, setCatFilter] = useState<'all' | ObjectCategory>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const discoveredSet = new Set(progress.discoveredIds);
  const completedMissionsSet = new Set(progress.completedMissionIds);

  const filteredItems =
    catFilter === 'all'
      ? DISCOVERABLES
      : DISCOVERABLES.filter((d) => d.category === catFilter);

  const completionPct = Math.round(
    (progress.discoveredIds.length / DISCOVERABLES.length) * 100,
  );

  const getMissionProgress = (mId: string) => {
    const m = MISSIONS.find((x) => x.id === mId);
    if (!m) return { current: 0, target: 1 };
    if (m.type === 'reach_depth') {
      const target = m.targetDepth ?? 115;
      return {
        current: Math.min(Math.round(Math.max(progress.maxDepthReached, currentDepth)), target),
        target,
      };
    }
    if (m.type === 'scan_category' && m.targetCategory) {
      const target = m.targetCount ?? 2;
      const count = DISCOVERABLES.filter(
        (d) => d.category === m.targetCategory && discoveredSet.has(d.id),
      ).length;
      return { current: Math.min(count, target), target };
    }
    if (m.type === 'scan_ids' && m.targetIds) {
      const count = m.targetIds.filter((id) => discoveredSet.has(id)).length;
      return { current: count, target: m.targetIds.length };
    }
    if (m.type === 'total_scans') {
      const target = m.targetCount ?? 8;
      return { current: Math.min(progress.discoveredIds.length, target), target };
    }
    return { current: 0, target: 1 };
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-cyan-500/35 bg-[#041527] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              Okean Tadqiqot Jurnali
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Kashfiyotlar: {progress.discoveredIds.length}/{DISCOVERABLES.length} ({completionPct}%)
              <span className="mx-2 text-slate-600">·</span>
              Missiyalar: {progress.completedMissionIds.length}/{MISSIONS.length}
              <span className="mx-2 text-slate-600">·</span>
              Rekord: {progress.highScore} ball
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 transition-colors hover:border-cyan-400 hover:text-white"
            aria-label="Yopish"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 bg-[#03101e] px-6 py-3">
          <button
            type="button"
            onClick={() => setTab('collection')}
            className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'collection'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Topilmalar To‘plami</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('missions')}
            className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'missions'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Tadqiqot Missiyalari</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'settings'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Sozlamalar va Rekordlar</span>
          </button>
        </div>

        {/* Body */}
        <div className="ocean-scroll flex-1 overflow-y-auto p-6">
          {tab === 'collection' && (
            <div>
              {/* Category Filter */}
              <div className="mb-5 flex flex-wrap gap-2">
                {(
                  [
                    ['all', 'Barchasi'],
                    ['creature', 'Dengiz jonzotlari'],
                    ['flora', 'Marjon va o‘simliklar'],
                    ['relic', 'Tarixiy topilmalar'],
                    ['geology', 'Geologik obyektlar'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCatFilter(key)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      catFilter === key
                        ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/60'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredItems.map((item) => {
                  const unlocked = discoveredSet.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-4 transition-colors ${
                        unlocked
                          ? 'border-cyan-500/30 bg-[#071e36]'
                          : 'border-slate-800 bg-[#03101e]/75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-white">
                            {unlocked ? item.name : 'Aniqlanmagan Obyekt'}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {unlocked ? item.latinName : CATEGORY_LABELS[item.category]}
                            <span className="mx-1.5 text-slate-600">·</span>
                            {item.depthZone}
                          </p>
                        </div>

                        {unlocked ? (
                          <span className="font-mono-tech shrink-0 text-xs font-semibold text-amber-400">
                            +{item.points} ball
                          </span>
                        ) : (
                          <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                        )}
                      </div>

                      {unlocked ? (
                        <div className="mt-3 space-y-2 border-t border-slate-700/60 pt-3 text-xs leading-relaxed text-slate-300">
                          <p>{item.description}</p>
                          <p className="text-cyan-200/90">
                            <span className="font-semibold text-cyan-400">Ilmiy fakt: </span>
                            {item.fact}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Toifa: {CATEGORY_LABELS[item.category]} · Nodirligi: {item.rarity}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-3 border-t border-slate-800 pt-3 text-xs text-slate-500">
                          Ushbu obyektni ochish uchun ko‘rsatilgan chuqurlik zonasiga sho‘ng‘ib,
                          24 metr masofadan [F] yoki Skanerlash tugmasini bosing.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div className="space-y-3.5">
              {MISSIONS.map((m) => {
                const done = completedMissionsSet.has(m.id);
                const prog = getMissionProgress(m.id);
                const pct = Math.round((prog.current / prog.target) * 100);

                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-4 ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-950/20'
                        : 'border-slate-800 bg-[#071e36]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                        ) : (
                          <Compass className="h-5 w-5 shrink-0 text-cyan-400" />
                        )}
                        <h3 className="font-display text-base font-bold text-white">
                          {m.title}
                        </h3>
                      </div>

                      <span
                        className={`font-mono-tech text-xs font-semibold ${
                          done ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {done ? 'Bajarilgan' : `Mukofot: +${m.rewardPoints} ball`}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm text-slate-300">{m.description}</p>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-900">
                        <div
                          className={`h-full transition-all ${
                            done ? 'bg-emerald-400' : 'bg-cyan-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-tech text-xs text-slate-300">
                        {prog.current} / {prog.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-6">
              {/* Stats summary */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-[#071e36] p-4">
                  <div className="text-xs text-slate-400">Joriy ball</div>
                  <div className="font-mono-tech mt-1 text-2xl font-bold text-white">
                    {progress.score}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#071e36] p-4">
                  <div className="text-xs text-slate-400">Eng yuqori rekord</div>
                  <div className="font-mono-tech mt-1 text-2xl font-bold text-amber-400">
                    {progress.highScore}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#071e36] p-4">
                  <div className="text-xs text-slate-400">Maksimal chuqurlik</div>
                  <div className="font-mono-tech mt-1 text-2xl font-bold text-cyan-400">
                    {progress.maxDepthReached} m
                  </div>
                </div>
              </div>

              {/* Graphics quality */}
              <div className="rounded-xl border border-slate-800 bg-[#071e36] p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-white">Grafika sifati</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Mobil qurilmalar va kuchsiz kompyuterlar uchun Yengil rejimni tanlang.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeQuality('high')}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        progress.graphicsQuality === 'high'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Yuqori sifat
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeQuality('lite')}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        progress.graphicsQuality === 'lite'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Yengil (Mobil)
                    </button>
                  </div>
                </div>
              </div>

              {/* Audio & Touch controls */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#071e36] p-4">
                  <div>
                    <h3 className="font-semibold text-white">Ovoz effektlari</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Sonar, kashfiyot va to‘qnashuv tovushlari
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                      !progress.muted
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {progress.muted ? 'O‘chiq' : 'Yoqilgan'}
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#071e36] p-4">
                  <div>
                    <h3 className="font-semibold text-white">Sensorli joystik</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Ekrandagi virtual boshqaruv tugmalarini ko‘rsatish
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleTouch}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                      progress.forceTouchControls
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {progress.forceTouchControls ? 'Yoqilgan' : 'Avto'}
                  </button>
                </div>
              </div>

              {/* Controls Guide */}
              <div className="rounded-xl border border-slate-800 bg-[#071e36] p-4">
                <h3 className="font-semibold text-white">Boshqaruv tugmalari</h3>
                <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-300 sm:grid-cols-2">
                  <div><span className="font-mono-tech text-cyan-300">W / S / ↑ / ↓</span> — Oldinga va orqaga suzish</div>
                  <div><span className="font-mono-tech text-cyan-300">A / D / ← / →</span> — Chapga va o‘ngga burilish</div>
                  <div><span className="font-mono-tech text-cyan-300">Space / E</span> — Yuqoriga ko‘tarilish</div>
                  <div><span className="font-mono-tech text-cyan-300">Shift / Q</span> — Pastga sho‘ng‘ish</div>
                  <div><span className="font-mono-tech text-cyan-300">F (ushlab turish)</span> — Yaqin obyektni skanerlash</div>
                  <div><span className="font-mono-tech text-cyan-300">C / Sichqoncha</span> — Kamera burchagini o‘zgartirish</div>
                  <div><span className="font-mono-tech text-cyan-300">1 / 2 / 3</span> — Tezlik uzatmasini tanlash</div>
                  <div><span className="font-mono-tech text-cyan-300">P / Esc</span> — O‘yinni pauza qilish</div>
                </div>
              </div>

              {/* Reset Data */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-950/15 p-4">
                <div>
                  <h3 className="font-semibold text-rose-200">Tadqiqot natijalarini tozalash</h3>
                  <p className="mt-0.5 text-xs text-rose-300/75">
                    Barcha topilgan obyektlar va missiyalar noldan boshlanadi (eng yuqori rekord saqlanadi).
                  </p>
                </div>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/60 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Qayta boshlash</span>
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetProgress();
                      }}
                      className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      Ha, tozalash
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300"
                    >
                      Bekor qilish
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
