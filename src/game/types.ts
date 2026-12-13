export type CameraMode = 'chase' | 'cockpit' | 'orbit';
export type SpeedGear = 1 | 2 | 3;
export type GraphicsQuality = 'high' | 'lite';
export type GameStatus = 'playing' | 'paused' | 'title';

export type ObjectCategory =
  | 'creature'
  | 'flora'
  | 'relic'
  | 'geology';

export interface DiscoverableSpec {
  id: string;
  name: string;
  latinName: string;
  category: ObjectCategory;
  depthZone: string;
  rarity: 'Oddiy' | 'Kamdan-kam' | 'Noyob' | 'Afsonaviy';
  points: number;
  description: string;
  fact: string;
  colorHex: string;
}

export interface MissionSpec {
  id: string;
  title: string;
  description: string;
  rewardPoints: number;
  type: 'scan_ids' | 'scan_category' | 'reach_depth' | 'total_scans';
  targetIds?: string[];
  targetCategory?: ObjectCategory;
  targetCount?: number;
  targetDepth?: number;
}

export interface RadarBlip {
  id: string;
  specId: string;
  name: string;
  category: ObjectCategory;
  dx: number; // relative X from submarine (world units)
  dz: number; // relative Z from submarine (world units)
  dy: number; // relative Y
  discovered: boolean;
}

export interface TargetInfo {
  instanceId: string;
  specId: string;
  name: string;
  category: ObjectCategory;
  distance: number;
  maxScanRange: number;
  inRange: boolean;
  discovered: boolean;
  screenX: number;
  screenY: number;
  visibleOnScreen: boolean;
}

export interface TelemetryState {
  depth: number;          // meters (0..180)
  maxDepth: number;
  speedKnots: number;     // display speed
  energy: number;         // 0..100
  hull: number;           // 0..100
  headingDeg: number;     // 0..360 (0 = North / -Z)
  posX: number;
  posY: number;
  posZ: number;
  gear: SpeedGear;
  cameraMode: CameraMode;
  nearBoundary: boolean;
  collisionFlash: number; // 0..1
  scanningProgress: number; // 0..1
  scanningTargetName: string | null;
  nearestTarget: TargetInfo | null;
  radarBlips: RadarBlip[];
  recharging: boolean;
}

export interface SavedProgress {
  discoveredIds: string[];
  completedMissionIds: string[];
  score: number;
  highScore: number;
  maxDepthReached: number;
  graphicsQuality: GraphicsQuality;
  muted: boolean;
  forceTouchControls: boolean;
}

export interface ToastNotice {
  id: number;
  title: string;
  subtitle: string;
  points?: number;
  tone: 'discovery' | 'mission' | 'warning' | 'info';
}
