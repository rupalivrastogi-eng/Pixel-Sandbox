import { MATERIALS, MATERIAL_ORDER } from './materials';
import { Cloud, MaterialId, Particle, PixelBox, PointerGrab, Star, TimeOfDay, ToolId } from './types';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class SandboxRenderer {
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private cachedBaseSize = 0;

  ensureSprites(baseSize: number): void {
    const rounded = Math.max(10, Math.round(baseSize));
    if (rounded === this.cachedBaseSize && this.spriteCache.size > 0) return;
    this.cachedBaseSize = rounded;
    this.spriteCache.clear();

    for (const id of MATERIAL_ORDER) {
      for (let v = 0; v < 4; v++) {
        this.spriteCache.set(`${id}_${v}`, this.buildSprite(id, v, rounded));
      }
    }
  }

  private buildSprite(id: MaterialId, variant: number, baseSize: number): HTMLCanvasElement {
    const def = MATERIALS[id];
    const px = Math.max(8, Math.round(baseSize * def.sizeScale));
    const pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = px + pad * 2;
    canvas.height = px + pad * 2;
    const ctx = canvas.getContext('2d')!;
    const rand = seededRand(id.charCodeAt(0) * 997 + id.charCodeAt(1) * 131 + variant * 73);

    const x = pad;
    const y = pad;
    const w = px;
    const h = px;

    // Tiny pixel grid resolution inside each box
    const g = 6;
    const cw = w / g;
    const ch = h / g;

    if (def.alpha) ctx.globalAlpha = def.alpha;

    // Base fill
    ctx.fillStyle = def.base;
    ctx.fillRect(x, y, w, h);

    // Subtle procedural pixel noise
    for (let r = 0; r < g; r++) {
      for (let c = 0; c < g; c++) {
        const n = rand();
        if (id === 'grass') {
          if (r === 0 || (r === 1 && n < 0.72) || (r === 2 && n < 0.25)) {
            ctx.fillStyle = n > 0.55 ? def.accent : def.top;
          } else {
            ctx.fillStyle = n < 0.3 ? def.shade : n > 0.78 ? '#9C6C47' : def.base;
          }
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        } else if (id === 'wood') {
          ctx.fillStyle = r === 1 || r === 4 ? def.shade : n > 0.65 ? def.top : n < 0.25 ? def.accent : def.base;
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        } else if (id === 'tnt') {
          if (r === 2 || r === 3) {
            ctx.fillStyle = def.accent;
          } else if (c % 2 === 0) {
            ctx.fillStyle = n > 0.5 ? def.base : def.shade;
          } else {
            ctx.fillStyle = def.top;
          }
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        } else if (id === 'glass') {
          ctx.fillStyle = def.base;
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        } else if (id === 'diamond') {
          if ((r === 1 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 1)) {
            ctx.fillStyle = def.top;
          } else if (r === 4 || c === 4 || r === 5 || c === 5) {
            ctx.fillStyle = def.shade;
          } else if (n > 0.6) {
            ctx.fillStyle = def.accent;
          } else {
            ctx.fillStyle = def.base;
          }
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        } else if (id === 'lava') {
          ctx.fillStyle = n > 0.72 ? def.top : n > 0.35 ? def.base : n > 0.16 ? def.accent : def.shade;
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        } else {
          if (n < 0.28) ctx.fillStyle = def.shade;
          else if (n > 0.76) ctx.fillStyle = def.top;
          else if (n > 0.55) ctx.fillStyle = def.accent;
          else ctx.fillStyle = def.base;
          ctx.fillRect(x + c * cw, y + r * ch, Math.ceil(cw), Math.ceil(ch));
        }
      }
    }

    // Material-specific crisp overlays
    if (id === 'tnt') {
      ctx.fillStyle = '#2B110E';
      // Tiny bold pixel stripe mark
      const my = y + h * 0.42;
      const mh = Math.max(1.8, h * 0.16);
      ctx.fillRect(x + w * 0.18, my, w * 0.14, mh);
      ctx.fillRect(x + w * 0.43, my, w * 0.14, mh);
      ctx.fillRect(x + w * 0.68, my, w * 0.14, mh);
    }

    if (id === 'glass') {
      // Crisp diagonal reflection glint
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillRect(x + cw * 1, y + ch * 1, cw * 1.1, ch * 2.2);
      ctx.fillRect(x + cw * 2, y + ch * 1, cw * 1.2, ch * 1.0);
      ctx.fillRect(x + cw * 4, y + ch * 3.8, cw * 0.9, ch * 0.9);
    }

    if (id === 'water') {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x + cw, y + ch * 0.8, cw * 2.4, ch * 0.9);
    }

    if (id === 'diamond') {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(x + cw * 1.1, y + ch * 1.1, cw * 1.2, ch * 1.2);
    }

    // Beveled tactile box highlight (top/left) & shadow (bottom/right)
    ctx.globalAlpha = 1;
    const bev = Math.max(1.2, Math.min(2.2, px * 0.11));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x, y, w, bev);
    ctx.fillRect(x, y, bev, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(x, y + h - bev, w, bev);
    ctx.fillRect(x + w - bev, y, bev, h);

    // Crisp outer pixel border
    ctx.strokeStyle = def.border;
    ctx.lineWidth = Math.max(1, Math.min(1.5, px * 0.08));
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    return canvas;
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    baseSize: number,
    time: number,
    timeOfDay: TimeOfDay,
    boxes: PixelBox[],
    particles: Particle[],
    clouds: Cloud[],
    stars: Star[],
    pointers: Map<number, PointerGrab>,
    tool: ToolId,
    brushRadius: number,
    shakeX: number,
    shakeY: number,
    selectedMat: MaterialId
  ): void {
    this.ensureSprites(baseSize);

    ctx.save();
    // 1. Sky gradient
    this.drawSky(ctx, width, height, floorY, time, timeOfDay, clouds, stars);

    // Apply micro screen shake to world
    ctx.translate(shakeX, shakeY);

    // 2. Ground strata beneath floor line
    this.drawGround(ctx, width, height, floorY, baseSize, timeOfDay);

    // 3. Glow pass for hot lava & glittering diamond
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.mat === 'lava' || b.mat === 'diamond' || b.burn > 0 || b.fuse > 0) {
        const radius = b.fuse > 0 ? b.size * 2.1 : b.size * 1.45;
        ctx.fillStyle =
          b.fuse > 0
            ? 'rgba(255, 195, 70, 0.35)'
            : b.mat === 'diamond'
              ? 'rgba(86, 224, 245, 0.22)'
              : 'rgba(255, 110, 24, 0.28)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Tiny Box Pixels
    const nightTint = timeOfDay === 'night';
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const sprite = this.spriteCache.get(`${b.mat}_${b.variant}`);
      if (!sprite) continue;

      const drawScale = b.life !== undefined && b.maxLife !== undefined ? b.size / (baseSize * MATERIALS[b.mat].sizeScale) : 1;
      const w = sprite.width * drawScale;
      const h = sprite.height * drawScale;

      ctx.save();
      ctx.translate(b.x, b.y);
      if (Math.abs(b.angle) > 0.015) {
        ctx.rotate(b.angle);
      }

      if (b.grabbedBy !== null) {
        ctx.scale(1.12, 1.12);
      }

      if (b.life !== undefined && b.maxLife !== undefined) {
        ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      }

      ctx.drawImage(sprite, -w * 0.5, -h * 0.5, w, h);

      // Fuse blink highlight for TNT
      if (b.fuse > 0) {
        const pulse = Math.sin(b.fuse * 26) > 0;
        if (pulse) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.fillRect(-b.half, -b.half, b.size, b.size);
        }
      }

      // Subtle fire overlay for burning wood/leaves
      if (b.burn > 0) {
        ctx.fillStyle = Math.sin(time * 24 + b.id) > 0 ? 'rgba(255, 160, 20, 0.55)' : 'rgba(235, 70, 20, 0.45)';
        ctx.fillRect(-b.half, -b.half, b.size, b.size);
      }

      // Highlight outline on grabbed pixels
      if (b.grabbedBy !== null) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-b.half - 1, -b.half - 1, b.size + 2, b.size + 2);
      } else if (nightTint && b.mat !== 'lava' && b.mat !== 'diamond') {
        ctx.fillStyle = 'rgba(18, 28, 56, 0.24)';
        ctx.fillRect(-b.half, -b.half, b.size, b.size);
      }

      ctx.restore();
    }

    // 5. Particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, (p.life / p.maxLife) * p.alpha);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.shape === 'ring') {
        const progress = 1 - p.life / p.maxLife;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, (1 - progress) * 5);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.3 + progress * 1.4), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }

    // 6. Active pointer / grab tether & tool cursor
    pointers.forEach((p) => {
      if (!p.isDown) return;
      if (tool === 'grab') {
        if (p.grabbedIds.length > 0) {
          // Subtle tactile grab ring
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, brushRadius * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Throw velocity direction indicator when flicking fast
          const speed = Math.hypot(p.vx, p.vy);
          if (speed > 260) {
            const len = Math.min(72, speed * 0.065);
            const nx = p.vx / speed;
            const ny = p.vy / speed;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + nx * len, p.y + ny * len);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
            ctx.beginPath();
            ctx.arc(p.x + nx * len, p.y + ny * len, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, brushRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (tool === 'build') {
        ctx.save();
        ctx.strokeStyle = MATERIALS[selectedMat].top;
        ctx.fillStyle = `${MATERIALS[selectedMat].base}33`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(baseSize * 0.65, brushRadius * 0.55), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (tool === 'erase') {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, brushRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });

    ctx.restore();
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    time: number,
    timeOfDay: TimeOfDay,
    clouds: Cloud[],
    stars: Star[]
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, floorY);
    if (timeOfDay === 'day') {
      grad.addColorStop(0, '#5A9BE0');
      grad.addColorStop(0.55, '#8EC5F2');
      grad.addColorStop(1, '#DCEEFF');
    } else if (timeOfDay === 'sunset') {
      grad.addColorStop(0, '#364170');
      grad.addColorStop(0.45, '#B85D78');
      grad.addColorStop(0.82, '#F09D65');
      grad.addColorStop(1, '#FFE0A3');
    } else {
      grad.addColorStop(0, '#0E172E');
      grad.addColorStop(0.6, '#1B2A4A');
      grad.addColorStop(1, '#2B3E63');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Stars at night / faint sunset
    if (timeOfDay === 'night' || timeOfDay === 'sunset') {
      const starAlpha = timeOfDay === 'night' ? 0.9 : 0.25;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.twinklePhase);
        ctx.fillStyle = `rgba(255, 250, 224, ${tw * starAlpha})`;
        ctx.fillRect(s.x * width, s.y * floorY, s.size, s.size);
      }
    }

    // Pixel Sun or Moon
    const orbX = width * 0.8;
    const orbY = timeOfDay === 'sunset' ? floorY * 0.48 : floorY * 0.2;
    const orbSize = Math.max(28, Math.min(48, Math.min(width, height) * 0.085));
    if (timeOfDay === 'night') {
      ctx.fillStyle = 'rgba(226, 236, 255, 0.12)';
      ctx.fillRect(orbX - orbSize * 0.85, orbY - orbSize * 0.85, orbSize * 1.7, orbSize * 1.7);
      ctx.fillStyle = '#E8EEF8';
      ctx.fillRect(orbX - orbSize * 0.5, orbY - orbSize * 0.5, orbSize, orbSize);
      ctx.fillStyle = '#C9D5EB';
      ctx.fillRect(orbX - orbSize * 0.25, orbY - orbSize * 0.25, orbSize * 0.25, orbSize * 0.25);
      ctx.fillRect(orbX + orbSize * 0.1, orbY + orbSize * 0.08, orbSize * 0.22, orbSize * 0.22);
    } else {
      ctx.fillStyle = timeOfDay === 'sunset' ? 'rgba(255, 200, 110, 0.28)' : 'rgba(255, 245, 190, 0.34)';
      ctx.fillRect(orbX - orbSize * 0.85, orbY - orbSize * 0.85, orbSize * 1.7, orbSize * 1.7);
      ctx.fillStyle = timeOfDay === 'sunset' ? '#FFD166' : '#FFF3B0';
      ctx.fillRect(orbX - orbSize * 0.5, orbY - orbSize * 0.5, orbSize, orbSize);
      ctx.fillStyle = timeOfDay === 'sunset' ? '#FFE6A0' : '#FFFFFF';
      ctx.fillRect(orbX - orbSize * 0.32, orbY - orbSize * 0.32, orbSize * 0.64, orbSize * 0.64);
    }

    // Crisp boxy pixel clouds
    const cloudFill =
      timeOfDay === 'day'
        ? 'rgba(255, 255, 255, 0.82)'
        : timeOfDay === 'sunset'
          ? 'rgba(255, 214, 186, 0.68)'
          : 'rgba(130, 154, 196, 0.28)';
    const cloudShade =
      timeOfDay === 'day'
        ? 'rgba(205, 228, 250, 0.6)'
        : timeOfDay === 'sunset'
          ? 'rgba(218, 125, 128, 0.45)'
          : 'rgba(70, 92, 130, 0.22)';

    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cx = c.x * (width + 240) - 120;
      const cy = c.y * floorY;
      ctx.fillStyle = cloudShade;
      for (const blk of c.blocks) {
        ctx.fillRect(cx + blk.cx, cy + blk.cy + 4, blk.cw, blk.ch);
      }
      ctx.fillStyle = cloudFill;
      for (const blk of c.blocks) {
        ctx.fillRect(cx + blk.cx, cy + blk.cy, blk.cw, blk.ch);
      }
    }

    // Distant blocky parallax hills (subtle diorama horizon)
    const hillBack = timeOfDay === 'day' ? '#95C2C8' : timeOfDay === 'sunset' ? '#6D4B63' : '#16243D';
    const hillFront = timeOfDay === 'day' ? '#7BB08B' : timeOfDay === 'sunset' ? '#4C394F' : '#121F33';
    this.drawBlockyHill(ctx, width, floorY, hillBack, 0.14, 14, 1.3);
    this.drawBlockyHill(ctx, width, floorY, hillFront, 0.085, 20, 2.7);
  }

  private drawBlockyHill(
    ctx: CanvasRenderingContext2D,
    width: number,
    floorY: number,
    color: string,
    amp: number,
    stepPx: number,
    phase: number
  ): void {
    ctx.fillStyle = color;
    const cols = Math.ceil(width / stepPx) + 1;
    for (let i = 0; i < cols; i++) {
      const t = i / cols;
      const wave =
        Math.sin(t * Math.PI * 2.5 + phase) * 0.55 +
        Math.cos(t * Math.PI * 5.2 + phase * 1.4) * 0.3 +
        Math.sin(t * Math.PI * 9.0 + phase * 0.7) * 0.15;
      const h = Math.max(12, Math.round(((wave * 0.5 + 0.5) * floorY * amp) / 8) * 8);
      ctx.fillRect(i * stepPx, floorY - h, stepPx + 1, h + 2);
    }
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    baseSize: number,
    timeOfDay: TimeOfDay
  ): void {
    const grassColor = timeOfDay === 'night' ? '#366932' : timeOfDay === 'sunset' ? '#4D8E38' : '#5AA83F';
    const grassTop = timeOfDay === 'night' ? '#498541' : timeOfDay === 'sunset' ? '#70B04E' : '#7BCB54';
    const dirtColor = timeOfDay === 'night' ? '#4A311E' : timeOfDay === 'sunset' ? '#6B452B' : '#7A5031';
    const deepColor = timeOfDay === 'night' ? '#342214' : timeOfDay === 'sunset' ? '#52341F' : '#5C3B22';

    const tile = Math.max(12, Math.round(baseSize));
    // Deep earth fill all the way down behind the dock
    ctx.fillStyle = deepColor;
    ctx.fillRect(0, floorY, width, height - floorY + 20);

    // Subtle checkered bedrock/dirt strata
    ctx.fillStyle = dirtColor;
    ctx.fillRect(0, floorY, width, Math.min(height - floorY, tile * 2.5));

    const cols = Math.ceil(width / tile) + 1;
    for (let i = 0; i < cols; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(i * tile, floorY + 8, tile, tile);
        ctx.fillRect((i + 1) * tile, floorY + tile + 8, tile, tile);
      }
    }

    // Crisp grass cap along the physics floor line
    ctx.fillStyle = grassColor;
    ctx.fillRect(0, floorY, width, 10);
    ctx.fillStyle = grassTop;
    ctx.fillRect(0, floorY, width, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, floorY + 10, width, 3);
  }
}
