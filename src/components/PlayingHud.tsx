import React, { useState } from 'react';
import {
  AUTO_STORM_COST,
  HEAVY_RIG_COST,
  POWERUP_META,
  PROPERTY_DEFS,
  PROPERTY_ORDER,
  TRUCK_PAINTS,
  TRUCK_PAINT_ORDER,
  UPGRADE_DEFS,
  UPGRADE_ORDER,
  canPurchaseProperty,
  canPurchaseUpgrade,
  getFleetSpeedCost,
  getPropertyCost,
  getUpgradeCost,
  isUpgradeMaxed,
} from '../game/tycoonLogic';
import type {
  FloatingToast,
  HudSnapshot,
  PropertyId,
  TruckPaintId,
  UpgradeId,
  WorldPopupEvent,
} from '../game/types';
import {
  CoinIcon,
  PauseIcon,
  SnowflakeIcon,
  SoundIcon,
  UpgradeIcon,
  ZoomIcon,
} from './GameIcons';
import { TouchControls } from './TouchControls';

type DockTab = 'truck' | 'properties' | 'fleet' | 'contracts' | 'paint';

interface PlayingHudProps {
  hud: HudSnapshot;
  muted: boolean;
  dockOpen: boolean;
  touchMode: boolean;
  isFullscreen: boolean;
  toast: FloatingToast | null;
  popups: WorldPopupEvent[];
  onToggleDock: () => void;
  onToggleTouchMode: () => void;
  onToggleFullscreen: () => void;
  onTouchSteer: (screenX: number, screenY: number) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onBuyProperty: (id: PropertyId) => void;
  onBuyHeavyRig: () => void;
  onBuyFleetSpeed: () => void;
  onBuyAutoStorm: () => void;
  onClaimGoal: (goalId: string) => void;
  onSelectPaint: (id: TruckPaintId) => void;
  onCallNextStorm: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onCycleZoom: () => void;
  onTriggerTurbo: () => void;
  onTriggerNova: () => void;
}

