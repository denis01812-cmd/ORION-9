import React, { useEffect, useState } from 'react';
import {
  Check,
  Cpu,
  Factory,
  Flame,
  Music,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  HudSnapshot,
  ORE_CONFIGS,
  OreType,
  UPGRADE_CONFIGS,
  UpgradeCategory,
  UpgradeId,
} from '../game/types';

export type ModalTab = UpgradeCategory | 'progress';

interface ShopModalProps {
  open: boolean;
  requestedTab?: ModalTab;
  tabTriggerKey?: number;
  snapshot: HudSnapshot;
  onClose: () => void;
  onBuyUpgrade: (id: UpgradeId) => boolean;
  onTriggerTurboSmelt: () => void;
  onToggleMusic: () => void;
  onToggleMute: () => void;
  onMusicVolumeChange: (volume: number) => void;
  onSfxVolumeChange: (volume: number) => void;
  onPreviewSfx: () => void;
  onUiClick: () => void;
  onSaveNow: () => void;
  onResetProgress: () => void;
}

const TAB_ITEMS: Array<{ id: ModalTab; label: string; icon: React.ReactNode }> = [
  { id: 'rover', label: 'Ровер', icon: <Wrench className="h-4 w-4" /> },
  { id: 'refinery', label: 'Переработка', icon: <Factory className="h-4 w-4" /> },
  { id: 'drones', label: 'Дроны', icon: <Cpu className="h-4 w-4" /> },
  { id: 'progress', label: 'Настройки', icon: <SlidersHorizontal className="h-4 w-4" /> },
];

function computeUpgradeCost(id: UpgradeId, level: number): number {
  const cfg = UPGRADE_CONFIGS[id];
  if (level >= cfg.maxLevel) return Infinity;
  return Math.round(cfg.baseCost * Math.pow(cfg.costMultiplier, level - 1));
}

