import { MATERIAL_ORDER, MATERIALS } from './materials';
import { Cloud, MaterialId, Mob, Particle, PixelBox, PointerGrab, RainDrop, Star, TimeOfDay, ToolId } from './types';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawMatrix(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  palette: Record<string, string>
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = palette[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export class SandboxRenderer {
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private crackCache: HTMLCanvasElement[] = [];

  constructor() {
    this.buildAllSprites();
  }

  private buildAllSprites(): void {
    this.spriteCache.clear();
    for (const id of MATERIAL_ORDER) {
      for (let v = 0; v < 4; v++) {
        this.spriteCache.set(`${id}_${v}`, this.buildSprite(id, v));
      }
    }
    this.crackCache = [this.buildCrack(1), this.buildCrack(2)];
  }

  private buildCrack(stage: 1 | 2): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d')!;
    const rows =
      stage === 1
        ? [
            '........',
            '...X....',
            '....X...',
            '...X.X..',
            '..X..X..',
            '.....X..',
            '........',
            '........',
          ]
        : [
            '.X...X..',
            '..X.X...',
            '..XX.X..',
            '.X.XXX..',
            '...X..X.',
            '..X...X.',
            '.X..X...',
            '........',
          ];
    drawMatrix(ctx, rows, { X: 'rgba(10, 10, 10, 0.85)' });
    return c;
  }

  private buildSprite(id: MaterialId, variant: number): HTMLCanvasElement {
    const S = 8; // Authentic crisp 8x8 blocky Minecraft-style pixel art!
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const rand = seededRand(id.charCodeAt(0) * 997 + id.charCodeAt(1) * 131 + variant * 79 + 17);

    // Non-cube items (transparent background)
    if (id === 'pickaxe') {
      const rows = [
        '...DDDD.',
        '..DDWWDD',
        '.DD...BD',
        '.....SBD',
        '....SB.D',
        '...SB...',
        '..SB....',
        '.BB.....',
      ];
      drawMatrix(ctx, rows, { D: '#22D3D8', W: '#CCFFFF', B: '#0E5D66', S: '#916332' });
      return c;
    }

    if (id === 'golden_apple') {
      const rows = [
        '....T...',
        '...TTT..',
        '.OOYYYY.',
        'OWLYYGYO',
        'OYYYYGGO',
        'OYYYYGGO',
        '.OYGGGO.',
        '..OOOO..',
      ];
      drawMatrix(ctx, rows, {
        T: '#6B421A',
        O: '#7A4F04',
        Y: '#FFD429',
        W: '#FFFFFF',
        L: '#FFF39E',
        G: '#D6920A',
      });
      return c;
    }

    if (id === 'villager_egg') {
      const rows = [
        '..OOOO..',
        '.OTLLTO.',
        '.OTTSST.',
        'OTTTTTTO',
        'OTSSSTTO',
        'OOTTTSSO',
        '.OOTTSO.',
        '..OOOO..',
      ];
      drawMatrix(ctx, rows, { O: '#2E1E18', T: '#7A5542', L: '#BD8B72', S: '#473026' });
      return c;
    }

    if (id === 'zombie_egg') {
      const rows = [
        '..OOOO..',
        '.OTGGTO.',
        '.OTTSST.',
        'OTGGTTTO',
        'OTTTGGTO',
        'OOGGTSSO',
        '.OOTTSO.',
        '..OOOO..',
      ];
      drawMatrix(ctx, rows, { O: '#0E3333', T: '#00AFAF', G: '#72A858', S: '#006B6B' });
      return c;
    }

    if (id === 'iron_golem') {
      const rows = [
        '.OOOOOO.',
        'OWWWWWWO',
        'OWKWWKWO',
        'OWWLLWWO',
        'OODPPDOO',
        'OWDWWGWO',
        'OWO..OWO',
        '.OO..OO.',
      ];
      drawMatrix(ctx, rows, {
        O: '#4A463E',
        W: '#E5DFD5',
        K: '#2B2B2B',
        L: '#A8A296',
        D: '#B8B2A6',
        P: '#D93B2B', // Red poppy!
        G: '#5E8C3A', // Moss vine!
      });
      return c;
    }

    const def = MATERIALS[id];
    if (def.alpha && def.alpha < 1) ctx.globalAlpha = def.alpha;

    if (id === 'grass') {
      const rows = [
        'GGGGGGGG',
        'GLLGGGGG',
        'GGDGGDGG',
        'DDDDDDDD',
        'DDdDDPDD',
        'dDDDDDDD',
        'DDDddDDD',
        'DDdDDDdD',
      ];
      drawMatrix(ctx, rows, {
        G: '#71B83D',
        L: '#8CE04E',
        D: '#866043',
        d: '#5E422C',
        P: '#9E7352',
      });
      // Slight variant pixel overhang
      if (variant % 2 === 0) {
        ctx.fillStyle = '#5BA130';
        ctx.fillRect(1, 3, 2, 1);
        ctx.fillRect(6, 3, 1, 1);
      } else {
        ctx.fillStyle = '#5BA130';
        ctx.fillRect(3, 3, 2, 1);
        ctx.fillRect(0, 3, 1, 1);
      }
    } else if (id === 'dirt') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = rand();
          ctx.fillStyle = n < 0.16 ? '#9E7352' : n < 0.38 ? '#5E422C' : n < 0.56 ? '#735036' : '#866043';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'stone') {
      const rows = [
        'LLMMLLMM',
        'LMMMDDMM',
        'DDLLMMLL',
        'LLMMMDLL',
        'MMLLMMMD',
        'DMMMLLDD',
        'LLDDMMLL',
        'MMDDLLMM',
      ];
      drawMatrix(ctx, rows, { L: '#9E9E9E', M: '#7F7F7F', D: '#5C5C5C' });
    } else if (id === 'wood') {
      const rows = [
        'LLLLLLLD',
        'MMMMMMMM',
        'DDDLLDDD',
        'MMMDMMMM',
        'LLLDLLLL',
        'DDDDDDDD',
        'MMMMMMDM',
        'DDDDDDDD',
      ];
      drawMatrix(ctx, rows, { L: '#C49F66', M: '#A2824E', D: '#6B522F' });
    } else if (id === 'leaves') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const cCheck = (x + y + variant) % 2 === 0;
          ctx.fillStyle = cCheck ? (rand() > 0.45 ? '#5BB53A' : '#3C8725') : '#235717';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'sand') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = rand();
          ctx.fillStyle = n < 0.2 ? '#EFE9C2' : n < 0.45 ? '#C7BE87' : '#DBD3A0';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'water') {
      const rows = [
        'BBBBLLBB',
        'BLLBBBBB',
        'BBBBBBBB',
        'DDBBBBLL',
        'BBBBBBBB',
        'BBLLBBDD',
        'BBBBBBBB',
        'BBBBDBBB',
      ];
      drawMatrix(ctx, rows, { B: '#2F6CE5', L: '#6AA4FF', D: '#2255BD' });
    } else if (id === 'glass') {
      ctx.fillStyle = 'rgba(200, 242, 255, 0.35)';
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#E8FAFF';
      ctx.fillRect(0, 0, S, 1);
      ctx.fillRect(0, S - 1, S, 1);
      ctx.fillRect(0, 0, 1, S);
      ctx.fillRect(S - 1, 0, 1, S);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(2, 2, 1, 2);
      ctx.fillRect(3, 2, 1, 1);
      ctx.fillRect(5, 5, 1, 1);
    } else if (id === 'obsidian') {
      const rows = [
        'KKKPPKKK',
        'KKPPDKKK',
        'KDDKKPPK',
        'KKDKLPKK',
        'PPKKKKDD',
        'KKDDKPPK',
        'KPPKKKDD',
        'KKKKDDKK',
      ];
      drawMatrix(ctx, rows, { K: '#0F0B17', D: '#1E162B', P: '#3B275C', L: '#634494' });
    } else if (id === 'bedrock') {
      const rows = [
        'BGDLBGBD',
        'BBGLLBGG',
        'GLBBDBBL',
        'DGGLBGGL',
        'BBDLGGDB',
        'GGLBBDDL',
        'DDBGGLLB',
        'BLDGBBGD',
      ];
      drawMatrix(ctx, rows, { B: '#1A1A1A', D: '#3B3B3B', G: '#5E5E5E', L: '#8A8A8A' });
    } else if (id === 'tnt') {
      const rows = [
        'RLRRLRRL',
        'RLRRLRRL',
        'WWWWWWWW',
        'WTWTNTWW',
        'WWTWTNWW',
        'WWWWWWWW',
        'RLRRLRRL',
        'DRRDRRDR',
      ];
      drawMatrix(ctx, rows, { R: '#DB3B2A', L: '#F06A5A', D: '#962216', W: '#F2EDE2', T: '#1C1C1C', N: '#1C1C1C' });
      // Crisp tiny white gap so TNT reads cleanly at 8x8
      ctx.fillStyle = '#F2EDE2';
      ctx.fillRect(0, 2, S, 4);
      ctx.fillStyle = '#141414';
      ctx.fillRect(1, 3, 2, 1);
      ctx.fillRect(1, 3, 1, 2);
      ctx.fillRect(3, 3, 2, 2);
      ctx.fillRect(6, 3, 2, 1);
      ctx.fillRect(6, 3, 1, 2);
    } else if (id === 'lava') {
      const rows = [
        'OYYOORRO',
        'OYYOOORO',
        'RROOYYYO',
        'OOORROYO',
        'YYYOOORR',
        'OYOORROO',
        'OORROYYY',
        'DDORROYY',
      ];
      drawMatrix(ctx, rows, { Y: '#FFE047', O: '#FF7D14', R: '#D6350B', D: '#871E04' });
    } else if (id === 'diamond') {
      const rows = [
        'BBBBBBBB',
        'BWWLLCCB',
        'BWCCCCDB',
        'BLCLLCDB',
        'BLCLLCDB',
        'BCCCCDDB',
        'BCDDDDDB',
        'BBBBBBBB',
      ];
      drawMatrix(ctx, rows, { W: '#FFFFFF', L: '#9BF7F5', C: '#48E0DC', D: '#209E9A', B: '#146966' });
    }

    // Crisp pure blocky outline (zero soft blur!)
    ctx.globalAlpha = 1;
    if (id !== 'glass' && id !== 'water') {
      ctx.fillStyle = def.border;
      ctx.fillRect(0, 0, S, 0.7);
      ctx.fillRect(0, S - 0.7, S, 0.7);
      ctx.fillRect(0, 0, 0.7, S);
      ctx.fillRect(S - 0.7, 0, 0.7, S);
    }

    return c;
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    worldW: number,
    camX: number,
    floorY: number,
    baseSize: number,
    time: number,
    timeOfDay: TimeOfDay,
    rainOn: boolean,
    boxes: PixelBox[],
    mobs: Mob[],
    rain: RainDrop[],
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
    ctx.imageSmoothingEnabled = false;
    ctx.save();

    // 1. Flat blocky Minecraft-inspired sky
    this.drawSky(ctx, viewW, viewH, floorY, time, timeOfDay, rainOn, clouds, stars, camX);

    // Camera translate into expanded world
    ctx.save();
    ctx.translate(Math.round(-camX + shakeX), Math.round(shakeY));

    // 2. Crisp ground strata across full expanded world width
    this.drawGround(ctx, worldW, viewH, floorY, baseSize, timeOfDay);

    // Subtle wooden world-border fence posts at far left/right edges
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(0, 0, 4, floorY);
    ctx.fillRect(worldW - 4, 0, 4, floorY);

    // 3. Tiny Box Pixels (razor-sharp nearest-neighbor!)
    ctx.imageSmoothingEnabled = false;
    const nightTint = timeOfDay === 'night';
    const rainTint = rainOn && !nightTint;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.x + b.half < camX - 30 || b.x - b.half > camX + viewW + 30) continue;
      const sprite = this.spriteCache.get(`${b.mat}_${b.variant}`);
      if (!sprite) continue;

      const s = Math.round(b.size);
      const half = s * 0.5;
      const drawX = Math.abs(b.angle) <= 0.02 ? Math.round(b.x) : b.x;
      const drawY = Math.abs(b.angle) <= 0.02 ? Math.round(b.y) : b.y;

      ctx.save();
      ctx.translate(drawX, drawY);
      if (Math.abs(b.angle) > 0.02) ctx.rotate(b.angle);
      if (b.grabbedBy !== null) ctx.scale(1.1, 1.1);
      if (b.life !== undefined && b.maxLife !== undefined) {
        ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      }

      // Pure blocky glow square for lava (no soft blurry circles!)
      if (b.mat === 'lava') {
        ctx.fillStyle = 'rgba(255, 130, 20, 0.22)';
        ctx.fillRect(-half - 3, -half - 3, s + 6, s + 6);
      }

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, -half, -half, s, s);

      if (b.damage >= 1 && b.damage <= 2) {
        const crack = this.crackCache[b.damage - 1];
        if (crack) ctx.drawImage(crack, -half, -half, s, s);
      }

      if (b.damageFlash > 0) {
        ctx.fillStyle = b.mat === 'bedrock' ? 'rgba(200, 220, 255, 0.55)' : 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(-half, -half, s, s);
      }

      if (b.fuse > 0 && Math.sin(b.fuse * 26) > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(-half, -half, s, s);
      }

      if (b.burn > 0) {
        ctx.fillStyle = Math.sin(time * 24 + b.id) > 0 ? 'rgba(255, 160, 20, 0.55)' : 'rgba(235, 70, 20, 0.45)';
        ctx.fillRect(-half, -half, s, s);
      }

      if (b.grabbedBy !== null) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-half - 1, -half - 1, s + 2, s + 2);
      } else if (nightTint && b.mat !== 'lava' && b.mat !== 'diamond' && b.mat !== 'golden_apple') {
        ctx.fillStyle = 'rgba(12, 20, 42, 0.24)';
        ctx.fillRect(-half, -half, s, s);
      } else if (rainTint && b.mat !== 'lava') {
        ctx.fillStyle = 'rgba(30, 50, 76, 0.1)';
        ctx.fillRect(-half, -half, s, s);
      }

      ctx.restore();
    }

    // 4. Pixel Mobs (Villagers, Zombies, Iron Golems!)
    for (let i = 0; i < mobs.length; i++) {
      const m = mobs[i];
      if (m.x + m.w < camX - 40 || m.x - m.w > camX + viewW + 40) continue;
      this.drawMob(ctx, m, time, nightTint);
    }

    // 5. Crisp square particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, (p.life / p.maxLife) * p.alpha);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.shape === 'ring') {
        const progress = 1 - p.life / p.maxLife;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, (1 - progress) * 4);
        const rs = Math.round(p.size * (0.3 + progress * 1.2));
        ctx.strokeRect(Math.round(p.x - rs * 0.5), Math.round(p.y - rs * 0.5), rs, rs);
      } else {
        ctx.fillStyle = p.color;
        const ps = Math.max(2, Math.round(p.size));
        ctx.fillRect(Math.round(p.x - ps * 0.5), Math.round(p.y - ps * 0.5), ps, ps);
      }
      ctx.restore();
    }

    // 6. Rain streaks (pure crisp pixel vertical-slanted lines!)
    if (rainOn) {
      ctx.fillStyle = 'rgba(186, 224, 255, 0.65)';
      for (let i = 0; i < rain.length; i++) {
        const r = rain[i];
        ctx.fillRect(Math.round(r.x), Math.round(r.y), 2, Math.round(r.len));
      }
    }

    // 7. Pointer grab tether & tool cursor
    pointers.forEach((p) => {
      if (!p.isDown) return;
      if (tool === 'grab') {
        const heldTotal = p.grabbedIds.length + p.grabbedMobIds.length;
        if (heldTotal > 0) {
          ctx.save();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, brushRadius * 0.62, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          const speed = Math.hypot(p.vx, p.vy);
          if (speed > 260) {
            const len = Math.min(68, speed * 0.062);
            const nx = p.vx / speed;
            const ny = p.vy / speed;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + nx * len, p.y + ny * len);
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(Math.round(p.x + nx * len - 3), Math.round(p.y + ny * len - 3), 6, 6);
          }
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(
            Math.round(p.x - brushRadius * 0.6),
            Math.round(p.y - brushRadius * 0.6),
            Math.round(brushRadius * 1.2),
            Math.round(brushRadius * 1.2)
          );
          ctx.restore();
        }
      } else if (tool === 'build') {
        ctx.save();
        ctx.strokeStyle = MATERIALS[selectedMat].top;
        ctx.fillStyle = `${MATERIALS[selectedMat].base}33`;
        ctx.lineWidth = 2;
        const s = Math.round(baseSize);
        ctx.fillRect(Math.round(p.x - s * 0.5), Math.round(p.y - s * 0.5), s, s);
        ctx.strokeRect(Math.round(p.x - s * 0.5), Math.round(p.y - s * 0.5), s, s);
        ctx.restore();
      } else if (tool === 'erase') {
        ctx.save();
        ctx.strokeStyle = '#EF4444';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
        ctx.lineWidth = 2;
        const s = Math.round(brushRadius * 1.4);
        ctx.fillRect(Math.round(p.x - s * 0.5), Math.round(p.y - s * 0.5), s, s);
        ctx.strokeRect(Math.round(p.x - s * 0.5), Math.round(p.y - s * 0.5), s, s);
        ctx.restore();
      }
    });

    ctx.restore();
    ctx.restore();
  }

  private drawMob(ctx: CanvasRenderingContext2D, m: Mob, time: number, nightTint: boolean): void {
    const px = Math.max(1.5, m.w / 8);
    const legSwing = m.grounded && Math.abs(m.vx) > 6 ? Math.sin(m.walkPhase * 9) * px * 1.2 : 0;

    ctx.save();
    ctx.translate(Math.round(m.x), Math.round(m.y));
    if (m.grabbedBy !== null) ctx.scale(1.1, 1.1);
    ctx.scale(m.facing, 1);

    if (m.kind === 'villager') {
      const robe = m.variant === 0 ? '#7E5434' : m.variant === 1 ? '#576B3E' : '#6A3F7A';
      const trim = m.variant === 0 ? '#5C3A21' : m.variant === 1 ? '#3B4A28' : '#4B2A59';
      // Legs
      ctx.fillStyle = '#3B281B';
      ctx.fillRect(-px * 2.2 + legSwing, m.h * 0.26, px * 2.1, m.h * 0.24);
      ctx.fillRect(px * 0.2 - legSwing, m.h * 0.26, px * 2.1, m.h * 0.24);
      // Robe
      ctx.fillStyle = robe;
      ctx.fillRect(-px * 3.1, -m.h * 0.14, px * 6.2, m.h * 0.44);
      ctx.fillStyle = trim;
      ctx.fillRect(-px * 3.1, m.h * 0.2, px * 6.2, px * 1.2);
      ctx.strokeStyle = '#24170F';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-px * 3.1, -m.h * 0.14, px * 6.2, m.h * 0.44);
      // Folded arms
      ctx.fillStyle = trim;
      ctx.fillRect(-px * 2.1, -m.h * 0.02, px * 4.6, px * 2.0);
      ctx.strokeRect(-px * 2.1, -m.h * 0.02, px * 4.6, px * 2.0);
      // Tall villager head
      const hw = px * 5.8;
      const hh = m.h * 0.42;
      const hy = -m.h * 0.5;
      ctx.fillStyle = '#D9A782';
      ctx.fillRect(-hw * 0.5, hy, hw, hh);
      ctx.fillStyle = '#B88460';
      ctx.fillRect(-hw * 0.5, hy + hh - px, hw, px);
      ctx.strokeRect(-hw * 0.5, hy, hw, hh);
      // Unibrow + emerald eyes
      ctx.fillStyle = '#3D2616';
      ctx.fillRect(-px * 1.6, hy + px * 2.0, px * 4.2, px * 0.9);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-px * 0.9, hy + px * 2.9, px * 1.5, px * 1.1);
      ctx.fillRect(px * 1.2, hy + px * 2.9, px * 1.4, px * 1.1);
      ctx.fillStyle = '#1E824C';
      ctx.fillRect(-px * 0.1, hy + px * 2.9, px * 0.8, px * 1.1);
      ctx.fillRect(px * 1.8, hy + px * 2.9, px * 0.8, px * 1.1);
      // Big villager nose
      ctx.fillStyle = '#C9936D';
      ctx.fillRect(px * 0.9, hy + px * 3.7, px * 1.8, px * 2.5);
      ctx.strokeRect(px * 0.9, hy + px * 3.7, px * 1.8, px * 2.5);
    } else if (m.kind === 'zombie') {
      // Iconic blue pants
      ctx.fillStyle = '#2B3E8C';
      ctx.fillRect(-px * 2.2 + legSwing, m.h * 0.24, px * 2.1, m.h * 0.26);
      ctx.fillRect(px * 0.2 - legSwing, m.h * 0.24, px * 2.1, m.h * 0.26);
      // Classic teal shirt
      ctx.fillStyle = '#009E9E';
      ctx.fillRect(-px * 2.9, -m.h * 0.16, px * 5.8, m.h * 0.42);
      ctx.strokeStyle = '#0B3636';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-px * 2.9, -m.h * 0.16, px * 5.8, m.h * 0.42);
      // Outstretched zombie arm!
      ctx.fillStyle = '#5D8C47';
      ctx.fillRect(px * 0.2, -m.h * 0.12, px * 5.2, px * 2.0);
      ctx.strokeRect(px * 0.2, -m.h * 0.12, px * 5.2, px * 2.0);
      // Square green zombie head
      const hw = px * 5.8;
      const hh = m.h * 0.36;
      const hy = -m.h * 0.5;
      ctx.fillStyle = '#5D8C47';
      ctx.fillRect(-hw * 0.5, hy, hw, hh);
      ctx.fillStyle = '#477035';
      ctx.fillRect(-hw * 0.5, hy, hw, px * 1.3);
      ctx.strokeRect(-hw * 0.5, hy, hw, hh);
      // Hollow dark eyes
      ctx.fillStyle = '#1D2E15';
      ctx.fillRect(-px * 0.4, hy + px * 2.6, px * 1.4, px * 1.1);
      ctx.fillRect(px * 1.6, hy + px * 2.6, px * 1.3, px * 1.1);
    } else {
      // IRON GOLEM! Huge chunky white-iron protector
      const gp = m.w / 10;
      const gSwing = m.grounded && Math.abs(m.vx) > 5 ? Math.sin(m.walkPhase * 7) * gp * 1.3 : 0;
      // Thick legs
      ctx.fillStyle = '#C9C3B8';
      ctx.fillRect(-gp * 3.2 + gSwing, m.h * 0.22, gp * 2.8, m.h * 0.28);
      ctx.fillRect(gp * 0.6 - gSwing, m.h * 0.22, gp * 2.8, m.h * 0.28);
      ctx.strokeStyle = '#4A463E';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-gp * 3.2 + gSwing, m.h * 0.22, gp * 2.8, m.h * 0.28);
      ctx.strokeRect(gp * 0.6 - gSwing, m.h * 0.22, gp * 2.8, m.h * 0.28);
      // Broad armored torso
      ctx.fillStyle = '#E5DFD5';
      ctx.fillRect(-gp * 4.5, -m.h * 0.22, gp * 9.0, m.h * 0.46);
      ctx.strokeRect(-gp * 4.5, -m.h * 0.22, gp * 9.0, m.h * 0.46);
      // Green vine pixels on chest
      ctx.fillStyle = '#5E8C3A';
      ctx.fillRect(-gp * 3.8, -m.h * 0.16, gp * 2.4, gp * 1.4);
      ctx.fillRect(gp * 1.6, m.h * 0.04, gp * 2.2, gp * 2.2);
      // Red poppy accent
      ctx.fillStyle = '#D93B2B';
      ctx.fillRect(-gp * 1.0, -m.h * 0.02, gp * 1.5, gp * 1.5);
      // Massive hanging golem arm (swings upward during attack!)
      const armUp = m.attackCooldown > 0.45 ? -gp * 5.2 : 0;
      ctx.fillStyle = '#D9D3C7';
      ctx.fillRect(gp * 1.8, -m.h * 0.18 + armUp, gp * 2.8, m.h * 0.56);
      ctx.strokeRect(gp * 1.8, -m.h * 0.18 + armUp, gp * 2.8, m.h * 0.56);
      // Tall golem head
      const hw = gp * 5.8;
      const hh = m.h * 0.3;
      const hy = -m.h * 0.5;
      ctx.fillStyle = '#EBE6DC';
      ctx.fillRect(-hw * 0.5, hy, hw, hh);
      ctx.strokeRect(-hw * 0.5, hy, hw, hh);
      // Heavy brow & eyes
      ctx.fillStyle = '#6E685E';
      ctx.fillRect(-hw * 0.5, hy + gp * 1.6, hw, gp * 1.0);
      ctx.fillStyle = '#2B2B2B';
      ctx.fillRect(gp * 0.0, hy + gp * 2.7, gp * 1.1, gp * 1.0);
      ctx.fillRect(gp * 1.9, hy + gp * 2.7, gp * 1.0, gp * 1.0);
      // Big stone nose
      ctx.fillStyle = '#BEB8AC';
      ctx.fillRect(gp * 1.3, hy + gp * 3.1, gp * 1.4, gp * 2.4);
      ctx.strokeRect(gp * 1.3, hy + gp * 3.1, gp * 1.4, gp * 2.4);
    }

    if (m.hurtTimer > 0) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
      ctx.fillRect(-m.w * 0.5, -m.h * 0.5, m.w, m.h);
    } else if (m.burn > 0) {
      ctx.fillStyle = Math.sin(time * 22 + m.id) > 0 ? 'rgba(255, 140, 20, 0.55)' : 'rgba(235, 65, 20, 0.45)';
      ctx.fillRect(-m.w * 0.5, -m.h * 0.5, m.w, m.h);
    } else if (nightTint) {
      ctx.fillStyle = 'rgba(12, 20, 42, 0.22)';
      ctx.fillRect(-m.w * 0.5, -m.h * 0.5, m.w, m.h);
    }

    ctx.restore();

    // Compact health bar shown only when hurt
    if (m.hp < m.maxHp) {
      const bw = Math.max(22, m.w * 1.05);
      const bh = 4;
      const bx = Math.round(m.x - bw * 0.5);
      const by = Math.round(m.y - m.h * 0.5 - 9);
      const ratio = Math.max(0, m.hp / m.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = ratio > 0.5 ? '#22C55E' : ratio > 0.25 ? '#F59E0B' : '#EF4444';
      ctx.fillRect(bx, by, Math.round(bw * ratio), bh);
    }
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    floorY: number,
    time: number,
    timeOfDay: TimeOfDay,
    rainOn: boolean,
    clouds: Cloud[],
    stars: Star[],
    camX: number
  ): void {
    // Classic flat banded Minecraft sky colors (no realistic hazy gradients)
    if (timeOfDay === 'day') {
      ctx.fillStyle = rainOn ? '#5B748F' : '#78A7FF';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = rainOn ? '#6B829C' : '#96BEFF';
      ctx.fillRect(0, Math.round(floorY * 0.55), viewW, Math.round(floorY * 0.45));
    } else if (timeOfDay === 'sunset') {
      ctx.fillStyle = rainOn ? '#434A63' : '#6A5B8E';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = rainOn ? '#585F78' : '#C97B63';
      ctx.fillRect(0, Math.round(floorY * 0.45), viewW, Math.round(floorY * 0.3));
      ctx.fillStyle = rainOn ? '#68718A' : '#F2B56B';
      ctx.fillRect(0, Math.round(floorY * 0.75), viewW, Math.round(floorY * 0.25));
    } else {
      ctx.fillStyle = rainOn ? '#0D1321' : '#0E1426';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = rainOn ? '#141D30' : '#182442';
      ctx.fillRect(0, Math.round(floorY * 0.6), viewW, Math.round(floorY * 0.4));
    }

    if ((timeOfDay === 'night' || timeOfDay === 'sunset') && !rainOn) {
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.twinklePhase);
        ctx.fillStyle = `rgba(255, 255, 255, ${tw * (timeOfDay === 'night' ? 0.9 : 0.3)})`;
        ctx.fillRect(Math.round(s.x * viewW), Math.round(s.y * floorY), s.size, s.size);
      }
    }

    // Crisp square Minecraft Sun / Moon (hidden behind heavy rainclouds)
    if (!rainOn) {
      const orbX = Math.round(viewW * 0.8);
      const orbY = Math.round(timeOfDay === 'sunset' ? floorY * 0.45 : floorY * 0.16);
      const orbSize = Math.round(Math.max(28, Math.min(44, Math.min(viewW, viewH) * 0.08)));
      if (timeOfDay === 'night') {
        ctx.fillStyle = '#E8EEF8';
        ctx.fillRect(orbX - orbSize * 0.5, orbY - orbSize * 0.5, orbSize, orbSize);
        ctx.fillStyle = '#C4CEE0';
        ctx.fillRect(orbX - orbSize * 0.25, orbY - orbSize * 0.25, orbSize * 0.28, orbSize * 0.28);
      } else {
        ctx.fillStyle = timeOfDay === 'sunset' ? '#FFD166' : '#FFF7A8';
        ctx.fillRect(orbX - orbSize * 0.5, orbY - orbSize * 0.5, orbSize, orbSize);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(orbX - orbSize * 0.32, orbY - orbSize * 0.32, orbSize * 0.64, orbSize * 0.64);
      }
    }

    // Flat rectangular Minecraft clouds (slightly parallaxed with camX!)
    const cloudFill = rainOn
      ? '#8596A8'
      : timeOfDay === 'day'
        ? '#FFFFFF'
        : timeOfDay === 'sunset'
          ? '#FFD4BA'
          : '#324263';
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cx = Math.round(c.x * (viewW + 220) - 110 - camX * 0.12);
      const cy = Math.round(c.y * floorY);
      ctx.fillStyle = cloudFill;
      for (const blk of c.blocks) {
        ctx.fillRect(cx + blk.cx, cy + blk.cy, blk.cw, blk.ch);
      }
    }

    // Crisp blocky flat distant hills
    const hillCol = rainOn
      ? '#49635B'
      : timeOfDay === 'day'
        ? '#6BA85E'
        : timeOfDay === 'sunset'
          ? '#4D4759'
          : '#16263B';
    ctx.fillStyle = hillCol;
    const step = 24;
    const cols = Math.ceil(viewW / step) + 2;
    for (let i = 0; i < cols; i++) {
      const worldCol = i + Math.floor((camX * 0.2) / step);
      const h = Math.max(16, Math.round((Math.sin(worldCol * 0.45) * 0.5 + 0.5) * floorY * 0.1 / 12) * 12);
      ctx.fillRect(i * step - Math.round((camX * 0.2) % step), floorY - h, step + 1, h + 2);
    }
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    worldW: number,
    viewH: number,
    floorY: number,
    baseSize: number,
    timeOfDay: TimeOfDay
  ): void {
    const grass = timeOfDay === 'night' ? '#36692E' : '#5AA834';
    const grassTop = timeOfDay === 'night' ? '#49853D' : '#71C443';
    const dirt = timeOfDay === 'night' ? '#47301E' : '#755033';
    const deep = timeOfDay === 'night' ? '#2E1F13' : '#593B25';

    const tile = Math.max(12, Math.round(baseSize));
    ctx.fillStyle = deep;
    ctx.fillRect(0, floorY, worldW, viewH - floorY + 24);
    ctx.fillStyle = dirt;
    ctx.fillRect(0, floorY, worldW, Math.min(viewH - floorY, tile * 2.5));

    const cols = Math.ceil(worldW / tile) + 1;
    for (let i = 0; i < cols; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(i * tile, floorY + 8, tile, tile);
      }
    }

    ctx.fillStyle = grass;
    ctx.fillRect(0, floorY, worldW, 10);
    ctx.fillStyle = grassTop;
    ctx.fillRect(0, floorY, worldW, 4);
  }
}
