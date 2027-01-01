import { sound } from './audio';
import { MATERIALS, triggerHaptic } from './materials';
import { buildPresetSpawns } from './presets';
import { SandboxRenderer } from './renderer';
import {
  BrushSize,
  Cloud,
  HudSnapshot,
  MaterialId,
  Particle,
  PixelBox,
  PointerGrab,
  PresetId,
  SavedPixel,
  SavedVillager,
  Star,
  TimeOfDay,
  ToolId,
  Villager,
} from './types';

const SAVE_KEY = 'pixel_sandbox_world_v2';
const MAX_PIXELS = 680;
const MAX_VILLAGERS = 24;
const MAX_PARTICLES = 240;
const FIXED_DT = 1 / 60;

export class SandboxEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new SandboxRenderer();

  private width = 1;
  private height = 1;
  private dpr = 1;
  private floorY = 1;
  private dockReserve = 128;
  private baseSize = 20;

  private boxes: PixelBox[] = [];
  private villagers: Villager[] = [];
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
    for (let i = 0; i < 6; i++) {
      const blocks = [];
      const w = 52 + Math.random() * 58;
      blocks.push({ cx: 0, cy: 10, cw: w, ch: 16 });
      blocks.push({ cx: w * 0.16, cy: 0, cw: w * 0.58, ch: 14 });
      if (Math.random() > 0.35) {
        blocks.push({ cx: w * 0.5, cy: 4, cw: w * 0.34, ch: 12 });
      }
      this.clouds.push({
        x: Math.random(),
        y: 0.08 + Math.random() * 0.3,
        w,
        h: 26,
        speed: 0.008 + Math.random() * 0.011,
        blocks,
      });
    }

    this.stars = [];
    for (let i = 0; i < 55; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.68,
        size: Math.random() > 0.78 ? 3 : 2,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  setDockReserve(px: number): void {
    const next = Math.max(88, Math.min(220, px));
    if (Math.abs(next - this.dockReserve) < 2) return;
    const oldFloor = this.floorY;
    this.dockReserve = next;
    this.floorY = Math.max(180, this.height - this.dockReserve);
    const delta = this.floorY - oldFloor;

    for (const b of this.boxes) {
      if (MATERIALS[b.mat].static) {
        b.y = Math.min(this.floorY - b.half, b.y + delta);
      } else if (b.y + b.half > this.floorY) {
        b.y = this.floorY - b.half;
        b.vy = 0;
      }
    }
    for (const v of this.villagers) {
      if (v.y + v.h * 0.5 > this.floorY) {
        v.y = this.floorY - v.h * 0.5;
        v.vy = 0;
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

  toggleGravity(): boolean {
    this.gravityOn = !this.gravityOn;
    for (const b of this.boxes) {
      if (MATERIALS[b.mat].static) continue;
      b.sleeping = false;
      b.sleepTimer = 0;
      if (!this.gravityOn) {
        b.vy -= 40 + Math.random() * 80;
        b.angVel += (Math.random() - 0.5) * 3;
      }
    }
    for (const v of this.villagers) {
      if (!this.gravityOn) v.vy -= 60;
    }
    this.emitHud();
    return this.gravityOn;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private getBrushRadius(): number {
    const mult = this.brushSize === 's' ? 1.15 : this.brushSize === 'm' ? 2.1 : 3.35;
    return this.baseSize * mult;
  }

  private getMaxGrabCount(): number {
    return this.brushSize === 's' ? 1 : this.brushSize === 'm' ? 8 : 20;
  }

  resize(force = false): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(320, Math.floor(rect?.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (!force && w === this.width && h === this.height && dpr === this.dpr) return;

    const oldW = this.width;
    const oldFloor = this.floorY;

    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    // Make baseSize a crisp multiple of 2 so 12x12 pixel art scales super cleanly!
    const idealBase = w < 520 ? Math.max(18, Math.min(24, w / 18)) : w < 960 ? 22 : 24;
    this.baseSize = Math.round(idealBase / 2) * 2;
    this.floorY = Math.max(180, this.height - this.dockReserve);

    if (this.initialized && this.boxes.length > 0 && oldW > 10) {
      const rx = w / oldW;
      for (const b of this.boxes) {
        const distFromFloor = oldFloor - b.y;
        b.x = Math.max(b.half, Math.min(w - b.half, b.x * rx));
        b.y = Math.max(b.half, Math.min(this.floorY - b.half, this.floorY - distFromFloor));
        if (!MATERIALS[b.mat].static) b.sleeping = false;
      }
      for (const v of this.villagers) {
        const distFromFloor = oldFloor - v.y;
        v.x = Math.max(v.w * 0.5, Math.min(w - v.w * 0.5, v.x * rx));
        v.y = Math.max(v.h * 0.5, Math.min(this.floorY - v.h * 0.5, this.floorY - distFromFloor));
      }
    }
    this.initialized = true;
  }

  loadPreset(preset: PresetId, playSound = true): void {
    this.currentPreset = preset;
    this.boxes = [];
    this.villagers = [];
    this.particles = [];
    this.pointers.clear();
    this.shakeMag = 0;

    const { spawns, villagers } = buildPresetSpawns(preset, this.width, this.floorY, this.baseSize);
    for (let i = 0; i < spawns.length && this.boxes.length < MAX_PIXELS; i++) {
      const s = spawns[i];
      const box = this.createBox(s.mat, s.x, s.y);
      box.sleeping = true;
      box.sleepTimer = 1.0;
      box.grounded = true;
      this.boxes.push(box);
    }

    for (const vs of villagers) {
      this.spawnVillager(vs.x, vs.y, vs.robeVariant);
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
    this.villagers = [];
    this.pointers.clear();
    this.saveWorld();
    sound.playThrow(0.4);
    triggerHaptic(14);
    this.emitHud();
  }

  dropBoxShower(mat: MaterialId, count = 16): void {
    sound.unlock();
    const startX = this.width * 0.2 + Math.random() * (this.width * 0.6);
    for (let i = 0; i < count && this.boxes.length < MAX_PIXELS; i++) {
      const x = Math.max(24, Math.min(this.width - 24, startX + (Math.random() - 0.5) * this.width * 0.35));
      const y = 18 + i * 6;
      const b = this.createBox(mat, x, y);
      b.vx = (Math.random() - 0.5) * 90;
      b.vy = 40 + Math.random() * 80;
      b.angVel = (Math.random() - 0.5) * 5;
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

  private spawnVillager(x: number, y: number, robeVariant = Math.floor(Math.random() * 3)): Villager | null {
    if (this.villagers.length >= MAX_VILLAGERS) {
      this.villagers.shift();
    }
    const w = Math.max(16, Math.round(this.baseSize * 0.85));
    const h = Math.max(30, Math.round(this.baseSize * 1.65));
    const v: Villager = {
      id: this.nextId++,
      x: Math.max(w, Math.min(this.width - w, x)),
      y: Math.max(h * 0.5, Math.min(this.floorY - h * 0.5, y)),
      vx: 0,
      vy: -110,
      w,
      h,
      facing: Math.random() > 0.5 ? 1 : -1,
      hp: 100,
      maxHp: 100,
      hurtTimer: 0,
      walkPhase: Math.random() * 6,
      walkTimer: 1 + Math.random() * 2.5,
      jumpCooldown: 0,
      grounded: false,
      grabbedBy: null,
      burn: 0,
      hitCooldown: 0,
      robeVariant,
    };
    this.villagers.push(v);
    return v;
  }

  private hatchEgg(egg: PixelBox): void {
    const idx = this.boxes.indexOf(egg);
    if (idx < 0) return;
    this.boxes.splice(idx, 1);

    sound.playEggHatch();
    triggerHaptic([12, 20, 14]);
    this.spawnParticle(egg.x, egg.y, '#C99C72', 6, 150, 420, 4);
    this.spawnParticle(egg.x, egg.y, '#573720', 5, 130, 420, 3.5);
    this.spawnParticle(egg.x, egg.y - 6, '#52E081', 5, 120, -90, 4);
    this.spawnRing(egg.x, egg.y, egg.size * 1.25, '#FFF6CC');
    this.spawnVillager(egg.x, egg.y - this.baseSize * 0.45);
    this.emitHud();
  }

  private damageVillager(v: Villager, amount: number, kbX = 0, kbY = -180): void {
    if (v.hitCooldown > 0 || v.hp <= 0) return;
    v.hp -= amount;
    v.hurtTimer = 0.24;
    v.hitCooldown = 0.28;
    v.vx += kbX;
    v.vy = Math.min(v.vy, kbY);
    v.grounded = false;

    this.spawnParticle(v.x, v.y - v.h * 0.1, '#EF4444', 4, 110, 340, 3.6);

    if (v.hp <= 0) {
      const idx = this.villagers.indexOf(v);
      if (idx >= 0) this.villagers.splice(idx, 1);
      sound.playVillagerPop();
      triggerHaptic([20, 20]);
      this.spawnParticle(v.x, v.y, '#E2E8F0', 10, 140, -60, 5.5);
      this.spawnParticle(v.x, v.y, '#22C55E', 4, 130, 240, 4);
      this.emitHud();
    } else {
      sound.playVillagerHurt();
      triggerHaptic(14);
    }
  }

  private strikeWithPickaxe(pickaxe: PixelBox, target: PixelBox): void {
    if (target.pickaxeCooldown > 0 || target.life !== undefined) return;
    const def = MATERIALS[target.mat];
    if (def.isPickaxe) return;

    target.pickaxeCooldown = 0.22;
    target.damageFlash = 0.11;

    // Bedrock is completely indestructible by Pickaxe!
    if (def.indestructible) {
      sound.playPickaxeHit(1, true);
      triggerHaptic(12);
      this.spawnParticle(target.x, target.y, '#CBD5E1', 4, 120, 280, 3);
      // Bounce pickaxe back slightly so user feels the stubbornness!
      pickaxe.vx = -pickaxe.vx * 0.45 + (pickaxe.x < target.x ? -80 : 80);
      pickaxe.vy = -pickaxe.vy * 0.45 - 60;
      return;
    }

    // Villager egg hatches instantly when struck!
    if (def.isEgg) {
      this.hatchEgg(target);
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
        this.spawnParticle(target.x, target.y, def.shade, 4, 140, 420, 3.8);
        if (target.mat === 'tnt') {
          this.triggerBlast(target.x, target.y, this.baseSize * 6.0, 1.1);
        } else if (target.mat === 'glass') {
          sound.playShatter();
        }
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
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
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
        rotation: Math.random() * Math.PI * 2,
        angVel: (Math.random() - 0.5) * 10,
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
      alpha: 0.85,
      life: 0.3,
      maxLife: 0.3,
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
          nx: Number((b.x / Math.max(1, this.width)).toFixed(4)),
          ny: Number(((this.floorY - b.y) / Math.max(1, this.baseSize)).toFixed(2)),
          v: b.variant,
        }));
      const villagers: SavedVillager[] = this.villagers.map((v) => ({
        nx: Number((v.x / Math.max(1, this.width)).toFixed(4)),
        ny: Number(((this.floorY - v.y) / Math.max(1, this.baseSize)).toFixed(2)),
        hp: v.hp,
        r: v.robeVariant,
      }));
      localStorage.setItem(SAVE_KEY, JSON.stringify({ preset: this.currentPreset, pixels, villagers }));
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
        villagers?: SavedVillager[];
      };
      if (!parsed.pixels || !Array.isArray(parsed.pixels) || parsed.pixels.length < 4) return false;
      this.currentPreset = parsed.preset || 'cottage';
      this.boxes = [];
      for (const s of parsed.pixels.slice(0, MAX_PIXELS)) {
        if (!MATERIALS[s.m]) continue;
        const x = Math.max(12, Math.min(this.width - 12, s.nx * this.width));
        const y = Math.max(12, Math.min(this.floorY - 6, this.floorY - s.ny * this.baseSize));
        const b = this.createBox(s.m, x, y);
        b.variant = s.v ?? b.variant;
        b.sleeping = true;
        b.sleepTimer = 1;
        b.grounded = true;
        this.boxes.push(b);
      }
      this.villagers = [];
      if (Array.isArray(parsed.villagers)) {
        for (const sv of parsed.villagers.slice(0, MAX_VILLAGERS)) {
          const v = this.spawnVillager(sv.nx * this.width, this.floorY - sv.ny * this.baseSize, sv.r);
          if (v) v.hp = sv.hp || 100;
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

  private canvasPos(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    sound.unlock();
    const { x, y } = this.canvasPos(e);
    const now = performance.now();

    const p: PointerGrab = {
      pointerId: e.pointerId,
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      samples: [{ x, y, t: now }],
      grabbedIds: [],
      grabbedVillagerIds: [],
      offsets: new Map(),
      villagerOffsets: new Map(),
      lastSpawnX: x,
      lastSpawnY: y,
      spawnAccum: 0,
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
    const { x, y } = this.canvasPos(e);
    const now = performance.now();

    p.prevX = p.x;
    p.prevY = p.y;
    p.x = x;
    p.y = y;

    p.samples.push({ x, y, t: now });
    while (p.samples.length > 2 && now - p.samples[0].t > 95) {
      p.samples.shift();
    }
    const oldest = p.samples[0];
    const dt = Math.max(0.012, (now - oldest.t) / 1000);
    p.vx = Math.max(-1400, Math.min(1400, (x - oldest.x) / dt));
    p.vy = Math.max(-1400, Math.min(1400, (y - oldest.y) / dt));

    if (this.tool === 'grab') {
      if (p.grabbedIds.length === 0 && p.grabbedVillagerIds.length === 0) {
        this.tryGrab(p);
      }
    } else if (this.tool === 'build') {
      const dist = Math.hypot(x - p.lastSpawnX, y - p.lastSpawnY);
      const isItem = MATERIALS[this.material].isItem;
      const step = isItem
        ? this.baseSize * 1.65
        : this.material === 'sand' || this.material === 'water' || this.material === 'lava'
          ? this.baseSize * 0.65
          : this.baseSize * 0.96;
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
      const vx = stale ? 0 : Math.max(-1400, Math.min(1400, (p.x - oldest.x) / dt));
      const vy = stale ? 0 : Math.max(-1400, Math.min(1400, (p.y - oldest.y) / dt));
      this.releaseGrab(p, vx, vy);
    }

    this.pointers.delete(e.pointerId);
    this.saveTimer = 0.8;
  };

  private tryGrab(p: PointerGrab): void {
    const radius = this.getBrushRadius();
    const maxCount = this.getMaxGrabCount();

    // First allow grabbing Villagers!
    for (const v of this.villagers) {
      if (v.grabbedBy !== null) continue;
      if (Math.hypot(v.x - p.x, v.y - p.y) <= radius + v.h * 0.35) {
        v.grabbedBy = p.pointerId;
        v.grounded = false;
        p.grabbedVillagerIds.push(v.id);
        p.villagerOffsets.set(v.id, { ox: (v.x - p.x) * 0.5, oy: (v.y - p.y) * 0.5 });
      }
    }

    // Prioritize Pickaxe & Eggs if nearby so grabbing tools feels effortless!
    const candidates: Array<{ b: PixelBox; dist: number }> = [];
    let touchedBedrock: PixelBox | null = null;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.grabbedBy !== null || b.life !== undefined) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= radius + b.half) {
        if (MATERIALS[b.mat].static) {
          touchedBedrock = b;
          continue; // Bedrock never moves!
        }
        candidates.push({ b, dist: MATERIALS[b.mat].isPickaxe ? d * 0.3 : d });
      }
    }

    if (candidates.length === 0 && p.grabbedVillagerIds.length === 0) {
      if (touchedBedrock) {
        touchedBedrock.damageFlash = 0.12;
        sound.playPickaxeHit(1, true);
        triggerHaptic(8);
      }
      return;
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const chosen = candidates.slice(0, maxCount);

    for (const { b } of chosen) {
      b.grabbedBy = p.pointerId;
      b.sleeping = false;
      b.sleepTimer = 0;
      p.grabbedIds.push(b.id);
      p.offsets.set(b.id, {
        ox: (b.x - p.x) * 0.65,
        oy: (b.y - p.y) * 0.65,
      });
    }

    sound.playPickup(chosen.length + p.grabbedVillagerIds.length);
    triggerHaptic(10);
    this.emitHud();
  }

  private releaseGrab(p: PointerGrab, throwVx: number, throwVy: number): void {
    const speed = Math.hypot(throwVx, throwVy);
    const boost = speed > 220 ? 1.12 : 1.0;

    for (const b of this.boxes) {
      if (b.grabbedBy === p.pointerId) {
        b.grabbedBy = null;
        b.sleeping = false;
        b.sleepTimer = 0;
        const spread = p.grabbedIds.length > 1 ? 0.06 : 0;
        b.vx = throwVx * boost + (Math.random() - 0.5) * speed * spread;
        b.vy = throwVy * boost + (Math.random() - 0.5) * speed * spread;
        b.angVel = throwVx * 0.006 + (Math.random() - 0.5) * 3.5;
      }
    }

    for (const v of this.villagers) {
      if (v.grabbedBy === p.pointerId) {
        v.grabbedBy = null;
        v.vx = throwVx * boost;
        v.vy = throwVy * boost;
      }
    }

    if (speed > 320 && (p.grabbedIds.length > 0 || p.grabbedVillagerIds.length > 0)) {
      sound.playThrow(Math.min(1, speed / 1100));
      triggerHaptic(14);
    }

    p.grabbedIds = [];
    p.grabbedVillagerIds = [];
    p.offsets.clear();
    p.villagerOffsets.clear();
    this.emitHud();
  }

  private buildAt(x: number, y: number, playAudio: boolean): void {
    if (y >= this.floorY - 4) return;
    const mat = this.material;
    const def = MATERIALS[mat];
    const isSpray = mat === 'sand' || mat === 'water' || mat === 'lava';
    const isItem = Boolean(def.isItem);
    const isStatic = Boolean(def.static);

    // Bedrock & items snap cleanly and spawn 1 at a time (or crisp line when dragging)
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

      // Grid-snap static Bedrock cleanly so building bridges/platforms feels crisp & exact!
      if (isStatic) {
        bx = Math.round(bx / this.baseSize) * this.baseSize;
        by = Math.round((this.floorY - this.baseSize * 0.5 - by) / this.baseSize) * this.baseSize;
        by = this.floorY - this.baseSize * 0.5 - by;
      }

      bx = Math.max(this.baseSize * 0.5, Math.min(this.width - this.baseSize * 0.5, bx));
      by = Math.max(this.baseSize * 0.5, Math.min(this.floorY - this.baseSize * 0.5, by));

      // Strict anti-overlap spawn check prevents physics pile explosions!
      const minGap = isSpray ? this.baseSize * 0.55 : this.baseSize * 0.86;
      if (this.boxes.some((o) => Math.abs(o.x - bx) < minGap && Math.abs(o.y - by) < minGap)) {
        continue;
      }

      const b = this.createBox(mat, bx, by);
      if (isSpray) {
        b.vx = (Math.random() - 0.5) * 45;
        b.vy = Math.random() * 15;
      }
      this.boxes.push(b);
      spawned++;
    }

    if (spawned > 0) {
      this.spawnParticle(x, y, def.top, 2, 55, 160, 3.2);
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
        this.spawnParticle(b.x, b.y, MATERIALS[b.mat].base, 2, 75, 220, 4);
        this.boxes.splice(i, 1);
        removed++;
      }
    }
    for (let i = this.villagers.length - 1; i >= 0; i--) {
      const v = this.villagers[i];
      if (Math.hypot(v.x - x, v.y - y) <= r + v.h * 0.35) {
        this.spawnParticle(v.x, v.y, '#CBD5E1', 5, 90, -60, 4);
        this.villagers.splice(i, 1);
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
    triggerHaptic([24, 30, 45]);
    this.shakeMag = Math.max(this.shakeMag, 9 * power);

    this.spawnRing(x, y, radius * 0.9, '#FFF3B0');
    this.spawnRing(x, y, radius * 0.6, '#FF9F1C');
    this.spawnParticle(x, y, '#FF7B29', 14, 240 * power, 180, 6);
    this.spawnParticle(x, y, '#FFD166', 9, 190 * power, 120, 4.8);
    this.spawnParticle(x, y, '#545B66', 9, 130 * power, -90, 7.5);

    const toShatter: PixelBox[] = [];
    const toHatch: PixelBox[] = [];

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const def = MATERIALS[b.mat];
      if (def.static || def.indestructible) continue; // Bedrock stays completely unmoved & intact!

      const dx = b.x - x;
      const dy = b.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist < 0.001) continue;

      const resist = def.blastResist ?? 0;
      const falloff = (1 - dist / radius) * (1 - resist * 0.88);
      if (falloff <= 0.04) continue;

      const force = (620 * power * falloff) / Math.sqrt(def.mass);
      const nx = dx / dist;
      const ny = dy / dist;

      b.sleeping = false;
      b.sleepTimer = 0;
      b.grabbedBy = null;
      b.vx += nx * force;
      b.vy += ny * force - 180 * falloff * power;
      b.angVel += (Math.random() - 0.5) * 14 * falloff;

      if (b.mat === 'tnt' && b.fuse <= 0 && dist < radius * 0.85) {
        b.fuse = 0.25 + Math.random() * 0.35;
      } else if (def.isEgg && falloff > 0.2) {
        toHatch.push(b);
      } else if (b.mat === 'glass' && falloff > 0.35 && b.life === undefined) {
        toShatter.push(b);
      } else if (def.flammable && falloff > 0.55) {
        b.burn = Math.max(b.burn, 2.2);
      }
    }

    // Blast damage to villagers!
    for (let i = this.villagers.length - 1; i >= 0; i--) {
      const v = this.villagers[i];
      const dx = v.x - x;
      const dy = v.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius * 1.15 && dist > 0.001) {
        const falloff = 1 - dist / (radius * 1.15);
        this.damageVillager(v, Math.round(65 * falloff * power), (dx / dist) * 420 * falloff, -300 * falloff);
      }
    }

    for (const g of toShatter) this.shatterGlass(g);
    for (const e of toHatch) this.hatchEgg(e);
    this.saveTimer = 1.0;
  }

  private shatterGlass(box: PixelBox): void {
    const idx = this.boxes.indexOf(box);
    if (idx < 0) return;
    this.boxes.splice(idx, 1);

    sound.playShatter();
    triggerHaptic(12);
    this.spawnParticle(box.x, box.y, '#E3F9FF', 6, 170, 520, 3.8);

    for (let k = 0; k < 2 && this.boxes.length < MAX_PIXELS; k++) {
      const shard = this.createBox('glass', box.x + (k === 0 ? -4 : 4), box.y);
      shard.size = Math.max(6, Math.round(this.baseSize * 0.44));
      shard.half = shard.size * 0.5;
      shard.vx = box.vx * 0.55 + (Math.random() - 0.5) * 160;
      shard.vy = box.vy * 0.55 - 50 - Math.random() * 80;
      shard.angVel = (Math.random() - 0.5) * 14;
      shard.life = 1.2 + Math.random() * 0.6;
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

    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.15) c.x = -0.15;
    }

    this.ambientLeafTimer -= dt;
    if (this.ambientLeafTimer <= 0 && this.boxes.length > 0) {
      this.ambientLeafTimer = 0.8 + Math.random() * 0.9;
      const leaf = this.boxes.find((b) => b.mat === 'leaves');
      if (leaf) {
        this.spawnParticle(
          leaf.x + (Math.random() - 0.5) * 32,
          leaf.y + (Math.random() - 0.5) * 14,
          '#79D457',
          1,
          28,
          65,
          3.8
        );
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
        if (Math.random() < 0.32) {
          this.spawnParticle(b.x, b.y - b.half, '#FFD166', 1, 55, -80, 3);
        }
        if (performance.now() - this.lastTickAt > 140) {
          sound.playTick();
          this.lastTickAt = performance.now();
        }
        if (b.fuse <= 0) exploding.push(b);
      }

      if (b.burn > 0) {
        b.burn -= dt;
        b.sleeping = false;
        if (Math.random() < 0.22) {
          this.spawnParticle(b.x + (Math.random() - 0.5) * b.size, b.y - b.half, '#FF9F1C', 1, 45, -110, 3.2);
        }
        if (b.burn <= 0) burningOut.push(i);
      }

      if (b.mat === 'lava' && Math.random() < 0.015) {
        this.spawnParticle(b.x + (Math.random() - 0.5) * b.size, b.y - b.half, '#FFE24F', 1, 35, -90, 2.8);
      }
    }

    for (const idx of burningOut) {
      const b = this.boxes[idx];
      if (b) {
        this.spawnParticle(b.x, b.y, '#4A4E57', 4, 60, -75, 4.8);
        this.boxes.splice(idx, 1);
      }
    }

    for (const tnt of exploding) {
      const idx = this.boxes.indexOf(tnt);
      if (idx >= 0) {
        this.boxes.splice(idx, 1);
        this.triggerBlast(tnt.x, tnt.y, this.baseSize * 6.5, 1.1);
      }
    }

    // 2. Integrate non-static box motion
    const gravity = this.gravityOn ? 1120 : 0;
    const minX = 0;
    const maxX = this.width;
    const floor = this.floorY;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const def = MATERIALS[b.mat];
      if (def.static) {
        b.vx = 0;
        b.vy = 0;
        b.angVel = 0;
        b.angle = 0;
        b.sleeping = true;
        b.grounded = true;
        continue;
      }

      if (b.grabbedBy !== null) {
        const ptr = this.pointers.get(b.grabbedBy);
        if (ptr) {
          const off = ptr.offsets.get(b.id) || { ox: 0, oy: 0 };
          const targetX = Math.max(b.half, Math.min(maxX - b.half, ptr.x + off.ox));
          const targetY = Math.max(b.half, Math.min(floor - b.half, ptr.y + off.oy));
          const dx = targetX - b.x;
          const dy = targetY - b.y;
          b.vx = Math.max(-950, Math.min(950, dx * 20));
          b.vy = Math.max(-950, Math.min(950, dy * 20));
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

      if (b.sleeping) continue;

      b.vy += gravity * dt;
      const damp = Math.pow(1 - def.drag, dt * 60);
      b.vx *= damp;
      b.vy *= damp;

      // Safe velocity clamp prevents tunneling on mobile
      const maxV = 1150;
      b.vx = Math.max(-maxV, Math.min(maxV, b.vx));
      b.vy = Math.max(-maxV, Math.min(maxV, b.vy));

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angVel * dt;
      b.angVel *= Math.pow(0.86, dt * 60);
      b.grounded = false;

      this.clampBoxToArena(b, def.friction, def.restitution, dt, true);
    }

    // 3. Stabilized 3-iteration spatial hash collision solver (eliminates high-density glitching!)
    const cellSize = Math.max(20, this.baseSize * 1.3);
    const shatteredInPass = new Set<PixelBox>();
    const hatchedInPass = new Set<PixelBox>();
    const lavaReactions: Array<{ lava: PixelBox; other: PixelBox }> = [];
    const pickaxeStrikes: Array<{ pick: PixelBox; target: PixelBox }> = [];

    for (let iter = 0; iter < 3; iter++) {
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

        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const key = (cx + ox + 512) * 2048 + (cy + oy + 512);
            const bucket = this.grid.get(key);
            if (!bucket) continue;

            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j <= i) continue;
              const b = this.boxes[j];
              if (a.sleeping && b.sleeping) continue;

              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const minDist = a.half + b.half;
              const overlapX = minDist - Math.abs(dx);
              if (overlapX <= 0) continue;
              const overlapY = minDist - Math.abs(dy);
              if (overlapY <= 0) continue;

              const defA = MATERIALS[a.mat];
              const defB = MATERIALS[b.mat];
              const relVx = b.vx - a.vx;
              const relVy = b.vy - a.vy;
              const relSpeed = Math.hypot(relVx, relVy);

              if (relSpeed > 36) {
                if (!defA.static) {
                  a.sleeping = false;
                  a.sleepTimer = 0;
                }
                if (!defB.static) {
                  b.sleeping = false;
                  b.sleepTimer = 0;
                }
              }

              // Material & tool interactions on first iteration only
              if (iter === 0) {
                // Pickaxe hit! (works when held & pushed OR thrown!)
                if (defA.isPickaxe || defB.isPickaxe) {
                  const pick = defA.isPickaxe ? a : b;
                  const target = defA.isPickaxe ? b : a;
                  const pushed = pick.grabbedBy !== null || relSpeed > 135;
                  if (pushed && !MATERIALS[target.mat].isPickaxe) {
                    pickaxeStrikes.push({ pick, target });
                  }
                }

                // Lava reactions (Water + Lava -> Obsidian!)
                if (a.mat === 'lava' || b.mat === 'lava') {
                  const lava = a.mat === 'lava' ? a : b;
                  const other = a.mat === 'lava' ? b : a;
                  if (other.mat === 'water' || other.mat === 'tnt' || MATERIALS[other.mat].flammable) {
                    lavaReactions.push({ lava, other });
                  } else if (MATERIALS[other.mat].isEgg) {
                    hatchedInPass.add(other);
                  }
                }

                // Fragile shattering / egg hatching on hard collision
                if (relSpeed > 420) {
                  if (a.mat === 'glass' && a.life === undefined) shatteredInPass.add(a);
                  if (b.mat === 'glass' && b.life === undefined) shatteredInPass.add(b);
                  if (defA.isEgg) hatchedInPass.add(a);
                  if (defB.isEgg) hatchedInPass.add(b);
                  if (a.mat === 'tnt' && a.fuse <= 0) a.fuse = 0.65;
                  if (b.mat === 'tnt' && b.fuse <= 0) b.fuse = 0.65;
                }
              }

              const invMassA = defA.static ? 0 : a.grabbedBy !== null ? 0.08 : 1 / defA.mass;
              const invMassB = defB.static ? 0 : b.grabbedBy !== null ? 0.08 : 1 / defB.mass;
              const invSum = invMassA + invMassB;
              if (invSum <= 0) continue;

              const isFluidPair = defA.fluid || defB.fluid;
              // Baumgarte slop + fractional push stops tall dense piles from exploding/jittering!
              const slop = 0.25;
              const percent = 0.62;

              if (overlapX < overlapY) {
                const sign = dx < 0 ? -1 : 1;
                const push = (Math.max(0, overlapX - slop) * percent) / invSum;
                a.x -= sign * push * invMassA;
                b.x += sign * push * invMassB;

                const vn = relVx * sign;
                if (vn < 0) {
                  const e = Math.abs(vn) < 55 ? 0 : Math.min(defA.restitution, defB.restitution);
                  const imp = (-(1 + e) * vn) / invSum;
                  a.vx -= sign * imp * invMassA;
                  b.vx += sign * imp * invMassB;
                }
              } else {
                const sign = dy < 0 ? -1 : 1;
                const push = (Math.max(0, overlapY - slop) * percent) / invSum;
                a.y -= sign * push * invMassA;
                b.y += sign * push * invMassB;

                if (sign > 0) a.grounded = true;
                else b.grounded = true;

                const vn = relVy * sign;
                if (vn < 0) {
                  const e = Math.abs(vn) < 55 ? 0 : Math.min(defA.restitution, defB.restitution);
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
                  const spread = (Math.random() - 0.5) * 40 + (a.x < b.x ? -16 : 16);
                  if (invMassA > 0) a.vx += spread * dt;
                  if (invMassB > 0) b.vx -= spread * dt;
                  if (a.mat === 'water' && (b.mat === 'wood' || b.mat === 'leaves')) b.vy -= 170 * dt;
                  else if (b.mat === 'water' && (a.mat === 'wood' || a.mat === 'leaves')) a.vy -= 170 * dt;
                } else if (defA.granular && defB.granular && Math.abs(a.x - b.x) < a.size * 0.3) {
                  const slip = (Math.random() > 0.5 ? 1 : -1) * 48 * dt;
                  if (invMassA > 0) a.vx += slip;
                  if (invMassB > 0) b.vx -= slip;
                } else {
                  const dvx = b.vx - a.vx;
                  const fImp = (dvx * fric * 0.42) / invSum;
                  a.vx += fImp * invMassA;
                  b.vx -= fImp * invMassB;
                }

                if (iter === 2 && Math.abs(a.vy) < 42 && Math.abs(b.vy) < 42) {
                  if (!defA.static) {
                    const na = Math.round(a.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                    a.angle += (na - a.angle) * 0.32;
                  }
                  if (!defB.static) {
                    const nb = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                    b.angle += (nb - b.angle) * 0.32;
                  }
                }
              }
            }
          }
        }
      }

      // CRITICAL: Clamp every non-static box back inside walls/floor AFTER EACH solver iteration
      // so dense piles can NEVER squeeze blocks through the ground or cause teleport glitches!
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

    // Apply discrete Pickaxe strikes
    for (const { pick, target } of pickaxeStrikes) {
      this.strikeWithPickaxe(pick, target);
    }

    // Apply shattered glass & hatched eggs
    shatteredInPass.forEach((g) => this.shatterGlass(g));
    hatchedInPass.forEach((e) => this.hatchEgg(e));

    // Apply Lava reactions (Water + Lava -> OBSIDIAN!)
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
          this.spawnParticle(other.x, other.y, '#5A3491', 3, 70, 220, 4);
          sound.playSizzle();
        }
      } else if (other.mat === 'tnt' && other.fuse <= 0) {
        other.fuse = 0.25;
      } else if (MATERIALS[other.mat].flammable && other.burn <= 0) {
        other.burn = 2.6 + Math.random() * 1.4;
        sound.playSizzle();
      }
    }

    // 4. Update Villagers (strolling AI + block collisions + damage!)
    this.updateVillagers(dt, gravity);

    // 5. Calm sleep optimization (stops micro-jitter & keeps phones cool!)
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.sleeping || MATERIALS[b.mat].static || b.grabbedBy !== null || b.fuse > 0 || b.burn > 0) continue;
      if (b.grounded && Math.abs(b.vx) < 16 && Math.abs(b.vy) < 22 && Math.abs(b.angVel) < 0.45) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.48) {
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

    // 6. Update particles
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
        p.rotation += p.angVel * dt;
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
      b.vx = -b.vx * Math.max(0.2, restitution);
    } else if (b.x + b.half > this.width) {
      b.x = this.width - b.half;
      if (triggerSound && b.vx > 180) sound.playImpact(b.mat, Math.min(1, Math.abs(b.vx) / 700));
      b.vx = -b.vx * Math.max(0.2, restitution);
    }

    if (b.y - b.half < 0) {
      b.y = b.half;
      b.vy = Math.abs(b.vy) * 0.35;
    }

    if (b.y + b.half >= this.floorY) {
      const impactVy = b.vy;
      b.y = this.floorY - b.half;
      b.grounded = true;

      if (triggerSound && impactVy > 220) {
        this.handleHardImpact(b, impactVy);
      }

      if (Math.abs(impactVy) > 75) {
        b.vy = -impactVy * restitution;
      } else {
        b.vy = 0;
      }
      b.vx *= Math.max(0, 1 - friction * dt * 11);

      const nearest = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
      b.angle += (nearest - b.angle) * Math.min(1, dt * 16);
      b.angVel *= 0.55;
    }
  }

  private updateVillagers(dt: number, gravity: number): void {
    for (let i = this.villagers.length - 1; i >= 0; i--) {
      const v = this.villagers[i];
      if (v.hurtTimer > 0) v.hurtTimer -= dt;
      if (v.hitCooldown > 0) v.hitCooldown -= dt;
      if (v.jumpCooldown > 0) v.jumpCooldown -= dt;
      if (v.burn > 0) {
        v.burn -= dt;
        if (Math.random() < 0.25) {
          this.spawnParticle(v.x, v.y - v.h * 0.25, '#FF9F1C', 1, 45, -110, 3);
        }
        if (v.hitCooldown <= 0) this.damageVillager(v, 10, 0, -40);
        if (v.hp <= 0) continue;
      }

      if (v.grabbedBy !== null) {
        const ptr = this.pointers.get(v.grabbedBy);
        if (ptr) {
          const off = ptr.villagerOffsets.get(v.id) || { ox: 0, oy: 0 };
          const tx = Math.max(v.w * 0.5, Math.min(this.width - v.w * 0.5, ptr.x + off.ox));
          const ty = Math.max(v.h * 0.5, Math.min(this.floorY - v.h * 0.5, ptr.y + off.oy));
          v.vx = (tx - v.x) * 20;
          v.vy = (ty - v.y) * 20;
          v.x += v.vx * dt;
          v.y += v.vy * dt;
          v.grounded = false;
          continue;
        } else {
          v.grabbedBy = null;
        }
      }

      // Friendly strolling AI when grounded!
      if (v.grounded) {
        v.walkTimer -= dt;
        if (v.walkTimer <= 0) {
          v.walkTimer = 1.4 + Math.random() * 2.6;
          if (Math.random() < 0.35) {
            v.vx *= 0.2;
          } else {
            v.facing = Math.random() > 0.5 ? 1 : -1;
          }
        } else if (Math.abs(v.vx) < 42) {
          v.vx += v.facing * 120 * dt;
          if (Math.abs(v.vx) > 38) v.vx = v.facing * 38;
        }
        v.walkPhase += dt * (Math.abs(v.vx) / 28);
      }

      v.vy += gravity * dt;
      v.vx *= Math.pow(0.92, dt * 60);
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      v.grounded = false;

      // World boundaries
      if (v.x - v.w * 0.5 < 0) {
        v.x = v.w * 0.5;
        v.vx = Math.abs(v.vx) * 0.35;
        v.facing = 1;
      } else if (v.x + v.w * 0.5 > this.width) {
        v.x = this.width - v.w * 0.5;
        v.vx = -Math.abs(v.vx) * 0.35;
        v.facing = -1;
      }
      if (v.y - v.h * 0.5 < 0) {
        v.y = v.h * 0.5;
        v.vy = Math.abs(v.vy) * 0.25;
      }
      if (v.y + v.h * 0.5 >= this.floorY) {
        const impactVy = v.vy;
        v.y = this.floorY - v.h * 0.5;
        v.vy = 0;
        v.grounded = true;
        if (impactVy > 520) {
          this.damageVillager(v, Math.round((impactVy - 400) * 0.08), 0, -140);
          if (v.hp <= 0) continue;
        }
      }

      // Collide villager with nearby tiny box pixels!
      for (let j = 0; j < this.boxes.length; j++) {
        const b = this.boxes[j];
        if (b.life !== undefined) continue;
        const dx = v.x - b.x;
        const dy = v.y - b.y;
        const minX = v.w * 0.5 + b.half;
        const minY = v.h * 0.5 + b.half;
        const ox = minX - Math.abs(dx);
        if (ox <= 0) continue;
        const oy = minY - Math.abs(dy);
        if (oy <= 0) continue;

        const def = MATERIALS[b.mat];
        if (def.hot) {
          v.burn = 2.4;
          this.damageVillager(v, 18, dx < 0 ? -90 : 90, -180);
          if (v.hp <= 0) break;
          continue;
        }
        if (def.fluid) {
          v.vy -= 450 * dt; // Splash lightly in water!
          continue;
        }

        // Check damage from fast/heavy thrown blocks or Pickaxe!
        const relSpeed = Math.hypot(b.vx - v.vx, b.vy - v.vy);
        if (def.isPickaxe && (b.grabbedBy !== null || relSpeed > 130)) {
          this.damageVillager(v, 28, dx < 0 ? -190 : 190, -210);
          if (v.hp <= 0) break;
        } else if (relSpeed > 320 && !def.static) {
          const dmg = Math.max(8, Math.round((relSpeed - 260) * 0.045 * Math.sqrt(def.mass)));
          this.damageVillager(v, dmg, b.vx * 0.45, -180);
          if (v.hp <= 0) break;
        }

        if (ox < oy) {
          const sign = dx < 0 ? -1 : 1;
          v.x += sign * ox;
          // Hop gently up single-block ledges while strolling!
          if (v.grounded && v.jumpCooldown <= 0 && b.y > v.y - v.h * 0.15) {
            v.vy = -340;
            v.grounded = false;
            v.jumpCooldown = 0.65;
          } else {
            v.facing = sign;
            v.vx = sign * 24;
          }
        } else {
          const sign = dy < 0 ? -1 : 1;
          v.y += sign * oy;
          if (sign < 0) {
            if (v.vy > 520) {
              this.damageVillager(v, Math.round((v.vy - 400) * 0.08), 0, -140);
              if (v.hp <= 0) break;
            }
            v.vy = 0;
            v.grounded = true;
          } else if (v.vy < 0) {
            v.vy = 0;
          }
        }
      }
    }
  }

  private handleHardImpact(b: PixelBox, impactSpeed: number): void {
    const def = MATERIALS[b.mat];
    if (def.isEgg && impactSpeed > 360) {
      this.hatchEgg(b);
      return;
    }
    if (b.mat === 'glass' && impactSpeed > 400 && b.life === undefined) {
      this.shatterGlass(b);
      return;
    }
    if (b.mat === 'tnt' && impactSpeed > 460 && b.fuse <= 0) {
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
        this.spawnParticle(b.x, b.y + b.half, '#9AD4FF', 3, 90, 360, 3);
      }
    }
  }

  private emitHud(): void {
    let heldCount = 0;
    this.pointers.forEach((p) => {
      heldCount += p.grabbedIds.length + p.grabbedVillagerIds.length;
    });
    this.onHudUpdate({
      pixelCount: this.boxes.length,
      villagerCount: this.villagers.length,
      heldCount,
      fps: this.currentFps,
      gravityOn: this.gravityOn,
      preset: this.currentPreset,
    });
  }

  private draw(): void {
    this.renderer.render(
      this.ctx,
      this.width,
      this.height,
      this.floorY,
      this.baseSize,
      this.elapsedTime,
      this.timeOfDay,
      this.boxes,
      this.villagers,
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
