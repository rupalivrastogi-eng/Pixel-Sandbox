import { useEffect, useRef, useState } from 'react';
import {
  Blocks,
  Bomb,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Eraser,
  Hand,
  LayoutGrid,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sound } from './game/audio';
import { SandboxEngine } from './game/engine';
import { MATERIALS, MATERIAL_ORDER } from './game/materials';
import { BrushSize, HudSnapshot, MaterialId, PresetId, TimeOfDay, ToolId } from './game/types';
import { PixelSwatch } from './components/PixelSwatch';
import { PWAInstallButton } from './components/PWAInstallButton';
import { WorldSheet } from './components/WorldSheet';

type GamePhase = 'TITLE' | 'PLAYING';

const INITIAL_HUD: HudSnapshot = {
  pixelCount: 0,
  villagerCount: 0,
  zombieCount: 0,
  golemCount: 0,
  heldCount: 0,
  fps: 60,
  gravityOn: true,
  rainOn: false,
  preset: 'cottage',
  canPan: false,
};

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SandboxEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [tool, setTool] = useState<ToolId>('grab');
  const [material, setMaterial] = useState<MaterialId>('wood');
  const [brushSize, setBrushSize] = useState<BrushSize>('m');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [muted, setMuted] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new SandboxEngine(canvas, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Keep physics floor synced just above the actual thumb dock height
  useEffect(() => {
    const updateReserve = () => {
      const measured = dockRef.current?.getBoundingClientRect().height || 124;
      const dockH = phase === 'TITLE' ? 92 : measured;
      engineRef.current?.setDockReserve(Math.round(dockH));
    };
    updateReserve();
    const ro = typeof ResizeObserver !== 'undefined' && dockRef.current
      ? new ResizeObserver(updateReserve)
      : null;
    if (ro && dockRef.current) ro.observe(dockRef.current);
    window.addEventListener('resize', updateReserve);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateReserve);
    };
  }, [phase, tool]);

  const panIntervalRef = useRef<number | null>(null);

  const stopPan = () => {
    if (panIntervalRef.current !== null) {
      window.clearInterval(panIntervalRef.current);
      panIntervalRef.current = null;
    }
  };

  const startPan = (dir: -1 | 1) => {
    stopPan();
    engineRef.current?.panBy(dir * 72);
    panIntervalRef.current = window.setInterval(() => {
      engineRef.current?.panBy(dir * 26);
    }, 16);
  };

  useEffect(() => () => stopPan(), []);

  // Keyboard shortcuts for desktop players (1-4 tools, G gravity, R reset, arrows pan)
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') selectTool('grab');
      else if (e.key === '2') selectTool('build');
      else if (e.key === '3') selectTool('blast');
      else if (e.key === '4') selectTool('erase');
      else if (e.key === 'ArrowLeft') engineRef.current?.panBy(-120);
      else if (e.key === 'ArrowRight') engineRef.current?.panBy(120);
      else if (e.key.toLowerCase() === 'g') engineRef.current?.toggleGravity();
      else if (e.key.toLowerCase() === 'r') engineRef.current?.loadPreset(hud.preset);
      else if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, hud.preset]);

  const startPlay = () => {
    sound.unlock();
    sound.playPickup(3);
    setPhase('PLAYING');
  };

  const selectTool = (next: ToolId) => {
    sound.unlock();
    setTool(next);
    engineRef.current?.setTool(next);
  };

  const selectMaterial = (next: MaterialId) => {
    sound.unlock();
    setMaterial(next);
    engineRef.current?.setMaterial(next);
    // Tapping a block swatch naturally equips Build mode if not already building
    if (tool !== 'build') {
      setTool('build');
      engineRef.current?.setTool('build');
    }
  };

  const cycleBrushSize = () => {
    sound.unlock();
    const next: BrushSize = brushSize === 's' ? 'm' : brushSize === 'm' ? 'l' : 's';
    setBrushSize(next);
    engineRef.current?.setBrushSize(next);
  };

  const toggleMute = () => {
    sound.unlock();
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  const changeTime = (tod: TimeOfDay) => {
    sound.unlock();
    setTimeOfDay(tod);
    engineRef.current?.setTimeOfDay(tod);
  };

  const selectPreset = (id: PresetId) => {
    sound.unlock();
    engineRef.current?.loadPreset(id);
  };

  const isDarkSky = timeOfDay === 'night';
  const chromeBar = isDarkSky
    ? 'bg-slate-900/72 text-white border-white/15'
    : 'bg-white/78 text-slate-900 border-white/60';

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden select-none overscroll-none bg-[#5A9BE0]">
      {/* Live full-screen physics canvas */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full touch-none cursor-grab active:cursor-grabbing pixelated"
        aria-label="Pixel Sandbox game canvas"
      />

      {/* Minimal top header (compact single row, well within mobile sticky cap) */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 pt-safe px-safe">
        <div className="flex items-center justify-between gap-2 max-w-6xl mx-auto">
          <div className="pointer-events-auto flex items-baseline gap-2.5 px-3 py-1.5 rounded-2xl backdrop-blur-md border shadow-sm transition-colors duration-200 min-w-0 max-w-[60vw] whitespace-nowrap overflow-hidden shrink-0"
            style={{
              backgroundColor: isDarkSky ? 'rgba(15, 23, 42, 0.7)' : 'rgba(255, 255, 255, 0.8)',
              borderColor: isDarkSky ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.7)',
              color: isDarkSky ? '#FFFFFF' : '#0F172A',
            }}
          >
            <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight leading-none whitespace-nowrap">
              Pixel Sandbox
            </h1>
            {phase === 'PLAYING' && (
              <span
                className={`hidden sm:inline text-xs font-medium tabular-nums ${
                  isDarkSky ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {hud.pixelCount} boxes
                {hud.villagerCount > 0 ? ` · ${hud.villagerCount}V` : ''}
                {hud.zombieCount > 0 ? ` · ${hud.zombieCount}Z` : ''}
                {hud.golemCount > 0 ? ` · ${hud.golemCount}G` : ''}
              </span>
            )}
          </div>

          {phase === 'PLAYING' && (
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  engineRef.current?.toggleRain();
                }}
                aria-label={hud.rainOn ? 'Turn rain off' : 'Turn rain on'}
                title={hud.rainOn ? 'Rain On' : 'Rain Off'}
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl backdrop-blur-md border shadow-sm active:scale-95 transition-transform ${
                  hud.rainOn
                    ? 'bg-sky-600 text-white border-sky-700'
                    : chromeBar
                }`}
              >
                <CloudRain className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  engineRef.current?.loadPreset(hud.preset);
                }}
                aria-label="Reset world"
                title="Reset world"
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl backdrop-blur-md border shadow-sm active:scale-95 transition-transform ${chromeBar}`}
              >
                <RotateCcw className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                title={muted ? 'Unmute sound' : 'Mute sound'}
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl backdrop-blur-md border shadow-sm active:scale-95 transition-transform ${chromeBar}`}
              >
                {muted ? <VolumeX className="w-[18px] h-[18px]" /> : <Volume2 className="w-[18px] h-[18px]" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  setSheetOpen(true);
                }}
                aria-label="Open worlds menu"
                title="Worlds & Sky"
                className={`min-w-[44px] min-h-[44px] px-3 flex items-center justify-center gap-1.5 rounded-2xl backdrop-blur-md border shadow-sm font-semibold text-xs sm:text-sm active:scale-95 transition-transform whitespace-nowrap ${chromeBar}`}
              >
                <LayoutGrid className="w-[18px] h-[18px] shrink-0" />
                <span className="hidden sm:inline">Worlds</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Clean unobtrusive live Title Overlay */}
      {phase === 'TITLE' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-between pt-20 pb-safe px-6 pointer-events-none">
          <div className="mt-2 sm:mt-6 text-center max-w-md pointer-events-auto flex flex-col items-center">
            <img
              src="/pwa-192x192.png"
              alt="Pixel Sandbox logo"
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl shadow-[0_12px_28px_rgba(15,23,42,0.34)] border-2 border-white/75 mb-4 select-none"
            />
            <h2
              className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[1.02] drop-shadow-[0_4px_12px_rgba(15,23,42,0.38)]"
              style={{ textWrap: 'balance' }}
            >
              Pixel Sandbox
            </h2>
            <p className="mt-3 text-sm sm:text-base font-medium text-white/95 drop-shadow-[0_2px_6px_rgba(15,23,42,0.45)]">
              Grab, flick, and mine pixel blocks. Heal villagers with golden apples, spawn zombies &amp; iron golems, and toggle rain.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startPlay}
                className="min-h-[52px] min-w-[148px] px-8 rounded-2xl bg-slate-900 text-white font-display text-lg font-bold tracking-tight shadow-[0_8px_24px_rgba(15,23,42,0.35)] border-2 border-white/25 hover:bg-slate-800 active:scale-95 transition-transform"
              >
                Play
              </button>
              <PWAInstallButton variant="title" />
            </div>
          </div>

          <div className="mb-4 text-xs font-semibold text-white/90 drop-shadow-[0_1px_4px_rgba(15,23,42,0.65)] text-center">
            Touch to pick up · Flick to throw · Tap build to pour blocks
          </div>
        </div>
      )}

      {/* Subtle left/right camera pan controls for the expanded map */}
      {phase === 'PLAYING' && hud.canPan && (
        <div className="pointer-events-none fixed left-0 right-0 top-[46%] -translate-y-1/2 z-10 flex items-center justify-between px-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              startPan(-1);
            }}
            onPointerUp={stopPan}
            onPointerCancel={stopPan}
            onPointerLeave={stopPan}
            aria-label="Pan camera left"
            className={`pointer-events-auto min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl backdrop-blur-sm border shadow-sm opacity-75 hover:opacity-100 active:opacity-100 active:scale-95 transition-all ${chromeBar}`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              startPan(1);
            }}
            onPointerUp={stopPan}
            onPointerCancel={stopPan}
            onPointerLeave={stopPan}
            aria-label="Pan camera right"
            className={`pointer-events-auto min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl backdrop-blur-sm border shadow-sm opacity-75 hover:opacity-100 active:opacity-100 active:scale-95 transition-all ${chromeBar}`}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Ergonomic Bottom Thumb Dock (visible during active play) */}
      <div
        ref={dockRef}
        className={`fixed bottom-0 left-0 right-0 z-20 pb-safe px-safe transition-transform duration-200 ${
          phase === 'PLAYING' ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="max-w-3xl mx-auto rounded-3xl backdrop-blur-md border shadow-[0_10px_30px_rgba(15,23,42,0.22)] p-2 space-y-2 transition-colors duration-200"
          style={{
            backgroundColor: isDarkSky ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.88)',
            borderColor: isDarkSky ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.78)',
          }}
        >
          {/* Row 1: Primary Tools + Compact Brush Size */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'grab', label: 'Grab', icon: Hand },
                  { id: 'build', label: 'Build', icon: Blocks },
                  { id: 'blast', label: 'Blast', icon: Bomb },
                  { id: 'erase', label: 'Erase', icon: Eraser },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = tool === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectTool(id)}
                    className={`min-h-[44px] px-2 flex items-center justify-center gap-1.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all active:scale-95 whitespace-nowrap ${
                      active
                        ? id === 'blast'
                          ? 'bg-orange-600 text-white shadow-sm'
                          : id === 'erase'
                            ? 'bg-red-600 text-white shadow-sm'
                            : 'bg-slate-900 text-white shadow-sm'
                        : isDarkSky
                          ? 'text-slate-200 hover:bg-white/10'
                          : 'text-slate-700 hover:bg-slate-900/6'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={cycleBrushSize}
              aria-label={`Hand size ${brushSize === 's' ? 'small' : brushSize === 'm' ? 'medium' : 'large'}`}
              title="Change grab or brush size"
              className={`min-w-[46px] min-h-[44px] px-2.5 flex flex-col items-center justify-center rounded-2xl border text-[11px] font-bold leading-none active:scale-95 transition-transform shrink-0 ${
                isDarkSky
                  ? 'bg-white/10 border-white/15 text-white'
                  : 'bg-slate-100 border-slate-200/90 text-slate-900'
              }`}
            >
              <span className="uppercase">{brushSize}</span>
              <span className={`text-[9px] font-medium mt-0.5 ${isDarkSky ? 'text-slate-300' : 'text-slate-500'}`}>
                {tool === 'grab' ? 'hand' : 'size'}
              </span>
            </button>
          </div>

          {/* Row 2: Horizontal scrollable tiny box-pixel material palette */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 -mx-0.5 px-0.5">
            {MATERIAL_ORDER.map((id) => {
              const active = material === id && tool === 'build';
              const def = MATERIALS[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectMaterial(id)}
                  aria-label={`Select ${def.name}`}
                  className={`min-w-[52px] min-h-[50px] px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-all active:scale-95 shrink-0 border ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm -translate-y-0.5'
                      : isDarkSky
                        ? 'bg-white/8 text-slate-200 border-white/10 hover:bg-white/14'
                        : 'bg-white/80 text-slate-700 border-slate-200/80 hover:bg-white'
                  }`}
                >
                  <PixelSwatch id={id} size={24} />
                  <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                    {def.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Worlds & Settings Slide-up Sheet */}
      <WorldSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        currentPreset={hud.preset}
        onSelectPreset={selectPreset}
        timeOfDay={timeOfDay}
        onChangeTime={changeTime}
        gravityOn={hud.gravityOn}
        onToggleGravity={() => engineRef.current?.toggleGravity()}
        rainOn={hud.rainOn}
        onToggleRain={() => {
          sound.unlock();
          engineRef.current?.toggleRain();
        }}
        onDropShower={(mat) => engineRef.current?.dropBoxShower(mat, 22)}
        onClear={() => engineRef.current?.clearWorld()}
      />
    </div>
  );
}

export default App;
