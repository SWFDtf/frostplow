import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PlayingHud } from './components/PlayingHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SnowPlowEngine } from './game/SnowPlowEngine';
import {
  TYCOON_MILESTONE_EARNED,
  UPGRADE_ORDER,
  createInitialFleet,
  createInitialProperties,
  createInitialUpgrades,
  getCompanyRank,
} from './game/tycoonLogic';
import type {
  FloatingToast,
  GamePhase,
  HudSnapshot,
  PropertyId,
  TruckPaintId,
  UpgradeId,
  WorldPopupEvent,
} from './game/types';

function detectInitialTouchMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('touch') === '1') return true;
  if (params.get('touch') === '0') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 820 ||
    window.innerHeight <= 520
  );
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  coins: 0,
  totalEarned: 0,
  passiveIncomePerSec: 0,
  companyRank: getCompanyRank(0),
  clearPercent: 0,
  stormDay: 1,
  dayMultiplier: 1,
  comboMultiplier: 1,
  comboStreak: 0,
  comboRatio: 0,
  turboRatio: 1,
  novaCharge: 35,
  novaReady: false,
  activePowerUp: null,
  vipMission: null,
  vipRescuesCompleted: 0,
  blizzardActive: false,
  unlockedPaints: ['crimson'],
  equippedPaint: 'crimson',
  upgrades: createInitialUpgrades(),
  properties: createInitialProperties(),
  fleet: createInitialFleet(),
  goals: [],
  claimableGoalCount: 0,
  affordableActionCount: 0,
  affordableUpgradeCount: 0,
  canCallNextStorm: false,
  contracts: [],
  activeContract: null,
  completedContracts: 0,
  totalContracts: 4,
  helperCount: 0,
  bestCombo: 1,
  totalTilesCleared: 0,
  elapsedSeconds: 0,
  endlessMode: false,
  milestoneTarget: TYCOON_MILESTONE_EARNED,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const [touchMode, setTouchMode] = useState<boolean>(detectInitialTouchMode);
  const touchOverrideRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<FloatingToast | null>(null);
  const [popups, setPopups] = useState<WorldPopupEvent[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Dynamically adapt touch controls when resizing into phone/tablet dimensions (unless user toggled manually)
  useEffect(() => {
    const syncTouchOnResize = () => {
      if (touchOverrideRef.current) return;
      setTouchMode(detectInitialTouchMode());
    };
    window.addEventListener('resize', syncTouchOnResize);
    return () => window.removeEventListener('resize', syncTouchOnResize);
  }, []);

  const showToast = useCallback(
    (text: string, tone: 'gold' | 'contract' | 'upgrade') => {
      const id = ++toastIdRef.current;
      setToast({ id, text, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 2600);
    },
    [],
  );

  const pushPopup = useCallback((popup: WorldPopupEvent) => {
    setPopups((prev) => [...prev.slice(-6), popup]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((item) => item.id !== popup.id));
    }, 1150);
  }, []);

  // Track Android / browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Mount Three.js engine once in isolated container ref
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    try {
      const engine = new SnowPlowEngine(
        mountEl,
        {
          onHudUpdate: (snapshot) => setHud(snapshot),
          onToast: showToast,
          onPopup: pushPopup,
          onPhaseChange: (phase: GamePhase) => {
            if (phase !== 'playing') {
              setDockOpen(false);
            }
          },
        },
        autostart,
      );
      engineRef.current = engine;
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'Unable to initialize 3D WebGL context.',
      );
    }

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [showToast, pushPopup]);

  // Global UI shortcuts (U Tycoon HQ dock, M mute, Z zoom, 1-5 buy truck upgrades)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === 'KeyM') {
        const nextMuted = engine.toggleMute();
        setMuted(nextMuted);
        return;
      }

      if (hud.phase !== 'playing') return;

      if (e.code === 'KeyU') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'KeyZ') {
        engine.cycleZoom();
      } else if (e.code.startsWith('Digit')) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        if (idx >= 0 && idx < UPGRADE_ORDER.length) {
          engine.buyUpgrade(UPGRADE_ORDER[idx]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase]);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handleBuyUpgrade = useCallback((id: UpgradeId) => {
    engineRef.current?.buyUpgrade(id);
  }, []);

  const handleBuyProperty = useCallback((id: PropertyId) => {
    engineRef.current?.buyProperty(id);
  }, []);

  const handleBuyHeavyRig = useCallback(() => {
    engineRef.current?.buyHeavyRig();
  }, []);

  const handleBuyFleetSpeed = useCallback(() => {
    engineRef.current?.buyFleetSpeed();
  }, []);

  const handleBuyAutoStorm = useCallback(() => {
    engineRef.current?.buyAutoStorm();
  }, []);

  const handleClaimGoal = useCallback((goalId: string) => {
    engineRef.current?.claimGoal(goalId);
  }, []);

  const handleSelectPaint = useCallback((id: TruckPaintId) => {
    engineRef.current?.selectPaint(id);
  }, []);

  const handleCallNextStorm = useCallback(() => {
    engineRef.current?.triggerNextStorm();
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleContinueEndless = useCallback(() => {
    engineRef.current?.continueEndless();
  }, []);

  const handleRestart = useCallback(() => {
    setDockOpen(false);
    engineRef.current?.restartGame();
  }, []);

  const handleReturnTitle = useCallback(() => {
    setDockOpen(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleCycleZoom = useCallback(() => {
    engineRef.current?.cycleZoom();
  }, []);

  const handleTriggerTurbo = useCallback(() => {
    engineRef.current?.triggerTurbo();
  }, []);

  const handleTriggerNova = useCallback(() => {
    engineRef.current?.triggerNovaBlast();
  }, []);

  const handleTouchSteer = useCallback((screenX: number, screenY: number) => {
    engineRef.current?.setTouchSteer(screenX, screenY);
  }, []);

  const handleToggleTouchMode = useCallback(() => {
    touchOverrideRef.current = true;
    setTouchMode((prev) => {
      if (prev) {
        engineRef.current?.setTouchSteer(0, 0);
      }
      return !prev;
    });
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in iframe previews
    }
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#1c2838]">
      {/* Isolated WebGL canvas container (never re-rendered by React HUD updates) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      <OfflineIndicator />

      {webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#182230]">
          <div className="max-w-md rounded-xl p-6 bg-[#223044] border border-[#f5c258]/30 text-center">
            <h1 className="font-display text-2xl font-bold text-[#fbf6ec]">
              WebGL Unavailable
            </h1>
            <p className="mt-2 text-sm text-[#c5d4e4]">{webglError}</p>
          </div>
        </div>
      )}

      {!webglError && hud.phase === 'title' && (
        <TitleOverlay onStart={handleStart} />
      )}

      {!webglError && hud.phase === 'playing' && (
        <PlayingHud
          hud={hud}
          muted={muted}
          dockOpen={dockOpen}
          touchMode={touchMode}
          isFullscreen={isFullscreen}
          toast={toast}
          popups={popups}
          onToggleDock={() => {
            engineRef.current?.setTouchSteer(0, 0);
            setDockOpen((prev) => !prev);
          }}
          onToggleTouchMode={handleToggleTouchMode}
          onToggleFullscreen={handleToggleFullscreen}
          onTouchSteer={handleTouchSteer}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyProperty={handleBuyProperty}
          onBuyHeavyRig={handleBuyHeavyRig}
          onBuyFleetSpeed={handleBuyFleetSpeed}
          onBuyAutoStorm={handleBuyAutoStorm}
          onClaimGoal={handleClaimGoal}
          onSelectPaint={handleSelectPaint}
          onCallNextStorm={handleCallNextStorm}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onCycleZoom={handleCycleZoom}
          onTriggerTurbo={handleTriggerTurbo}
          onTriggerNova={handleTriggerNova}
        />
      )}

      {!webglError && (hud.phase === 'paused' || hud.phase === 'gameover') && (
        <StatusModal
          hud={hud}
          onResume={handleResume}
          onContinueEndless={handleContinueEndless}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
