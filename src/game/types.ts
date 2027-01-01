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
  | 'diamond'
  | 'obsidian'
  | 'bedrock'
  | 'pickaxe'
  | 'villager_egg';

export type ToolId = 'grab' | 'build' | 'blast' | 'erase';

export type BrushSize = 's' | 'm' | 'l';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type PresetId = 'cottage' | 'castle' | 'volcano' | 'pyramid' | 'flat';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  sizeScale: number; // Relative to base pixel size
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
  static?: boolean; // Immovable (Bedrock)
  indestructible?: boolean; // Cannot be broken by TNT, lava, or pickaxe
  blastResist?: number; // 0 = normal, 1 = blast-proof
  isItem?: boolean; // Non-cube sprite (pickaxe, egg)
  isPickaxe?: boolean;
  isEgg?: boolean;
  glowColor?: string;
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
  variant: number; // 0..3 subtle variation
  sleepTimer: number;
  sleeping: boolean;
  // Damage & special states
  damage: number; // 0, 1, 2 (at 3 pickaxe hits -> break!)
  damageFlash: number; // Brief white/red hit feedback timer
  fuse: number; // > 0 when TNT is ignited
  burn: number; // > 0 when wood/leaves are on fire
  life?: number; // For glass shards / transient debris
  maxLife?: number;
  grabbedBy: number | null;
  grounded: boolean;
  hitCooldown: number;
  pickaxeCooldown: number; // Per-box cooldown so pushing pickaxe counts discrete strikes
}

export interface Villager {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  hurtTimer: number;
  walkPhase: number;
  walkTimer: number;
  jumpCooldown: number;
  grounded: boolean;
  grabbedBy: number | null;
  burn: number;
  hitCooldown: number;
  robeVariant: number; // 0=brown, 1=olive, 2=plum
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
  samples: Array<{ x: number; y: number; t: number }>;
  grabbedIds: number[];
  grabbedVillagerIds: number[];
  offsets: Map<number, { ox: number; oy: number }>;
  villagerOffsets: Map<number, { ox: number; oy: number }>;
  lastSpawnX: number;
  lastSpawnY: number;
  spawnAccum: number;
  isDown: boolean;
  startedAt: number;
}

export interface Cloud {
  x: number;
  y: number;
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
  villagerCount: number;
  heldCount: number;
  fps: number;
  gravityOn: boolean;
  preset: PresetId;
}

export interface SavedPixel {
  m: MaterialId;
  nx: number;
  ny: number;
  v: number;
}

export interface SavedVillager {
  nx: number;
  ny: number;
  hp: number;
  r: number;
}
