import { MATERIAL_ORDER, MATERIALS } from './materials';
import { Cloud, MaterialId, Particle, PixelBox, PointerGrab, Star, TimeOfDay, ToolId, Villager } from './types';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Helper to paint crisp integer pixel matrices onto an offscreen canvas
function drawMatrix(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  palette: Record<string, string>
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const col = palette[ch];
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
    c.width = 12;
    c.height = 12;
    const ctx = c.getContext('2d')!;
    const rows =
      stage === 1
        ? [
            '............',
            '....X.......',
            '.....X......',
            '.....XX.....',
            '....X..X....',
            '...X...X....',
            '.......X....',
            '........X...',
            '............',
            '............',
            '............',
            '............',
          ]
        : [
            '..X.....X...',
            '...X...X....',
            '...XX.X.....',
            '....XX.X....',
            '...X..XXX...',
            '..X...X..X..',
            '.X...X...X..',
            '....X.....X.',
            '...X...X..X.',
            '..X...X....X',
            '.X...X......',
            '............',
          ];
    drawMatrix(ctx, rows, { X: 'rgba(10, 10, 14, 0.85)' });
    return c;
  }

  private buildSprite(id: MaterialId, variant: number): HTMLCanvasElement {
    const S = 12; // Exact crisp integer 12x12 pixel art grid!
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const rand = seededRand(id.charCodeAt(0) * 997 + id.charCodeAt(1) * 131 + variant * 79 + 17);

    // Non-cube pixel art items (transparent silhouette)
    if (id === 'pickaxe') {
      const rows = [
        '.....DDDDD..',
        '...DDDDWWDD.',
        '..DDWDD..DDD',
        '.DD......BDD',
        '........SBBD',
        '.......SBS.D',
        '......SBS..D',
        '.....SBS....',
        '....SBS.....',
        '...SBS......',
        '..SBS.......',
        '.BBB........',
      ];
      drawMatrix(ctx, rows, {
        D: '#22C7E0',
        W: '#B8FAFF',
        B: '#125F73',
        S: '#9E6839',
      });
      // Slight crisp wood shade along handle edge
      ctx.fillStyle = '#5E3A1D';
      ctx.fillRect(2, 10, 1, 1);
      ctx.fillRect(3, 9, 1, 1);
      ctx.fillRect(4, 8, 1, 1);
      ctx.fillRect(5, 7, 1, 1);
      ctx.fillRect(6, 6, 1, 1);
      ctx.fillRect(7, 5, 1, 1);
      return c;
    }

    if (id === 'villager_egg') {
      const rows = [
        '....OOOO....',
        '...OTLLTO...',
        '..OTLLTTTO..',
        '..OTTSSTTO..',
        '.OTTSSTTTTO.',
        '.OTTTTTSSSO.',
        '.OOTTTTSSSO.',
        '.OTTTTSSSTO.',
        '.OSSTTTTTTO.',
        '..OOSSTTSO..',
        '..OTTTSTTO..',
        '...OOOOOO...',
      ];
      drawMatrix(ctx, rows, {
        O: '#362112',
        T: '#A3764E',
        L: '#C99C72',
        S: '#573720',
      });
      return c;
    }

    const def = MATERIALS[id];

    // Base fill for square blocks
    if (def.alpha && def.alpha < 1) {
      ctx.globalAlpha = def.alpha;
    }

    if (id === 'grass') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = rand();
          const overhang = 3 + ((x + variant) % 3 === 0 ? 1 : 0) + ((x * 3 + variant) % 5 === 0 ? 1 : 0);
          if (y < overhang) {
            if (y === 0) ctx.fillStyle = n > 0.45 ? '#85D656' : '#6FBF45';
            else if (y === overhang - 1) ctx.fillStyle = '#4A8E2E';
            else ctx.fillStyle = n > 0.55 ? '#6FBF45' : n < 0.25 ? '#4E9932' : '#5EB03D';
          } else {
            ctx.fillStyle = n < 0.14 ? '#9C6F47' : n < 0.34 ? '#5D3D24' : n < 0.48 ? '#704B2E' : '#855A38';
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'dirt') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = rand();
          ctx.fillStyle =
            n < 0.12 ? '#A67A51' : n < 0.32 ? '#593A22' : n < 0.48 ? '#6E492C' : n < 0.62 ? '#91633F' : '#805736';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'stone') {
      // Classic cobblestone-inspired crisp chiseled pixel pattern
      const stoneRows = [
        'LLMMMDLLMMMD',
        'LMMMDDLMMDDD',
        'MMDDDLMMMDLL',
        'DDDMMLLMMMML',
        'MMLLMMMMDLMM',
        'MMLLLLMDLLMM',
        'DDMMLLDDLMDD',
        'LLDMMMDDDDMM',
        'LLMMMMMDLLMM',
        'MMMDLLMMMLDD',
        'DDDDLLMMMMDD',
        'DDLLMMMMDDDD',
      ];
      drawMatrix(ctx, stoneRows, {
        L: '#A4ABB3',
        M: '#828891',
        D: '#5B6068',
      });
      // Subtle variant flecks
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#6C727A' : '#959CA6';
        ctx.fillRect(Math.floor(rand() * S), Math.floor(rand() * S), 1, 1);
      }
    } else if (id === 'wood') {
      // Crisp horizontal oak planks with grain seams
      const woodRows = [
        'LLLLLLLLLLLD',
        'LMMMMMMMMMMD',
        'MMMMNMMMMMMM',
        'DDDDDDDDDDDD',
        'LLLLMDLLLLLL',
        'MMMMMDMMMMMM',
        'MMNMMDMMNMMM',
        'DDDDDDDDDDDD',
        'LLLLMLLLLLLD',
        'MMMMLMMMMMMD',
        'MMMMNMMMMMMM',
        'DDDDDDDDDDDD',
      ];
      drawMatrix(ctx, woodRows, {
        L: '#D4A56E',
        M: '#B58149',
        N: '#9C6B38',
        D: '#6E4621',
      });
    } else if (id === 'leaves') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = rand();
          const checker = (x + y + variant) % 2 === 0;
          if (checker && n > 0.65) ctx.fillStyle = '#74CC54';
          else if (n < 0.25) ctx.fillStyle = '#26591D';
          else if (n < 0.5) ctx.fillStyle = '#3B7D2C';
          else ctx.fillStyle = '#53A63D';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'sand') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = rand();
          ctx.fillStyle =
            n < 0.16 ? '#FAF0B8' : n < 0.4 ? '#D6B96E' : n < 0.58 ? '#C5A65A' : '#E7CA7E';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'water') {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const wave = (x + y + variant) % 5 === 0;
          ctx.fillStyle = wave && y < 6 ? '#8AD0FF' : rand() < 0.3 ? '#2376C7' : '#3292E6';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (id === 'glass') {
      // Crisp bright frame + diagonal reflection streak
      ctx.fillStyle = 'rgba(196, 244, 255, 0.45)';
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#E6FAFF';
      ctx.fillRect(0, 0, S, 1);
      ctx.fillRect(0, S - 1, S, 1);
      ctx.fillRect(0, 0, 1, S);
      ctx.fillRect(S - 1, 0, 1, S);
      // Glint pixels
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(2, 2, 1, 3);
      ctx.fillRect(3, 2, 2, 1);
      ctx.fillRect(8, 8, 2, 1);
      ctx.fillRect(9, 7, 1, 1);
    } else if (id === 'obsidian') {
      // Authentic deep midnight purple-black volcanic crystal matrix
      const obsRows = [
        'BDDDDDDPPDDB',
        'DDKKDDPPPDDD',
        'DKKDDPPKDDPP',
        'DDKDDPKDDDPL',
        'PDDDDKKDDPPL',
        'PPDDKKDDPPDD',
        'LPPDDKDDKKDD',
        'DDPPDDKKDDKD',
        'KDDPPDDKDDKD',
        'KKDDDDDDPPDD',
        'DDDKKDDPPPDD',
        'BDDDKKPPDDDB',
      ];
      drawMatrix(ctx, obsRows, {
        B: '#090512',
        K: '#120A21',
        D: '#1E1233',
        P: '#3A2161',
        L: '#633CA1',
      });
    } else if (id === 'bedrock') {
      // Unmistakable high-contrast interlocking grey/black/charcoal bedrock!
      const bedRows = [
        'BDGLDGBBBGLD',
        'BBDLDGGDBBGL',
        'GLBBDLDDGLBB',
        'DGGBBDGBDLGG',
        'LDDGBBBBDLDG',
        'BBDDLGGLBBBD',
        'GGLDDGBBGGDD',
        'DGBBLDDGLBBD',
        'LLDGBBDDGGLL',
        'BBGLDGBBLDGG',
        'DGGBBLDGBBBD',
        'BBDGLLDGBLBB',
      ];
      drawMatrix(ctx, bedRows, {
        B: '#1B1B1B',
        D: '#3B3B3B',
        G: '#616161',
        L: '#8C8C8C',
      });
      // Slight variant rotation/noise so adjacent bedrock tiles interlock naturally
      for (let i = 0; i < 4 + variant; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#262626' : '#7A7A7A';
        ctx.fillRect(Math.floor(rand() * S), Math.floor(rand() * S), 1, 1);
      }
    } else if (id === 'tnt') {
      const tntRows = [
        'RDRRRDRRRDRR',
        'RLRRRLRRRLRR',
        'RDRRRDRRRDRR',
        'WWWWWWWWWWWW',
        'WTWTNTNTWTWT',
        'WWTWTNWTWTWW',
        'WWTWTNWTWTWW',
        'WWWWWWWWWWWW',
        'RDRRRDRRRDRR',
        'RLRRRLRRRLRR',
        'RDRRRDRRRDRR',
        'DDDDDDDDDDDD',
      ];
      drawMatrix(ctx, tntRows, {
        R: '#D93B2B',
        L: '#F06A5B',
        D: '#8C1F14',
        W: '#F5EFE2',
        T: '#1F120E',
        N: '#F5EFE2',
      });
      // Clear crisp T-N-T center marks
      ctx.fillStyle = '#F5EFE2';
      ctx.fillRect(0, 4, S, 4);
      ctx.fillStyle = '#1F120E';
      // T
      ctx.fillRect(1, 4, 3, 1);
      ctx.fillRect(2, 4, 1, 3);
      // N
      ctx.fillRect(5, 4, 1, 3);
      ctx.fillRect(6, 5, 1, 1);
      ctx.fillRect(7, 4, 1, 3);
      // T
      ctx.fillRect(9, 4, 3, 1);
      ctx.fillRect(10, 4, 1, 3);
    } else if (id === 'lava') {
      const lavaRows = [
        'OOYYYOOORROO',
        'OYYYYYOOROOO',
        'RRROOYYYYOOR',
        'DRRROOYYOORR',
        'OORROOOOYYYO',
        'YYYOOORRYYYR',
        'YYOOORROOYOO',
        'OOORROOOORRO',
        'OYYYYOORRRDD',
        'OYYYOORROOYY',
        'RRROOOORROYY',
        'DDROORROOYYO',
      ];
      drawMatrix(ctx, lavaRows, {
        Y: '#FFE24F',
        O: '#FF7E14',
        R: '#D9380B',
        D: '#871E04',
      });
    } else if (id === 'diamond') {
      const diaRows = [
        'BBBBBBBBBBBB',
        'BWWLLLLLLCCB',
        'BWWLCCCCCCDB',
        'BLWCCCCCCDCB',
        'BLCCLLLCCDCB',
        'BLCLLLLLCDCB',
        'BLCCLLLCCDCB',
        'BLCCCCCCCDCB',
        'BCCCCCCCCDDB',
        'BCCCCDDDDDDB',
        'BCDDDDDDDDDB',
        'BBBBBBBBBBBB',
      ];
      drawMatrix(ctx, diaRows, {
        W: '#FFFFFF',
        L: '#9DF7FF',
        C: '#3CD0E8',
        D: '#1B94AD',
        B: '#125F73',
      });
    }

    // Crisp outer dark border on solid square blocks for sharp figure-ground separation
    ctx.globalAlpha = 1;
    if (id !== 'water' && id !== 'glass') {
      ctx.strokeStyle = def.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    } else if (id === 'water') {
      ctx.strokeStyle = 'rgba(20, 75, 130, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    }

    return c;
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
    villagers: Villager[],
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
    // CRITICAL: Keep pixel art razor-sharp across every draw call!
    ctx.imageSmoothingEnabled = false;

    ctx.save();
    // 1. Sky gradient
    this.drawSky(ctx, width, height, floorY, time, timeOfDay, clouds, stars);

    // Apply micro screen shake to world
    ctx.translate(Math.round(shakeX), Math.round(shakeY));

    // 2. Ground strata beneath floor line
    this.drawGround(ctx, width, height, floorY, baseSize, timeOfDay);

    // 3. Soft glow halos for lava, diamond, burning, TNT fuse
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.mat === 'lava' || b.mat === 'diamond' || b.burn > 0 || b.fuse > 0 || b.mat === 'obsidian') {
        const radius = b.fuse > 0 ? b.size * 2.0 : b.mat === 'obsidian' ? b.size * 1.1 : b.size * 1.4;
        ctx.fillStyle =
          b.fuse > 0
            ? 'rgba(255, 195, 70, 0.36)'
            : b.mat === 'diamond'
              ? 'rgba(86, 224, 245, 0.22)'
              : b.mat === 'obsidian'
                ? 'rgba(98, 59, 158, 0.16)'
                : 'rgba(255, 110, 24, 0.26)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Tiny Box Pixels (crisp nearest-neighbor rendering!)
    ctx.imageSmoothingEnabled = false;
    const nightTint = timeOfDay === 'night';
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const sprite = this.spriteCache.get(`${b.mat}_${b.variant}`);
      if (!sprite) continue;

      const s = Math.round(b.size);
      const half = s * 0.5;
      const drawX = Math.abs(b.angle) <= 0.02 ? Math.round(b.x) : b.x;
      const drawY = Math.abs(b.angle) <= 0.02 ? Math.round(b.y) : b.y;

      ctx.save();
      ctx.translate(drawX, drawY);
      if (Math.abs(b.angle) > 0.02) {
        ctx.rotate(b.angle);
      }

      if (b.grabbedBy !== null) {
        ctx.scale(1.12, 1.12);
      }

      if (b.life !== undefined && b.maxLife !== undefined) {
        ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      }

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, -half, -half, s, s);

      // Progressive mining crack overlay from Pickaxe strikes!
      if (b.damage >= 1 && b.damage <= 2) {
        const crack = this.crackCache[b.damage - 1];
        if (crack) {
          ctx.drawImage(crack, -half, -half, s, s);
        }
      }

      // Brief impact flash on hit
      if (b.damageFlash > 0) {
        ctx.fillStyle = b.mat === 'bedrock' ? 'rgba(200, 220, 255, 0.55)' : 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(-half, -half, s, s);
      }

      // Fuse blink highlight for TNT
      if (b.fuse > 0 && Math.sin(b.fuse * 26) > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillRect(-half, -half, s, s);
      }

      // Fire overlay for burning wood/leaves
      if (b.burn > 0) {
        ctx.fillStyle = Math.sin(time * 24 + b.id) > 0 ? 'rgba(255, 160, 20, 0.55)' : 'rgba(235, 70, 20, 0.45)';
        ctx.fillRect(-half, -half, s, s);
      }

      // Crisp selection outline when held
      if (b.grabbedBy !== null) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-half - 1, -half - 1, s + 2, s + 2);
      } else if (nightTint && b.mat !== 'lava' && b.mat !== 'diamond') {
        ctx.fillStyle = 'rgba(18, 28, 56, 0.22)';
        ctx.fillRect(-half, -half, s, s);
      }

      ctx.restore();
    }

    // 5. Pixel Villagers!
    for (let i = 0; i < villagers.length; i++) {
      this.drawVillager(ctx, villagers[i], nightTint);
    }

    // 6. Particles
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

    // 7. Pointer grab tether & tool cursors
    pointers.forEach((p) => {
      if (!p.isDown) return;
      if (tool === 'grab') {
        const heldTotal = p.grabbedIds.length + p.grabbedVillagerIds.length;
        if (heldTotal > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, brushRadius * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          const speed = Math.hypot(p.vx, p.vy);
          if (speed > 260) {
            const len = Math.min(72, speed * 0.065);
            const nx = p.vx / speed;
            const ny = p.vy / speed;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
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
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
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

  private drawVillager(ctx: CanvasRenderingContext2D, v: Villager, nightTint: boolean): void {
    const robeMain = v.robeVariant === 0 ? '#7E5434' : v.robeVariant === 1 ? '#576B3E' : '#6A3F7A';
    const robeTrim = v.robeVariant === 0 ? '#5C3A21' : v.robeVariant === 1 ? '#3B4A28' : '#4B2A59';
    const skin = '#D9A782';
    const skinShade = '#B88460';

    const px = Math.max(1.5, v.w / 8);
    const legSwing = v.grounded && Math.abs(v.vx) > 6 ? Math.sin(v.walkPhase * 9) * px * 1.1 : 0;

    ctx.save();
    ctx.translate(Math.round(v.x), Math.round(v.y));

    // Tiny soft ground contact shadow
    if (v.grounded) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(-v.w * 0.45, v.h * 0.48 - 1, v.w * 0.9, 3);
    }

    if (v.grabbedBy !== null) {
      ctx.scale(1.1, 1.1);
    }

    ctx.scale(v.facing, 1);

    // Legs
    ctx.fillStyle = '#3B281B';
    ctx.fillRect(-px * 2.2 + legSwing, v.h * 0.26, px * 2.1, v.h * 0.24);
    ctx.fillRect(px * 0.2 - legSwing, v.h * 0.26, px * 2.1, v.h * 0.24);

    // Robe body
    ctx.fillStyle = robeMain;
    ctx.fillRect(-px * 3.1, -v.h * 0.14, px * 6.2, v.h * 0.44);
    ctx.fillStyle = robeTrim;
    ctx.fillRect(-px * 3.1, v.h * 0.2, px * 6.2, px * 1.2);
    // Crisp body outline
    ctx.strokeStyle = '#24170F';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-px * 3.1, -v.h * 0.14, px * 6.2, v.h * 0.44);

    // Folded villager arms across chest
    ctx.fillStyle = robeTrim;
    ctx.fillRect(-px * 2.2, -v.h * 0.02, px * 4.8, px * 2.1);
    ctx.strokeRect(-px * 2.2, -v.h * 0.02, px * 4.8, px * 2.1);

    // Tall iconic villager head
    const headW = px * 5.8;
    const headH = v.h * 0.42;
    const headY = -v.h * 0.5;
    ctx.fillStyle = skin;
    ctx.fillRect(-headW * 0.5, headY, headW, headH);
    ctx.fillStyle = skinShade;
    ctx.fillRect(-headW * 0.5, headY + headH - px * 1.1, headW, px * 1.1);
    ctx.strokeRect(-headW * 0.5, headY, headW, headH);

    // Iconic unibrow
    ctx.fillStyle = '#3D2616';
    ctx.fillRect(-px * 1.6, headY + px * 2.1, px * 4.2, px * 0.9);

    // Emerald eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-px * 0.9, headY + px * 3.0, px * 1.5, px * 1.1);
    ctx.fillRect(px * 1.3, headY + px * 3.0, px * 1.4, px * 1.1);
    ctx.fillStyle = '#1E824C';
    ctx.fillRect(-px * 0.1, headY + px * 3.0, px * 0.8, px * 1.1);
    ctx.fillRect(px * 1.9, headY + px * 3.0, px * 0.8, px * 1.1);

    // Iconic big villager nose!
    ctx.fillStyle = '#C9936D';
    ctx.fillRect(px * 0.9, headY + px * 3.8, px * 1.8, px * 2.6);
    ctx.strokeStyle = '#6B462D';
    ctx.lineWidth = 1;
    ctx.strokeRect(px * 0.9, headY + px * 3.8, px * 1.8, px * 2.6);

    // Brief red hurt flash when damaged!
    if (v.hurtTimer > 0) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.56)';
      ctx.fillRect(-headW * 0.5, headY, headW, v.h);
    } else if (v.burn > 0) {
      ctx.fillStyle = 'rgba(255, 130, 20, 0.45)';
      ctx.fillRect(-headW * 0.5, headY, headW, v.h);
    } else if (nightTint) {
      ctx.fillStyle = 'rgba(18, 28, 56, 0.2)';
      ctx.fillRect(-headW * 0.5, headY, headW, v.h);
    }

    ctx.restore();

    // Compact health bar above villager only when damaged!
    if (v.hp < v.maxHp) {
      const bw = Math.max(22, v.w * 1.15);
      const bh = 4;
      const bx = Math.round(v.x - bw * 0.5);
      const by = Math.round(v.y - v.h * 0.5 - 10);
      const ratio = Math.max(0, v.hp / v.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = ratio > 0.5 ? '#22C55E' : ratio > 0.25 ? '#F59E0B' : '#EF4444';
      ctx.fillRect(bx, by, Math.round(bw * ratio), bh);
    }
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

    if (timeOfDay === 'night' || timeOfDay === 'sunset') {
      const starAlpha = timeOfDay === 'night' ? 0.9 : 0.25;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.twinklePhase);
        ctx.fillStyle = `rgba(255, 250, 224, ${tw * starAlpha})`;
        ctx.fillRect(Math.round(s.x * width), Math.round(s.y * floorY), s.size, s.size);
      }
    }

    const orbX = Math.round(width * 0.8);
    const orbY = Math.round(timeOfDay === 'sunset' ? floorY * 0.48 : floorY * 0.2);
    const orbSize = Math.round(Math.max(28, Math.min(48, Math.min(width, height) * 0.085)));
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

    const cloudFill =
      timeOfDay === 'day'
        ? 'rgba(255, 255, 255, 0.85)'
        : timeOfDay === 'sunset'
          ? 'rgba(255, 214, 186, 0.7)'
          : 'rgba(130, 154, 196, 0.3)';
    const cloudShade =
      timeOfDay === 'day'
        ? 'rgba(205, 228, 250, 0.6)'
        : timeOfDay === 'sunset'
          ? 'rgba(218, 125, 128, 0.45)'
          : 'rgba(70, 92, 130, 0.22)';

    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cx = Math.round(c.x * (width + 240) - 120);
      const cy = Math.round(c.y * floorY);
      ctx.fillStyle = cloudShade;
      for (const blk of c.blocks) {
        ctx.fillRect(cx + blk.cx, cy + blk.cy + 4, blk.cw, blk.ch);
      }
      ctx.fillStyle = cloudFill;
      for (const blk of c.blocks) {
        ctx.fillRect(cx + blk.cx, cy + blk.cy, blk.cw, blk.ch);
      }
    }

    const hillBack = timeOfDay === 'day' ? '#95C2C8' : timeOfDay === 'sunset' ? '#6D4B63' : '#16243D';
    const hillFront = timeOfDay === 'day' ? '#7BB08B' : timeOfDay === 'sunset' ? '#4C394F' : '#121F33';
    this.drawBlockyHill(ctx, width, floorY, hillBack, 0.14, 16, 1.3);
    this.drawBlockyHill(ctx, width, floorY, hillFront, 0.085, 22, 2.7);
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
    ctx.fillStyle = deepColor;
    ctx.fillRect(0, floorY, width, height - floorY + 20);

    ctx.fillStyle = dirtColor;
    ctx.fillRect(0, floorY, width, Math.min(height - floorY, tile * 2.5));

    const cols = Math.ceil(width / tile) + 1;
    for (let i = 0; i < cols; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.09)';
        ctx.fillRect(i * tile, floorY + 8, tile, tile);
        ctx.fillRect((i + 1) * tile, floorY + tile + 8, tile, tile);
      }
    }

    ctx.fillStyle = grassColor;
    ctx.fillRect(0, floorY, width, 10);
    ctx.fillStyle = grassTop;
    ctx.fillRect(0, floorY, width, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, floorY + 10, width, 3);
  }
}
