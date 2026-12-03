import React, { useRef, useState } from 'react';
import { Flame, Pickaxe } from 'lucide-react';

interface TouchControlsProps {
  onJoystickMove: (steer: number, throttle: number) => void;
  onMineChange: (active: boolean) => void;
  onBoostChange: (active: boolean) => void;
  boostEnergy: number;
  canMine: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onJoystickMove,
  onMineChange,
  onBoostChange,
  boostEnergy,
  canMine,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [mineActive, setMineActive] = useState(false);
  const [boostActive, setBoostActive] = useState(false);

  const maxRadius = 42;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    setKnobOffset({ x: dx, y: dy });
    const steer = dx / maxRadius;
    const throttle = -dy / maxRadius;
    onJoystickMove(steer, throttle);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex items-end justify-between px-4 sm:px-6">
      {/* Left Virtual Analog Joystick */}
      <div
        ref={padRef}
        role="application"
        aria-label="Джойстик движения ровера"
        className="pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border border-slate-600/50 bg-[#0F172A]/85 shadow-lg touch-none"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (activePointerId.current !== null) return;
          activePointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          e.preventDefault();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) {
            e.preventDefault();
            resetStick();
          }
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current === e.pointerId) {
            resetStick();
          }
        }}
      >
        <div className="pointer-events-none h-20 w-20 rounded-full border border-slate-700/70" />
        <div
          className="pointer-events-none absolute h-11 w-11 rounded-full border border-cyan-400/80 bg-cyan-500/25 shadow-md"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Action Touch Buttons */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          aria-label="Ускорение"
          className={`flex h-14 w-14 flex-col items-center justify-center rounded-xl border text-xs font-medium transition-colors touch-none ${
            boostActive
              ? 'border-amber-400 bg-amber-500/30 text-amber-200'
              : 'border-slate-600/60 bg-[#0F172A]/88 text-slate-200'
          }`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setBoostActive(true);
            onBoostChange(true);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            setBoostActive(false);
            onBoostChange(false);
          }}
          onPointerCancel={() => {
            setBoostActive(false);
            onBoostChange(false);
          }}
        >
          <Flame className="h-5 w-5 text-amber-400" />
          <span className="mt-0.5 tabular-nums text-[10px]">{Math.round(boostEnergy * 100)}%</span>
        </button>

        <button
          type="button"
          aria-label="Добывать руду"
          className={`flex h-16 w-16 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition-colors touch-none ${
            mineActive
              ? 'border-cyan-300 bg-cyan-500/35 text-white'
              : canMine
                ? 'border-cyan-500/80 bg-[#0F172A]/90 text-cyan-200'
                : 'border-slate-600/60 bg-[#0F172A]/88 text-slate-300'
          }`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setMineActive(true);
            onMineChange(true);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            setMineActive(false);
            onMineChange(false);
          }}
          onPointerCancel={() => {
            setMineActive(false);
            onMineChange(false);
          }}
        >
          <Pickaxe className="h-6 w-6 text-cyan-400" />
          <span className="mt-0.5 text-[11px]">Бурить</span>
        </button>
      </div>
    </div>
  );
};
