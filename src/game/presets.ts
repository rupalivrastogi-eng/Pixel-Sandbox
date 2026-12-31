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
    description: 'Oak house, glass windows, tree & pond',
    accent: '#64B446',
  },
  {
    id: 'castle',
    name: 'Castle',
    description: 'Stone keep, moat & glass bridge',
    accent: '#868E96',
  },
  {
    id: 'volcano',
    name: 'Volcano',
    description: 'Lava crater above a quiet forest',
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
    description: 'Open grass ground for freebuilding',
    accent: '#79C4FF',
  },
];

export interface SpawnSpec {
  mat: MaterialId;
  x: number;
  y: number;
}

export function buildPresetSpawns(
  preset: PresetId,
  width: number,
  floorY: number,
  baseSize: number
): SpawnSpec[] {
  const specs: SpawnSpec[] = [];
  const step = baseSize * 1.02;
  const cols = Math.max(16, Math.floor((width - baseSize * 2) / step));
  const startX = (width - (cols - 1) * step) * 0.5;
  const midCol = Math.floor(cols / 2);

  const put = (col: number, rowFromFloor: number, mat: MaterialId) => {
    if (col < 0 || col >= cols || rowFromFloor < 0) return;
    specs.push({
      mat,
      x: startX + col * step,
      y: floorY - baseSize * 0.52 - rowFromFloor * step,
    });
  };

  // Helper to build a tree
  const addTree = (baseCol: number, baseRow: number, trunkHeight = 4) => {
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

  if (preset === 'flat') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'dirt');
      put(c, 1, 'grass');
    }
    // Small playful starter stack of TNT + diamond in center
    put(midCol - 2, 2, 'wood');
    put(midCol + 2, 2, 'wood');
    put(midCol, 2, 'diamond');
    put(midCol, 3, 'glass');
    return specs;
  }

  if (preset === 'cottage') {
    // Ground strata with gentle pond depression on right
    const compact = cols < 28;
    const pondStart = compact ? midCol + 5 : midCol + 6;
    const pondEnd = compact ? Math.min(cols - 2, midCol + 9) : Math.min(cols - 3, midCol + 12);

    for (let c = 0; c < cols; c++) {
      const inPond = c >= pondStart && c <= pondEnd;
      put(c, 0, 'dirt');
      if (inPond) {
        put(c, 1, 'sand');
        put(c, 2, 'water');
        put(c, 3, 'water');
      } else {
        put(c, 1, 'dirt');
        put(c, 2, 'grass');
      }
    }

    // Cozy cottage on left-center
    const houseLeft = compact ? Math.max(1, midCol - 7) : midCol - 8;
    const houseW = compact ? 7 : 8;
    const baseR = 3;

    // Stone foundation
    for (let c = houseLeft; c < houseLeft + houseW; c++) {
      put(c, baseR, 'stone');
    }
    // Walls & glass windows
    for (let r = baseR + 1; r <= baseR + 3; r++) {
      put(houseLeft, r, 'wood');
      put(houseLeft + houseW - 1, r, 'wood');
      if (r === baseR + 2) {
        put(houseLeft + 2, r, 'glass');
        put(houseLeft + houseW - 3, r, 'glass');
      }
    }
    // Roof (tiered wood & stone chimney)
    for (let c = houseLeft - 1; c <= houseLeft + houseW; c++) {
      put(c, baseR + 4, 'wood');
    }
    for (let c = houseLeft; c < houseLeft + houseW; c++) {
      put(c, baseR + 5, 'wood');
    }
    for (let c = houseLeft + 1; c < houseLeft + houseW - 1; c++) {
      put(c, baseR + 6, 'tnt');
    }
    // Replace roof peak with wood except one sneaky TNT crate beside house!
    specs.forEach((s, i) => {
      if (s.mat === 'tnt') {
        specs[i] = { ...s, mat: 'wood' };
      }
    });
    put(houseLeft + 2, baseR + 7, 'stone');
    put(houseLeft + 2, baseR + 8, 'stone');

    // Treasure diamond inside house
    put(houseLeft + Math.floor(houseW / 2), baseR + 1, 'diamond');

    // Oak tree beside cottage
    const treeCol = houseLeft + houseW + 2;
    if (treeCol < pondStart - 1) {
      addTree(treeCol, 3, compact ? 3 : 4);
    } else if (houseLeft - 3 >= 2) {
      addTree(houseLeft - 3, 3, 3);
    }

    // Playful TNT crate pile on right or edge so kids immediately try throwing/exploding!
    const crateCol = compact ? Math.min(cols - 2, pondStart + 1) : midCol + 3;
    if (!compact && crateCol < pondStart) {
      put(crateCol, 3, 'tnt');
      put(crateCol + 1, 3, 'wood');
      put(crateCol, 4, 'wood');
      put(crateCol + 1, 4, 'tnt');
    } else if (houseLeft - 2 >= 1) {
      put(houseLeft - 2, 3, 'tnt');
      put(houseLeft - 2, 4, 'glass');
    } else {
      put(midCol + 2, 3, 'tnt');
    }

    // Extra floating sand & dirt mound on left edge
    if (!compact && houseLeft - 5 >= 1) {
      put(houseLeft - 5, 3, 'grass');
      put(houseLeft - 4, 3, 'grass');
      put(houseLeft - 4, 4, 'diamond');
    }

    return specs;
  }

  if (preset === 'castle') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'dirt');
      const isMoat = c >= midCol - 9 && c <= midCol - 6 || c >= midCol + 6 && c <= midCol + 9;
      if (isMoat && cols >= 26) {
        put(c, 1, 'water');
        put(c, 2, 'water');
      } else {
        put(c, 1, 'grass');
      }
    }

    const baseR = 2;
    const halfW = Math.min(6, Math.floor(cols * 0.28));
    // Twin towers
    for (let r = baseR; r <= baseR + 7; r++) {
      put(midCol - halfW, r, 'stone');
      put(midCol - halfW + 1, r, 'stone');
      put(midCol + halfW, r, 'stone');
      put(midCol + halfW - 1, r, 'stone');
    }
    // Battlements
    put(midCol - halfW, baseR + 8, 'stone');
    put(midCol - halfW + 2, baseR + 8, 'stone');
    put(midCol + halfW, baseR + 8, 'stone');
    put(midCol + halfW - 2, baseR + 8, 'stone');

    // Connecting bridge walls & glass skylight
    for (let c = midCol - halfW + 2; c <= midCol + halfW - 2; c++) {
      put(c, baseR + 3, 'stone');
      put(c, baseR + 4, 'glass');
      if (c % 2 === 0) put(c, baseR + 5, 'stone');
    }
    // Center treasure pedestal
    put(midCol, baseR, 'wood');
    put(midCol, baseR + 1, 'diamond');
    // Cheeky TNT barrels outside gate
    if (midCol - halfW - 2 >= 1) put(midCol - halfW - 2, baseR, 'tnt');
    if (midCol + halfW + 2 < cols - 1) put(midCol + halfW + 2, baseR, 'tnt');
    return specs;
  }

  if (preset === 'volcano') {
    for (let c = 0; c < cols; c++) {
      put(c, 0, 'stone');
      put(c, 1, Math.abs(c - midCol) < 7 ? 'dirt' : 'grass');
    }
    const maxH = Math.min(9, Math.max(6, Math.floor(cols * 0.36)));
    for (let r = 0; r < maxH; r++) {
      const span = Math.max(2, maxH - r + 1);
      for (let dc = -span; dc <= span; dc++) {
        const edge = Math.abs(dc) >= span - 1;
        if (edge) {
          put(midCol + dc, 2 + r, r > maxH - 3 ? 'stone' : 'dirt');
        } else if (r >= maxH - 3) {
          put(midCol + dc, 2 + r, 'lava');
        } else if (Math.abs(dc) === 0 && r < 2) {
          put(midCol + dc, 2 + r, 'tnt');
        } else {
          put(midCol + dc, 2 + r, 'stone');
        }
      }
    }
    // Small trees on sides
    if (midCol - maxH - 3 >= 2) addTree(midCol - maxH - 3, 2, 3);
    if (midCol + maxH + 3 < cols - 2) {
      for (let c = midCol + maxH + 2; c < Math.min(cols - 1, midCol + maxH + 6); c++) {
        put(c, 2, 'water');
      }
    }
    return specs;
  }

  // Pyramid preset
  for (let c = 0; c < cols; c++) {
    put(c, 0, 'stone');
    put(c, 1, 'sand');
  }
  const layers = Math.min(8, Math.max(5, Math.floor((cols - 4) / 2)));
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
  // Stone obelisk pillars
  if (midCol - layers - 2 >= 1) {
    put(midCol - layers - 2, 2, 'stone');
    put(midCol - layers - 2, 3, 'stone');
    put(midCol - layers - 2, 4, 'tnt');
  }
  if (midCol + layers + 2 < cols - 1) {
    put(midCol + layers + 2, 2, 'stone');
    put(midCol + layers + 2, 3, 'stone');
    put(midCol + layers + 2, 4, 'tnt');
  }
  return specs;
}
