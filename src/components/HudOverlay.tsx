import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  Gamepad2,
  Music,
  ShoppingBag,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CameraPreset, HudSnapshot } from '../game/types';

interface HudOverlayProps {
  snapshot: HudSnapshot;
  zenMode: boolean;
  showTouchControls: boolean;
  onToggleShop: () => void;
  onOpenRefineryTab: () => void;
  onOpenAudioSettings: () => void;
  onTriggerTurboSmelt: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onCycleCamera: () => void;
  onToggleZen: () => void;
  onToggleTouchControls: () => void;
}

const CAMERA_LABELS: Record<CameraPreset, string> = {
  standard: 'Стандарт',
  wide: 'Обзорная',
  close: 'Ближняя',
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  snapshot,
  zenMode,
  showTouchControls,
  onToggleShop,
  onOpenRefineryTab,
  onOpenAudioSettings,
  onTriggerTurboSmelt,
  onToggleMute,
  onToggleMusic,
  onCycleCamera,
  onToggleZen,
  onToggleTouchControls,
}) => {
  const cargoPercent = Math.min(
    100,
    Math.round((snapshot.cargoUsed / Math.max(1, snapshot.cargoCapacity)) * 100),
  );
  const bearingDeg = (snapshot.baseBearingAngle * 180) / Math.PI;

  return (
    <>
      {/* Top Bar HUD (Compact, zero viewport occlusion) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
        {/* Left: Brand & Credits/Cargo Summary */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700/60 bg-[#0B101A]/88 px-3.5 py-2 shadow-lg">
          <div className="hidden sm:block">
            <div className="font-display text-sm font-bold tracking-wider text-white whitespace-nowrap">
              ORION-9
            </div>
          </div>

          <div className="hidden h-5 w-px bg-slate-700/70 sm:block" />

          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <div>
              <span className="text-slate-400">Кредиты </span>
              <span className="font-display font-bold text-amber-400 tabular-nums">
                {snapshot.credits.toLocaleString('ru-RU')}
              </span>
            </div>

            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>

            <div className="flex items-center gap-2">
              <span className="text-slate-400">Трюм</span>
              <span
                className={`font-display font-semibold tabular-nums ${
                  cargoPercent >= 95 ? 'text-amber-400' : 'text-cyan-300'
                }`}
              >
                {snapshot.cargoUsed}/{snapshot.cargoCapacity}
              </span>
              <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-800 md:block">
                <div
                  className={`h-full transition-all duration-150 ${
                    cargoPercent >= 95 ? 'bg-amber-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${cargoPercent}%` }}
                />
              </div>
            </div>

            {snapshot.activeDroneCount > 0 && (
              <>
                <span className="hidden text-slate-600 md:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden text-xs text-slate-300 tabular-nums md:inline">
                  Дроны: <strong className="text-cyan-300">{snapshot.activeDroneCount}</strong> · Т{snapshot.droneTechTier}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Sector + Compass to Base + Primary Shop Action + Audio */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div
            className="hidden items-center gap-2 rounded-xl border border-slate-700/60 bg-[#0B101A]/88 px-3 py-2 text-xs text-slate-300 shadow-lg md:flex"
            title="Текущий сектор и направление до базы переработки (клик по базе открывает терминал)"
          >
            <span className="hidden text-cyan-300 lg:inline">{snapshot.currentZoneName}</span>
            <span className="hidden text-slate-600 lg:inline" aria-hidden="true">
              ·
            </span>
            <Compass
              className="h-4 w-4 text-cyan-400 transition-transform duration-100"
              style={{ transform: `rotate(${bearingDeg.toFixed(0)}deg)` }}
            />
            <span className="tabular-nums">
              {snapshot.isDocked ? 'На базе' : `База: ${Math.round(snapshot.distanceToBase)} м`}
            </span>
          </div>

          <button
            type="button"
            onClick={onCycleCamera}
            aria-label="Сменить дистанцию камеры"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/60 bg-[#0B101A]/88 text-cyan-400 transition-colors hover:border-slate-500 hover:text-cyan-300 sm:h-10 sm:w-10 md:hidden"
          >
            <Camera className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            title={snapshot.musicEnabled ? 'Выключить фоновую музыку' : 'Включить фоновую музыку'}
            aria-label={snapshot.musicEnabled ? 'Выключить фоновую музыку' : 'Включить фоновую музыку'}
            className={`relative flex h-11 w-11 items-center justify-center rounded-xl border transition-colors sm:h-10 sm:w-10 ${
              snapshot.musicEnabled && !snapshot.muted
                ? 'border-cyan-500/45 bg-[#0B101A]/88 text-cyan-300 hover:border-cyan-400'
                : 'border-slate-700/60 bg-[#0B101A]/88 text-slate-500 hover:border-slate-500 hover:text-slate-300'
            }`}
          >
            <Music className="h-4 w-4" />
            {!snapshot.musicEnabled && (
              <span
                className="pointer-events-none absolute h-0.5 w-5 -rotate-45 rounded-full bg-slate-400"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={snapshot.muted ? 'Включить весь звук [M]' : 'Выключить весь звук [M]'}
            aria-label={snapshot.muted ? 'Включить звук' : 'Выключить звук'}
            className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors sm:h-10 sm:w-10 ${
              snapshot.muted
                ? 'border-red-500/40 bg-[#0B101A]/88 text-red-400 hover:border-red-400'
                : 'border-slate-700/60 bg-[#0B101A]/88 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            {snapshot.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenAudioSettings}
            title="Настройки звука и данных"
            aria-label="Настройки звука и данных"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/60 bg-[#0B101A]/88 text-slate-300 transition-colors hover:border-slate-500 hover:text-white sm:h-10 sm:w-10"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleShop}
            className="flex h-11 items-center gap-2 rounded-xl bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 shadow-lg transition-colors hover:bg-amber-400 whitespace-nowrap sm:h-10"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Магазин</span>
            <span className="hidden text-[11px] opacity-75 sm:inline">[B]</span>
          </button>
        </div>
      </header>

      {/* Subtle Floating Event Notices (Top-Center below header, non-blocking) */}
      {snapshot.notices.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-20 flex flex-col items-center gap-1.5 px-4">
          {snapshot.notices.map((n) => {
            const colorCls =
              n.tone === 'amber'
                ? 'border-amber-500/40 text-amber-300'
                : n.tone === 'purple'
                  ? 'border-purple-500/40 text-purple-300'
                  : n.tone === 'error'
                    ? 'border-red-500/50 text-red-300'
                    : 'border-cyan-500/40 text-cyan-300';
            return (
              <div
                key={n.id}
                className={`rounded-lg border bg-[#0B101A]/90 px-3 py-1.5 text-xs font-medium shadow-md ${colorCls}`}
              >
                {n.text}
              </div>
            );
          })}
        </div>
      )}

      {/* Contextual Target / Refinery Status Prompt (Bottom-Center above dock) */}
      {!zenMode && (snapshot.targetNode || snapshot.isDocked || snapshot.refineryQueueCount > 0) && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 ${
            showTouchControls ? 'bottom-36' : 'bottom-20'
          }`}
        >
          {snapshot.targetNode ? (
            <div className="w-full max-w-xs rounded-xl border border-slate-700/70 bg-[#0B101A]/90 px-4 py-2.5 shadow-lg">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">
                  {snapshot.targetNode.name}
                  {snapshot.targetNode.isRare && (
                    <span className="ml-1.5 text-[11px] font-medium text-amber-300">· Редкий</span>
                  )}
                </span>
                <span className="text-slate-400 tabular-nums whitespace-nowrap">
                  Тир {snapshot.targetNode.tier} · {snapshot.targetNode.distance.toFixed(1)} м
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    snapshot.targetNode.lockedByTier ? 'bg-red-500' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.round(snapshot.targetNode.progress * 100)}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {snapshot.targetNode.lockedByTier
                  ? `Требуется лазер Тир ${snapshot.targetNode.tier}`
                  : snapshot.targetNode.isMining
                    ? 'Бурение активно...'
                    : 'Удерживайте Пробел / E или кнопку «Бурить»'}
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#0B101A]/92 px-4 py-2 text-xs text-slate-200 shadow-lg">
              <span>
                {snapshot.isDocked ? 'Станция: стыковка активна' : 'Переработка на станции'}
                {snapshot.refineryQueueCount > 0 && (
                  <span className="ml-2 font-display font-semibold text-amber-300 tabular-nums">
                    · Очередь {snapshot.refineryQueueCount} ед. ({Math.round(snapshot.refineryProgress * 100)}%)
                  </span>
                )}
              </span>

              <button
                type="button"
                onClick={onTriggerTurboSmelt}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  snapshot.refineryTurboLeft > 0
                    ? 'border border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span className="tabular-nums">
                  {snapshot.refineryTurboLeft > 0
                    ? `Турбо ×2.5 · ${snapshot.refineryTurboLeft.toFixed(1)}с`
                    : 'Турбо-плавка [F]'}
                </span>
              </button>

              {snapshot.isDocked && (
                <button
                  type="button"
                  onClick={onOpenRefineryTab}
                  className="inline-flex h-8 items-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 whitespace-nowrap"
                >
                  Терминал
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Desktop + Mobile Toggle) */}
      <div
        className={`pointer-events-none fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center transition-transform duration-200 ${
          zenMode ? 'translate-y-[calc(100%-26px)]' : 'translate-y-0'
        } ${showTouchControls ? 'hidden md:flex' : 'flex'}`}
      >
        <button
          type="button"
          onClick={onToggleZen}
          className="pointer-events-auto mb-1.5 flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-700/60 bg-[#0B101A]/88 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
        >
          {zenMode ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{zenMode ? 'Показать панель [H]' : 'Скрыть панель [H]'}</span>
        </button>

        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700/60 bg-[#0B101A]/88 px-4 py-2 text-xs shadow-xl">
          <div className="flex items-center gap-2.5 text-slate-300 tabular-nums whitespace-nowrap">
            <span>
              Скорость <strong className="font-display text-white">{snapshot.speed.toFixed(1)}</strong> м/с
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span>
              Ускорение <strong className="font-display text-amber-400">{Math.round(snapshot.boostEnergy * 100)}%</strong>
            </span>
          </div>

          <div className="hidden h-4 w-px bg-slate-700/70 sm:block" />

          <div className="hidden items-center gap-1.5 text-[11px] text-slate-400 whitespace-nowrap lg:flex">
            <span>WASD — ход</span>
            <span>·</span>
            <span>Shift — рывок</span>
            <span>·</span>
            <span>Пробел — бур</span>
            <span>·</span>
            <span>Мышь — обзор</span>
          </div>

          <div className="h-4 w-px bg-slate-700/70" />

          <button
            type="button"
            onClick={onCycleCamera}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5 text-cyan-400" />
            <span>{CAMERA_LABELS[snapshot.cameraPreset]} [C]</span>
          </button>

          <button
            type="button"
            onClick={onToggleTouchControls}
            title="Переключить экранные кнопки управления"
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
              showTouchControls
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Сенсор</span>
          </button>
        </div>
      </div>
    </>
  );
};
