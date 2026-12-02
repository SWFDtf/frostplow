import React from 'react';
import { TitleEmblemSvg } from './GameIcons';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  onStart: () => void;
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between safe-hud-inset sm:p-10"
      aria-label="Title screen"
    >
      {/* Top-left negative-space anchor leaving the central village & hero truck clear */}
      <div className="max-w-md pointer-events-auto">
        <div
          className="rounded-xl p-4 sm:p-6 border border-[#f5c258]/30 shadow-2xl"
          style={{ backgroundColor: 'rgba(20, 29, 43, 0.90)' }}
        >
          <TitleEmblemSvg />

          <p className="mt-3 text-xs sm:text-[15px] leading-relaxed text-[#dbe5f0]">
            Carve cozy alpine streets, trigger Thermal Nova blasts, buy village businesses, and grow your autonomous snowplow empire.
          </p>

          <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="px-6 py-3 rounded-lg font-semibold text-[15px] text-[#1a140a] bg-[#f5c258] hover:bg-[#fbd176] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5c258]"
            >
              Start Plowing
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </div>

      {/* Single flat, borderless control-hint line in bottom safe margin */}
      <div className="w-full flex justify-center">
        <p className="text-[11px] sm:text-sm font-medium tracking-wide text-[#f6f2ea] hud-stroke text-center">
          Thumbstick / Drag or WASD · Turbo · Thermal Nova · Tycoon HQ · Works Offline
        </p>
      </div>
    </div>
  );
}
