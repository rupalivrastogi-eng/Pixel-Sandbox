export type MaterialId =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'wood'
  | 'leaves'
  | 'sand'
  | 'water'
  | 'glass'
  | 'tnt'
  | 'lava'
  | 'diamond';

export type ToolId = 'grab' | 'build' | 'blast' | 'erase';

export type BrushSize = 's' | 'm' | 'l';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type PresetId = 'cottage' | 'castle' | 'volcano' | 'pyramid' | 'flat';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  sizeScale: number; // Relative to base pixel size (e.g. sand & water slightly tinier)
  mass: number;
  restitution: number; // Bounciness 0..1
  friction: number; // Surface drag 0..1
  drag: number; // Air resistance
  solid: boolean;
  fluid?: boolean;
  granular?: boolean;
  fragile?: boolean;
  explosive?: boolean;
  hot?: boolean;
  flammable?: boolean;
  glowColor?: string;
  // Swatch & base rendering palette
  base: string;
  top: string;
  shade: string;
  accent: string;
  border: string;
  alpha?: number;
}

export interface PixelBox {
  id: number;
  mat: MaterialId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  half: number;
  angle: number;
  angVel: number;
  variant: number; // 0..3 subtle texture variation
  sleepTimer: number;
  sleeping: boolean;
  // Special states
  fuse: number; // > 0 when TNT is ignited (seconds remaining)
  burn: number; // > 0 when wood/leaves are on fire
  life?: number; // For glass shards / transient debris
  maxLife?: number;
  grabbedBy: number | null; // Pointer ID currently holding this box
  grounded: boolean;
  hitCooldown: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  rotation: number;
  angVel: number;
  shape: 'square' | 'ring';
}

export interface PointerGrab {
  pointerId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  // Velocity history for ultra-satisfying mobile flicks
  samples: Array<{ x: number; y: number; t: number }>;
  grabbedIds: number[];
  offsets: Map<number, { ox: number; oy: number }>;
  lastSpawnX: number;
  lastSpawnY: number;
  spawnAccum: number;
  isDown: boolean;
  startedAt: number;
}

export interface Cloud {
  x: number;
  y: number; // Normalized 0..0.42
  w: number;
  h: number;
  speed: number;
  blocks: Array<{ cx: number; cy: number; cw: number; ch: number }>;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  twinklePhase: number;
}

export interface HudSnapshot {
  pixelCount: number;
  heldCount: number;
  fps: number;
  gravityOn: boolean;
  preset: PresetId;
}

export interface SavedPixel {
  m: MaterialId;
  nx: number; // Normalized x (0..1 of world width)
  ny: number; // Distance above floor in baseSize units
  v: number;
}