export const ShopModal: React.FC<ShopModalProps> = ({
  open,
  requestedTab,
  tabTriggerKey,
  snapshot,
  onClose,
  onBuyUpgrade,
  onTriggerTurboSmelt,
  onToggleMusic,
  onToggleMute,
  onMusicVolumeChange,
  onSfxVolumeChange,
  onPreviewSfx,
  onUiClick,
  onSaveNow,
  onResetProgress,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(requestedTab ?? 'rover');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (open && requestedTab) {
      setActiveTab(requestedTab);
      setConfirmReset(false);
    }
  }, [open, requestedTab, tabTriggerKey]);

  if (!open) return null;

  const upgradeIds = (Object.keys(UPGRADE_CONFIGS) as UpgradeId[]).filter(
    (id) => UPGRADE_CONFIGS[id].category === activeTab,
  );

  const savedLabel = snapshot.lastSavedAt
    ? new Date(snapshot.lastSavedAt).toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Не сохранено';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700/70 bg-[#0F172A] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-wide text-white sm:text-xl">
              Ангар и центр переработки
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Доступно кредитов:{' '}
              <span className="font-display font-semibold text-amber-400 tabular-nums">
                {snapshot.credits.toLocaleString('ru-RU')} кр.
              </span>
              <span className="mx-2 text-slate-600" aria-hidden="true">
                ·
              </span>
              <span>
                Трюм: <strong className="text-cyan-300 tabular-nums">{snapshot.cargoUsed}</strong> /{' '}
                <span className="tabular-nums">{snapshot.cargoCapacity}</span>
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть магазин"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 bg-[#0B101A]/70 px-5 py-2.5">
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onUiClick();
                  setActiveTab(tab.id);
                  setConfirmReset(false);
                }}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="custom-scroll flex-1 overflow-y-auto p-5">
          {activeTab !== 'progress' ? (
            <div className="space-y-3">
              {upgradeIds.map((id) => {
                const cfg = UPGRADE_CONFIGS[id];
                const lvl = snapshot.upgrades[id];
                const isMax = lvl >= cfg.maxLevel;
                const cost = computeUpgradeCost(id, lvl);
                const canAfford = !isMax && snapshot.credits >= cost;

                return (
                  <div
                    key={id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#151F32] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="text-sm font-semibold text-white sm:text-base">{cfg.name}</h3>
                        <span className="text-xs text-slate-400 tabular-nums">
                          Ур. {lvl} / {cfg.maxLevel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{cfg.description}</p>
                      <div className="mt-2.5 flex items-center gap-3 text-xs">
                        <span className="text-slate-300">
                          Текущий: <strong className="text-cyan-300 tabular-nums">{cfg.formatStat(lvl)}</strong>
                        </span>
                        {!isMax && (
                          <>
                            <span className="text-slate-600" aria-hidden="true">
                              →
                            </span>
                            <span className="text-slate-300">
                              Следующий:{' '}
                              <strong className="text-amber-300 tabular-nums">{cfg.formatStat(lvl + 1)}</strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isMax ? (
                        <div className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 whitespace-nowrap">
                          <Check className="h-4 w-4" />
                          <span>Максимум</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyUpgrade(id)}
                          className={`inline-flex h-10 min-w-[140px] items-center justify-center rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition-colors ${
                            canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'cursor-not-allowed border border-slate-700 bg-slate-800/70 text-slate-500'
                          }`}
                        >
                          <span className="tabular-nums">Купить · {cost.toLocaleString('ru-RU')} кр.</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {activeTab === 'refinery' && (
                <div className="space-y-4 pt-1">
                  <div className="rounded-xl border border-amber-500/35 bg-[#151E31] p-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <h4 className="text-sm font-semibold text-white">Терминал станции «ОРИОН-9»</h4>
                        <p className="mt-1 text-xs text-slate-400">
                          {snapshot.isDocked
                            ? 'Ровер пристыкован — руда автоматически передаётся в плавильную камеру.'
                            : snapshot.refineryQueueCount > 0
                              ? `В переработке: ${snapshot.refineryQueueCount} ед. руды (${Math.round(snapshot.refineryProgress * 100)}%).`
                              : 'Подъедьте к жёлто-бирюзовой платформе базы или отправьте дронов.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!snapshot.isDocked && snapshot.refineryQueueCount === 0}
                        onClick={onTriggerTurboSmelt}
                        className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition-colors ${
                          snapshot.refineryTurboLeft > 0
                            ? 'border border-amber-400/60 bg-amber-500/20 text-amber-200'
                            : snapshot.isDocked || snapshot.refineryQueueCount > 0
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'cursor-not-allowed border border-slate-700 bg-slate-800/70 text-slate-500'
                        }`}
                      >
                        <Flame className="h-4 w-4" />
                        <span className="tabular-nums">
                          {snapshot.refineryTurboLeft > 0
                            ? `Турбо ×2.5 · ${snapshot.refineryTurboLeft.toFixed(1)}с`
                            : 'Запустить турбо-плавку'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#11192A] p-4">
                    <h4 className="text-xs font-semibold text-slate-300">Курс переработки и карта месторождений</h4>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {(Object.keys(ORE_CONFIGS) as OreType[]).map((type) => {
                        const ore = ORE_CONFIGS[type];
                        const mult = 1 + (snapshot.upgrades.refineryYield - 1) * 0.18;
                        const unitVal = Math.round(ore.baseValue * mult);
                        const inCargo = snapshot.cargo[type] ?? 0;
                        const unlocked = snapshot.upgrades.laserTier >= ore.tier;
                        return (
                          <div
                            key={type}
                            className="rounded-lg border border-slate-800 bg-[#151F32] p-3"
                          >
                            <div className="flex items-center justify-between gap-1 text-xs">
                              <span className="truncate font-semibold" style={{ color: ore.cssColor }}>
                                {ore.name}
                              </span>
                              <span className="shrink-0 text-slate-500 tabular-nums">
                                {ore.isRare ? `Редк. · Т${ore.tier}` : `Т${ore.tier}`}
                              </span>
                            </div>
                            <div className="mt-1.5 font-display text-sm font-bold text-amber-300 tabular-nums">
                              {unitVal} кр./ед.
                            </div>
                            <div className="mt-1 text-[11px] text-slate-400">{ore.zoneLabel}</div>
                            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                              В трюме: {inCargo} {!unlocked ? '· Лазер Т' + ore.tier : ''}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'drones' && (
                <div className="rounded-xl border border-cyan-500/30 bg-[#11192A] p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-sm font-semibold text-white">
                      Эскадрилья сопровождения · Модификация Тир {snapshot.droneTechTier}
                    </h4>
                    <span className="text-xs text-cyan-300 tabular-nums">
                      Активно: {snapshot.activeDroneCount} / 4
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Дроны следуют в строю за ровером, обходят скалы и колонны пещер, а при обнаружении руды ближайший свободный дрон вылетает на добычу. Класс лазера и мощность излучателя повышают техуровень всей эскадрильи.
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    <div className="rounded-lg border border-slate-800 bg-[#151F32] p-3">
                      <div className="text-[11px] text-slate-400">Техуровень модели</div>
                      <div className="mt-1 font-display text-sm font-bold text-cyan-300 tabular-nums">
                        Тир {snapshot.droneTechTier} / 4
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#151F32] p-3">
                      <div className="text-[11px] text-slate-400">Радиус сканирования</div>
                      <div className="mt-1 font-display text-sm font-bold text-white tabular-nums">
                        {Math.round(snapshot.droneWorkRange)} м
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#151F32] p-3">
                      <div className="text-[11px] text-slate-400">Скорость экстракции</div>
                      <div className="mt-1 font-display text-sm font-bold text-amber-300 tabular-nums">
                        ×{snapshot.droneMiningRate.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Audio Settings Block */}
              <div className="rounded-xl border border-slate-800 bg-[#151F32] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Аудиосистема</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Независимая регулировка фоновой Sci-Fi музыки и игровых эффектов.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleMusic}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        snapshot.musicEnabled
                          ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                          : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Music className="h-3.5 w-3.5" />
                      <span>{snapshot.musicEnabled ? 'Музыка: Вкл' : 'Музыка: Выкл'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleMute}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        snapshot.muted
                          ? 'border-red-500/45 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                          : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {snapshot.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      <span>{snapshot.muted ? 'Без звука' : 'Звук: Вкл'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#101829] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="orion-music-vol" className="font-medium text-slate-200">
                        Громкость музыки
                      </label>
                      <span className="font-display font-semibold text-cyan-300 tabular-nums">
                        {Math.round(snapshot.musicVolume * 100)}%
                      </span>
                    </div>
                    <input
                      id="orion-music-vol"
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(snapshot.musicVolume * 100)}
                      onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
                      className="mt-2.5 h-2 w-full cursor-pointer accent-cyan-400"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#101829] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="orion-sfx-vol" className="font-medium text-slate-200">
                        Громкость эффектов
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-semibold text-amber-300 tabular-nums">
                          {Math.round(snapshot.sfxVolume * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={onPreviewSfx}
                          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:border-amber-400/50 hover:text-white"
                        >
                          Тест
                        </button>
                      </div>
                    </div>
                    <input
                      id="orion-sfx-vol"
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(snapshot.sfxVolume * 100)}
                      onChange={(e) => onSfxVolumeChange(Number(e.target.value) / 100)}
                      onPointerUp={onPreviewSfx}
                      className="mt-2.5 h-2 w-full cursor-pointer accent-amber-400"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-[#151F32] p-4">
                  <div className="text-xs text-slate-400">Всего заработано</div>
                  <div className="mt-1 font-display text-lg font-bold text-amber-400 tabular-nums">
                    {snapshot.totalCreditsEarned.toLocaleString('ru-RU')} кр.
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#151F32] p-4">
                  <div className="text-xs text-slate-400">Разрушено жил</div>
                  <div className="mt-1 font-display text-lg font-bold text-cyan-300 tabular-nums">
                    {snapshot.totalMinedNodes}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#151F32] p-4">
                  <div className="text-xs text-slate-400">Переработано руды</div>
                  <div className="mt-1 font-display text-lg font-bold text-slate-100 tabular-nums">
                    {snapshot.totalOreRefined} ед.
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#151F32] p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      <span>Локальное сохранение</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Прогресс сохраняется автоматически каждые 5 секунд. Последнее сохранение: {savedLabel}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSaveNow}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
                  >
                    <Save className="h-4 w-4" />
                    <span>Сохранить сейчас</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-red-900/50 bg-[#191522] p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-sm font-semibold text-red-200">Сброс прогресса</div>
                    <p className="mt-1 text-xs text-slate-400">
                      Удалит накопленные кредиты, улучшения и флот дронов, вернув ровер на старт.
                    </p>
                  </div>
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Сбросить прогресс</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="h-10 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-300 hover:text-white"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onResetProgress();
                          setConfirmReset(false);
                        }}
                        className="h-10 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap"
                      >
                        Подтвердить сброс
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
