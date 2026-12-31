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
  Star,
  TimeOfDay,
  ToolId,
} from './types';

const SAVE_KEY = 'pixel_sandbox_world_v1';
const MAX_PIXELS = 1150;
const MAX_PARTICLES = 260;

export class SandboxEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new SandboxRenderer();

  private width = 1;
  private height = 1;
  private dpr = 1;
  private floorY = 1;
  private dockReserve = 128; // Space kept free for the bottom thumb dock
  private baseSize = 18;

  private boxes: PixelBox[] = [];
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

    // Load saved world if user previously built something, otherwise load charming Cottage preset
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
    const next = Math.max(96, Math.min(200, px));
    if (Math.abs(next - this.dockReserve) < 2) return;
    this.dockReserve = next;
    this.floorY = Math.max(180, this.height - this.dockReserve);
    // Keep existing pixels above the new floor
    for (const b of this.boxes) {
      if (b.y + b.half > this.floorY) {
        b.y = this.floorY - b.half;
        b.vy = 0;
      }
    }
  }

  setTool(tool: ToolId): void {
    if (this.tool === tool) return;
    this.tool = tool;
    // Release any held boxes if leaving grab mode
    if (tool !== 'grab') {
      this.pointers.forEach((p) => {
        this.releaseGrab(p, 0, 0);
      });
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
    // Wake all boxes so floating immediately feels alive!
    for (const b of this.boxes) {
      b.sleeping = false;
      b.sleepTimer = 0;
      if (!this.gravityOn) {
        b.vy -= 40 + Math.random() * 80;
        b.angVel += (Math.random() - 0.5) * 3;
      }
    }
    this.emitHud();
    return this.gravityOn;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private getBrushRadius(): number {
    const mult = this.brushSize === 's' ? 1.15 : this.brushSize === 'm' ? 2.15 : 3.45;
    return this.baseSize * mult;
  }

  private getMaxGrabCount(): number {
    return this.brushSize === 's' ? 1 : this.brushSize === 'm' ? 10 : 28;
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

    // Responsive tiny box pixel size: smaller screens get slightly chunkier thumb-friendly cubes
    const idealBase = w < 520 ? Math.max(15, Math.min(20, w / 22)) : w < 960 ? 20 : 22;
    this.baseSize = Math.round(idealBase);
    this.floorY = Math.max(180, this.height - this.dockReserve);

    // Reposition existing boxes proportionally on resize so world stays intact
    if (this.initialized && this.boxes.length > 0 && oldW > 10) {
      const rx = w / oldW;
      for (const b of this.boxes) {
        const distFromFloor = oldFloor - b.y;
        b.x = Math.max(b.half, Math.min(w - b.half, b.x * rx));
        b.y = Math.max(b.half, Math.min(this.floorY - b.half, this.floorY - distFromFloor));
        b.sleeping = false;
      }
    }
    this.initialized = true;
  }

  loadPreset(preset: PresetId, playSound = true): void {
    this.currentPreset = preset;
    this.boxes = [];
    this.particles = [];
    this.pointers.clear();
    this.shakeMag = 0;

    const spawns = buildPresetSpawns(preset, this.width, this.floorY, this.baseSize);
    for (let i = 0; i < spawns.length && this.boxes.length < MAX_PIXELS; i++) {
      const s = spawns[i];
      const box = this.createBox(s.mat, s.x, s.y);
      box.sleeping = true;
      box.sleepTimer = 1.0;
      box.grounded = true;
      this.boxes.push(box);
    }

    if (playSound) {
      sound.playPickup(4);
      triggerHaptic(18);
    }
    this.saveWorld();
    this.emitHud();
  }

  clearWorld(): void {
    // Fun pop burst of remaining pixels into dust!
    const step = Math.max(1, Math.floor(this.boxes.length / 40));
    for (let i = 0; i < this.boxes.length; i += step) {
      const b = this.boxes[i];
      this.spawnParticle(b.x, b.y, MATERIALS[b.mat].base, 1, 70);
    }
    this.boxes = [];
    this.pointers.clear();
    this.saveWorld();
    sound.playThrow(0.4);
    triggerHaptic(14);
    this.emitHud();
  }

  dropBoxShower(mat: MaterialId, count = 18): void {
    sound.unlock();
    const startX = this.width * 0.2 + Math.random() * (this.width * 0.6);
    for (let i = 0; i < count && this.boxes.length < MAX_PIXELS; i++) {
      const x = Math.max(24, Math.min(this.width - 24, startX + (Math.random() - 0.5) * this.width * 0.35));
      const y = -12 - i * 10 - Math.random() * 14;
      const b = this.createBox(mat, x, y);
      b.vx = (Math.random() - 0.5) * 90;
      b.vy = 40 + Math.random() * 80;
      b.angVel = (Math.random() - 0.5) * 6;
      this.boxes.push(b);
    }
    sound.playPlace(mat);
    this.emitHud();
  }

  private createBox(mat: MaterialId, x: number, y: number): PixelBox {
    const def = MATERIALS[mat];
    const size = Math.max(8, this.baseSize * def.sizeScale);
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
      sleeping: false,
      fuse: 0,
      burn: 0,
      grabbedBy: null,
      grounded: false,
      hitCooldown: 0,
    };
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
      const maxLife = 0.3 + Math.random() * 0.38;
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
      life: 0.32,
      maxLife: 0.32,
      gravity: 0,
      rotation: 0,
      angVel: 0,
      shape: 'ring',
    });
  }

  private saveWorld(): void {
    try {
      const payload: SavedPixel[] = this.boxes
        .filter((b) => b.life === undefined)
        .slice(0, MAX_PIXELS)
        .map((b) => ({
          m: b.mat,
          nx: Number((b.x / Math.max(1, this.width)).toFixed(4)),
          ny: Number(((this.floorY - b.y) / Math.max(1, this.baseSize)).toFixed(2)),
          v: b.variant,
        }));
      localStorage.setItem(SAVE_KEY, JSON.stringify({ preset: this.currentPreset, pixels: payload }));
    } catch {
      // Ignore storage quota issues
    }
  }

  private tryLoadSave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as { preset?: PresetId; pixels?: SavedPixel[] };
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
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture errors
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
      offsets: new Map(),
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
    // Keep only recent 95ms of samples for ultra-responsive throw momentum
    while (p.samples.length > 2 && now - p.samples[0].t > 95) {
      p.samples.shift();
    }
    const oldest = p.samples[0];
    const dt = Math.max(0.012, (now - oldest.t) / 1000);
    p.vx = Math.max(-1850, Math.min(1850, (x - oldest.x) / dt));
    p.vy = Math.max(-1850, Math.min(1850, (y - oldest.y) / dt));

    if (this.tool === 'grab') {
      // Allow scooping nearby blocks if hand is empty while dragging
      if (p.grabbedIds.length === 0) {
        this.tryGrab(p);
      }
    } else if (this.tool === 'build') {
      const dist = Math.hypot(x - p.lastSpawnX, y - p.lastSpawnY);
      const step = this.material === 'sand' || this.material === 'water' || this.material === 'lava' ? this.baseSize * 0.55 : this.baseSize * 0.85;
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
      // If user paused slightly before releasing, damp throw velocity so gentle drops stay gentle
      const stale = p.samples.length > 0 && now - p.samples[p.samples.length - 1].t > 90;
      const vx = stale ? 0 : Math.max(-1850, Math.min(1850, (p.x - oldest.x) / dt));
      const vy = stale ? 0 : Math.max(-1850, Math.min(1850, (p.y - oldest.y) / dt));
      this.releaseGrab(p, vx, vy);
    }

    this.pointers.delete(e.pointerId);
    this.saveTimer = 0.8; // Auto-save shortly after edits
  };

  private tryGrab(p: PointerGrab): void {
    const radius = this.getBrushRadius();
    const maxCount = this.getMaxGrabCount();
    const candidates: Array<{ b: PixelBox; dist: number }> = [];

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.grabbedBy !== null || b.life !== undefined) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= radius + b.half) {
        candidates.push({ b, dist: d });
      }
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => a.dist - b.dist);
    const chosen = candidates.slice(0, maxCount);

    for (const { b } of chosen) {
      b.grabbedBy = p.pointerId;
      b.sleeping = false;
      b.sleepTimer = 0;
      p.grabbedIds.push(b.id);
      p.offsets.set(b.id, {
        ox: (b.x - p.x) * 0.72,
        oy: (b.y - p.y) * 0.72,
      });
    }

    sound.playPickup(chosen.length);
    triggerHaptic(10);
    this.emitHud();
  }

  private releaseGrab(p: PointerGrab, throwVx: number, throwVy: number): void {
    if (p.grabbedIds.length === 0) return;
    const speed = Math.hypot(throwVx, throwVy);
    const boost = speed > 220 ? 1.18 : 1.0;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.grabbedBy === p.pointerId) {
        b.grabbedBy = null;
        b.sleeping = false;
        b.sleepTimer = 0;
        const spread = p.grabbedIds.length > 1 ? 0.08 : 0;
        b.vx = throwVx * boost + (Math.random() - 0.5) * speed * spread;
        b.vy = throwVy * boost + (Math.random() - 0.5) * speed * spread;
        b.angVel = (throwVx * 0.008) + (Math.random() - 0.5) * 4;
      }
    }

    if (speed > 320) {
      sound.playThrow(Math.min(1, speed / 1200));
      triggerHaptic(14);
    }

    p.grabbedIds = [];
    p.offsets.clear();
    this.emitHud();
  }

  private buildAt(x: number, y: number, playAudio: boolean): void {
    if (y >= this.floorY - 4) return;
    const mat = this.material;
    const isSpray = mat === 'sand' || mat === 'water' || mat === 'lava';
    const count =
      this.brushSize === 's' ? (isSpray ? 2 : 1) : this.brushSize === 'm' ? (isSpray ? 4 : 2) : isSpray ? 7 : 4;
    const spread = this.brushSize === 's' ? this.baseSize * 0.2 : this.baseSize * 1.15;

    let spawned = 0;
    for (let i = 0; i < count; i++) {
      if (this.boxes.length >= MAX_PIXELS) {
        // Evict oldest glass shard or water droplet first if full
        const idx = this.boxes.findIndex((b) => b.life !== undefined);
        if (idx >= 0) this.boxes.splice(idx, 1);
        else break;
      }
      const ox = (Math.random() - 0.5) * spread * 2;
      const oy = (Math.random() - 0.5) * spread * 1.6;
      const bx = Math.max(10, Math.min(this.width - 10, x + ox));
      const by = Math.max(10, Math.min(this.floorY - this.baseSize * 0.5, y + oy));

      // Avoid stacking dead-on top of identical pixel center
      if (!isSpray && this.boxes.some((o) => Math.abs(o.x - bx) < o.half * 0.9 && Math.abs(o.y - by) < o.half * 0.9)) {
        continue;
      }
      const b = this.createBox(mat, bx, by);
      b.vx = (Math.random() - 0.5) * (isSpray ? 60 : 18);
      b.vy = Math.random() * 20;
      this.boxes.push(b);
      spawned++;
    }

    if (spawned > 0) {
      this.spawnParticle(x, y, MATERIALS[mat].top, 2, 55, 160, 3.5);
      if (playAudio || Math.random() < 0.45) {
        sound.playPlace(mat);
      }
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
    if (removed > 0) {
      sound.playImpact('leaves', 0.45);
      this.saveTimer = 0.8;
      this.emitHud();
    }
  }

  private triggerBlast(x: number, y: number, radius: number, power = 1.0): void {
    sound.playExplosion(power);
    triggerHaptic([24, 30, 45]);
    this.shakeMag = Math.max(this.shakeMag, 10 * power);

    this.spawnRing(x, y, radius * 0.95, '#FFF3B0');
    this.spawnRing(x, y, radius * 0.65, '#FF9F1C');
    this.spawnParticle(x, y, '#FF7B29', 16, 260 * power, 180, 6.5);
    this.spawnParticle(x, y, '#FFD166', 10, 210 * power, 120, 5);
    this.spawnParticle(x, y, '#545B66', 10, 140 * power, -90, 8);

    const toShatter: PixelBox[] = [];

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const dx = b.x - x;
      const dy = b.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist < 0.001) continue;

      const falloff = 1 - dist / radius;
      const force = (760 * power * falloff) / Math.sqrt(MATERIALS[b.mat].mass);
      const nx = dx / dist;
      const ny = dy / dist;

      b.sleeping = false;
      b.sleepTimer = 0;
      b.grabbedBy = null;
      b.vx += nx * force;
      b.vy += ny * force - 220 * falloff * power;
      b.angVel += (Math.random() - 0.5) * 18 * falloff;

      if (b.mat === 'tnt' && b.fuse <= 0 && dist < radius * 0.85) {
        b.fuse = 0.25 + Math.random() * 0.35;
      } else if (b.mat === 'glass' && falloff > 0.35 && b.life === undefined) {
        toShatter.push(b);
      } else if (MATERIALS[b.mat].flammable && falloff > 0.55) {
        b.burn = Math.max(b.burn, 2.2);
      }
    }

    for (const g of toShatter) {
      this.shatterGlass(g);
    }
    this.saveTimer = 1.0;
  }

  private shatterGlass(box: PixelBox): void {
    const idx = this.boxes.indexOf(box);
    if (idx < 0) return;
    this.boxes.splice(idx, 1);

    sound.playShatter();
    triggerHaptic(12);
    this.spawnParticle(box.x, box.y, '#E3F9FF', 6, 170, 520, 3.8);

    // Spawn 3 tiny falling shard boxes
    for (let k = 0; k < 3 && this.boxes.length < MAX_PIXELS; k++) {
      const shard = this.createBox('glass', box.x + (k - 1) * 4, box.y + (Math.random() - 0.5) * 5);
      shard.size = Math.max(5, this.baseSize * 0.44);
      shard.half = shard.size * 0.5;
      shard.vx = box.vx * 0.65 + (Math.random() - 0.5) * 200;
      shard.vy = box.vy * 0.65 - 60 - Math.random() * 110;
      shard.angVel = (Math.random() - 0.5) * 18;
      shard.life = 1.5 + Math.random() * 0.8;
      shard.maxLife = shard.life;
      this.boxes.push(shard);
    }
  }

  private start(): void {
    this.lastFrameTime = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.033, Math.max(0.004, rawDt));

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      if (!this.paused) {
        this.update(dt);
      }
      this.draw();

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Drift clouds gently
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed * dt;
      if (c.x > 1.15) c.x = -0.15;
    }

    // Subtle ambient leaf particles in daytime cottage/castle/volcano
    this.ambientLeafTimer -= dt;
    if (this.ambientLeafTimer <= 0 && this.boxes.length > 0) {
      this.ambientLeafTimer = 0.7 + Math.random() * 0.9;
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

    // Update screen shake
    if (this.shakeMag > 0.2) {
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeMag *= Math.pow(0.02, dt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Periodic autosave after edits
    if (this.saveTimer > 0) {
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) this.saveWorld();
    }

    // 1. Update special states (TNT fuses, burning wood, transient shards)
    const exploding: PixelBox[] = [];
    const burningOut: number[] = [];

    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      if (b.hitCooldown > 0) b.hitCooldown -= dt;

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
        if (Math.random() < 0.35) {
          this.spawnParticle(b.x, b.y - b.half, '#FFD166', 1, 60, -80, 3.2);
        }
        if (performance.now() - this.lastTickAt > 140) {
          sound.playTick();
          this.lastTickAt = performance.now();
        }
        if (b.fuse <= 0) {
          exploding.push(b);
        }
      }

      if (b.burn > 0) {
        b.burn -= dt;
        b.sleeping = false;
        if (Math.random() < 0.25) {
          this.spawnParticle(b.x + (Math.random() - 0.5) * b.size, b.y - b.half, '#FF9F1C', 1, 45, -110, 3.5);
        }
        if (b.burn <= 0) {
          burningOut.push(i);
        }
      }

      // Gentle ambient lava ember sparkles
      if (b.mat === 'lava' && Math.random() < 0.015) {
        this.spawnParticle(b.x + (Math.random() - 0.5) * b.size, b.y - b.half, '#FFD23F', 1, 35, -90, 2.8);
      }
    }

    for (const idx of burningOut) {
      const b = this.boxes[idx];
      if (b) {
        this.spawnParticle(b.x, b.y, '#4A4E57', 4, 65, -75, 5);
        this.boxes.splice(idx, 1);
      }
    }

    for (const tnt of exploding) {
      const idx = this.boxes.indexOf(tnt);
      if (idx >= 0) {
        this.boxes.splice(idx, 1);
        this.triggerBlast(tnt.x, tnt.y, this.baseSize * 6.8, 1.15);
      }
    }

    // 2. Apply gravity, pointer spring forces, and integrate
    const gravity = this.gravityOn ? 1180 : 0;
    const minX = 0;
    const maxX = this.width;
    const floor = this.floorY;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const def = MATERIALS[b.mat];

      if (b.grabbedBy !== null) {
        const ptr = this.pointers.get(b.grabbedBy);
        if (ptr) {
          const off = ptr.offsets.get(b.id) || { ox: 0, oy: 0 };
          const targetX = ptr.x + off.ox;
          const targetY = Math.min(floor - b.half, ptr.y + off.oy);
          const dx = targetX - b.x;
          const dy = targetY - b.y;
          // Snappy spring follow with damping
          b.vx = dx * 22;
          b.vy = dy * 22;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.angle *= 0.85;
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

      // Clamp max velocity so boxes never tunnel out of mobile screens
      const maxV = 1550;
      if (b.vx > maxV) b.vx = maxV;
      else if (b.vx < -maxV) b.vx = -maxV;
      if (b.vy > maxV) b.vy = maxV;
      else if (b.vy < -maxV) b.vy = -maxV;

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angVel * dt;
      b.angVel *= Math.pow(0.88, dt * 60);
      b.grounded = false;

      // World boundaries (walls, ceiling, floor)
      if (b.x - b.half < minX) {
        b.x = minX + b.half;
        if (b.vx < -140) sound.playImpact(b.mat, Math.min(1, Math.abs(b.vx) / 700));
        b.vx = -b.vx * Math.max(0.25, def.restitution);
      } else if (b.x + b.half > maxX) {
        b.x = maxX - b.half;
        if (b.vx > 140) sound.playImpact(b.mat, Math.min(1, Math.abs(b.vx) / 700));
        b.vx = -b.vx * Math.max(0.25, def.restitution);
      }

      if (b.y - b.half < 0) {
        b.y = b.half;
        b.vy = Math.abs(b.vy) * 0.4;
      }

      if (b.y + b.half >= floor) {
        const impactVy = b.vy;
        b.y = floor - b.half;
        b.grounded = true;

        if (impactVy > 200) {
          this.handleHardImpact(b, impactVy);
        }

        if (Math.abs(impactVy) > 70) {
          b.vy = -impactVy * def.restitution;
        } else {
          b.vy = 0;
        }
        b.vx *= Math.max(0, 1 - def.friction * dt * 10);

        // Gently settle tiny cubes upright on the floor
        const nearest = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
        b.angle += (nearest - b.angle) * Math.min(1, dt * 14);
        b.angVel *= 0.6;
      }
    }

    // 3. Spatial hash grid collisions (2 solver iterations for rock-solid stacks)
    const cellSize = Math.max(16, this.baseSize * 1.15);
    const shatteredInPass = new Set<PixelBox>();
    const lavaReactions: Array<{ lava: PixelBox; other: PixelBox }> = [];

    for (let iter = 0; iter < 2; iter++) {
      this.grid.clear();
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        const cx = Math.floor(b.x / cellSize);
        const cy = Math.floor(b.y / cellSize);
        const key = ((cx + 256) << 10) | (cy + 256);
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
            const key = ((cx + ox + 256) << 10) | (cy + oy + 256);
            const bucket = this.grid.get(key);
            if (!bucket) continue;

            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j <= i) continue;
              const b = this.boxes[j];
              if (a.sleeping && b.sleeping) continue;

              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const minDistX = a.half + b.half;
              const minDistY = a.half + b.half;

              const overlapX = minDistX - Math.abs(dx);
              if (overlapX <= 0) continue;
              const overlapY = minDistY - Math.abs(dy);
              if (overlapY <= 0) continue;

              // Wake neighbor if hit hard enough
              const relVx = b.vx - a.vx;
              const relVy = b.vy - a.vy;
              const relSpeed = Math.hypot(relVx, relVy);
              if (relSpeed > 32) {
                a.sleeping = false;
                b.sleeping = false;
                a.sleepTimer = 0;
                b.sleepTimer = 0;
              }

              // Track material reactions on first iteration only
              if (iter === 0) {
                if (a.mat === 'lava' || b.mat === 'lava') {
                  const lava = a.mat === 'lava' ? a : b;
                  const other = a.mat === 'lava' ? b : a;
                  if (other.mat === 'water' || other.mat === 'tnt' || MATERIALS[other.mat].flammable) {
                    lavaReactions.push({ lava, other });
                  }
                }
                if (relSpeed > 490) {
                  if (a.mat === 'glass' && a.life === undefined) shatteredInPass.add(a);
                  if (b.mat === 'glass' && b.life === undefined) shatteredInPass.add(b);
                  if (a.mat === 'tnt' && a.fuse <= 0) a.fuse = 0.7;
                  if (b.mat === 'tnt' && b.fuse <= 0) b.fuse = 0.7;
                }
              }

              const defA = MATERIALS[a.mat];
              const defB = MATERIALS[b.mat];
              const invMassA = a.grabbedBy !== null ? 0.05 : 1 / defA.mass;
              const invMassB = b.grabbedBy !== null ? 0.05 : 1 / defB.mass;
              const invSum = invMassA + invMassB;

              // Fluid/granular lateral slip makes sand & water pour smoothly!
              const isFluidPair = defA.fluid || defB.fluid;

              if (overlapX < overlapY) {
                const sign = dx < 0 ? -1 : 1;
                const push = overlapX / invSum;
                a.x -= sign * push * invMassA;
                b.x += sign * push * invMassB;

                const vn = relVx * sign;
                if (vn < 0) {
                  const e = Math.min(defA.restitution, defB.restitution);
                  const imp = (-(1 + e) * vn) / invSum;
                  a.vx -= sign * imp * invMassA;
                  b.vx += sign * imp * invMassB;
                }
              } else {
                const sign = dy < 0 ? -1 : 1;
                const push = overlapY / invSum;
                a.y -= sign * push * invMassA;
                b.y += sign * push * invMassB;

                // Track resting support
                if (sign > 0) a.grounded = true;
                else b.grounded = true;

                const vn = relVy * sign;
                if (vn < 0) {
                  const e = Math.min(defA.restitution, defB.restitution);
                  const imp = (-(1 + e) * vn) / invSum;
                  a.vy -= sign * imp * invMassA;
                  b.vy += sign * imp * invMassB;

                  if (iter === 0 && Math.abs(vn) > 220) {
                    const top = sign < 0 ? a : b;
                    if (top.hitCooldown <= 0) {
                      sound.playImpact(top.mat, Math.min(1, Math.abs(vn) / 680));
                      top.hitCooldown = 0.08;
                    }
                  }
                }

                // Friction or fluid spreading
                const fric = (defA.friction + defB.friction) * 0.5;
                if (isFluidPair) {
                  const spread = (Math.random() - 0.5) * 45 + (a.x < b.x ? -18 : 18);
                  a.vx += spread * dt;
                  b.vx -= spread * dt;
                  // Gentle buoyancy lift for wood/leaves in water
                  if (a.mat === 'water' && (b.mat === 'wood' || b.mat === 'leaves')) {
                    b.vy -= 180 * dt;
                  } else if (b.mat === 'water' && (a.mat === 'wood' || a.mat === 'leaves')) {
                    a.vy -= 180 * dt;
                  }
                } else if (defA.granular && defB.granular && Math.abs(a.x - b.x) < a.size * 0.3) {
                  const slip = (Math.random() > 0.5 ? 1 : -1) * 55 * dt;
                  a.vx += slip;
                  b.vx -= slip;
                } else {
                  const dvx = b.vx - a.vx;
                  const fImp = (dvx * fric * 0.35) / invSum;
                  a.vx += fImp * invMassA;
                  b.vx -= fImp * invMassB;
                }

                // Upright alignment when stacked calmly
                if (iter === 1 && Math.abs(a.vy) < 40 && Math.abs(b.vy) < 40) {
                  const na = Math.round(a.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                  a.angle += (na - a.angle) * 0.25;
                  const nb = Math.round(b.angle / (Math.PI * 0.5)) * (Math.PI * 0.5);
                  b.angle += (nb - b.angle) * 0.25;
                }
              }
            }
          }
        }
      }
    }

    // Apply shattered glass
    shatteredInPass.forEach((g) => this.shatterGlass(g));

    // Apply lava reactions (Water -> Stone + steam, Wood -> Fire, TNT -> Boom)
    for (let i = 0; i < lavaReactions.length; i++) {
      const { lava, other } = lavaReactions[i];
      if (other.mat === 'water') {
        const li = this.boxes.indexOf(lava);
        if (li >= 0) {
          other.mat = 'stone';
          other.size = this.baseSize * MATERIALS.stone.sizeScale;
          other.half = other.size * 0.5;
          this.boxes.splice(li, 1);
          this.spawnParticle(other.x, other.y, '#E8EEF5', 5, 65, -130, 5.5);
          sound.playSizzle();
        }
      } else if (other.mat === 'tnt' && other.fuse <= 0) {
        other.fuse = 0.25;
      } else if (MATERIALS[other.mat].flammable && other.burn <= 0) {
        other.burn = 2.6 + Math.random() * 1.4;
        sound.playSizzle();
      }
    }

    // 4. Sleep optimization for calm resting blocks (great for mobile battery!)
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (b.sleeping || b.grabbedBy !== null || b.fuse > 0 || b.burn > 0) continue;
      if (b.grounded && Math.abs(b.vx) < 12 && Math.abs(b.vy) < 18 && Math.abs(b.angVel) < 0.35) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.65) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.angVel = 0;
        }
      } else {
        b.sleepTimer = 0;
      }
    }

    // 5. Update particles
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

    // Throttled HUD updates
    this.hudTimer += dt;
    if (this.hudTimer >= 0.25) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private handleHardImpact(b: PixelBox, impactSpeed: number): void {
    if (b.mat === 'glass' && impactSpeed > 440 && b.life === undefined) {
      this.shatterGlass(b);
      return;
    }
    if (b.mat === 'tnt' && impactSpeed > 480 && b.fuse <= 0) {
      b.fuse = 0.65;
      sound.playTick();
      triggerHaptic(14);
    }
    if (b.hitCooldown <= 0) {
      sound.playImpact(b.mat, Math.min(1, impactSpeed / 650));
      b.hitCooldown = 0.09;
      if (b.mat === 'stone' && impactSpeed > 320) {
        this.spawnParticle(b.x, b.y + b.half, '#CBD5E1', 3, 75, 220, 3);
      } else if (b.mat === 'water' && impactSpeed > 220) {
        this.spawnParticle(b.x, b.y + b.half, '#9AD4FF', 3, 95, 360, 3);
      }
    }
  }

  private emitHud(): void {
    let heldCount = 0;
    this.pointers.forEach((p) => {
      heldCount += p.grabbedIds.length;
    });
    this.onHudUpdate({
      pixelCount: this.boxes.length,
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
