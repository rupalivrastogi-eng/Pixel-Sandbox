import { CloudRain, Moon, RotateCcw, Sparkles, Sun, Sunset, Trash2, Wind, X } from 'lucide-react';
import { PRESET_LIST } from '../game/presets';
import { MaterialId, PresetId, TimeOfDay } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface WorldSheetProps {
  open: boolean;
  onClose: () => void;
  currentPreset: PresetId;
  onSelectPreset: (id: PresetId) => void;
  timeOfDay: TimeOfDay;
  onChangeTime: (tod: TimeOfDay) => void;
  gravityOn: boolean;
  onToggleGravity: () => void;
  rainOn: boolean;
  onToggleRain: () => void;
  onDropShower: (mat: MaterialId) => void;
  onClear: () => void;
}

export function WorldSheet({
  open,
  onClose,
  currentPreset,
  onSelectPreset,
  timeOfDay,
  onChangeTime,
  gravityOn,
  onToggleGravity,
  rainOn,
  onToggleRain,
  onDropShower,
  onClear,
}: WorldSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="World settings"
    >
      <div
        className="w-full sm:max-w-md max-h-[85dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white/96 text-slate-900 shadow-2xl border border-slate-200/80 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 sm:pt-5 pb-3 border-b border-slate-200/70">
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Worlds & Sky
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 active:scale-95 transition-transform"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {/* Install app action */}
          <PWAInstallButton variant="sheet" />

          {/* Sky */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">Sky</div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'day', label: 'Day', icon: Sun },
                  { id: 'sunset', label: 'Dusk', icon: Sunset },
                  { id: 'night', label: 'Night', icon: Moon },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = timeOfDay === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeTime(id)}
                    className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all active:scale-95 ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weather & Physics row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">Weather</div>
              <button
                type="button"
                onClick={onToggleRain}
                className={`w-full min-h-[48px] px-3 flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-95 border ${
                  rainOn
                    ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
                    : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/70'
                }`}
              >
                <CloudRain className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{rainOn ? 'Rain On' : 'Clear Sky'}</span>
              </button>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">Physics</div>
              <button
                type="button"
                onClick={onToggleGravity}
                className={`w-full min-h-[48px] px-3 flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-95 border ${
                  gravityOn
                    ? 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/70'
                    : 'bg-sky-600 text-white border-sky-700 shadow-sm'
                }`}
              >
                <Wind className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{gravityOn ? 'Gravity On' : 'Zero-G Float'}</span>
              </button>
            </div>
          </div>

          {/* World presets */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">Build Preset</div>
            <div className="space-y-1.5">
              {PRESET_LIST.map((preset) => {
                const active = currentPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(preset.id);
                      onClose();
                    }}
                    className={`w-full min-h-[54px] px-3.5 py-2.5 flex items-center gap-3 rounded-2xl text-left transition-all active:scale-[0.99] border ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-slate-50 text-slate-900 border-slate-200/80 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg shrink-0 border border-black/15 shadow-inner"
                      style={{ backgroundColor: preset.accent }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-tight truncate">
                        {preset.name}
                      </span>
                      <span
                        className={`block text-xs leading-snug truncate mt-0.5 ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {preset.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fun box showers & quick actions */}
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">Quick Actions</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onDropShower('diamond');
                  onClose();
                }}
                className="min-h-[46px] px-3 flex items-center justify-center gap-2 rounded-xl bg-sky-50 text-sky-900 border border-sky-200 text-sm font-semibold hover:bg-sky-100 active:scale-95 transition-transform"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Drop Diamonds</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDropShower('tnt');
                  onClose();
                }}
                className="min-h-[46px] px-3 flex items-center justify-center gap-2 rounded-xl bg-red-50 text-red-900 border border-red-200 text-sm font-semibold hover:bg-red-100 active:scale-95 transition-transform"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Drop TNT</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectPreset(currentPreset);
                  onClose();
                }}
                className="min-h-[46px] px-3 flex items-center justify-center gap-2 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 text-sm font-semibold hover:bg-slate-200/70 active:scale-95 transition-transform"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Reset World</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="min-h-[46px] px-3 flex items-center justify-center gap-2 rounded-xl bg-slate-100 text-red-700 border border-slate-200 text-sm font-semibold hover:bg-red-50 active:scale-95 transition-transform"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Clear All</span>
              </button>
            </div>
          </div>

          <div className="pt-2 text-center text-xs text-slate-400 tabular-nums">
            Pixel Sandbox · Version 2.1
          </div>
        </div>
      </div>
    </div>
  );
}
