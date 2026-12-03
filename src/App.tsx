import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { ModalTab, ShopModal } from './components/ShopModal';
import { TouchControls } from './components/TouchControls';
import { GameEngine } from './game/GameEngine';
import { createDefaultSave } from './game/SaveManager';
import { HudSnapshot, UpgradeId } from './game/types';

function buildInitialSnapshot(): HudSnapshot {
  const def = createDefaultSave();
  return {
    credits: def.credits,
    totalCreditsEarned: def.totalCreditsEarned,
    totalMinedNodes: def.totalMinedNodes,
    totalOreRefined: def.totalOreRefined,
    cargo: { ...def.cargo },
    cargoUsed: 0,
    cargoCapacity: 12,
    speed: 0,
    maxSpeed: 14,
    boostEnergy: 1,
    isBoosting: false,
    isDocked: true,
    refineryQueueCount: 0,
    refineryProgress: 0,
    refineryTurboLeft: 0,
    upgrades: { ...def.upgrades },
    activeDroneCount: 0,
    droneTechTier: 1,
    droneWorkRange: 24,
    droneMiningRate: 0.72,
    targetNode: null,
    distanceToBase: 14,
    baseBearingAngle: 0,
    currentZoneName: 'База «ОРИОН-9»',
    muted: false,
    musicEnabled: true,
    musicVolume: 0.55,
    sfxVolume: 0.75,
    cameraPreset: 'standard',
    lastSavedAt: def.savedAt,
    notices: [],
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [snapshot, setSnapshot] = useState<HudSnapshot>(() => buildInitialSnapshot());
  const [shopOpen, setShopOpen] = useState(false);
  const [requestedTab, setRequestedTab] = useState<ModalTab>('rover');
  const [tabTriggerKey, setTabTriggerKey] = useState(0);
  const [zenMode, setZenMode] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  });

  const openModalOnTab = (tab: ModalTab) => {
    setRequestedTab(tab);
    setTabTriggerKey((k) => k + 1);
    setShopOpen(true);
  };

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new GameEngine(
      mountEl,
      (nextSnap) => setSnapshot(nextSnap),
      {
        onToggleShop: () => setShopOpen((prev) => !prev),
        onToggleZen: () => setZenMode((prev) => !prev),
        onOpenBase: () => openModalOnTab('refinery'),
      },
      (lost) => setContextLost(lost),
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleBuyUpgrade = (id: UpgradeId): boolean => {
    return engineRef.current?.purchaseUpgrade(id) ?? false;
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0B101A]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B101A]/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-slate-700 bg-[#151F32] p-6">
            <h2 className="font-display text-lg font-bold text-white">Восстановление 3D-контекста</h2>
            <p className="mt-2 text-xs text-slate-400">
              Графический драйвер приостановил WebGL-сессию. Подождите пару секунд или обновите вкладку.
            </p>
          </div>
        </div>
      )}

      <HudOverlay
        snapshot={snapshot}
        zenMode={zenMode}
        showTouchControls={showTouchControls}
        onToggleShop={() => {
          engineRef.current?.playUiClick();
          setShopOpen((prev) => !prev);
        }}
        onOpenRefineryTab={() => {
          engineRef.current?.playUiClick();
          openModalOnTab('refinery');
        }}
        onOpenAudioSettings={() => {
          engineRef.current?.playUiClick();
          openModalOnTab('progress');
        }}
        onTriggerTurboSmelt={() => engineRef.current?.triggerTurboSmelt()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onToggleMusic={() => engineRef.current?.toggleMusic()}
        onCycleCamera={() => engineRef.current?.cycleCameraPreset()}
        onToggleZen={() => {
          engineRef.current?.playUiClick();
          setZenMode((prev) => !prev);
        }}
        onToggleTouchControls={() => {
          engineRef.current?.playUiClick();
          setShowTouchControls((prev) => !prev);
        }}
      />

      {showTouchControls && !shopOpen && (
        <TouchControls
          onJoystickMove={(steer, throttle) => engineRef.current?.input.setJoystick(steer, throttle)}
          onMineChange={(active) => engineRef.current?.input.setTouchMine(active)}
          onBoostChange={(active) => engineRef.current?.input.setTouchBoost(active)}
          boostEnergy={snapshot.boostEnergy}
          canMine={Boolean(snapshot.targetNode && !snapshot.targetNode.lockedByTier)}
        />
      )}

      <ShopModal
        open={shopOpen}
        requestedTab={requestedTab}
        tabTriggerKey={tabTriggerKey}
        snapshot={snapshot}
        onClose={() => {
          engineRef.current?.playUiClick();
          setShopOpen(false);
        }}
        onBuyUpgrade={handleBuyUpgrade}
        onTriggerTurboSmelt={() => engineRef.current?.triggerTurboSmelt()}
        onToggleMusic={() => engineRef.current?.toggleMusic()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onMusicVolumeChange={(vol) => engineRef.current?.setMusicVolume(vol)}
        onSfxVolumeChange={(vol) => engineRef.current?.setSfxVolume(vol)}
        onPreviewSfx={() => engineRef.current?.previewSfx()}
        onUiClick={() => engineRef.current?.playUiClick()}
        onSaveNow={() => {
          engineRef.current?.playUiClick();
          engineRef.current?.saveProgress();
        }}
        onResetProgress={() => engineRef.current?.resetProgress()}
      />
    </div>
  );
}
