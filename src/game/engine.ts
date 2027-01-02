import { sound } from './audio';
import { MATERIALS, triggerHaptic } from './materials';
import { buildPresetSpawns } from './presets';
import { SandboxRenderer } from './renderer';
import {
  BrushSize,
  Cloud,
  HudSnapshot,
  MaterialId,
  Mob,
  MobKind,
  Particle,
  PixelBox,
  PointerGrab,
  PresetId,
  RainDrop,
  SavedMob,
  SavedPixel,
  Star,
  TimeOfDay,
  ToolId,
} from './types';

const SAVE_KEY = 'pixel_sandbox_world_v3';
const MAX_PIXELS = 620;
const MAX_MOBS = 28;
const MAX_PARTICLES = 220;
const FIXED_DT = 1 / 60;
const WORLD_WIDTH_FACTOR = 1.45; // Expanded playable map!

export class SandboxEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new SandboxRenderer();

  private viewW = 1;
  private viewH = 1;
  private worldW = 1;
  private camX = 0;
  private dpr = 1;
  private floorY = 1;
  private dockReserve = 128;
  private baseSize = 18;

  private boxes: PixelBox[] = [];
  private mobs: Mob[] = [];
  private rain: RainDrop[] = [];
  private particles: Particle[] = [];
  private clouds: Cloud[] = [];
  private stars: Star[] = [];
  private pointers = new Map<number, PointerGrab>();
  private grid = new Map<number, number[]>();
  private nextId = 1;

  private tool: ToolId = 'grab';
  private material: MaterialId = 'wood';
  private brushSize: BrushSize = 'm';
  private timeOfDay: TimeOfDay = 'day';
  private rainOn = false;
  private gravityOn = true;
  private currentPreset: PresetId = 'cottage';
  private paused = false;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private elapsedTime = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudTimer = 0;
  private saveTimer = 0;
  private rainSpawnTimer = 0;

  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  private lastTickAt = 0;
  private ambientLeafTimer = 0;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private resizeObserver: ResizeObserver | null = null;
  private initialized = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.onHudUpdate = onHudUpdate;

    this.initBackdrop();
    this.bindEvents();
    this.resize(true);

    if (!this.tryLoadSave()) {
      this.loadPreset('cottage', false);
    }

    this.start();
  }

  private initBackdrop(): void {
    this.clouds = [];
    for (let i = 0; i < 7; i++) {
      const blocks = [];
      const w = 56 + Math.random() * 64;
      blocks.push({ cx: 0, cy: 10, cw: w, ch: 14 });
      blocks.push({ cx: w * 0.16, cy: 0, cw: w * 0.56, ch: 12 });
      this.clouds.push({
        x: Math.random(),
        y: 0.08 + Math.random() * 0.28,
        w,
        h: 24,
        speed: 0.008 + Math.random() * 0.01,
        blocks,
      });
    }

    this.stars = [];
    for (let i = 0; i < 50; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.65,
        size: Math.random() > 0.78 ? 3 : 2,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private initRain(): void {
    this.rain = [];
    const count = Math.min(110, Math.round(this.worldW / 9));
    for (let i = 0; i < count; i++) {
      this.rain.push({
        x: Math.random() * this.worldW,
        y: Math.random() * this.floorY,
        speed: 520 + Math.random() * 200,
        len: 10 + Math.random() * 8,
      });
    }
  }

  panBy(dx: number): void {
    const maxCam = Math.max(0, this.worldW - this.viewW);
    this.camX = Math.max(0, Math.min(maxCam, this.camX + dx));
  }

  setDockReserve(px: number): void {
    const next = Math.max(88, Math.min(220, px));
    if (Math.abs(next - this.dockReserve) < 2) return;
    const oldFloor = this.floorY;
    this.dockReserve = next;
    this.floorY = Math.max(180, this.viewH - this.dockReserve);
    const delta = this.floorY - oldFloor;

    for (const b of this.boxes) {
      if (MATERIALS[b.mat].static) {
        b.y = Math.min(this.floorY - b.half, b.y + delta);
      } else if (b.y + b.half > this.floorY) {
        b.y = this.floorY - b.half;
        b.vy = 0;
      }
    }
    for (const m of this.mobs) {
      if (m.y + m.h * 0.5 > this.floorY) {
        m.y = this.floorY - m.h * 0.5;
        m.vy = 0;
      }
    }
  }

  setTool(tool: ToolId): void {
    if (this.tool === tool) return;
    this.tool = tool;
    if (tool !== 'grab') {
      this.pointers.forEach((p) => this.releaseGrab(p, 0, 0));
    }
  }

  setMaterial(mat: MaterialId): void {
    this.material = mat;
  }

  setBrushSize(size: BrushSize): void {
    this.brushSize = size;
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
  }

  toggleRain(): boolean {
    this.rainOn = !this.rainOn;
    sound.setRain(this.rainOn);
    if (this.rainOn) {
      this.initRain();
      // Gently extinguish active fires immediately when rain starts!
      for (const b of this.boxes) b.burn = 0;
      for (const m of this.mobs) m.burn = 0;
    }
    this.emitHud();
    return this.rainOn;
  }

  toggleGravity(): boolean {
    this.gravityOn = !this.gravityOn;
    for (const b of this.boxes) {
      if (MATERIALS[b.mat].static) continue;
      b.sleeping = false;
      b.sleepTimer = 0;
      if (!this.gravityOn) {
        b.vy -= 40 + Math.random() * 70;
        b.angVel += (Math.random() - 0.5) * 3;
      }
    }
    for (const m of this.mobs) {
      if (!this.gravityOn) m.vy -= 60;
    }
    this.emitHud();
    return this.gravityOn;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private getBrushRadius(): number {
    const mult = this.brushSize === 's' ? 1.15 : this.brushSize === 'm' ? 2.1 : 3.3;
    return this.baseSize * mult;
  }

  private getMaxGrabCount(): number {
    return this.brushSize === 's' ? 1 : this.brushSize === 'm' ? 8 : 18;
  }

  resize(force = false): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(320, Math.floor(rect?.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (!force && w === this.viewW && h === this.viewH && dpr === this.dpr) return;

    const oldWorldW = this.worldW;
    const oldFloor = this.floorY;

    this.viewW = w;
    this.viewH = h;
    this.worldW = Math.round(w * WORLD_WIDTH_FACTOR);
    this.dpr = dpr;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    // Slightly more compact crisp blocks so more of the expanded world fits comfortably!
    const idealBase = w < 520 ? Math.max(16, Math.min(20, w / 21)) : w < 960 ? 18 : 20;
    this.baseSize = Math.round(idealBase / 2) * 2;
    this.floorY = Math.max(180, this.viewH - this.dockReserve);

    const maxCam = Math.max(0, this.worldW - this.viewW);
    if (!this.initialized) {
      this.camX = maxCam * 0.5;
    } else {
      this.camX = Math.max(0, Math.min(maxCam, this.camX));
    }

    if (this.initialized && this.boxes.length > 0 && oldWorldW > 10) {
      const rx = this.worldW / oldWorldW;
      for (const b of this.boxes) {
        const dist = oldFloor - b.y;
        b.x = Math.max(b.half, Math.min(this.worldW - b.half, b.x * rx));
        b.y = Math.max(b.half, Math.min(this.floorY - b.half, this.floorY - dist));
        if (!MATERIALS[b.mat].static) b.sleeping = false;
      }
      for (const m of this.mobs) {
        const dist = oldFloor - m.y;
        m.x = Math.max(m.w * 0.5, Math.min(this.worldW - m.w * 0.5, m.x * rx));
        m.y = Math.max(m.h * 0.5, Math.min(this.floorY - m.h * 0.5, this.floorY - dist));
      }
    }
    if (this.rainOn) this.initRain();
    this.initialized = true;
  }

  loadPreset(preset: PresetId, playSound = true): void {
    this.currentPreset = preset;
    this.boxes = [];
    this.mobs = [];
    this.particles = [];
    this.pointers.clear();
    this.shakeMag = 0;

    // Center camera over the middle of the expanded diorama!
    this.camX = Math.max(0, (this.worldW - this.viewW) * 0.5);

    const { spawns, mobs } = buildPresetSpawns(preset, this.worldW, this.floorY, this.baseSize);
    for (let i = 0; i < spawns.length && this.boxes.length < MAX_PIXELS; i++) {
      const s = spawns[i];
      const box = this.createBox(s.mat, s.x, s.y);
      box.sleeping = true;
      box.sleepTimer = 1.0;
      box.grounded = true;
      this.boxes.push(box);
    }

    for (const ms of mobs) {
      this.spawnMob(ms.kind, ms.x, ms.y, ms.variant);
    }

    if (playSound) {
      sound.playPickup(4);
      triggerHaptic(18);
    }
    this.saveWorld();
    this.emitHud();
  }

  clearWorld(): void {
    const step = Math.max(1, Math.floor(this.boxes.length / 40));
    for (let i = 0; i < this.boxes.length; i += step) {
      const b = this.boxes[i];
      this.spawnParticle(b.x, b.y, MATERIALS[b.mat].base, 1, 70);
    }
    this.boxes = [];
    this.mobs = [];
    this.pointers.clear();
    this.saveWorld();
    sound.playThrow(0.4);
    triggerHaptic(14);
    this.emitHud();
  }

  dropBoxShower(mat: MaterialId, count = 16): void {
    sound.unlock();
    const startX = this.camX + this.viewW * 0.2 + Math.random() * (this.viewW * 0.6);
    for (let i = 0; i < count && this.boxes.length < MAX_PIXELS; i++) {
      const x = Math.max(24, Math.min(this.worldW - 24, startX + (Math.random() - 0.5) * this.viewW * 0.35));
      const y = 18 + i * 6;
      const b = this.createBox(mat, x, y);
      b.vx = (Math.random() - 0.5) * 90;
      b.vy = 40 + Math.random() * 80;
      b.angVel = (Math.random() - 0.5) * 4;
      this.boxes.push(b);
    }
    sound.playPlace(mat);
    this.emitHud();
  }

  private createBox(mat: MaterialId, x: number, y: number): PixelBox {
    const def = MATERIALS[mat];
    const size = Math.max(10, Math.round(this.baseSize * def.sizeScale));
    return {
      id: this.nextId++,
      mat,
      x,
      y,
      vx: 0,
      vy: 0,
      size,
      half: size * 0.5,
      angle: 0,
      angVel: 0,
      variant: Math.floor(Math.random() * 4),
      sleepTimer: 0,
      sleeping: def.static ? true : false,
      damage: 0,
      damageFlash: 0,
      fuse: 0,
      burn: 0,
      grabbedBy: null,
      grounded: false,
      hitCooldown: 0,
      pickaxeCooldown: 0,
    };
  }

  private spawnMob(kind: MobKind, x: number, y: number, variant = Math.floor(Math.random() * 3)): Mob | null {
    if (this.mobs.length >= MAX_MOBS) {
      // Remove oldest non-golem first if full
      const idx = this.mobs.findIndex((m) => m.kind !== 'golem');
      this.mobs.splice(idx >= 0 ? idx : 0, 1);
    }
    const isGolem = kind === 'golem';
    const w = Math.max(isGolem ? 24 : 15, Math.round(this.baseSize * (isGolem ? 1.38 : 0.85)));
    const h = Math.max(isGolem ? 42 : 28, Math.round(this.baseSize * (isGolem ? 2.3 : 1.65)));
    const maxHp = isGolem ? 250 : kind === 'zombie' ? 90 : 100;

    const m: Mob = {
      id: this.nextId++,
      kind,
      x: Math.max(w, Math.min(this.worldW - w, x)),
      y: Math.max(h * 0.5, Math.min(this.floorY - h * 0.5, y)),
      vx: 0,
      vy: -80,
      w,
      h,
      facing: Math.random() > 0.5 ? 1 : -1,
      hp: maxHp,
      maxHp,
      hurtTimer: 0,
      attackCooldown: 0,
      walkPhase: Math.random() * 6,
      walkTimer: 1 + Math.random() * 2.4,
      jumpCooldown: 0,
      grounded: false,
      grabbedBy: null,
      burn: 0,
      hitCooldown: 0,
      variant,
    };
    this.mobs.push(m);
    if (kind === 'zombie') sound.playZombieGroan();
    else if (kind === 'golem') sound.playGolemSlam();
    return m;
  }

  private hatchEgg(egg: PixelBox, kind: MobKind): void {
    const idx = this.boxes.indexOf(egg);
    if (idx < 0) return;
    this.boxes.splice(idx, 1);

    sound.playEggHatch();
    triggerHaptic([12, 18, 14]);
    const c1 = kind === 'zombie' ? '#00AFAF' : '#BD8B72';
    const c2 = kind === 'zombie' ? '#72A858' : '#563C33';
    this.spawnParticle(egg.x, egg.y, c1, 6, 145, 420, 4);
    this.spawnParticle(egg.x, egg.y, c2, 5, 125, 420, 3.5);
    this.spawnRing(egg.x, egg.y, egg.size * 1.25, '#FFF6CC');
    this.spawnMob(kind, egg.x, egg.y - this.baseSize * 0.45);
    this.emitHud();
  }

  private feedGoldenApple(apple: PixelBox, mob: Mob): void {
    const idx = this.boxes.indexOf(apple);
    if (idx < 0) return;
    this.boxes.splice(idx, 1);

    const healAmt = mob.kind === 'golem' ? 80 : 50;
    mob.hp = Math.min(mob.maxHp, mob.hp + healAmt);
    mob.burn = 0;
    sound.playHeal();
    triggerHaptic([10, 22, 10]);
    this.spawnParticle(mob.x, mob.y - mob.h * 0.35, '#FFD429', 6, 100, -100, 4);
    this.spawnParticle(mob.x, mob.y - mob.h * 0.25, '#52E081', 5, 90, -120, 4);
    this.emitHud();
  }

  private damageMob(m: Mob, amount: number, kbX = 0, kbY = -170, ignoreCooldown = false): void {
    if ((!ignoreCooldown && m.hitCooldown > 0) || m.hp <= 0) return;
    m.hp -= amount;
    m.hurtTimer = 0.22;
    m.hitCooldown = 0.26;
    m.vx += kbX;
    m.vy = Math.min(m.vy, kbY);
    m.grounded = false;

    this.spawnParticle(m.x, m.y - m.h * 0.1, '#EF4444', 4, 110, 340, 3.6);

    if (m.hp <= 0) {
      const idx = this.mobs.indexOf(m);
      if (idx >= 0) this.mobs.splice(idx, 1);
      sound.playMobPop();
      triggerHaptic([18, 20]);
      this.spawnParticle(m.x, m.y, '#E2E8F0', 9, 130, -60, 5);
      this.spawnParticle(m.x, m.y, m.kind === 'zombie' ? '#5D8C47' : '#22C55E', 4, 120, 240, 4);
      this.emitHud();
    } else if (m.kind === 'villager') {
      sound.playVillagerHurt();
      triggerHaptic(12);
    } else if (m.kind === 'zombie') {
      sound.playZombieGroan();
    }
  }

  private strikeWithPickaxe(pickaxe: PixelBox, target: PixelBox): void {
    if (target.pickaxeCooldown > 0 || target.life !== undefined) return;
    const def = MATERIALS[target.mat];
    if (def.isPickaxe) return;

    target.pickaxeCooldown = 0.22;
    target.damageFlash = 0.11;

    if (def.indestructible) {
      sound.playPickaxeHit(1, true);
      triggerHaptic(12);
      this.spawnParticle(target.x, target.y, '#CBD5E1', 4, 120, 280, 3);
      pickaxe.vx = -pickaxe.vx * 0.45 + (pickaxe.x < target.x ? -70 : 70);
      pickaxe.vy = -pickaxe.vy * 0.45 - 50;
      return;
    }

    if (def.isVillagerEgg) {
      this.hatchEgg(target, 'villager');
      return;
    }
    if (def.isZombieEgg) {
      this.hatchEgg(target, 'zombie');
      return;
    }

    target.damage += 1;
    sound.playPickaxeHit(target.damage, false);
    triggerHaptic(10);
    this.spawnParticle(target.x, target.y, def.top, 4, 110, 340, 3.6);

    if (target.damage >= 3) {
      const idx = this.boxes.indexOf(target);
      if (idx >= 0) {
        this.boxes.splice(idx, 1);
        sound.playBlockBreak();
        triggerHaptic([12, 16]);
        this.spawnParticle(target.x, target.y, def.base, 8, 165, 420, 4.5);
        if (target.mat === 'tnt') this.triggerBlast(target.x, target.y, this.baseSize * 6.0, 1.1);
        else if (target.mat === 'glass') sound.playShatter();
        this.saveTimer = 0.8;
        this.emitHud();
      }
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    color: string,
    count = 1,
    speed = 110,
    gravity = 520,
    sizeBase = 4.5
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.85) * speed;
      const maxLife = 0.28 + Math.random() * 0.34;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag - (gravity > 0 ? 45 : 0),
        size: sizeBase * (0.65 + Math.random() * 0.7),
        color,
        alpha: 0.95,
        life: maxLife,
        maxLife,
        gravity,
        rotation: 0,
        angVel: 0,
        shape: 'square',
      });
    }
  }

  private spawnRing(x: number, y: number, radius: number, color: string): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: radius,
      color,
      alpha: 0.88,
      life: 0.28,
      maxLife: 0.28,
      gravity: 0,
      rotation: 0,
      angVel: 0,
      shape: 'ring',
    });
  }

  private saveWorld(): void {
    try {
      const pixels: SavedPixel[] = this.boxes
        .filter((b) => b.life === undefined)
        .slice(0, MAX_PIXELS)
        .map((b) => ({
          m: b.mat,
          nx: Number((b.x / Math.max(1, this.worldW)).toFixed(4)),
          ny: Number(((this.floorY - b.y) / Math.max(1, this.baseSize)).toFixed(2)),
          v: b.variant,
        }));
      const mobs: SavedMob[] = this.mobs.map((m) => ({
        k: m.kind,
        nx: Number((m.x / Math.max(1, this.worldW)).toFixed(4)),
        ny: Number(((this.floorY - m.y) / Math.max(1, this.baseSize)).toFixed(2)),
        hp: m.hp,
        r: m.variant,
      }));
      localStorage.setItem(SAVE_KEY, JSON.stringify({ preset: this.currentPreset, pixels, mobs }));
    } catch {
      // Ignore quota errors
    }
  }

  private tryLoadSave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {
        preset?: PresetId;
        pixels?: SavedPixel[];
        mobs?: SavedMob[];
      };
      if (!parsed.pixels || !Array.isArray(parsed.pixels) || parsed.pixels.length < 4) return false;
      this.currentPreset = parsed.preset || 'cottage';
      this.boxes = [];
      for (const s of parsed.pixels.slice(0, MAX_PIXELS)) {
        if (!MATERIALS[s.m]) continue;
        const x = Math.max(12, Math.min(this.worldW - 12, s.nx * this.worldW));
        const y = Math.max(12, Math.min(this.floorY - 6, this.floorY - s.ny * this.baseSize));
        const b = this.createBox(s.m, x, y);
        b.variant = s.v ?? b.variant;
        b.sleeping = true;
        b.sleepTimer = 1;
        b.grounded = true;
        this.boxes.push(b);
      }
      this.mobs = [];
      if (Array.isArray(parsed.mobs)) {
        for (const sm of parsed.mobs.slice(0, MAX_MOBS)) {
          const m = this.spawnMob(sm.k, sm.nx * this.worldW, this.floorY - sm.ny * this.baseSize, sm.r);
          if (m) m.hp = Math.min(m.maxHp, sm.hp || m.maxHp);
        }
      }
      return this.boxes.length > 0;
    } catch {
      return false;
    }
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown, { passive: false });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: false });
    window.addEventListener('pointercancel', this.handlePointerUp, { passive: false });

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.handleWindowResize);
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    sound.setRain(false);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleWindowResize);
    this.resizeObserver?.disconnect();
  }

  private handleWindowResize = (): void => {
    this.resize();
  };

  private pointerWorldPos(e: PointerEvent): { x: number; y: number; sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return { x: sx + this.camX, y: sy, sx, sy };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    sound.unlock();
    const { x, y, sx, sy } = this.pointerWorldPos(e);
    const now = performance.now();

    const p: PointerGrab = {
      pointerId: e.pointerId,
      x,
      y,
      screenX: sx,
      screenY: sy,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      samples: [{ x, y, t: now }],
      grabbedIds: [],
      grabbedMobIds: [],
      offsets: new Map(),
      mobOffsets: new Map(),
      lastSpawnX: x,
      lastSpawnY: y,
      isDown: true,
      startedAt: now,
    };
    this.pointers.set(e.pointerId, p);

    if (this.tool === 'grab') {
      this.tryGrab(p);
    } else if (this.tool === 'build') {
      this.buildAt(x, y, true);
    } else if (this.tool === 'blast') {
      this.triggerBlast(x, y, this.getBrushRadius() * 2.5, 1.0);
    } else if (this.tool === 'erase') {
      this.eraseAt(x, y);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p || !p.isDown) return;
    const { x, y, sx, sy } = this.pointerWorldPos(e);
    const now = performance.now();

    p.prevX = p.x;
    p.prevY = p.y;
    p.x = x;
    p.y = y;
    p.screenX = sx;
    p.screenY = sy;

    p.samples.push({ x, y, t: now });
    while (p.samples.length > 2 && now - p.samples[0].t > 95) p.samples.shift();
    const oldest = p.samples[0];
    const dt = Math.max(0.012, (now - oldest.t) / 1000);
    p.vx = Math.max(-1200, Math.min(1200, (x - oldest.x) / dt));
    p.vy = Math.max(-1200, Math.min(1200, (y - oldest.y) / dt));

    if (this.tool === 'grab') {
      if (p.grabbedIds.length === 0 && p.grabbedMobIds.length === 0) {
        this.tryGrab(p);
      }
    } else if (this.tool === 'build') {
      const dist = Math.hypot(x - p.lastSpawnX, y - p.lastSpawnY);
      const isItem = MATERIALS[this.material].isItem;
      const step = isItem
        ? this.baseSize * 1.8
        : this.material === 'sand' || this.material === 'water' || this.material === 'lava'
          ? this.baseSize * 0.72
          : this.baseSize * 0.98;
      if (dist >= step) {
        this.buildAt(x, y, false);
        p.lastSpawnX = x;
        p.lastSpawnY = y;
      }
    } else if (this.tool === 'erase') {
      this.eraseAt(x, y);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;

    if (this.tool === 'grab') {
      const now = performance.now();
      const oldest = p.samples[0];
      const dt = Math.max(0.014, (now - oldest.t) / 1000);
      const stale = p.samples.length > 0 && now - p.samples[p.samples.length - 1].t > 90;
      const vx = stale ? 0 : Math.max(-1100, Math.min(1100, (p.x - oldest.x) / dt));
      const vy = stale ? 0 : Math.max(-1100, Math.min(1100, (p.y - oldest.y) / dt));
      this.releaseGrab(p, vx, vy);
    }

    this.pointers.delete(e.pointerId);
    this.saveTimer = 0.8;
  };

  private tryGrab(p: PointerGrab): void {
    const radius = this.getBrushRadius();
    const maxCount = this.getMaxGrabCount();

    // Grab mobs (Villagers, Zombies, Iron Golems!)
    for (const m of this.mobs) {
      if (m.grabbedBy !== null) continue;
      if (Math.hypot(m.x - p.x, m.y - p.y) <= radius + m.h * 0.35) {
        m.grabbedBy = p.pointerId;
        m.grounded = false;
        p.grabbedMobIds.push(m.id);
        p.mobOffsets.set(m.id, { ox: (m.x - p.x) * 0.5, oy: (m.y - p.y) * 0.5 });
      }
    }

    // Grab boxes — INCLUDING Bedrock! (Only WE the player can grab and move Bedrock!)
    const candidates: Array<{ b: PixelBox; dist: number }> = [];
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.grabbedBy !== null || b.life !== undefined) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= radius + b.half) {
        const def = MATERIALS[b.mat];
        // Prioritize tools/food so grabbing Pickaxe or Golden Apple feels effortless
        const weight = def.isPickaxe || def.isFood ? d * 0.3 : d;
        candidates.push({ b, dist: weight });
      }
    }

    if (candidates.length === 0 && p.grabbedMobIds.length === 0) return;

    candidates.sort((a, b) => a.dist - b.dist);
    const chosen = candidates.slice(0, maxCount);

    for (const { b } of chosen) {
      b.grabbedBy = p.pointerId;
      b.sleeping = false;
      b.sleepTimer = 0;
      p.grabbedIds.push(b.id);
      p.offsets.set(b.id, {
        ox: (b.x - p.x) * 0.62,
        oy: (b.y - p.y) * 0.62,
      });
    }

    sound.playPickup(chosen.length + p.grabbedMobIds.length);
    triggerHaptic(10);
    this.emitHud();
  }

  private releaseGrab(p: PointerGrab, throwVx: number, throwVy: number): void {
    const speed = Math.hypot(throwVx, throwVy);
    const boost = speed > 220 ? 1.08 : 1.0;

    for (const b of this.boxes) {
      if (b.grabbedBy === p.pointerId) {
        b.grabbedBy = null;
        if (MATERIALS[b.mat].static) {
          // Bedrock immediately locks right back in place where we dropped it!
          b.vx = 0;
          b.vy = 0;
          b.angVel = 0;
          b.angle = 0;
          b.sleeping = true;
          b.grounded = true;
        } else {
          b.sleeping = false;
          b.sleepTimer = 0;
          const spread = p.grabbedIds.length > 1 ? 0.05 : 0;
          b.vx = throwVx * boost + (Math.random() - 0.5) * speed * spread;
          b.vy = throwVy * boost + (Math.random() - 0.5) * speed * spread;
          b.angVel = throwVx * 0.005 + (Math.random() - 0.5) * 3;
        }
      }
    }

    for (const m of this.mobs) {
      if (m.grabbedBy === p.pointerId) {
        m.grabbedBy = null;
        m.vx = throwVx * boost;
        m.vy = throwVy * boost;
      }
    }

    if (speed > 320 && (p.grabbedIds.length > 0 || p.grabbedMobIds.length > 0)) {
      sound.playThrow(Math.min(1, speed / 1000));
      triggerHaptic(14);
    }

    p.grabbedIds = [];
    p.grabbedMobIds = [];
    p.offsets.clear();
    p.mobOffsets.clear();
    this.emitHud();
  }

  private buildAt(x: number, y: number, playAudio: boolean): void {
    if (y >= this.floorY - 4) return;
    const mat = this.material;
    const def = MATERIALS[mat];

    // Iron Golem spawns directly as a live guardian mob!
    if (def.spawnsGolem) {
      this.spawnMob('golem', x, Math.min(this.floorY - this.baseSize * 1.2, y));
      this.spawnParticle(x, y, '#E5DFD5', 6, 90, 260, 4.5);
      this.saveTimer = 0.8;
      this.emitHud();
      return;
    }

    const isSpray = mat === 'sand' || mat === 'water' || mat === 'lava';
    const isItem = Boolean(def.isItem);
    const isStatic = Boolean(def.static);

    const count = isItem || isStatic
      ? 1
      : this.brushSize === 's'
        ? isSpray
          ? 2
          : 1
        : this.brushSize === 'm'
          ? isSpray
            ? 3
            : 2
          : isSpray
            ? 5
            : 3;

    const spread = isItem || isStatic || this.brushSize === 's' ? 0 : this.baseSize * 1.05;
    let spawned = 0;

    for (let i = 0; i < count; i++) {
      if (this.boxes.length >= MAX_PIXELS) {
        const idx = this.boxes.findIndex((b) => b.life !== undefined || b.mat === 'water');
        if (idx >= 0) this.boxes.splice(idx, 1);
        else break;
      }

      let bx = x + (Math.random() - 0.5) * spread * 2;
      let by = y + (Math.random() - 0.5) * spread * 1.4;

      // Grid-snap solid blocks & Bedrock so towers never spawn overlapping!
      if (!isSpray && !isItem) {
        bx = Math.round(bx / this.baseSize) * this.baseSize;
        by = Math.round((this.floorY - this.baseSize * 0.5 - by) / this.baseSize) * this.baseSize;
        by = this.floorY - this.baseSize * 0.5 - by;
      }

      bx = Math.max(this.baseSize * 0.5, Math.min(this.worldW - this.baseSize * 0.5, bx));
      by = Math.max(this.baseSize * 0.5, Math.min(this.floorY - this.baseSize * 0.5, by));

      const minGap = isSpray ? this.baseSize * 0.62 : this.baseSize * 0.9;
      if (this.boxes.some((o) => Math.abs(o.x - bx) < minGap && Math.abs(o.y - by) < minGap)) {
        continue;
      }

      const b = this.createBox(mat, bx, by);
      if (isSpray) {
        b.vx = (Math.random() - 0.5) * 35;
        b.vy = 20;
      }
      this.boxes.push(b);
      spawned++;
    }

    if (spawned > 0) {
      this.spawnParticle(x, y, def.top, 2, 50, 150, 3);
      if (playAudio || Math.random() < 0.45) sound.playPlace(mat);
      this.saveTimer = 0.8;
      this.emitHud();
    }
  }

  private eraseAt(x: number, y: number): void {
    const r = this.getBrushRadius();
    let removed = 0;
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      if (Math.hypot(b.x - x, b.y - y) <= r + b.half) {
        this.spawnParticle(b.x, b.y, MATERIALS[b.mat].base, 2, 70, 220, 4);
        this.boxes.splice(i, 1);
        removed++;
      }
    }
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (Math.hypot(m.x - x, m.y - y) <= r + m.h * 0.35) {
        this.spawnParticle(m.x, m.y, '#CBD5E1', 5, 90, -60, 4);
        this.mobs.splice(i, 1);
        removed++;
      }
    }
    if (removed > 0) {
      sound.playImpact('leaves', 0.45);
      this.saveTimer = 0.8;
      this.emitHud();
    }
  }

  private triggerBlast(x: number, y: number, radius: number, power = 1.0): void {
    sound.playExplosion(power);
    triggerHaptic([22, 28, 40]);
    this.shakeMag = Math.max(this.shakeMag, 8 * power);

    this.spawnRing(x, y, radius * 0.9, '#FFF3B0');
    this.spawnRing(x, y, radius * 0.58, '#FF9F1C');
    this.spawnParticle(x, y, '#FF7B29', 14, 220 * power, 180, 6);
    this.spawnParticle(x, y, '#FFD166', 9, 175 * power, 120, 4.5);
    this.spawnParticle(x, y, '#545B66', 8, 120 * power, -90, 7);

    const toShatter: PixelBox[] = [];
    const toHatch: Array<{ egg: PixelBox; kind: MobKind }> = [];

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const def = MATERIALS[b.mat];
      if (def.static || def.indestructible) continue;

      const dx = b.x - x;
      const dy = b.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist < 0.001) continue;

      const resist = def.blastResist ?? 0;
      const falloff = (1 - dist / radius) * (1 - resist * 0.88);
      if (falloff <= 0.04) continue;

      const force = (560 * power * falloff) / Math.sqrt(def.mass);
      b.sleeping = false;
      b.sleepTimer = 0;
      b.grabbedBy = null;
      b.vx += (dx / dist) * force;
      b.vy += (dy / dist) * force - 155 * falloff * power;
      b.angVel += (Math.random() - 0.5) * 12 * falloff;

      if (b.mat === 'tnt' && b.fuse <= 0 && dist < radius * 0.85) b.fuse = 0.28 + Math.random() * 0.3;
      else if (def.isVillagerEgg && falloff > 0.2) toHatch.push({ egg: b, kind: 'villager' });
      else if (def.isZombieEgg && falloff > 0.2) toHatch.push({ egg: b, kind: 'zombie' });
      else if (b.mat === 'glass' && falloff > 0.35 && b.life === undefined) toShatter.push(b);
      else if (def.flammable && falloff > 0.55 && !this.rainOn) b.burn = Math.max(b.burn, 2.2);
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const dx = m.x - x;
      const dy = m.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius * 1.1 && dist > 0.001) {
        const falloff = 1 - dist / (radius * 1.1);
        const mult = m.kind === 'golem' ? 0.5 : 1.0;
        this.damageMob(m, Math.round(60 * falloff * power * mult), (dx / dist) * 380 * falloff, -280 * falloff, true);
      }
    }

    for (const g of toShatter) this.shatterGlass(g);
    for (const h of toHatch) this.hatchEgg(h.egg, h.kind);
    this.saveTimer = 1.0;
  }

  private shatterGlass(box: PixelBox): void {
    const idx = this.boxes.indexOf(box);
    if (idx < 0) return;
    this.boxes.splice(idx, 1);

    sound.playShatter();
    triggerHaptic(12);
    this.spawnParticle(box.x, box.y, '#E3F9FF', 6, 160, 480, 3.6);

    for (let k = 0; k < 2 && this.boxes.length < MAX_PIXELS; k++) {
      const shard = this.createBox('glass', box.x + (k === 0 ? -4 : 4), box.y);
      shard.size = Math.max(6, Math.round(this.baseSize * 0.44));
      shard.half = shard.size * 0.5;
      shard.vx = box.vx * 0.5 + (Math.random() - 0.5) * 140;
      shard.vy = box.vy * 0.5 - 40 - Math.random() * 70;
      shard.angVel = (Math.random() - 0.5) * 12;
      shard.life = 1.1 + Math.random() * 0.5;
      shard.maxLife = shard.life;
      this.boxes.push(shard);
    }
  }

  private start(): void {
    this.lastFrameTime = performance.now();
    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      if (!this.paused) {
        this.accumulator = Math.min(this.accumulator + rawDt, FIXED_DT * 2);
        while (this.accumulator >= FIXED_DT) {
          this.stepPhysics(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }
      this.draw();

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private stepPhysics(dt: number): void {
    this.elapsedTime += dt;

    // Gentle edge auto-pan when holding/dragging a block right at the viewport edge!
    this.pointers.forEach((p) => {
      if (!p.isDown || this.worldW <= this.viewW) return;
      if (p.screenX < 36) this.panBy(-260 * dt);
      else if (p.screenX > this.viewW - 36) this.panBy(260 * dt);
    });

    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.18) c.x = -0.18;
    }

    // Rain update + splash puffs + slow puddle hydration
    if (this.rainOn) {
      for (const r of this.rain) {
        r.y += r.speed * dt;
        if (r.y >= this.floorY) {
          if (Math.random() < 0.25) {
            this.spawnParticle(r.x, this.floorY - 2, '#BFE2FF', 1, 35, 180, 2.5);
          }
          r.y = -Math.random() * 60;
          r.x = Math.random() * this.worldW;
        }
      }
      // Slowly sprinkle occasional tiny water drops into the world during rain
      this.rainSpawnTimer -= dt;
      if (this.rainSpawnTimer <= 0 && this.boxes.length < MAX_PIXELS - 25) {
        this.rainSpawnTimer = 2.4;
        const dropX = this.camX + 40 + Math.random() * Math.max(60, this.viewW - 80);
        const w = this.createBox('water', dropX, 12);
        w.vy = 180;
        this.boxes.push(w);
      }
    }

    this.ambientLeafTimer -= dt;
    if (this.ambientLeafTimer <= 0 && this.boxes.length > 0) {
      this.ambientLeafTimer = 0.9 + Math.random() * 0.8;
      const leaf = this.boxes.find((b) => b.mat === 'leaves');
      if (leaf) {
        this.spawnParticle(leaf.x + (Math.random() - 0.5) * 28, leaf.y, '#79D457', 1, 25, 60, 3.5);
      }
    }

    if (this.shakeMag > 0.2) {
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeMag *= Math.pow(0.02, dt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.saveTimer > 0) {
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) this.saveWorld();
    }

    // 1. Special states & timers
    const exploding: PixelBox[] = [];
    const burningOut: number[] = [];

    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      if (b.hitCooldown > 0) b.hitCooldown -= dt;
      if (b.pickaxeCooldown > 0) b.pickaxeCooldown -= dt;
      if (b.damageFlash > 0) b.damageFlash -= dt;

      if (b.life !== undefined) {
        b.life -= dt;
        if (b.life <= 0) {
          this.boxes.splice(i, 1);
          continue;
        }
      }

      if (b.fuse > 0) {
        b.fuse -= dt;
        b.sleeping = false;
        if (Math.random() < 0.3) this.spawnParticle(b.x, b.y - b.half, '#FFD166', 1, 55, -80, 3);
        if (performance.now() - this.lastTickAt > 140) {
          sound.playTick();
          this.lastTickAt = performance.now();
        }
        if (b.fuse <= 0) exploding.push(b);
      }

      if (b.burn > 0) {
        if (this.rainOn) {
          b.burn = 0;
        } else {
          b.burn -= dt;
          b.sleeping = false;
          if (Math.random() < 0.2) this.spawnParticle(b.x, b.y - b.half, '#FF9F1C', 1, 40, -100, 3);
          if (b.burn <= 0) burningOut.push(i);
        }
      }

      if (b.mat === 'lava' && Math.random() < 0.015) {
        this.spawnParticle(b.x, b.y - b.half, '#FFE047', 1, 32, -85, 2.8);
      }
    }

    for (const idx of burningOut) {
      const b = this.boxes[idx];
      if (b) {
        this.spawnParticle(b.x, b.y, '#4A4E57', 4, 60, -75, 4.5);
        this.boxes.splice(idx, 1);
      }
    }

    for (const tnt of exploding) {
      const idx = this.boxes.indexOf(tnt);
      if (idx >= 0) {
        this.boxes.splice(idx, 1);
        this.triggerBlast(tnt.x, tnt.y, this.baseSize * 6.2, 1.05);
      }
    }

    // 2. Integrate motion (player CAN move Bedrock when grabbed!)
    const gravity = this.gravityOn ? 1080 : 0;
    const minX = 0;
    const maxX = this.worldW;
    const floor = this.floorY;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const def = MATERIALS[b.mat];

      if (b.grabbedBy !== null) {
        const ptr = this.pointers.get(b.grabbedBy);
        if (ptr) {
          const off = ptr.offsets.get(b.id) || { ox: 0, oy: 0 };
          const targetX = Math.max(b.half, Math.min(maxX - b.half, ptr.x + off.ox));
          const targetY = Math.max(b.half, Math.min(floor - b.half, ptr.y + off.oy));
          const dx = targetX - b.x;
          const dy = targetY - b.y;
          b.vx = Math.max(-880, Math.min(880, dx * 20));
          b.vy = Math.max(-880, Math.min(880, dy * 20));
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.angle *= 0.84;
          b.angVel = 0;
          b.sleeping = false;
          b.grounded = false;
          continue;
        } else {
          b.grabbedBy = null;
        }
      }

      if (def.static) {
        b.vx = 0;
        b.vy = 0;
        b.angVel = 0;
        b.angle = 0;
        b.sleeping = true;
        b.grounded = true;
        continue;
      }

      if (b.sleeping && !def.fluid) continue;

      b.vy += gravity * dt;
      const damp = Math.pow(1 - def.drag, dt * 60);
      b.vx *= damp;
      b.vy *= damp;

      // Hard safe velocity cap prevents tunneling/glitching!
      const maxV = 900;
      b.vx = Math.max(-maxV, Math.min(maxV, b.vx));
      b.vy = Math.max(-maxV, Math.min(maxV, b.vy));

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angVel * dt;
      b.angVel *= Math.pow(0.84, dt * 60);
      b.grounded = false;

      this.clampBoxToArena(b, def.friction, def.restitution, dt, true);
    }

    // 3. Stabilized 4-iteration spatial hash solver + capped MAX_PUSH + flowing Water & Lava!
    const cellSize = Math.max(18, this.baseSize * 1.25);
    const shatteredInPass = new Set<PixelBox>();
    const hatchedInPass = new Map<PixelBox, MobKind>();
    const lavaReactions: Array<{ lava: PixelBox; other: PixelBox }> = [];
    const pickaxeStrikes: Array<{ pick: PixelBox; target: PixelBox }> = [];
    const MAX_PUSH = 3.2;

    for (let iter = 0; iter < 4; iter++) {
      this.grid.clear();
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        const cx = Math.floor(b.x / cellSize);
        const cy = Math.floor(b.y / cellSize);
        const key = (cx + 512) * 2048 + (cy + 512);
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(i);
      }

      for (let i = 0; i < this.boxes.length; i++) {
        const a = this.boxes[i];
        const cx = Math.floor(a.x / cellSize);
        const cy = Math.floor(a.y / cellSize);
        const defA = MATERIALS[a.mat];

        // REAL FLUID FLOWING: water & lava check left vs right pressure and flow smoothly outward!
        if (iter === 0 && defA.fluid && a.grounded && a.grabbedBy === null) {
          let leftCount = 0;
          let rightCount = 0;
          for (let ox = -2; ox <= 2; ox++) {
            if (ox === 0) continue;
            const key = (cx + ox + 512) * 2048 + (cy + 512);
            const nb = this.grid.get(key);
            if (nb) {
              if (ox < 0) leftCount += nb.length;
              else rightCount += nb.length;
            }
          }
          const flowStrength = a.mat === 'lava' ? 85 : 210; // Lava is viscous, water flows quickly!
          if (leftCount < rightCount) a.vx -= flowStrength * dt;
          else if (rightCount < leftCount) a.vx += flowStrength * dt;
          else if (Math.abs(a.vx) < 28) a.vx += (Math.random() > 0.5 ? 1 : -1) * flowStrength * 0.45 * dt;
          a.sleeping = false;
        }

        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const key = (cx + ox + 512) * 2048 + (cy + oy + 512);
            const bucket = this.grid.get(key);
            if (!bucket) continue;

            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j <= i) continue;
              const b = this.boxes[j];
              const defB = MATERIALS[b.mat];
              if (a.sleeping && b.sleeping && !defA.fluid && !defB.fluid) continue;

              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const minDist = a.half + b.half;
              const overlapX = minDist - Math.abs(dx);
              if (overlapX <= 0) continue;
              const overlapY = minDist - Math.abs(dy);
              if (overlapY <= 0) continue;

              const relVx = b.vx - a.vx;
              const relVy = b.vy - a.vy;
              const relSpeed = Math.hypot(relVx, relVy);

              if (relSpeed > 44) {
                if (!defA.static && a.grabbedBy === null) {
                  a.sleeping = false;
                  a.sleepTimer = 0;
                }
                if (!defB.static && b.grabbedBy === null) {
                  b.sleeping = false;
                  b.sleepTimer = 0;
                }
              }

              if (iter === 0) {
                if (defA.isPickaxe || defB.isPickaxe) {
                  const pick = defA.isPickaxe ? a : b;
                  const target = defA.isPickaxe ? b : a;
                  if ((pick.grabbedBy !== null || relSpeed > 130) && !MATERIALS[target.mat].isPickaxe) {
                    pickaxeStrikes.push({ pick, target });
                  }
                }

                if (a.mat === 'lava' || b.mat === 'lava') {
                  const lava = a.mat === 'lava' ? a : b;
                  const other = a.mat === 'lava' ? b : a;
                  if (other.mat === 'water' || other.mat === 'tnt' || MATERIALS[other.mat].flammable) {
                    lavaReactions.push({ lava, other });
                  } else if (MATERIALS[other.mat].isVillagerEgg) {
                    hatchedInPass.set(other, 'villager');
                  } else if (MATERIALS[other.mat].isZombieEgg) {
                    hatchedInPass.set(other, 'zombie');
                  }
                }

                if (relSpeed > 400) {
                  if (a.mat === 'glass' && a.life === undefined) shatteredInPass.add(a);
                  if (b.mat === 'glass' && b.life === undefined) shatteredInPass.add(b);
                  if (defA.isVillagerEgg) hatchedInPass.set(a, 'villager');
                  if (defB.isVillagerEgg) hatchedInPass.set(b, 'villager');
                  if (defA.isZombieEgg) hatchedInPass.set(a, 'zombie');
                  if (defB.isZombieEgg) hatchedInPass.set(b, 'zombie');
                  if (a.mat === 'tnt' && a.fuse <= 0) a.fuse = 0.65;
                  if (b.mat === 'tnt' && b.fuse <= 0) b.fuse = 0.65;
                }
              }

              const invMassA = defA.static ? 0 : a.grabbedBy !== null ? 0.05 : 1 / defA.mass;
              const invMassB = defB.static ? 0 : b.grabbedBy !== null ? 0.05 : 1 / defB.mass;
              const invSum = invMassA + invMassB;
              if (invSum <= 0) continue;

              const isFluidPair = defA.fluid || defB.fluid;
              const slop = 0.28;
              const percent = 0.56;

              if (overlapX < overlapY) {
                const sign = dx < 0 ? -1 : 1;
                const push = Math.min(MAX_PUSH, (Math.max(0, overlapX - slop) * percent) / invSum);
                a.x -= sign * push * invMassA;
                b.x += sign * push * invMassB;

                const vn = relVx * sign;
                if (vn < 0) {
                  const e = Math.abs(vn) < 68 ? 0 : Math.min(defA.restitution, defB.restitution);
                  const imp = (-(1 + e) * vn) / invSum;
                  a.vx -= sign * imp * invMassA;
                  b.vx += sign * imp * invMassB;
                }
              } else {
                const sign = dy < 0 ? -1 : 1;
                const push = Math.min(MAX_PUSH, (Math.max(0, overlapY - slop) * percent) / invSum);
                a.y -= sign * push * invMassA;
                b.y += sign * push * invMassB;

                if (sign > 0) a.grounded = true;
                else b.grounded = true;

                const vn = relVy * sign;
                if (vn < 0) {
                  const e = Math.abs(vn) < 68 ? 0 : Math.min(defA.restitution, defB.restitution);
                  const imp = (-(1 + e) * vn) / invSum;
                  a.vy -= sign * imp * invMassA;
                  b.vy += sign * imp * invMassB;

                  if (iter === 0 && Math.abs(vn) > 220) {
                    const top = sign < 0 ? a : b;
                    if (top.hitCooldown <= 0 && !MATERIALS[top.mat].static) {
                      sound.playImpact(top.mat, Math.min(1, Math.abs(vn) / 680));
                      top.hitCooldown = 0.09;
                    }
                  }
                }

                const fric = (defA.friction + defB.friction) * 0.5;
                if (isFluidPair) {
                  // Fluid buoyancy lifts wood, leaves, apples & eggs gently on top of water!
                  if (a.mat === 'water' && (b.mat === 'wood' || b.mat === 'leaves' || defB.isFood || defB.isVillagerEgg || defB.isZombieEgg)) {
                    b.vy -= 210 * dt;
                  } else if (b.mat === 'water' && (a.mat === 'wood' || a.mat === 'leaves' || defA.isFood || defA.isVillagerEgg || defA.isZombieEgg)) {
                    a.vy -= 210 * dt;
                  }
                  const slip = (a.x < b.x ? -1 : 1) * (a.mat === 'lava' || b.mat === 'lava' ? 18 : 42) * dt;
                  if (invMassA > 0) a.vx += slip;
                  if (invMassB > 0) b.vx -= slip;
                } else if (defA.granular && defB.granular && Math.abs(a.x - b.x) < a.size * 0.35) {
                  const slip = (Math.random() > 0.5 ? 1 : -1) * 45 * dt;
                  if (invMassA > 0) a.vx += slip;
                  if (invMassB > 0) b.vx -= slip;
                } else {
                  const dvx = b.vx - a.vx;
                  const fImp = (dvx * fric * 0.44) / invSum;
                  a.vx += fImp * invMassA;
                  b.vx -= fImp * invMassB;
                }

                if (iter === 3 && Math.abs(a.vy) < 42 && Math.abs(b.vy) < 42) {
                  if (!defA.static) {
                    const na = Math.round(a.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                    a.angle += (na - a.angle) * 0.35;
                  }
                  if (!defB.static) {
                    const nb = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                    b.angle += (nb - b.angle) * 0.35;
                  }
                }
              }
            }
          }
        }
      }

      // Clamp back inside walls/floor every pass (never squeeze below ground!)
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (MATERIALS[b.mat].static) continue;
        if (b.x - b.half < minX) {
          b.x = minX + b.half;
          if (b.vx < 0) b.vx = 0;
        } else if (b.x + b.half > maxX) {
          b.x = maxX - b.half;
          if (b.vx > 0) b.vx = 0;
        }
        if (b.y - b.half < 0) {
          b.y = b.half;
          if (b.vy < 0) b.vy = 0;
        }
        if (b.y + b.half > floor) {
          b.y = floor - b.half;
          b.grounded = true;
          if (b.vy > 0) b.vy = 0;
        }
      }
    }

    for (const { pick, target } of pickaxeStrikes) this.strikeWithPickaxe(pick, target);
    shatteredInPass.forEach((g) => this.shatterGlass(g));
    hatchedInPass.forEach((kind, egg) => this.hatchEgg(egg, kind));

    for (const { lava, other } of lavaReactions) {
      if (other.mat === 'water') {
        const li = this.boxes.indexOf(lava);
        if (li >= 0) {
          other.mat = 'obsidian';
          other.size = Math.round(this.baseSize * MATERIALS.obsidian.sizeScale);
          other.half = other.size * 0.5;
          other.damage = 0;
          this.boxes.splice(li, 1);
          this.spawnParticle(other.x, other.y, '#CBD5E1', 5, 65, -130, 5);
          this.spawnParticle(other.x, other.y, '#4E3773', 3, 70, 220, 4);
          sound.playSizzle();
        }
      } else if (other.mat === 'tnt' && other.fuse <= 0) {
        other.fuse = 0.28;
      } else if (MATERIALS[other.mat].flammable && other.burn <= 0 && !this.rainOn) {
        other.burn = 2.6 + Math.random() * 1.4;
        sound.playSizzle();
      }
    }

    // 4. Conscious Mob AI (Villagers, Zombies, Iron Golems!)
    this.updateMobs(dt, gravity);

    // 5. Calm sleep optimization for resting blocks
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const def = MATERIALS[b.mat];
      if (b.sleeping || def.static || def.fluid || b.grabbedBy !== null || b.fuse > 0 || b.burn > 0) continue;
      if (b.grounded && Math.abs(b.vx) < 18 && Math.abs(b.vy) < 24 && Math.abs(b.angVel) < 0.45) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.42) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.angVel = 0;
          b.angle = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
        }
      } else {
        b.sleepTimer = 0;
      }
    }

    // 6. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.shape === 'square') {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.25) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private clampBoxToArena(b: PixelBox, friction: number, restitution: number, dt: number, triggerSound: boolean): void {
    if (b.x - b.half < 0) {
      b.x = b.half;
      if (triggerSound && b.vx < -180) sound.playImpact(b.mat, Math.min(1, Math.abs(b.vx) / 700));
      b.vx = -b.vx * Math.max(0.18, restitution);
    } else if (b.x + b.half > this.worldW) {
      b.x = this.worldW - b.half;
      if (triggerSound && b.vx > 180) sound.playImpact(b.mat, Math.min(1, Math.abs(b.vx) / 700));
      b.vx = -b.vx * Math.max(0.18, restitution);
    }

    if (b.y - b.half < 0) {
      b.y = b.half;
      b.vy = Math.abs(b.vy) * 0.3;
    }

    if (b.y + b.half >= this.floorY) {
      const impactVy = b.vy;
      b.y = this.floorY - b.half;
      b.grounded = true;

      if (triggerSound && impactVy > 220) this.handleHardImpact(b, impactVy);

      if (Math.abs(impactVy) > 78) b.vy = -impactVy * restitution;
      else b.vy = 0;

      b.vx *= Math.max(0, 1 - friction * dt * 11);
      const nearest = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
      b.angle += (nearest - b.angle) * Math.min(1, dt * 18);
      b.angVel *= 0.5;
    }
  }

  private updateMobs(dt: number, gravity: number): void {
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (!m || m.hp <= 0) continue;

      if (m.hurtTimer > 0) m.hurtTimer -= dt;
      if (m.hitCooldown > 0) m.hitCooldown -= dt;
      if (m.attackCooldown > 0) m.attackCooldown -= dt;
      if (m.jumpCooldown > 0) m.jumpCooldown -= dt;

      // Zombies burn in bright Daylight unless it's Raining or Night!
      if (m.kind === 'zombie' && this.timeOfDay === 'day' && !this.rainOn) {
        m.burn = Math.max(m.burn, 0.3);
        if (m.hitCooldown <= 0) this.damageMob(m, 6, 0, -20);
        if (m.hp <= 0) continue;
      }

      if (m.burn > 0) {
        if (this.rainOn) {
          m.burn = 0;
        } else {
          m.burn -= dt;
          if (Math.random() < 0.22) this.spawnParticle(m.x, m.y - m.h * 0.3, '#FF9A1A', 1, 40, -100, 3);
          if (m.hitCooldown <= 0) this.damageMob(m, 9, 0, -25);
          if (m.hp <= 0) continue;
        }
      }

      if (m.grabbedBy !== null) {
        const ptr = this.pointers.get(m.grabbedBy);
        if (ptr) {
          const off = ptr.mobOffsets.get(m.id) || { ox: 0, oy: 0 };
          const tx = Math.max(m.w * 0.5, Math.min(this.worldW - m.w * 0.5, ptr.x + off.ox));
          const ty = Math.max(m.h * 0.5, Math.min(this.floorY - m.h * 0.5, ptr.y + off.oy));
          m.vx = (tx - m.x) * 20;
          m.vy = (ty - m.y) * 20;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          m.grounded = false;
          continue;
        } else {
          m.grabbedBy = null;
        }
      }

      // --- SMART CONSCIOUS AI ---
      let targetSpeed = 0;
      if (m.kind === 'villager') {
        // 1. Flee from nearest Zombie within 190px!
        const threat = this.findNearestMob(m, 'zombie', 190);
        if (threat) {
          m.facing = m.x < threat.x ? -1 : 1;
          targetSpeed = 88;
        } else if (m.hp < m.maxHp) {
          // 2. Seek nearby Golden Apple to heal!
          const apple = this.boxes.find(
            (b) => MATERIALS[b.mat].isFood && Math.hypot(b.x - m.x, b.y - m.y) < 220
          );
          if (apple) {
            m.facing = apple.x < m.x ? -1 : 1;
            targetSpeed = 62;
          } else {
            targetSpeed = this.wanderAi(m, dt, 38);
          }
        } else {
          targetSpeed = this.wanderAi(m, dt, 38);
        }
      } else if (m.kind === 'zombie') {
        // Actively hunt nearest Villager (or Iron Golem if closer!)
        const prey = this.findNearestMob(m, 'villager', 420) || this.findNearestMob(m, 'golem', 220);
        if (prey) {
          m.facing = prey.x < m.x ? -1 : 1;
          targetSpeed = 58;
        } else {
          targetSpeed = this.wanderAi(m, dt, 34);
        }
      } else {
        // IRON GOLEM: actively hunt & launch Zombies!
        const enemy = this.findNearestMob(m, 'zombie', 480);
        if (enemy) {
          m.facing = enemy.x < m.x ? -1 : 1;
          targetSpeed = 68;
        } else {
          // Stay calmly near Villagers!
          const friend = this.findNearestMob(m, 'villager', 520);
          if (friend && Math.abs(friend.x - m.x) > 90) {
            m.facing = friend.x < m.x ? -1 : 1;
            targetSpeed = 42;
          } else {
            targetSpeed = this.wanderAi(m, dt, 26);
          }
        }
      }

      if (m.grounded) {
        if (targetSpeed > 0) {
          m.vx += (m.facing * targetSpeed - m.vx) * Math.min(1, dt * 8);
        }
        m.walkPhase += dt * (Math.abs(m.vx) / 28);
      }

      m.vy += gravity * dt;
      m.vx *= Math.pow(0.92, dt * 60);
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.grounded = false;

      let inWater = false;

      // World boundaries
      if (m.x - m.w * 0.5 < 4) {
        m.x = 4 + m.w * 0.5;
        m.vx = Math.abs(m.vx) * 0.3;
        m.facing = 1;
      } else if (m.x + m.w * 0.5 > this.worldW - 4) {
        m.x = this.worldW - 4 - m.w * 0.5;
        m.vx = -Math.abs(m.vx) * 0.3;
        m.facing = -1;
      }
      if (m.y - m.h * 0.5 < 0) {
        m.y = m.h * 0.5;
        m.vy = 0;
      }

      // Solid & fluid block interactions
      for (let j = this.boxes.length - 1; j >= 0; j--) {
        const b = this.boxes[j];
        if (!b || b.life !== undefined) continue;
        const dx = m.x - b.x;
        const dy = m.y - b.y;
        const minX = m.w * 0.5 + b.half;
        const minY = m.h * 0.5 + b.half;
        const ox = minX - Math.abs(dx);
        if (ox <= 0) continue;
        const oy = minY - Math.abs(dy);
        if (oy <= 0) continue;

        const def = MATERIALS[b.mat];

        // Golden Apple feeding heals Villagers (and repairs Iron Golems)!
        if (def.isFood && (m.kind === 'villager' || m.kind === 'golem')) {
          this.feedGoldenApple(b, m);
          continue;
        }

        if (def.hot) {
          m.burn = 2.4;
          if (m.hitCooldown <= 0) this.damageMob(m, 16, dx < 0 ? -80 : 80, -170);
          if (m.hp <= 0) break;
          continue;
        }

        if (def.fluid) {
          inWater = true;
          m.burn = 0; // Water extinguishes fire!
          m.vy -= (m.kind === 'golem' ? 150 : 620) * dt;
          m.vx *= 0.94;
          continue;
        }

        // FIXED: Villagers NO LONGER take random damage from resting or gently bumped blocks!
        // Only genuinely fast thrown blocks or a pushed Pickaxe deal impact damage.
        const bSpeed = Math.hypot(b.vx, b.vy);
        if (def.isPickaxe && (b.grabbedBy !== null || bSpeed > 150)) {
          this.damageMob(m, m.kind === 'golem' ? 18 : 28, dx < 0 ? -160 : 160, -190);
          if (m.hp <= 0) break;
        } else if (!def.static && !def.isFood && b.mat !== 'leaves' && b.mat !== 'sand' && bSpeed > 440) {
          const dmg = Math.max(8, Math.round((bSpeed - 380) * 0.045 * Math.sqrt(def.mass)));
          this.damageMob(m, dmg, b.vx * 0.35, -150);
          if (m.hp <= 0) break;
        }

        if (ox < oy) {
          const sign = dx < 0 ? -1 : 1;
          m.x += sign * Math.min(ox, 4);
          // Hop smoothly up single-block ledges!
          if (m.grounded && m.jumpCooldown <= 0 && b.y > m.y - m.h * 0.25) {
            m.vy = -345;
            m.grounded = false;
            m.jumpCooldown = 0.6;
          } else if (m.kind === 'villager') {
            m.facing = sign;
          }
        } else {
          const sign = dy < 0 ? -1 : 1;
          m.y += sign * Math.min(oy, 6);
          if (sign < 0) {
            if (!inWater && m.kind !== 'golem' && m.vy > 580) {
              this.damageMob(m, Math.round((m.vy - 460) * 0.08), 0, -100);
              if (m.hp <= 0) break;
            }
            m.vy = 0;
            m.grounded = true;
          } else if (m.vy < 0) {
            m.vy = 0;
          }
        }
      }
      if (m.hp <= 0) continue;

      if (m.y + m.h * 0.5 >= this.floorY) {
        const impactVy = m.vy;
        m.y = this.floorY - m.h * 0.5;
        m.vy = 0;
        m.grounded = true;
        if (!inWater && m.kind !== 'golem' && impactVy > 580) {
          this.damageMob(m, Math.round((impactVy - 460) * 0.08), 0, -100);
        }
      }
    }

    // Mob vs Mob combat! (Zombie attacks Villager; Iron Golem launches Zombie sky-high!)
    for (let i = 0; i < this.mobs.length; i++) {
      const a = this.mobs[i];
      if (!a || a.hp <= 0) continue;
      for (let j = i + 1; j < this.mobs.length; j++) {
        const b = this.mobs[j];
        if (!b || b.hp <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > (a.w + b.w) * 0.62) continue;

        // Soft separation so mobs never stack identically
        const dir = dx < 0 ? -1 : 1;
        a.x -= dir * 0.6;
        b.x += dir * 0.6;

        // Iron Golem vs Zombie uppercut!
        if ((a.kind === 'golem' && b.kind === 'zombie') || (b.kind === 'golem' && a.kind === 'zombie')) {
          const golem = a.kind === 'golem' ? a : b;
          const zombie = a.kind === 'zombie' ? a : b;
          if (golem.attackCooldown <= 0) {
            golem.attackCooldown = 0.85;
            sound.playGolemSlam();
            triggerHaptic(18);
            this.spawnRing(zombie.x, zombie.y, 26, '#FFFFFF');
            this.damageMob(zombie, 45, (zombie.x < golem.x ? -1 : 1) * 190, -520, true);
          }
          if (zombie.hp > 0 && zombie.attackCooldown <= 0) {
            zombie.attackCooldown = 1.05;
            this.damageMob(golem, 10, (golem.x < zombie.x ? -1 : 1) * 40, -60, true);
          }
        }

        // Zombie vs Villager attack!
        if ((a.kind === 'zombie' && b.kind === 'villager') || (b.kind === 'zombie' && a.kind === 'villager')) {
          const zombie = a.kind === 'zombie' ? a : b;
          const villager = a.kind === 'villager' ? a : b;
          if (zombie.attackCooldown <= 0) {
            zombie.attackCooldown = 0.95;
            sound.playZombieGroan();
            this.damageMob(villager, 22, (villager.x < zombie.x ? -1 : 1) * 170, -210, true);
          }
        }
      }
    }
  }

  private wanderAi(m: Mob, dt: number, speed: number): number {
    m.walkTimer -= dt;
    if (m.walkTimer <= 0) {
      m.walkTimer = 1.4 + Math.random() * 2.8;
      if (Math.random() < 0.35) return 0;
      m.facing = Math.random() > 0.5 ? 1 : -1;
    }
    return speed;
  }

  private findNearestMob(self: Mob, kind: MobKind, maxRange: number): Mob | null {
    let best: Mob | null = null;
    let bestD = maxRange;
    for (const m of this.mobs) {
      if (m.id === self.id || m.kind !== kind || m.hp <= 0) continue;
      const d = Math.hypot(m.x - self.x, m.y - self.y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  private handleHardImpact(b: PixelBox, impactSpeed: number): void {
    const def = MATERIALS[b.mat];
    if (def.isVillagerEgg && impactSpeed > 340) {
      this.hatchEgg(b, 'villager');
      return;
    }
    if (def.isZombieEgg && impactSpeed > 340) {
      this.hatchEgg(b, 'zombie');
      return;
    }
    if (b.mat === 'glass' && impactSpeed > 390 && b.life === undefined) {
      this.shatterGlass(b);
      return;
    }
    if (b.mat === 'tnt' && impactSpeed > 450 && b.fuse <= 0) {
      b.fuse = 0.65;
      sound.playTick();
      triggerHaptic(14);
    }
    if (b.hitCooldown <= 0) {
      sound.playImpact(b.mat, Math.min(1, impactSpeed / 650));
      b.hitCooldown = 0.1;
      if ((b.mat === 'stone' || b.mat === 'obsidian') && impactSpeed > 320) {
        this.spawnParticle(b.x, b.y + b.half, def.top, 3, 70, 220, 3);
      } else if (b.mat === 'water' && impactSpeed > 220) {
        this.spawnParticle(b.x, b.y + b.half, '#8AD0FF', 3, 90, 360, 3);
      }
    }
  }

  private emitHud(): void {
    let heldCount = 0;
    this.pointers.forEach((p) => {
      heldCount += p.grabbedIds.length + p.grabbedMobIds.length;
    });
    let villagerCount = 0;
    let zombieCount = 0;
    let golemCount = 0;
    for (const m of this.mobs) {
      if (m.kind === 'villager') villagerCount++;
      else if (m.kind === 'zombie') zombieCount++;
      else golemCount++;
    }
    this.onHudUpdate({
      pixelCount: this.boxes.length,
      villagerCount,
      zombieCount,
      golemCount,
      heldCount,
      fps: this.currentFps,
      gravityOn: this.gravityOn,
      rainOn: this.rainOn,
      preset: this.currentPreset,
      canPan: this.worldW > this.viewW + 10,
    });
  }

  private draw(): void {
    this.renderer.render(
      this.ctx,
      this.viewW,
      this.viewH,
      this.worldW,
      this.camX,
      this.floorY,
      this.baseSize,
      this.elapsedTime,
      this.timeOfDay,
      this.rainOn,
      this.boxes,
      this.mobs,
      this.rain,
      this.particles,
      this.clouds,
      this.stars,
      this.pointers,
      this.tool,
      this.getBrushRadius(),
      this.shakeX,
      this.shakeY,
      this.material
    );
  }
}
