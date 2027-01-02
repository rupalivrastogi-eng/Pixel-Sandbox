export type MaterialId =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'wood'
  | 'leaves'
  | 'sand'
  | 'water'
  | 'glass'
  | 'obsidian'
  | 'bedrock'
  | 'tnt'
  | 'lava'
  | 'diamond'
  | 'pickaxe'
  | 'golden_apple'
  | 'villager_egg'
  | 'zombie_egg'
  | 'iron_golem';

export type ToolId = 'grab' | 'build' | 'blast' | 'erase';

export type BrushSize = 's' | 'm' | 'l';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type PresetId = 'cottage' | 'castle' | 'volcano' | 'pyramid' | 'flat';

export type MobKind = 'villager' | 'zombie' | 'golem';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  sizeScale: number;
  mass: number;
  restitution: number;
  friction: number;
  drag: number;
  solid: boolean;
  fluid?: boolean;
  granular?: boolean;
  fragile?: boolean;
  explosive?: boolean;
  hot?: boolean;
  flammable?: boolean;
  static?: boolean; // Immovable except when grabbed by the player!
  indestructible?: boolean;
  blastResist?: number;
  isItem?: boolean;
  isPickaxe?: boolean;
  isFood?: boolean;
  isVillagerEgg?: boolean;
  isZombieEgg?: boolean;
  spawnsGolem?: boolean;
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
  variant: number;
  sleepTimer: number;
  sleeping: boolean;
  damage: number; // 0, 1, 2 (3 pickaxe strikes -> break)
  damageFlash: number;
  fuse: number;
  burn: number;
  life?: number;
  maxLife?: number;
  grabbedBy: number | null;
  grounded: boolean;
  hitCooldown: number;
  pickaxeCooldown: number;
}

export interface Mob {
  id: number;
  kind: MobKind;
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
  attackCooldown: number;
  walkPhase: number;
  walkTimer: number;
  jumpCooldown: number;
  grounded: boolean;
  grabbedBy: number | null;
  burn: number;
  hitCooldown: number;
  variant: number; // Robe/tint variant
}

export interface RainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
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
  x: number; // World coordinates
  y: number;
  screenX: number;
  screenY: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  samples: Array<{ x: number; y: number; t: number }>;
  grabbedIds: number[];
  grabbedMobIds: number[];
  offsets: Map<number, { ox: number; oy: number }>;
  mobOffsets: Map<number, { ox: number; oy: number }>;
  lastSpawnX: number;
  lastSpawnY: number;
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
  zombieCount: number;
  golemCount: number;
  heldCount: number;
  fps: number;
  gravityOn: boolean;
  rainOn: boolean;
  preset: PresetId;
  canPan: boolean;
}

export interface SavedPixel {
  m: MaterialId;
  nx: number;
  ny: number;
  v: number;
}

export interface SavedMob {
  k: MobKind;
  nx: number;
  ny: number;
  hp: number;
  r: number;
}