export function PlayingHud({
  hud,
  muted,
  dockOpen,
  touchMode,
  isFullscreen,
  toast,
  popups,
  onToggleDock,
  onToggleTouchMode,
  onToggleFullscreen,
  onTouchSteer,
  onBuyUpgrade,
  onBuyProperty,
  onBuyHeavyRig,
  onBuyFleetSpeed,
  onBuyAutoStorm,
  onClaimGoal,
  onSelectPaint,
  onCallNextStorm,
  onToggleMute,
  onPause,
  onCycleZoom,
  onTriggerTurbo,
  onTriggerNova,
}: PlayingHudProps) {
  const [dockTab, setDockTab] = useState<DockTab>('truck');

  const contractPct = hud.activeContract
    ? Math.min(
        100,
        Math.round(
          (hud.activeContract.clearedCount /
            Math.max(1, Math.ceil(hud.activeContract.totalCount * 0.85))) *
            100,
        ),
      )
    : 100;

  const prestigeBonusPct = Math.round((hud.companyRank.prestigeMultiplier - 1) * 100);
  const fleetSpeedCost = getFleetSpeedCost(hud.fleet.fleetSpeed);
  const canBuyHeavyRig = hud.fleet.heavyRig < 1 && hud.coins >= HEAVY_RIG_COST;
  const canBuyFleetSpeed = hud.fleet.fleetSpeed < 4 && hud.coins >= fleetSpeedCost;
  const canBuyAutoStorm = !hud.fleet.autoStorm && hud.coins >= AUTO_STORM_COST;
  const miniPlowCost = getUpgradeCost('helpers', hud.upgrades.helpers);
  const miniPlowMaxed = isUpgradeMaxed('helpers', hud.upgrades.helpers);
  const canBuyMiniPlow = canPurchaseUpgrade(hud.coins, hud.upgrades, 'helpers');

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between safe-hud-inset sm:p-5">
      {/* Floating World-Projected Coin / Nova / Rescue Popups */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            className={`absolute animate-popup-float font-mono-num font-bold whitespace-nowrap hud-stroke ${
              p.tone === 'nova'
                ? 'text-lg sm:text-xl text-[#ffcf54]'
                : p.tone === 'vip'
                  ? 'text-lg text-[#7cf2b4]'
                  : p.tone === 'gold'
                    ? 'text-base text-[#f5c258]'
                    : 'text-sm text-[#fbf6ec]'
            }`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            {p.text}
          </div>
        ))}

        {/* Off-screen VIP Rescue directional compass tag */}
        {hud.vipMission && !hud.vipMission.onScreen && (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md border border-[#ffcf54]/70 text-[11px] font-bold font-mono-num text-[#1a140a] bg-[#f5c258] shadow-lg whitespace-nowrap"
            style={{
              left: `${hud.vipMission.screenX}%`,
              top: `${hud.vipMission.screenY}%`,
            }}
          >
            VIP +${hud.vipMission.reward} · {hud.vipMission.remaining}s
          </div>
        )}
      </div>

      {/* Android Dual-Thumb Touch Controls (Joystick + Turbo/Nova Pads) */}
      {touchMode && !dockOpen && (
        <TouchControls
          turboRatio={hud.turboRatio}
          novaCharge={hud.novaCharge}
          novaReady={hud.novaReady}
          onSteer={onTouchSteer}
          onTriggerTurbo={onTriggerTurbo}
          onTriggerNova={onTriggerNova}
        />
      )}

      {/* Top Row: Left Economy/Rank Cluster · Center Contract/VIP Plaque · Right Utility Controls */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Tycoon Bank, Passive $/s, Company Rank, Combo & Turbo */}
        <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 min-w-[196px] sm:min-w-[248px]">
          <div
            className="rounded-xl px-3 py-2 sm:px-4 sm:py-3 border border-[#f5c258]/30 shadow-lg"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.90)' }}
          >
            <div className="flex items-center justify-between gap-2.5 sm:gap-4">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <CoinIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
                <div>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#b7c7d9] uppercase">
                      Bank
                    </span>
                    <span
                      className={`text-[10px] sm:text-[11px] font-mono-num font-bold ${
                        hud.passiveIncomePerSec > 0
                          ? 'text-[#7cf2b4]'
                          : 'text-[#8ea1b5]'
                      }`}
                      data-testid="hud-passive"
                    >
                      +$
                      {hud.passiveIncomePerSec.toFixed(
                        hud.passiveIncomePerSec % 1 === 0 ? 0 : 1,
                      )}
                      /s
                    </span>
                  </div>
                  <div
                    className="text-xl sm:text-2xl leading-none font-bold font-mono-num text-[#fbf6ec]"
                    data-testid="hud-coins"
                  >
                    ${hud.coins.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#b7c7d9] uppercase">
                  Combo
                </div>
                <div
                  className={`text-lg sm:text-xl leading-none font-bold font-mono-num ${
                    hud.comboMultiplier >= 4
                      ? 'text-[#f5c258]'
                      : hud.comboMultiplier >= 2
                        ? 'text-[#9bd4f5]'
                        : 'text-[#dbe5f0]'
                  }`}
                  data-testid="hud-combo"
                >
                  {hud.comboMultiplier}x
                </div>
              </div>
            </div>

            {/* Company Rank & Prestige bonus */}
            <div
              className="mt-1 sm:mt-1.5 flex items-center justify-between gap-2 text-[10px] sm:text-[11px]"
              data-testid="hud-rank"
            >
              <span className="font-semibold text-[#f5c258] whitespace-nowrap">
                Rank {hud.companyRank.level} · {hud.companyRank.title}
              </span>
              {prestigeBonusPct > 0 && (
                <span className="font-mono-num text-[#7cf2b4] whitespace-nowrap">
                  +{prestigeBonusPct}%
                </span>
              )}
            </div>

            {/* Combo decay bar */}
            <div className="mt-1 sm:mt-1.5 h-1.5 w-full rounded-full bg-[#0f1724] overflow-hidden">
              <div
                className="h-full bg-[#f5c258] origin-left transition-transform duration-100"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, hud.comboRatio))})`,
                }}
              />
            </div>

            {/* Quiet unboxed metadata line */}
            <div className="mt-1.5 sm:mt-2 flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[#c5d4e4] font-mono-num">
              <span>Day {hud.stormDay}</span>
              <span aria-hidden="true">·</span>
              <span data-testid="hud-clear">{hud.clearPercent}%</span>
              <span aria-hidden="true">·</span>
              <span>Fleet {hud.helperCount}/4</span>
            </div>

            {/* Desktop Turbo Bar (hidden on narrow touch screens where circular TURBO pad is shown) */}
            <div className={`${touchMode ? 'hidden sm:flex' : 'flex'} mt-2 items-center gap-2`}>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerTurbo();
                }}
                className="text-[11px] font-semibold tracking-wide text-[#f5c258] hover:text-[#fbd176] cursor-pointer whitespace-nowrap"
                aria-label="Activate Turbo Boost"
              >
                Turbo [Space]
              </button>
              <div className="flex-1 h-1.5 rounded-full bg-[#0f1724] overflow-hidden">
                <div
                  className="h-full bg-[#f08b49] origin-left transition-transform duration-100"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, hud.turboRatio))})`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Mobile VIP compact chip (shown on narrow screens since center plaque hides below md) */}
          {hud.vipMission && (
            <div
              className="md:hidden rounded-lg px-2.5 py-1.5 border border-[#ffcf54]/60 shadow-lg flex items-center justify-between gap-2 text-[11px]"
              style={{ backgroundColor: 'rgba(66, 44, 16, 0.94)' }}
            >
              <span className="font-bold text-[#ffdf85] truncate">
                VIP: {hud.vipMission.title}
              </span>
              <span className="font-mono-num font-bold text-[#7cf2b4] shrink-0">
                +${hud.vipMission.reward} · {hud.vipMission.remaining}s
              </span>
            </div>
          )}

          {/* Active Power-Up or Blizzard Flurry compact strip */}
          {hud.activePowerUp && (
            <div
              className="rounded-lg px-3 py-1.5 sm:py-2 border border-[#ffcf54]/55 shadow-md"
              style={{ backgroundColor: 'rgba(30, 42, 61, 0.94)' }}
              data-testid="hud-powerup"
            >
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-[#ffcf54]">
                <span>{POWERUP_META[hud.activePowerUp.type].label}</span>
                <span className="font-mono-num">
                  {hud.activePowerUp.remaining.toFixed(1)}s
                </span>
              </div>
              <div className="mt-1 h-1 w-full rounded-full bg-[#0f1724] overflow-hidden">
                <div
                  className="h-full bg-[#ffcf54] origin-left transition-transform duration-100"
                  style={{
                    transform: `scaleX(${Math.max(
                      0,
                      Math.min(
                        1,
                        hud.activePowerUp.remaining / hud.activePowerUp.duration,
                      ),
                    )})`,
                  }}
                />
              </div>
            </div>
          )}

          {hud.blizzardActive && (
            <div
              className="rounded-lg px-2.5 py-1 border border-[#8fd3f4]/50 text-[11px] sm:text-xs font-semibold text-[#cbeeff] shadow-md"
              style={{ backgroundColor: 'rgba(20, 36, 56, 0.92)' }}
            >
              Alpine Flurry · Golden Drifts
            </div>
          )}
        </div>

        {/* Top-Center: Active Neighborhood Contract & Urgent VIP Rescue Plaque */}
        <div className="hidden md:flex flex-col items-center gap-1.5">
          <div
            className="flex flex-col items-center rounded-xl px-4 py-2 border border-[#f5c258]/25 shadow-lg max-w-sm"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.88)' }}
          >
            {hud.activeContract ? (
              <>
                <div className="flex items-center gap-2 text-xs text-[#c5d4e4]">
                  <SnowflakeIcon className="w-3.5 h-3.5 text-[#9bd4f5]" />
                  <span className="font-semibold text-[#fbf6ec]">
                    Contract: {hud.activeContract.title}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-[#f5c258]">
                    +${hud.activeContract.reward}
                  </span>
                </div>
                <div className="mt-1.5 w-52 h-1.5 rounded-full bg-[#0f1724] overflow-hidden">
                  <div
                    className="h-full bg-[#74c6e8] origin-left transition-transform duration-150"
                    style={{ transform: `scaleX(${contractPct / 100})` }}
                  />
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#f5c258]">
                <SnowflakeIcon className="w-3.5 h-3.5" />
                <span>All {hud.totalContracts} Village Contracts Cleared!</span>
              </div>
            )}
            <div className="mt-1 text-[11px] text-[#a9bbd0] font-mono-num">
              {hud.endlessMode
                ? `Endless Winter · Earned $${hud.totalEarned.toLocaleString()}`
                : hud.companyRank.nextThreshold
                  ? `Next Rank: $${hud.totalEarned.toLocaleString()} / $${hud.companyRank.nextThreshold.toLocaleString()}`
                  : `Tycoon Empire: $${hud.totalEarned.toLocaleString()}`}
            </div>
          </div>

          {/* Urgent VIP Rescue Callout Banner */}
          {hud.vipMission && (
            <div
              className="rounded-lg px-3.5 py-1.5 border border-[#ffcf54]/60 shadow-lg flex items-center gap-2 text-xs"
              style={{ backgroundColor: 'rgba(66, 44, 16, 0.94)' }}
              data-testid="hud-vip"
            >
              <span className="font-bold text-[#ffdf85]">
                VIP Rescue: {hud.vipMission.title}
              </span>
              <span aria-hidden="true" className="text-[#d4b06a]">·</span>
              <span className="font-mono-num font-bold text-[#7cf2b4]">
                +${hud.vipMission.reward}
              </span>
              <span aria-hidden="true" className="text-[#d4b06a]">·</span>
              <span className="font-mono-num text-[#fbf6ec]">
                {hud.vipMission.remaining}s
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Compact Square Utility Controls (Touch Pad, Fullscreen, Zoom, Mute, Pause) */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouchMode();
            }}
            aria-label={touchMode ? 'Hide touch controls' : 'Show touch controls'}
            title={touchMode ? 'Hide Touch Controls' : 'Show Touch Controls'}
            data-testid="hud-touch-toggle"
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              touchMode
                ? 'border-[#f5c258] text-[#f5c258]'
                : 'border-[#f5c258]/30 text-[#eef4fa] hover:bg-[#2a3b52]'
            }`}
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.88)' }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="6" width="20" height="12" rx="4" />
              <path d="M6 12h4" />
              <path d="M8 10v4" />
              <circle cx="15.5" cy="11" r="1" fill="currentColor" />
              <circle cx="18" cy="13" r="1" fill="currentColor" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="hidden sm:flex w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#f5c258]/30 items-center justify-center text-[#eef4fa] hover:bg-[#2a3b52] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.88)' }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {isFullscreen ? (
                <>
                  <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                  <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                  <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                  <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                </>
              ) : (
                <>
                  <path d="M3 8V5a2 2 0 0 1 2-2h3" />
                  <path d="M16 3h3a2 2 0 0 1 2 2v3" />
                  <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
                  <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
                </>
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleZoom();
            }}
            aria-label="Cycle camera zoom"
            title="Cycle Camera Zoom [Z]"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#f5c258]/30 flex items-center justify-center text-[#eef4fa] hover:bg-[#2a3b52] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.88)' }}
          >
            <ZoomIcon />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Unmute [M]' : 'Mute [M]'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#f5c258]/30 flex items-center justify-center text-[#eef4fa] hover:bg-[#2a3b52] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.88)' }}
          >
            <SoundIcon muted={muted} />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            title="Pause [P / Esc]"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#f5c258]/30 flex items-center justify-center text-[#eef4fa] hover:bg-[#2a3b52] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.88)' }}
          >
            <PauseIcon />
          </button>
        </div>
      </div>

      {/* Bottom Center: Transient Toast + Action Strip (Nova + Tycoon HQ + Storm) + Collapsible Dock */}
      <div className="relative z-30 flex flex-col items-center gap-2 w-full">
        {toast && (
          <div
            role="status"
            className="px-3.5 py-1.5 rounded-lg border border-[#f5c258]/40 text-xs sm:text-sm font-semibold text-[#fbf6ec] shadow-md text-center max-w-[90vw]"
            style={{
              backgroundColor:
                toast.tone === 'contract'
                  ? 'rgba(38, 79, 69, 0.94)'
                  : toast.tone === 'upgrade'
                    ? 'rgba(43, 62, 92, 0.94)'
                    : 'rgba(130, 84, 22, 0.94)',
            }}
          >
            {toast.text}
          </div>
        )}

        {/* Compact Bottom Action Strip: Thermal Nova (desktop) + Tycoon HQ Toggle + Next Storm */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          {!touchMode && (
            <button
              type="button"
              tabIndex={-1}
              disabled={!hud.novaReady}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerNova();
              }}
              data-testid="hud-nova-btn"
              className={`px-4 py-2 rounded-lg border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shadow-lg font-mono-num ${
                hud.novaReady
                  ? 'bg-[#f5c258] hover:bg-[#fbd176] border-[#ffe394] text-[#1a140a] cursor-pointer'
                  : 'border-[#33445a] text-[#b7c7d9] cursor-not-allowed'
              }`}
              style={
                hud.novaReady
                  ? undefined
                  : { backgroundColor: 'rgba(20, 29, 43, 0.90)' }
              }
            >
              {hud.novaReady
                ? 'Thermal Nova [E] READY'
                : `Thermal Nova ${hud.novaCharge}%`}
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            aria-expanded={dockOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDock();
            }}
            data-testid="hud-hq-btn"
            className="px-4 py-2.5 sm:py-2 rounded-lg border border-[#f5c258]/40 text-xs sm:text-sm font-semibold text-[#fbf6ec] hover:bg-[#2a3b52] transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shadow-lg"
            style={{ backgroundColor: 'rgba(20, 29, 43, 0.94)' }}
          >
            <span>
              {dockOpen
                ? touchMode
                  ? 'Close HQ'
                  : 'Hide Tycoon HQ [U]'
                : touchMode
                  ? 'Tycoon HQ'
                  : 'Tycoon HQ [U]'}
            </span>
            {hud.claimableGoalCount > 0 ? (
              <span className="font-mono-num text-[#7cf2b4]">
                · {hud.claimableGoalCount} Grant
              </span>
            ) : hud.affordableActionCount > 0 ? (
              <span className="font-mono-num text-[#f5c258]">
                · {hud.affordableActionCount} Ready
              </span>
            ) : null}
          </button>

          {hud.canCallNextStorm && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCallNextStorm();
              }}
              className="px-4 py-2.5 sm:py-2 rounded-lg bg-[#74c6e8] hover:bg-[#95d6f2] text-[#0e1c2b] text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-lg"
            >
              Storm Day {hud.stormDay + 1}
            </button>
          )}
        </div>

        {/* Collapsible Android-Scrollable Tycoon HQ Dock */}
        {dockOpen && (
          <div
            className="pointer-events-auto w-full max-w-[980px] max-h-[50vh] overflow-y-auto touch-pan-y rounded-xl p-3 border border-[#f5c258]/35 shadow-2xl"
            style={{ backgroundColor: 'rgba(18, 26, 39, 0.97)' }}
            aria-label="Snowplow Tycoon Headquarters"
            data-testid="tycoon-hq-dock"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div
                className="flex items-center gap-1 p-0.5 rounded-lg bg-[#101826] border border-[#2a394e] overflow-x-auto max-w-full"
                role="tablist"
                aria-label="Tycoon HQ sections"
              >
                {(
                  [
                    { id: 'truck', label: 'Truck' },
                    { id: 'properties', label: 'Properties' },
                    { id: 'fleet', label: 'Fleet' },
                    {
                      id: 'contracts',
                      label:
                        hud.claimableGoalCount > 0
                          ? `Contracts (${hud.claimableGoalCount})`
                          : 'Contracts',
                    },
                    { id: 'paint', label: 'Paint' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    tabIndex={-1}
                    aria-selected={dockTab === tab.id}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setDockTab(tab.id);
                    }}
                    className={`px-3 py-1.5 sm:py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      dockTab === tab.id
                        ? 'bg-[#2a3d56] text-[#fbf6ec]'
                        : 'text-[#9ab0c7] hover:text-[#fbf6ec]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] sm:text-xs text-[#a9bbd0] font-mono-num whitespace-nowrap">
                Earned ${hud.totalEarned.toLocaleString()} · Passive +$
                {hud.passiveIncomePerSec.toFixed(
                  hud.passiveIncomePerSec % 1 === 0 ? 0 : 1,
                )}
                /s
              </div>
            </div>

            {/* TAB 1: TRUCK UPGRADES */}
            {dockTab === 'truck' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {UPGRADE_ORDER.map((id) => {
                  const def = UPGRADE_DEFS[id];
                  const level = hud.upgrades[id];
                  const maxed = isUpgradeMaxed(id, level);
                  const cost = getUpgradeCost(id, level);
                  const affordable = canPurchaseUpgrade(
                    hud.coins,
                    hud.upgrades,
                    id,
                  );
                  const pipTotal = def.maxLevel - def.minLevel;
                  const pipFilled = level - def.minLevel;

                  return (
                    <button
                      key={id}
                      type="button"
                      tabIndex={-1}
                      disabled={!affordable}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onBuyUpgrade(id);
                      }}
                      className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                        affordable
                          ? 'border-[#f5c258]/60 bg-[#25354b] hover:bg-[#2e425e] cursor-pointer'
                          : 'border-[#33445a] bg-[#172233] opacity-75 cursor-not-allowed'
                      }`}
                      aria-label={`${def.name}, level ${level} of ${def.maxLevel}, ${
                        maxed ? 'maxed out' : `cost $${cost}`
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UpgradeIcon id={id} className="w-4 h-4 shrink-0" />
                            <span className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                              {def.name}
                            </span>
                          </div>
                          {!touchMode && (
                            <span className="text-[11px] font-mono-num text-[#9ab0c7] shrink-0">
                              [{def.keyHint}]
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-[11px] leading-snug text-[#b9cadc]">
                          {def.shortDesc}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 mb-1.5">
                          {Array.from({ length: pipTotal }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-1.5 flex-1 rounded-xs ${
                                idx < pipFilled ? 'bg-[#f5c258]' : 'bg-[#0e1622]'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-xs font-mono-num">
                          <span className="text-[#c5d4e4]">
                            Lv {level}/{def.maxLevel}
                          </span>
                          <span
                            className={`font-bold ${
                              maxed
                                ? 'text-[#74c6e8]'
                                : affordable
                                  ? 'text-[#f5c258]'
                                  : 'text-[#8ea1b5]'
                            }`}
                          >
                            {maxed ? 'MAX' : `$${cost}`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* TAB 2: VILLAGE PROPERTIES */}
            {dockTab === 'properties' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {PROPERTY_ORDER.map((propId) => {
                  const def = PROPERTY_DEFS[propId];
                  const level = hud.properties[propId];
                  const maxed = level >= def.maxLevel;
                  const cost = getPropertyCost(propId, level);
                  const affordable = canPurchaseProperty(
                    hud.coins,
                    hud.properties,
                    propId,
                  );
                  const zoneCleared = hud.contracts.some(
                    (c) => c.zone === def.zone && c.completed,
                  );

                  return (
                    <button
                      key={propId}
                      type="button"
                      tabIndex={-1}
                      disabled={!affordable}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onBuyProperty(propId);
                      }}
                      className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                        affordable
                          ? 'border-[#f5c258]/60 bg-[#25354b] hover:bg-[#2e425e] cursor-pointer'
                          : 'border-[#33445a] bg-[#172233] opacity-80 cursor-not-allowed'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                            {def.name}
                          </span>
                          <span className="text-[11px] font-mono-num text-[#7cf2b4] shrink-0">
                            {level > 0
                              ? `+$${Math.round(
                                  def.baseIncomePerSec *
                                    level *
                                    (zoneCleared ? 1.5 : 1),
                                )}/s`
                              : `+$${def.baseIncomePerSec}/s`}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[#b9cadc]">
                          {def.perkDesc}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1 mb-1.5">
                          {Array.from({ length: def.maxLevel }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-1.5 flex-1 rounded-xs ${
                                idx < level ? 'bg-[#7cf2b4]' : 'bg-[#0e1622]'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-xs font-mono-num">
                          <span className="text-[#c5d4e4]">
                            {level === 0
                              ? 'Unowned'
                              : zoneCleared
                                ? `Lv ${level}/3 · +50%`
                                : `Lv ${level}/3`}
                          </span>
                          <span
                            className={`font-bold ${
                              maxed
                                ? 'text-[#74c6e8]'
                                : affordable
                                  ? 'text-[#f5c258]'
                                  : 'text-[#8ea1b5]'
                            }`}
                          >
                            {maxed ? 'MAX' : level === 0 ? `Buy $${cost}` : `$${cost}`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* TAB 3: FLEET OPERATIONS */}
            {dockTab === 'fleet' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canBuyMiniPlow}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBuyUpgrade('helpers');
                  }}
                  className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                    canBuyMiniPlow
                      ? 'border-[#f5c258]/60 bg-[#25354b] hover:bg-[#2e425e] cursor-pointer'
                      : 'border-[#33445a] bg-[#172233] opacity-80 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                        Mini-Plow Helper
                      </span>
                      <span className="text-[11px] font-mono-num text-[#9ab0c7]">
                        0–3
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b9cadc]">
                      Autonomous mini-plow that clears village streets for you.
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num pt-1 border-t border-[#26364c]">
                    <span className="text-[#c5d4e4]">
                      Active {hud.fleet.miniPlows}/3
                    </span>
                    <span
                      className={`font-bold ${
                        miniPlowMaxed
                          ? 'text-[#74c6e8]'
                          : canBuyMiniPlow
                            ? 'text-[#f5c258]'
                            : 'text-[#8ea1b5]'
                      }`}
                    >
                      {miniPlowMaxed ? 'MAX' : `$${miniPlowCost}`}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canBuyHeavyRig}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBuyHeavyRig();
                  }}
                  className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                    canBuyHeavyRig
                      ? 'border-[#f5c258]/60 bg-[#25354b] hover:bg-[#2e425e] cursor-pointer'
                      : 'border-[#33445a] bg-[#172233] opacity-80 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                        Heavy Blower Rig
                      </span>
                      <span className="text-[11px] font-mono-num text-[#f5c258]">
                        2.5x Pay
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b9cadc]">
                      6-wheel flagship snow-blower with wide swath &amp; 2.5x earnings.
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num pt-1 border-t border-[#26364c]">
                    <span className="text-[#c5d4e4]">
                      {hud.fleet.heavyRig > 0 ? 'Deployed 1/1' : 'Hangar 0/1'}
                    </span>
                    <span
                      className={`font-bold ${
                        hud.fleet.heavyRig > 0
                          ? 'text-[#74c6e8]'
                          : canBuyHeavyRig
                            ? 'text-[#f5c258]'
                            : 'text-[#8ea1b5]'
                      }`}
                    >
                      {hud.fleet.heavyRig > 0 ? 'ACTIVE' : `$${HEAVY_RIG_COST}`}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canBuyFleetSpeed}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBuyFleetSpeed();
                  }}
                  className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                    canBuyFleetSpeed
                      ? 'border-[#f5c258]/60 bg-[#25354b] hover:bg-[#2e425e] cursor-pointer'
                      : 'border-[#33445a] bg-[#172233] opacity-80 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                        Fleet Speed Tune
                      </span>
                      <span className="text-[11px] font-mono-num text-[#7cf2b4]">
                        +24%/Lv
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b9cadc]">
                      Boosts driving speed of all Mini-Plows &amp; the Heavy Rig.
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num pt-1 border-t border-[#26364c]">
                    <span className="text-[#c5d4e4]">
                      Lv {hud.fleet.fleetSpeed}/4
                    </span>
                    <span
                      className={`font-bold ${
                        hud.fleet.fleetSpeed >= 4
                          ? 'text-[#74c6e8]'
                          : canBuyFleetSpeed
                            ? 'text-[#f5c258]'
                            : 'text-[#8ea1b5]'
                      }`}
                    >
                      {hud.fleet.fleetSpeed >= 4 ? 'MAX' : `$${fleetSpeedCost}`}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canBuyAutoStorm}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBuyAutoStorm();
                  }}
                  className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col justify-between gap-2 ${
                    canBuyAutoStorm
                      ? 'border-[#f5c258]/60 bg-[#25354b] hover:bg-[#2e425e] cursor-pointer'
                      : 'border-[#33445a] bg-[#172233] opacity-80 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                        Auto-Storm Radio
                      </span>
                      <span className="text-[11px] font-mono-num text-[#9bd4f5]">
                        Auto
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#b9cadc]">
                      Automatically calls the next storm day at 85% village clear.
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num pt-1 border-t border-[#26364c]">
                    <span className="text-[#c5d4e4]">
                      {hud.fleet.autoStorm ? 'Dispatching' : 'Manual'}
                    </span>
                    <span
                      className={`font-bold ${
                        hud.fleet.autoStorm
                          ? 'text-[#74c6e8]'
                          : canBuyAutoStorm
                            ? 'text-[#f5c258]'
                            : 'text-[#8ea1b5]'
                      }`}
                    >
                      {hud.fleet.autoStorm ? 'ACTIVE' : `$${AUTO_STORM_COST}`}
                    </span>
                  </div>
                </button>
              </div>
            )}

            {/* TAB 4: CONTRACTS & CLAIMABLE TYCOON GRANTS */}
            {dockTab === 'contracts' && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                  {hud.contracts.map((c) => {
                    const target = Math.max(1, Math.ceil(c.totalCount * 0.85));
                    const pct = Math.min(100, Math.round((c.clearedCount / target) * 100));
                    return (
                      <div
                        key={c.zone}
                        className="rounded-lg px-2.5 py-1.5 border border-[#2c3d52] bg-[#141e2e]"
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-semibold text-[#fbf6ec] truncate">
                            {c.title}
                          </span>
                          <span
                            className={`font-mono-num font-bold shrink-0 ${
                              c.completed ? 'text-[#7cf2b4]' : 'text-[#f5c258]'
                            }`}
                          >
                            {c.completed ? 'DONE' : `+$${c.reward}`}
                          </span>
                        </div>
                        <div className="mt-1 h-1 w-full rounded-full bg-[#0c131e] overflow-hidden">
                          <div
                            className={`h-full origin-left ${
                              c.completed ? 'bg-[#7cf2b4]' : 'bg-[#74c6e8]'
                            }`}
                            style={{ transform: `scaleX(${pct / 100})` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {hud.goals.map((g) => {
                    const canClaim = g.completed && !g.claimed;
                    return (
                      <div
                        key={g.id}
                        className={`rounded-lg px-2.5 py-2 border flex items-center justify-between gap-2 ${
                          canClaim
                            ? 'border-[#7cf2b4]/70 bg-[#1c3532]'
                            : 'border-[#2c3d52] bg-[#172233]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#fbf6ec] truncate">
                            {g.title}
                          </div>
                          <div className="text-[11px] font-mono-num text-[#a9bbd0]">
                            {g.current}/{g.target} · Grant +${g.reward}
                          </div>
                        </div>

                        {canClaim ? (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onClaimGoal(g.id);
                            }}
                            className="px-2.5 py-1 rounded-md bg-[#7cf2b4] hover:bg-[#9ef7c8] text-[#0c2119] text-xs font-bold font-mono-num cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Claim +${g.reward}
                          </button>
                        ) : (
                          <span
                            className={`text-[11px] font-mono-num font-bold shrink-0 ${
                              g.claimed ? 'text-[#74c6e8]' : 'text-[#8ea1b5]'
                            }`}
                          >
                            {g.claimed ? 'Claimed' : 'Active'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 5: GARAGE PAINT SHOP */}
            {dockTab === 'paint' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TRUCK_PAINT_ORDER.map((paintId) => {
                  const p = TRUCK_PAINTS[paintId];
                  const unlocked = hud.unlockedPaints.includes(paintId);
                  const equipped = hud.equippedPaint === paintId;
                  const canAfford = unlocked || hud.coins >= p.cost;

                  return (
                    <button
                      key={paintId}
                      type="button"
                      tabIndex={-1}
                      disabled={!canAfford}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectPaint(paintId);
                      }}
                      className={`text-left rounded-lg p-2.5 sm:p-3 border transition-colors flex items-center justify-between gap-2.5 ${
                        equipped
                          ? 'border-[#f5c258] bg-[#2a3d56] cursor-pointer'
                          : canAfford
                            ? 'border-[#3d526e] bg-[#1e2c40] hover:bg-[#263850] cursor-pointer'
                            : 'border-[#2c3c50] bg-[#151f2f] opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-6 h-6 rounded-md border border-white/25 shrink-0"
                          style={{ backgroundColor: p.swatch }}
                        />
                        <div>
                          <div className="text-xs font-bold text-[#fbf6ec] whitespace-nowrap">
                            {p.name}
                          </div>
                          <div className="text-[11px] font-mono-num text-[#b7c7d9]">
                            {equipped
                              ? 'Equipped'
                              : unlocked
                                ? 'Owned'
                                : `$${p.cost}`}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
