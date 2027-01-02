import { MaterialId, MobKind, PresetId } from './types';

export interface PresetBlueprint {
  id: PresetId;
  name: string;
  description: string;
  accent: string;
}

export const PRESET_LIST: PresetBlueprint[] = [
  {
    id: 'cottage',
    name: 'Village',
    description: 'Oak house, villagers, golem, apple & zombie egg',
    accent: '#71B83D',
  },
  {
    id: 'castle',
    name: 'Castle',
    description: 'Obsidian keep, iron golem guard & moat',
    accent: '#4E3773',
  },
  {
    id: 'volcano',
    name: 'Volcano',
    description: 'Flowing lava crater beside a water pool',
    accent: '#F56416',
  },
  {
    id: 'pyramid',
    name: 'Pyramid',
    description: 'Sand temple hiding diamonds & eggs',
    accent: '#DBD3A0',
  },
  {
    id: 'flat',
    name: 'Flat',
    description: 'Wide bedrock floor for freebuilding',
    accent: '#78A7FF',
  },
];

export interface SpawnSpec {
  mat: MaterialId;
  x: number;
  y: number;
}

export interface PresetResult {
  spawns: SpawnSpec[];
  mobs: Array<{ kind: MobKind; x: number; y: number; variant: number }>;
}

export function buildPresetSpawns(
  preset: PresetId,
  worldW: number,
  floorY: number,
  baseSize: number
): PresetResult {
  const spawns: SpawnSpec[] = [];
  const mobs: Array<{ kind: MobKind; x: number; y: number; variant: number }> = [];
  const step = Math.round(baseSize);
  const cols = Math.max(18, Math.floor((worldW - baseSize * 2) / step));
  const startX = Math.round((worldW - (cols - 1) * step) * 0.5);
  const midCol = Math.floor(cols / 2);

  const put = (col: number, rowFromFloor: number, mat: MaterialId) => {
    if (col < 0 || col >= cols || rowFromFloor < 0) return;
    spawns.push({
      mat,
      x: startX + col * step,
      y: floorY - baseSize * 0.5 - rowFromFloor * step,
    });
  };

  const addTree = (baseCol: number, baseRow: number, trunkHeight = 3) => {
    for (let r = 0; r < trunkHeight; r++) put(baseCol, baseRow + r, 'wood');
    const top = baseRow + trunkHeight;
    for (let dc = -2; dc <= 2; dc++) {
      put(baseCol + dc, top, 'leaves');
      put(baseCol + dc, top + 1, 'leaves');
    }
    for (let dc = -1; dc <= 1; dc++) put(baseCol + dc, top + 2, 'leaves');
  };

  const addMob = (kind: MobKind, col: number, rowFromFloor: number, variant = 0) => {
    mobs.push({
      kind,
      x: startX + Math.max(1, Math.min(cols - 2, col)) * step,
      y: floorY - baseSize * 1.1 - rowFromFloor * step,
      variant,
    });
  };

  if (preset === 'flat') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'bedrock');
      put(c, 1, 'grass');
    }
    put(midCol - 2, 2, 'obsidian');
    put(midCol, 2, 'pickaxe');
    put(midCol + 1, 2, 'golden_apple');
    put(midCol + 2, 2, 'zombie_egg');
    addMob('villager', midCol - 4, 2, 0);
    addMob('golem', midCol - 1, 2, 0);
    return { spawns, mobs };
  }

  if (preset === 'cottage') {
    const pondStart = midCol + 5;
    const pondEnd = Math.min(cols - 3, midCol + 10);

    for (let c = 0; c < cols; c++) {
      const inPond = c >= pondStart && c <= pondEnd;
      put(c, 0, 'bedrock');
      if (inPond) {
        put(c, 1, 'sand');
        put(c, 2, 'water');
      } else {
        put(c, 1, 'dirt');
        put(c, 2, 'grass');
      }
    }

    const houseLeft = Math.max(2, midCol - 8);
    const houseW = 7;
    const baseR = 3;

    for (let c = houseLeft; c < houseLeft + houseW; c++) put(c, baseR, 'stone');
    for (let r = baseR + 1; r <= baseR + 3; r++) {
      put(houseLeft, r, 'wood');
      put(houseLeft + houseW - 1, r, 'wood');
      if (r === baseR + 2) {
        put(houseLeft + 2, r, 'glass');
        put(houseLeft + houseW - 3, r, 'glass');
      }
    }
    for (let c = houseLeft - 1; c <= houseLeft + houseW; c++) put(c, baseR + 4, 'wood');
    for (let c = houseLeft; c < houseLeft + houseW; c++) put(c, baseR + 5, 'wood');
    put(houseLeft + 2, baseR + 6, 'obsidian');
    put(houseLeft + Math.floor(houseW / 2), baseR + 1, 'diamond');

    // Tree next to cottage
    if (houseLeft + houseW + 2 < pondStart - 1) {
      addTree(houseLeft + houseW + 2, 3, 3);
    } else if (houseLeft - 3 >= 2) {
      addTree(houseLeft - 3, 3, 3);
    }

    // Playful 2.1 starter items right out front
    put(midCol + 1, 3, 'pickaxe');
    put(midCol + 2, 3, 'golden_apple');
    put(midCol + 3, 3, 'zombie_egg');
    put(midCol + 2, 4, 'tnt');

    // Friendly village cast!
    addMob('villager', houseLeft + houseW + 1, 3, 0);
    addMob('villager', Math.max(2, houseLeft - 2), 3, 1);
    addMob('golem', midCol, 3, 0);

    return { spawns, mobs };
  }

  if (preset === 'castle') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'bedrock');
      const isMoat = (c >= midCol - 8 && c <= midCol - 6) || (c >= midCol + 6 && c <= midCol + 8);
      if (isMoat) put(c, 1, 'water');
      else put(c, 1, 'grass');
    }
    const baseR = 2;
    const halfW = Math.min(5, Math.floor(cols * 0.24));
    for (let r = baseR; r <= baseR + 6; r++) {
      put(midCol - halfW, r, r === baseR ? 'obsidian' : 'stone');
      put(midCol + halfW, r, r === baseR ? 'obsidian' : 'stone');
    }
    put(midCol - halfW, baseR + 7, 'obsidian');
    put(midCol + halfW, baseR + 7, 'obsidian');
    for (let c = midCol - halfW + 1; c <= midCol + halfW - 1; c++) {
      put(c, baseR + 3, c % 2 === 0 ? 'bedrock' : 'obsidian');
    }
    put(midCol, baseR, 'diamond');
    put(midCol - 1, baseR, 'golden_apple');
    put(midCol + 1, baseR, 'pickaxe');
    addMob('golem', midCol, baseR + 4, 0);
    addMob('villager', midCol - 2, baseR + 4, 2);
    return { spawns, mobs };
  }

  if (preset === 'volcano') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'bedrock');
      put(c, 1, Math.abs(c - midCol) < 7 ? 'obsidian' : 'grass');
    }
    const maxH = Math.min(7, Math.max(5, Math.floor(cols * 0.25)));
    for (let r = 0; r < maxH; r++) {
      const span = Math.max(2, maxH - r + 1);
      for (let dc = -span; dc <= span; dc++) {
        const edge = Math.abs(dc) >= span - 1;
        if (edge) put(midCol + dc, 2 + r, r >= maxH - 2 ? 'obsidian' : 'stone');
        else if (r >= maxH - 2) put(midCol + dc, 2 + r, 'lava');
        else put(midCol + dc, 2 + r, 'stone');
      }
    }
    if (midCol + maxH + 3 < cols - 1) {
      put(midCol + maxH + 2, 2, 'water');
      put(midCol + maxH + 3, 2, 'water');
      put(midCol + maxH + 4, 2, 'water');
    }
    return { spawns, mobs };
  }

  // Pyramid
  for (let c = 0; c < cols; c++) {
    put(c, 0, 'bedrock');
    put(c, 1, 'sand');
  }
  const layers = Math.min(7, Math.max(5, Math.floor((cols - 6) / 2)));
  for (let r = 0; r < layers; r++) {
    const span = layers - r;
    for (let dc = -span; dc <= span; dc++) {
      if (r <= 1 && Math.abs(dc) <= 1) {
        if (r === 0 && dc === 0) put(midCol, 2 + r, 'diamond');
        else if (r === 1 && dc === 0) put(midCol, 2 + r, 'golden_apple');
        continue;
      }
      put(midCol + dc, 2 + r, r === layers - 1 ? 'diamond' : 'sand');
    }
  }
  addMob('villager', Math.min(cols - 2, midCol + layers + 2), 2, 1);
  addMob('golem', Math.max(2, midCol - layers - 2), 2, 0);
  return { spawns, mobs };
}
