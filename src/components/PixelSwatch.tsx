import { MATERIALS } from '../game/materials';
import { MaterialId } from '../game/types';

interface PixelSwatchProps {
  id: MaterialId;
  size?: number;
}

export function PixelSwatch({ id, size = 28 }: PixelSwatchProps) {
  const m = MATERIALS[id];

  // Crisp pixel-art Pickaxe swatch
  if (id === 'pickaxe') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
        aria-hidden="true"
      >
        <rect x="5" y="0" width="5" height="1" fill="#22C7E0" />
        <rect x="3" y="1" width="4" height="1" fill="#22C7E0" />
        <rect x="7" y="1" width="2" height="1" fill="#B8FAFF" />
        <rect x="9" y="1" width="2" height="1" fill="#22C7E0" />
        <rect x="2" y="2" width="2" height="1" fill="#22C7E0" />
        <rect x="4" y="2" width="1" height="1" fill="#B8FAFF" />
        <rect x="5" y="2" width="2" height="1" fill="#125F73" />
        <rect x="9" y="2" width="3" height="1" fill="#22C7E0" />
        <rect x="1" y="3" width="2" height="1" fill="#125F73" />
        <rect x="9" y="3" width="1" height="1" fill="#125F73" />
        <rect x="10" y="3" width="2" height="1" fill="#22C7E0" />
        <rect x="8" y="4" width="1" height="1" fill="#9E6839" />
        <rect x="9" y="4" width="2" height="1" fill="#125F73" />
        <rect x="11" y="4" width="1" height="1" fill="#22C7E0" />
        <rect x="7" y="5" width="1" height="1" fill="#9E6839" />
        <rect x="8" y="5" width="1" height="1" fill="#5E3A1D" />
        <rect x="11" y="5" width="1" height="1" fill="#125F73" />
        <rect x="6" y="6" width="1" height="1" fill="#9E6839" />
        <rect x="7" y="6" width="1" height="1" fill="#5E3A1D" />
        <rect x="5" y="7" width="1" height="1" fill="#9E6839" />
        <rect x="6" y="7" width="1" height="1" fill="#5E3A1D" />
        <rect x="4" y="8" width="1" height="1" fill="#9E6839" />
        <rect x="5" y="8" width="1" height="1" fill="#5E3A1D" />
        <rect x="3" y="9" width="1" height="1" fill="#9E6839" />
        <rect x="4" y="9" width="1" height="1" fill="#5E3A1D" />
        <rect x="2" y="10" width="1" height="1" fill="#9E6839" />
        <rect x="3" y="10" width="1" height="1" fill="#5E3A1D" />
        <rect x="1" y="11" width="2" height="1" fill="#5E3A1D" />
      </svg>
    );
  }

  // Crisp pixel-art Villager Spawn Egg swatch
  if (id === 'villager_egg') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
        aria-hidden="true"
      >
        <rect x="4" y="0" width="4" height="1" fill="#362112" />
        <rect x="3" y="1" width="6" height="1" fill="#362112" />
        <rect x="4" y="1" width="1" height="1" fill="#A3764E" />
        <rect x="5" y="1" width="2" height="1" fill="#C99C72" />
        <rect x="7" y="1" width="1" height="1" fill="#A3764E" />
        <rect x="2" y="2" width="8" height="2" fill="#362112" />
        <rect x="3" y="2" width="6" height="2" fill="#A3764E" />
        <rect x="4" y="2" width="2" height="1" fill="#C99C72" />
        <rect x="5" y="3" width="2" height="1" fill="#573720" />
        <rect x="1" y="4" width="10" height="5" fill="#362112" />
        <rect x="2" y="4" width="8" height="5" fill="#A3764E" />
        <rect x="3" y="4" width="2" height="1" fill="#573720" />
        <rect x="7" y="5" width="2" height="2" fill="#573720" />
        <rect x="6" y="7" width="2" height="1" fill="#573720" />
        <rect x="2" y="8" width="2" height="1" fill="#573720" />
        <rect x="2" y="9" width="8" height="2" fill="#362112" />
        <rect x="3" y="9" width="6" height="1" fill="#A3764E" />
        <rect x="4" y="9" width="2" height="1" fill="#573720" />
        <rect x="3" y="11" width="6" height="1" fill="#362112" />
      </svg>
    );
  }

  // Crisp pixel-art Golden Apple swatch
  if (id === 'golden_apple') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
        aria-hidden="true"
      >
        <rect x="6" y="0" width="1" height="2" fill="#5C3A16" />
        <rect x="7" y="1" width="2" height="1" fill="#4FA638" />
        <rect x="3" y="2" width="2" height="1" fill="#6E4805" />
        <rect x="7" y="2" width="2" height="1" fill="#6E4805" />
        <rect x="5" y="3" width="2" height="1" fill="#6E4805" />
        <rect x="2" y="3" width="3" height="1" fill="#F7C92B" />
        <rect x="7" y="3" width="3" height="1" fill="#F7C92B" />
        <rect x="1" y="4" width="1" height="4" fill="#6E4805" />
        <rect x="10" y="4" width="1" height="4" fill="#6E4805" />
        <rect x="2" y="4" width="8" height="5" fill="#F7C92B" />
        <rect x="3" y="4" width="2" height="2" fill="#FFF39E" />
        <rect x="3" y="6" width="1" height="1" fill="#FFF39E" />
        <rect x="7" y="4" width="2" height="1" fill="#FFD94A" />
        <rect x="8" y="6" width="2" height="3" fill="#B87C0B" />
        <rect x="2" y="8" width="1" height="2" fill="#6E4805" />
        <rect x="9" y="8" width="1" height="2" fill="#6E4805" />
        <rect x="3" y="9" width="6" height="1" fill="#B87C0B" />
        <rect x="3" y="10" width="2" height="1" fill="#6E4805" />
        <rect x="7" y="10" width="2" height="1" fill="#6E4805" />
        <rect x="5" y="9" width="2" height="1" fill="#6E4805" />
      </svg>
    );
  }

  // Crisp pixel-art Zombie Spawn Egg swatch
  if (id === 'zombie_egg') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
        aria-hidden="true"
      >
        <rect x="4" y="0" width="4" height="1" fill="#0B3636" />
        <rect x="3" y="1" width="6" height="1" fill="#0B3636" />
        <rect x="4" y="1" width="4" height="1" fill="#00AFAF" />
        <rect x="5" y="1" width="2" height="1" fill="#799C65" />
        <rect x="2" y="2" width="8" height="2" fill="#0B3636" />
        <rect x="3" y="2" width="6" height="2" fill="#00AFAF" />
        <rect x="3" y="2" width="2" height="2" fill="#4F703D" />
        <rect x="7" y="3" width="2" height="1" fill="#799C65" />
        <rect x="1" y="4" width="10" height="5" fill="#0B3636" />
        <rect x="2" y="4" width="8" height="5" fill="#00AFAF" />
        <rect x="6" y="4" width="3" height="2" fill="#799C65" />
        <rect x="2" y="5" width="2" height="2" fill="#4F703D" />
        <rect x="5" y="7" width="3" height="2" fill="#006B6B" />
        <rect x="8" y="6" width="2" height="2" fill="#4F703D" />
        <rect x="2" y="9" width="8" height="2" fill="#0B3636" />
        <rect x="3" y="9" width="6" height="1" fill="#006B6B" />
        <rect x="3" y="9" width="2" height="1" fill="#799C65" />
        <rect x="3" y="11" width="6" height="1" fill="#0B3636" />
      </svg>
    );
  }

  // Crisp pixel-art Iron Golem head swatch
  if (id === 'iron_golem') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
        aria-hidden="true"
      >
        <rect x="1" y="0" width="10" height="12" fill="#4A463E" />
        <rect x="2" y="1" width="8" height="10" fill="#D9D3C7" />
        <rect x="2" y="1" width="8" height="1" fill="#FFFFFF" />
        <rect x="7" y="1" width="3" height="2" fill="#529132" />
        <rect x="8" y="3" width="2" height="1" fill="#3B6E23" />
        <rect x="2" y="4" width="8" height="1" fill="#8A8479" />
        <rect x="3" y="5" width="2" height="1" fill="#CF3A2B" />
        <rect x="7" y="5" width="2" height="1" fill="#CF3A2B" />
        <rect x="5" y="6" width="2" height="4" fill="#B8B0A2" />
        <rect x="5" y="9" width="2" height="1" fill="#8A8479" />
        <rect x="2" y="10" width="8" height="1" fill="#8A8479" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="12" height="12" fill={m.base} />

      {id === 'grass' && (
        <>
          <rect x="0" y="0" width="12" height="3" fill="#67B842" />
          <rect x="1" y="0" width="4" height="1" fill="#85D656" />
          <rect x="7" y="0" width="3" height="1" fill="#85D656" />
          <rect x="0" y="3" width="3" height="1" fill="#4E9932" />
          <rect x="5" y="3" width="3" height="1" fill="#67B842" />
          <rect x="10" y="3" width="2" height="1" fill="#4E9932" />
          <rect x="2" y="6" width="2" height="2" fill="#5D3D24" />
          <rect x="8" y="8" width="2" height="2" fill="#5D3D24" />
          <rect x="5" y="9" width="1" height="1" fill="#A67A51" />
        </>
      )}

      {id === 'dirt' && (
        <>
          <rect x="1" y="2" width="2" height="1" fill="#A67A51" />
          <rect x="7" y="2" width="2" height="2" fill="#593A22" />
          <rect x="3" y="6" width="3" height="2" fill="#593A22" />
          <rect x="8" y="7" width="2" height="2" fill="#A67A51" />
          <rect x="2" y="9" width="2" height="1" fill="#6E492C" />
        </>
      )}

      {id === 'stone' && (
        <>
          <rect x="1" y="1" width="4" height="2" fill="#A4ABB3" />
          <rect x="6" y="1" width="5" height="2" fill="#6F757D" />
          <rect x="1" y="4" width="6" height="2" fill="#828891" />
          <rect x="8" y="4" width="3" height="3" fill="#5B6068" />
          <rect x="1" y="7" width="4" height="3" fill="#5B6068" />
          <rect x="6" y="8" width="5" height="3" fill="#A4ABB3" />
        </>
      )}

      {id === 'wood' && (
        <>
          <rect x="0" y="0" width="12" height="1" fill="#D4A56E" />
          <rect x="0" y="3" width="12" height="1" fill="#6E4621" />
          <rect x="5" y="4" width="1" height="3" fill="#6E4621" />
          <rect x="0" y="7" width="12" height="1" fill="#6E4621" />
          <rect x="8" y="8" width="1" height="3" fill="#6E4621" />
          <rect x="0" y="11" width="12" height="1" fill="#6E4621" />
        </>
      )}

      {id === 'leaves' && (
        <>
          <rect x="1" y="1" width="3" height="3" fill="#74CC54" />
          <rect x="6" y="1" width="4" height="2" fill="#26591D" />
          <rect x="3" y="5" width="4" height="3" fill="#53A63D" />
          <rect x="8" y="6" width="3" height="4" fill="#26591D" />
          <rect x="1" y="8" width="2" height="3" fill="#74CC54" />
        </>
      )}

      {id === 'sand' && (
        <>
          <rect x="1" y="1" width="3" height="2" fill="#FAF0B8" />
          <rect x="7" y="2" width="2" height="2" fill="#C5A65A" />
          <rect x="3" y="6" width="2" height="2" fill="#C5A65A" />
          <rect x="8" y="7" width="3" height="2" fill="#FAF0B8" />
          <rect x="1" y="9" width="2" height="1" fill="#D6B96E" />
        </>
      )}

      {id === 'water' && (
        <>
          <rect x="1" y="2" width="6" height="1" fill="#8AD0FF" />
          <rect x="5" y="5" width="5" height="1" fill="#8AD0FF" />
          <rect x="2" y="8" width="4" height="2" fill="#2376C7" />
        </>
      )}

      {id === 'glass' && (
        <>
          <rect x="0" y="0" width="12" height="12" fill="#BCEEFF" opacity="0.6" />
          <rect x="0" y="0" width="12" height="1" fill="#FFFFFF" />
          <rect x="0" y="11" width="12" height="1" fill="#FFFFFF" />
          <rect x="0" y="0" width="1" height="12" fill="#FFFFFF" />
          <rect x="11" y="0" width="1" height="12" fill="#FFFFFF" />
          <rect x="2" y="2" width="1" height="3" fill="#FFFFFF" />
          <rect x="3" y="2" width="2" height="1" fill="#FFFFFF" />
          <rect x="8" y="8" width="2" height="1" fill="#FFFFFF" />
        </>
      )}

      {id === 'obsidian' && (
        <>
          <rect x="1" y="1" width="2" height="3" fill="#120A21" />
          <rect x="6" y="1" width="3" height="2" fill="#3A2161" />
          <rect x="9" y="3" width="2" height="1" fill="#633CA1" />
          <rect x="1" y="5" width="2" height="2" fill="#3A2161" />
          <rect x="5" y="5" width="3" height="3" fill="#120A21" />
          <rect x="2" y="7" width="1" height="2" fill="#633CA1" />
          <rect x="7" y="9" width="3" height="2" fill="#3A2161" />
        </>
      )}

      {id === 'bedrock' && (
        <>
          <rect x="1" y="1" width="2" height="2" fill="#1B1B1B" />
          <rect x="4" y="1" width="3" height="2" fill="#8C8C8C" />
          <rect x="8" y="1" width="3" height="2" fill="#1B1B1B" />
          <rect x="1" y="4" width="3" height="2" fill="#616161" />
          <rect x="5" y="4" width="2" height="3" fill="#1B1B1B" />
          <rect x="8" y="4" width="3" height="2" fill="#8C8C8C" />
          <rect x="1" y="7" width="3" height="3" fill="#1B1B1B" />
          <rect x="5" y="8" width="3" height="3" fill="#8C8C8C" />
          <rect x="9" y="8" width="2" height="3" fill="#262626" />
        </>
      )}

      {id === 'tnt' && (
        <>
          <rect x="0" y="4" width="12" height="4" fill="#F5EFE2" />
          <rect x="1" y="5" width="2" height="1" fill="#1F120E" />
          <rect x="1.5" y="5" width="1" height="2" fill="#1F120E" />
          <rect x="5" y="5" width="2" height="2" fill="#1F120E" />
          <rect x="9" y="5" width="2" height="1" fill="#1F120E" />
          <rect x="9.5" y="5" width="1" height="2" fill="#1F120E" />
          <rect x="1" y="1" width="2" height="3" fill="#F06A5B" />
          <rect x="6" y="8" width="2" height="3" fill="#8C1F14" />
        </>
      )}

      {id === 'lava' && (
        <>
          <rect x="2" y="1" width="4" height="2" fill="#FFE24F" />
          <rect x="7" y="2" width="3" height="3" fill="#D9380B" />
          <rect x="1" y="5" width="3" height="3" fill="#FFE24F" />
          <rect x="6" y="6" width="4" height="2" fill="#FFE24F" />
          <rect x="2" y="9" width="5" height="2" fill="#D9380B" />
        </>
      )}

      {id === 'diamond' && (
        <>
          <rect x="1" y="1" width="3" height="3" fill="#9DF7FF" />
          <rect x="1" y="1" width="2" height="2" fill="#FFFFFF" />
          <rect x="4" y="4" width="3" height="3" fill="#9DF7FF" />
          <rect x="7" y="7" width="4" height="4" fill="#1B94AD" />
        </>
      )}

      {/* Crisp dark border */}
      <rect
        x="0.5"
        y="0.5"
        width="11"
        height="11"
        fill="none"
        stroke={id === 'glass' ? '#4A93AA' : m.border}
        strokeWidth="1"
      />
    </svg>
  );
}
