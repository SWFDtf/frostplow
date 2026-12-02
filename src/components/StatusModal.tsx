import React from 'react';
import type { HudSnapshot } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onContinueEndless: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({
  hud,
  onResume,
  onContinueEndless,
  onRestart,
  onReturnTitle,
}: StatusModalProps) {
  const isPaused = hud.phase === 'paused';
  const isMilestone = hud.phase === 'gameover';
  if (!isPaused && !isMilestone) return null;

  const mins = Math.floor(hud.elapsedSeconds / 60);
  const secs = hud.elapsedSeconds % 60;
  const timeText = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(11, 18, 29, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 sm:p-7 border border-[#f5c258]/40 shadow-2xl"
        style={{ backgroundColor: 'rgba(20, 29, 43, 0.96)' }}
      >
        <h2
          id="status-modal-title"
          className="font-display text-2xl sm:text-3xl font-bold text-[#fbf6ec]"
        >
          {isMilestone ? 'Grand Frost Tycoon' : 'Game Paused'}
        </h2>
        <div className="mt-1 text-xs font-semibold text-[#f5c258]">
          Rank {hud.companyRank.level} · {hud.companyRank.title} · Passive +$
          {hud.passiveIncomePerSec.toFixed(
            hud.passiveIncomePerSec % 1 === 0 ? 0 : 1,
          )}
          /s
        </div>
        <p className="mt-1.5 text-sm text-[#c5d4e4]">
          {isMilestone
            ? 'Your alpine snow-plowing empire reached Grand Frost Tycoon status. Keep expanding in Endless Mode or start a fresh winter.'
            : 'Take a cocoa break by the fire. Your fleet, village properties, and progress are auto-saved.'}
        </p>

        {/* Tabular stat tiles */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-lg p-3 bg-[#141e2e] border border-[#2d3e54]">
            <div className="text-[11px] uppercase tracking-wider text-[#9db1c7]">
              Earned
            </div>
            <div className="mt-1 text-lg font-bold font-mono-num text-[#f5c258]">
              ${hud.totalEarned.toLocaleString()}
            </div>
          </div>

          <div className="rounded-lg p-3 bg-[#141e2e] border border-[#2d3e54]">
            <div className="text-[11px] uppercase tracking-wider text-[#9db1c7]">
              Best Combo
            </div>
            <div className="mt-1 text-lg font-bold font-mono-num text-[#fbf6ec]">
              {hud.bestCombo}x
            </div>
          </div>

          <div className="rounded-lg p-3 bg-[#141e2e] border border-[#2d3e54]">
            <div className="text-[11px] uppercase tracking-wider text-[#9db1c7]">
              {isMilestone ? 'Time' : 'Cleared'}
            </div>
            <div className="mt-1 text-lg font-bold font-mono-num text-[#9bd4f5]">
              {isMilestone ? timeText : `${hud.clearPercent}%`}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="mt-6 flex flex-col gap-2.5">
          {isPaused ? (
            <>
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 px-4 rounded-lg font-semibold text-[#1a140a] bg-[#f5c258] hover:bg-[#fbd176] transition-colors cursor-pointer"
              >
                Resume Plowing
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="py-2.5 px-4 rounded-lg font-semibold text-sm text-[#eef4fa] bg-[#24344a] hover:bg-[#2f435e] transition-colors cursor-pointer"
                >
                  Restart Winter
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 px-4 rounded-lg font-semibold text-sm text-[#c5d4e4] bg-[#172233] hover:bg-[#223248] border border-[#2d3e54] transition-colors cursor-pointer"
                >
                  Title Screen
                </button>
              </div>
              <PWAInstallButton compact />
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onContinueEndless}
                className="w-full py-3 px-4 rounded-lg font-semibold text-[#1a140a] bg-[#f5c258] hover:bg-[#fbd176] transition-colors cursor-pointer"
              >
                Keep Plowing (Endless Mode)
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full py-2.5 px-4 rounded-lg font-semibold text-sm text-[#eef4fa] bg-[#24344a] hover:bg-[#2f435e] transition-colors cursor-pointer"
              >
                Start New Winter
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
