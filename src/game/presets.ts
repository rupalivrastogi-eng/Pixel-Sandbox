import { MaterialId, PresetId } from './types';

export interface PresetBlueprint {
  id: PresetId;
  name: string;
  description: string;
  accent: string;
}

export const PRESET_LIST: PresetBlueprint[] = [
  {
    id: 'cottage',
    name: 'Cottage',
    description: 'Oak house, villager, pickaxe & pond',
    accent: '#64B446',
  },
  {
    id: 'castle',
    name: 'Castle',
    description: 'Obsidian keep, bedrock gate & moat',
    accent: '#5A3491',
  },
  {
    id: 'volcano',
    name: 'Volcano',
    description: 'Lava crater & obsidian ridge',
    accent: '#F56416',
  },
  {
    id: 'pyramid',
    name: 'Pyramid',
    description: 'Sand dunes hiding a diamond vault',
    accent: '#E7C978',
  },
  {
    id: 'flat',
    name: 'Flat',
    description: 'Bedrock floor ready for freebuilding',
    accent: '#79C4FF',
  },
];

export interface SpawnSpec {
  mat: MaterialId;
  x: number;
  y: number;
}

export interface PresetResult {
  spawns: SpawnSpec[];
  villagers: Array<{ x: number; y: number; robeVariant: number }>;
}

