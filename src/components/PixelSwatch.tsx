import { MATERIALS } from '../game/materials';
import { MaterialId } from '../game/types';

interface PixelSwatchProps {
  id: MaterialId;
  size?: number;
}

export function PixelSwatch({ id, size = 28 }: PixelSwatchProps) {
  const m = MATERIALS[id];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.28)]"
      aria-hidden="true"
    >
      {/* Main cube face */}
      <rect x="2" y="2" width="20" height="20" rx="2" fill={m.base} stroke={m.border} strokeWidth="1.8" />

      {/* Material-specific pixel details */}
      {id === 'grass' && (
        <>
          <rect x="3" y="3" width="18" height="6" fill={m.top} />
          <rect x="3" y="9" width="4" height="2" fill={m.top} />
          <rect x="11" y="9" width="4" height="3" fill={m.top} />
          <rect x="17" y="9" width="4" height="2" fill={m.accent} />
          <rect x="6" y="15" width="3" height="3" fill={m.shade} />
          <rect x="15" y="14" width="3" height="2" fill={m.shade} />
        </>
      )}

      {id === 'dirt' && (
        <>
          <rect x="4" y="5" width="4" height="3" fill={m.top} />
          <rect x="14" y="6" width="4" height="3" fill={m.shade} />
          <rect x="7" y="13" width="5" height="4" fill={m.shade} />
          <rect x="15" y="14" width="4" height="3" fill={m.top} />
        </>
      )}

      {id === 'stone' && (
        <>
          <rect x="3" y="3" width="9" height="4" fill={m.top} />
          <rect x="12" y="3" width="9" height="5" fill={m.accent} />
          <rect x="3" y="9" width="11" height="5" fill={m.base} />
          <rect x="14" y="10" width="7" height="5" fill={m.shade} />
          <rect x="3" y="15" width="8" height="6" fill={m.shade} />
          <rect x="12" y="16" width="9" height="5" fill={m.accent} />
        </>
      )}

      {id === 'wood' && (
        <>
          <rect x="3" y="3" width="18" height="4" fill={m.top} />
          <rect x="3" y="8" width="18" height="1.5" fill={m.shade} />
          <rect x="3" y="14" width="18" height="1.5" fill={m.shade} />
          <rect x="7" y="10" width="5" height="2" fill={m.accent} />
          <rect x="13" y="17" width="5" height="2" fill={m.shade} />
        </>
      )}

      {id === 'leaves' && (
        <>
          <rect x="4" y="4" width="5" height="5" fill={m.top} />
          <rect x="12" y="5" width="6" height="4" fill={m.shade} />
          <rect x="7" y="11" width="6" height="5" fill={m.top} />
          <rect x="14" y="13" width="5" height="6" fill={m.shade} />
          <rect x="4" y="15" width="4" height="4" fill={m.accent} />
        </>
      )}

      {id === 'sand' && (
        <>
          <rect x="4" y="4" width="5" height="4" fill={m.top} />
          <rect x="14" y="6" width="4" height="4" fill={m.accent} />
          <rect x="6" y="12" width="4" height="4" fill={m.shade} />
          <rect x="13" y="14" width="5" height="4" fill={m.top} />
        </>
      )}

      {id === 'water' && (
        <>
          <rect x="4" y="5" width="10" height="3" fill={m.top} opacity="0.85" />
          <rect x="10" y="12" width="8" height="3" fill={m.accent} opacity="0.8" />
          <rect x="4" y="16" width="6" height="3" fill={m.shade} opacity="0.7" />
        </>
      )}

      {id === 'glass' && (
        <>
          <rect x="3" y="3" width="18" height="18" fill={m.base} opacity="0.55" />
          <rect x="5" y="5" width="4" height="8" fill="#FFFFFF" opacity="0.92" />
          <rect x="9" y="5" width="4" height="3" fill="#FFFFFF" opacity="0.82" />
          <rect x="15" y="14" width="4" height="4" fill="#FFFFFF" opacity="0.75" />
        </>
      )}

      {id === 'tnt' && (
        <>
          <rect x="3" y="8" width="18" height="8" fill={m.accent} />
          <rect x="5" y="10.5" width="3.2" height="3" fill="#2B110E" />
          <rect x="10.4" y="10.5" width="3.2" height="3" fill="#2B110E" />
          <rect x="15.8" y="10.5" width="3.2" height="3" fill="#2B110E" />
          <rect x="3" y="3" width="4" height="5" fill={m.top} />
          <rect x="11" y="3" width="4" height="5" fill={m.shade} />
        </>
      )}

      {id === 'lava' && (
        <>
          <rect x="4" y="4" width="7" height="5" fill={m.top} />
          <rect x="14" y="6" width="5" height="6" fill={m.accent} />
          <rect x="5" y="13" width="6" height="5" fill={m.shade} />
          <rect x="12" y="14" width="6" height="4" fill={m.top} />
        </>
      )}

      {id === 'diamond' && (
        <>
          <rect x="4" y="4" width="6" height="6" fill={m.top} />
          <rect x="10" y="6" width="6" height="6" fill={m.accent} />
          <rect x="6" y="13" width="6" height="6" fill={m.base} />
          <rect x="13" y="13" width="7" height="7" fill={m.shade} />
          <rect x="5" y="5" width="3" height="3" fill="#FFFFFF" />
        </>
      )}

      {/* Subtle crisp bevel highlight */}
      <path d="M3 4.5V3h18v1.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" fill="none" />
      <path d="M3 19.5V21h18v-1.5" stroke="rgba(0,0,0,0.28)" strokeWidth="1.2" fill="none" />
    </svg>
  );
}
