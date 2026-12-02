import React, { useRef, useState } from 'react';

interface TouchControlsProps {
  turboRatio: number;
  novaCharge: number;
  novaReady: boolean;
  onSteer: (screenX: number, screenY: number) => void;
  onTriggerTurbo: () => void;
  onTriggerNova: () => void;
}

const STICK_RADIUS = 44;
const DEADZONE = 0.12;

export function TouchControls({
  turboRatio,
  novaCharge,
  novaReady,
  onSteer,
  onTriggerTurbo,
  onTriggerNova,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, STICK_RADIUS);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    setKnob({ x: kx, y: ky, active: true });

    const mag = clamped / STICK_RADIUS;
    if (mag < DEADZONE) {
      onSteer(0, 0);
    } else {
      // screenX: +right, screenY: +up (invert browser clientY)
      const norm = (mag - DEADZONE) / (1 - DEADZONE);
      onSteer((kx / Math.max(1, clamped)) * norm, (-ky / Math.max(1, clamped)) * norm);
    }
  };

  const releaseStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onSteer(0, 0);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    releaseStick();
  };

  const turboPct = Math.round(Math.max(0, Math.min(1, turboRatio)) * 100);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-16 sm:px-6 sm:pb-18"
      data-testid="android-touch-controls"
    >
      {/* Left Thumb: 360° Analog Virtual Joystick */}
      <div
        ref={padRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        onLostPointerCapture={releaseStick}
        role="application"
        aria-label="Virtual snowplow steering joystick"
        data-testid="touch-joystick"
        className="pointer-events-auto relative w-[124px] h-[124px] rounded-full border-2 border-[#f5c258]/45 flex items-center justify-center shadow-xl touch-none"
        style={{ backgroundColor: 'rgba(18, 27, 41, 0.72)' }}
      >
        {/* Subtle cardinal direction ticks */}
        <span className="absolute top-2.5 w-1.5 h-1.5 rounded-full bg-[#f5c258]/45" />
        <span className="absolute bottom-2.5 w-1.5 h-1.5 rounded-full bg-[#f5c258]/45" />
        <span className="absolute left-2.5 w-1.5 h-1.5 rounded-full bg-[#f5c258]/45" />
        <span className="absolute right-2.5 w-1.5 h-1.5 rounded-full bg-[#f5c258]/45" />

        {/* Inner guide ring */}
        <div className="w-12 h-12 rounded-full border border-[#9bd4f5]/25 pointer-events-none" />

        {/* Analog thumb knob */}
        <div
          className={`absolute w-12 h-12 rounded-full border-2 shadow-lg pointer-events-none transition-transform duration-75 ${
            knob.active
              ? 'border-[#ffe394] bg-[#f5c258]'
              : 'border-[#f5c258]/80 bg-[#c83e31]'
          }`}
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Thumb: Tactile Action Buttons (Turbo + Thermal Nova) */}
      <div className="pointer-events-auto flex items-end gap-3 touch-none">
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onTriggerTurbo();
          }}
          aria-label="Turbo Boost"
          data-testid="touch-turbo-btn"
          className="relative w-[64px] h-[64px] rounded-full border-2 border-[#f08b49] flex flex-col items-center justify-center shadow-xl active:scale-95 transition-transform cursor-pointer touch-none"
          style={{ backgroundColor: 'rgba(26, 36, 52, 0.88)' }}
        >
          <span className="text-[11px] font-bold tracking-wide text-[#ffbe85] leading-none">
            TURBO
          </span>
          <span className="mt-1 text-[10px] font-mono-num font-bold text-[#fbf6ec] leading-none">
            {turboPct}%
          </span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          disabled={!novaReady}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            if (novaReady) onTriggerNova();
          }}
          aria-label="Thermal Nova Blast"
          data-testid="touch-nova-btn"
          className={`relative w-[72px] h-[72px] rounded-full border-2 flex flex-col items-center justify-center shadow-xl active:scale-95 transition-transform touch-none ${
            novaReady
              ? 'border-[#ffe69c] bg-[#f5c258] text-[#1a140a] cursor-pointer'
              : 'border-[#3c4f69] text-[#a9bbd0] cursor-not-allowed'
          }`}
          style={
            novaReady
              ? undefined
              : { backgroundColor: 'rgba(20, 29, 43, 0.88)' }
          }
        >
          <span className="text-xs font-bold tracking-wide leading-none">
            NOVA
          </span>
          <span className="mt-1 text-[11px] font-mono-num font-bold leading-none">
            {novaReady ? 'BLAST' : `${novaCharge}%`}
          </span>
        </button>
      </div>
    </div>
  );
}