export function buildPresetSpawns(
  preset: PresetId,
  width: number,
  floorY: number,
  baseSize: number
): PresetResult {
  const spawns: SpawnSpec[] = [];
  const villagers: Array<{ x: number; y: number; robeVariant: number }> = [];
  const step = Math.round(baseSize); // Exact crisp grid alignment so blocks never overlap on spawn!
  const cols = Math.max(15, Math.floor((width - baseSize * 1.5) / step));
  const startX = Math.round((width - (cols - 1) * step) * 0.5);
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
    for (let r = 0; r < trunkHeight; r++) {
      put(baseCol, baseRow + r, 'wood');
    }
    const top = baseRow + trunkHeight;
    for (let dc = -2; dc <= 2; dc++) {
      put(baseCol + dc, top, 'leaves');
      put(baseCol + dc, top + 1, 'leaves');
    }
    for (let dc = -1; dc <= 1; dc++) {
      put(baseCol + dc, top + 2, 'leaves');
    }
  };

  const addVillager = (col: number, rowFromFloor: number, robeVariant = 0) => {
    villagers.push({
      x: startX + Math.max(1, Math.min(cols - 2, col)) * step,
      y: floorY - baseSize * 1.0 - rowFromFloor * step,
      robeVariant,
    });
  };

  if (preset === 'flat') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'bedrock');
      put(c, 1, 'grass');
    }
    put(midCol - 2, 2, 'obsidian');
    put(midCol, 2, 'diamond');
    put(midCol + 2, 2, 'pickaxe');
    put(midCol + 3, 2, 'villager_egg');
    return { spawns, villagers };
  }

  if (preset === 'cottage') {
    const compact = cols < 26;
    const pondStart = compact ? midCol + 4 : midCol + 5;
    const pondEnd = compact ? Math.min(cols - 2, midCol + 7) : Math.min(cols - 3, midCol + 10);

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

    const houseLeft = compact ? Math.max(1, midCol - 6) : midCol - 8;
    const houseW = compact ? 6 : 8;
    const baseR = 3;

    for (let c = houseLeft; c < houseLeft + houseW; c++) {
      put(c, baseR, 'stone');
    }
    for (let r = baseR + 1; r <= baseR + 3; r++) {
      put(houseLeft, r, 'wood');
      put(houseLeft + houseW - 1, r, 'wood');
      if (r === baseR + 2) {
        put(houseLeft + 2, r, 'glass');
        put(houseLeft + houseW - 3, r, 'glass');
      }
    }
    for (let c = houseLeft - 1; c <= houseLeft + houseW; c++) {
      put(c, baseR + 4, 'wood');
    }
    for (let c = houseLeft; c < houseLeft + houseW; c++) {
      put(c, baseR + 5, 'wood');
    }
    put(houseLeft + 2, baseR + 6, 'obsidian');
    put(houseLeft + 2, baseR + 7, 'stone');
    put(houseLeft + Math.floor(houseW / 2), baseR + 1, 'diamond');

    const treeCol = houseLeft + houseW + 2;
    if (treeCol < pondStart - 1) {
      addTree(treeCol, 3, compact ? 3 : 4);
    } else if (houseLeft - 3 >= 2) {
      addTree(houseLeft - 3, 3, 3);
    }

    // Playful starter items so players immediately discover 1.5 features!
    const tntCol = compact ? Math.max(1, houseLeft - 2) : midCol + 2;
    put(tntCol, 3, 'tnt');
    put(tntCol + 1, 3, 'obsidian');
    put(tntCol, 4, 'pickaxe');
    put(tntCol + 1, 4, 'villager_egg');

    // A friendly villager strolling near the cottage!
    addVillager(houseLeft + houseW + 1, 3, 0);

    return { spawns, villagers };
  }

  if (preset === 'castle') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'bedrock');
      const isMoat =
        (c >= midCol - 8 && c <= midCol - 6) || (c >= midCol + 6 && c <= midCol + 8);
      if (isMoat && cols >= 24) {
        put(c, 1, 'water');
      } else {
        put(c, 1, 'grass');
      }
    }

    const baseR = 2;
    const halfW = Math.min(5, Math.floor(cols * 0.28));
    for (let r = baseR; r <= baseR + 6; r++) {
      put(midCol - halfW, r, r === baseR ? 'obsidian' : 'stone');
      put(midCol + halfW, r, r === baseR ? 'obsidian' : 'stone');
    }
    put(midCol - halfW, baseR + 7, 'obsidian');
    put(midCol + halfW, baseR + 7, 'obsidian');

    // Floating Bedrock bridge holding obsidian treasury!
    for (let c = midCol - halfW + 1; c <= midCol + halfW - 1; c++) {
      put(c, baseR + 3, c % 2 === 0 ? 'bedrock' : 'obsidian');
      if (c % 2 === 0) put(c, baseR + 4, 'glass');
    }
    put(midCol, baseR, 'diamond');
    put(midCol - 1, baseR, 'pickaxe');
    put(midCol + 1, baseR, 'villager_egg');

    addVillager(midCol - 2, baseR + 4, 2);
    return { spawns, villagers };
  }

  if (preset === 'volcano') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'bedrock');
      put(c, 1, Math.abs(c - midCol) < 7 ? 'obsidian' : 'grass');
    }
    const maxH = Math.min(7, Math.max(5, Math.floor(cols * 0.32)));
    for (let r = 0; r < maxH; r++) {
      const span = Math.max(2, maxH - r + 1);
      for (let dc = -span; dc <= span; dc++) {
        const edge = Math.abs(dc) >= span - 1;
        if (edge) {
          put(midCol + dc, 2 + r, r >= maxH - 2 ? 'obsidian' : 'stone');
        } else if (r >= maxH - 2) {
          put(midCol + dc, 2 + r, 'lava');
        } else if (dc === 0 && r === 0) {
          put(midCol, 2 + r, 'tnt');
        } else {
          put(midCol + dc, 2 + r, 'stone');
        }
      }
    }
    if (midCol + maxH + 2 < cols - 1) {
      put(midCol + maxH + 2, 2, 'water');
      put(midCol + maxH + 3, 2, 'water');
    }
    return { spawns, villagers };
  }

  // Pyramid preset
  for (let c = 0; c < cols; c++) {
    put(c, 0, 'bedrock');
    put(c, 1, 'sand');
  }
  const layers = Math.min(7, Math.max(5, Math.floor((cols - 4) / 2)));
  for (let r = 0; r < layers; r++) {
    const span = layers - r;
    for (let dc = -span; dc <= span; dc++) {
      if (r <= 1 && Math.abs(dc) <= 1) {
        if (r === 0 && dc === 0) put(midCol, 2 + r, 'diamond');
        else if (r === 1 && dc === 0) put(midCol, 2 + r, 'glass');
        continue;
      }
      put(midCol + dc, 2 + r, r === layers - 1 ? 'diamond' : 'sand');
    }
  }
  if (midCol - layers - 2 >= 1) {
    put(midCol - layers - 2, 2, 'obsidian');
    put(midCol - layers - 2, 3, 'pickaxe');
  }
  addVillager(Math.min(cols - 2, midCol + layers + 2), 2, 1);
  return { spawns, villagers };
}
