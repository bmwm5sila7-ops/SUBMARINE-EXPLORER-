import { SavedProgress } from './types';

const STORAGE_KEY = 'submarine_explorer_save_v1';

export const DEFAULT_SAVE: SavedProgress = {
  discoveredIds: [],
  completedMissionIds: [],
  score: 0,
  highScore: 0,
  maxDepthReached: 0,
  graphicsQuality: 'high',
  muted: false,
  forceTouchControls: false,
};

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      discoveredIds: Array.isArray(parsed.discoveredIds) ? parsed.discoveredIds : [],
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? parsed.completedMissionIds
        : [],
      score: typeof parsed.score === 'number' ? parsed.score : 0,
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      maxDepthReached:
        typeof parsed.maxDepthReached === 'number' ? parsed.maxDepthReached : 0,
      graphicsQuality:
        parsed.graphicsQuality === 'lite' ? 'lite' : 'high',
      muted: Boolean(parsed.muted),
      forceTouchControls: Boolean(parsed.forceTouchControls),
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearRunProgress(keepHighScore = true): SavedProgress {
  const prev = loadProgress();
  const next: SavedProgress = {
    ...DEFAULT_SAVE,
    highScore: keepHighScore ? prev.highScore : 0,
    graphicsQuality: prev.graphicsQuality,
    muted: prev.muted,
    forceTouchControls: prev.forceTouchControls,
  };
  saveProgress(next);
  return next;
}
