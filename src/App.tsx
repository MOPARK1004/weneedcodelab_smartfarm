import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CircuitModal } from './components/CircuitModal';
import { ControlDock } from './components/ControlDock';
import { SmartFarmCanvas } from './scene/SmartFarmCanvas';
import {
  HARDWARE_PARTS,
  INITIAL_STATE,
  getMoistureStatusLabel,
  refillTank,
  setManualMoisture,
  setManualPump,
  stepSmartFarm,
  togglePumpMode,
  type CameraPresetId,
  type HardwarePartId,
  type SmartFarmState,
} from './simulation/smartFarmLogic';

export default function App() {
  const [simState, setSimState] = useState<SmartFarmState>(INITIAL_STATE);
  const simStateRef = useRef<SmartFarmState>(INITIAL_STATE);
  const lastUiSyncRef = useRef<number>(0);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [cameraRequestToken, setCameraRequestToken] = useState(0);
  const [selectedPart, setSelectedPart] = useState<HardwarePartId | null>(null);
  const [circuitOpen, setCircuitOpen] = useState(false);

  const commitState = useCallback((next: SmartFarmState) => {
    simStateRef.current = next;
    setSimState(next);
  }, []);

  // Throttled simulation tick invoked by WebGL loop (max ~6Hz React UI sync)
  const handleTickSimulation = useCallback((dtSec: number) => {
    const next = stepSmartFarm(simStateRef.current, dtSec);
    simStateRef.current = next;
    const now = performance.now();
    if (now - lastUiSyncRef.current > 160) {
      lastUiSyncRef.current = now;
      setSimState(next);
    }
  }, []);

  // Keyboard shortcut 'H' toggles HUD dock visibility cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCircuitOpen(false);
        setSelectedPart(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleChangeMoisture = (val: number) => {
    commitState(setManualMoisture(simStateRef.current, val));
  };

  const handleChangePumpMode = (mode: 'auto' | 'manual') => {
    commitState(togglePumpMode(simStateRef.current, mode));
  };

  const handleToggleManualPump = () => {
    const cur = simStateRef.current;
    commitState(setManualPump(cur, !cur.pumpRunning));
  };

  const handleRefillTank = () => {
    commitState(refillTank(simStateRef.current));
  };

  const handleChangeEvapRate = (rate: number) => {
    commitState({ ...simStateRef.current, evaporationRate: rate });
  };

  const handleSelectCamera = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    setCameraRequestToken((t) => t + 1);
  };

  const selectedInfo = selectedPart ? HARDWARE_PARTS[selectedPart] : null;
  const isWaitingRead =
    simState.pumpMode === 'auto' && simState.programPhase === 'pump_wait' && simState.pumpTimerSec > 0;

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#e6dfd3] select-none"
      data-led-state={simState.ledState}
      data-pump-running={String(simState.pumpRunning)}
      data-program-phase={simState.programPhase}
    >
      {/* Full-viewport 3D Interactive Smart Farm Workbench */}
      <SmartFarmCanvas
        simStateRef={simStateRef}
        cameraPreset={cameraPreset}
        cameraRequestToken={cameraRequestToken}
        onSelectPart={setSelectedPart}
        onTickSimulation={handleTickSimulation}
      />

      {/* Minimal Top-Left Title & Unboxed Live Readout */}
      <header className="pointer-events-none fixed left-4 top-4 z-10 sm:left-5 sm:top-5">
        <h1 className="text-lg font-bold tracking-tight text-[#1a1f24] sm:text-xl">
          스마트팜 3D 시뮬레이터
        </h1>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#4e535b]">
          <span>Arduino Uno R3</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tech">
            message {simState.lastReadAo}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isWaitingRead
              ? `모터 2초 작동 · 센서 대기 (${simState.pumpTimerSec.toFixed(1)}초)`
              : getMoistureStatusLabel(simState.ledState)}
          </span>
          {simState.tankEmptyWarning && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#b82d25]">물탱크 부족 (보충 필요)</span>
            </>
          )}
        </p>
      </header>

      {/* Subtle Part Inspector Popover (appears only when user clicks a 3D hardware part) */}
      {selectedInfo && (
        <aside
          className="fixed right-4 top-4 z-20 w-[min(300px,calc(100vw-2rem))] rounded-xl border border-[#d6cfc2] bg-[#faf8f4]/96 p-4 text-[#1f2428] shadow-lg sm:right-5 sm:top-5"
          aria-label="선택된 부품 정보"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-[#18527d]">{selectedInfo.roleLabel}</p>
              <h2 className="text-sm font-bold text-[#181d22]">{selectedInfo.name}</h2>
              <p className="text-[11.5px] text-[#60656d]">{selectedInfo.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPart(null)}
              aria-label="부품 정보 닫기"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#5e636a] transition-colors hover:bg-[#ebe5da] hover:text-[#181d22]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[#383e45]">
            {selectedInfo.description}
          </p>
          <div className="mt-3 border-t border-[#e7e1d6] pt-2">
            <p className="text-[10.5px] font-semibold text-[#6a7078]">연결 핀</p>
            <p className="font-mono-tech mt-0.5 text-[11px] text-[#242a30]">
              {selectedInfo.pins.join(' · ')}
            </p>
          </div>
        </aside>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        state={simState}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onChangeMoisture={handleChangeMoisture}
        onChangePumpMode={handleChangePumpMode}
        onToggleManualPump={handleToggleManualPump}
        onRefillTank={handleRefillTank}
        onChangeEvapRate={handleChangeEvapRate}
        onSelectCamera={handleSelectCamera}
        activeCamera={cameraPreset}
        onOpenCircuit={() => setCircuitOpen(true)}
      />

      {/* Interactive Circuit Diagram & Copyable Arduino Code Modal */}
      <CircuitModal
        open={circuitOpen}
        onClose={() => setCircuitOpen(false)}
        state={simState}
      />
    </main>
  );
}
