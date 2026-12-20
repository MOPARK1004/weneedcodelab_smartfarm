import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  Droplets,
  Power,
  RefreshCw,
} from 'lucide-react';
import {
  analogToMoisture,
  getMoistureStatusLabel,
  moistureToAnalog,
  type CameraPresetId,
  type SmartFarmState,
} from '../simulation/smartFarmLogic';

interface ControlDockProps {
  state: SmartFarmState;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChangeMoisture: (value: number) => void;
  onChangePumpMode: (mode: 'auto' | 'manual') => void;
  onToggleManualPump: () => void;
  onRefillTank: () => void;
  onChangeEvapRate: (rate: number) => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  activeCamera: CameraPresetId;
  onOpenCircuit: () => void;
}

const CAMERA_OPTIONS: { id: CameraPresetId; label: string }[] = [
  { id: 'overview', label: '전체' },
  { id: 'circuit', label: '회로' },
  { id: 'plant', label: '화분·호스' },
  { id: 'top', label: '상단' },
];

export function ControlDock({
  state,
  collapsed,
  onToggleCollapse,
  onChangeMoisture,
  onChangePumpMode,
  onToggleManualPump,
  onRefillTank,
  onChangeEvapRate,
  onSelectCamera,
  activeCamera,
  onOpenCircuit,
}: ControlDockProps) {
  const analogVal = moistureToAnalog(state.moisture);
  const statusLabel = getMoistureStatusLabel(state.ledState);

  const ledColorHex =
    state.ledState === 'red'
      ? '#d63930'
      : state.ledState === 'yellow'
        ? '#d49d15'
        : '#249448';

  const sliderGradient = `linear-gradient(to right, #d63930 0%, #d63930 2.9%, #e0b326 2.9%, #e0b326 65.1%, #2ea054 65.1%, #2ea054 100%)`;
  const isPumpWaiting =
    state.pumpMode === 'auto' && state.programPhase === 'pump_wait' && state.pumpTimerSec > 0;
  const isLoopWaiting =
    state.pumpMode === 'auto' && state.programPhase === 'loop_wait' && state.pumpTimerSec > 0;
  // 자동 모드에서 센서 대기(모터 2초/루프 2초) 중에는 신호등 LED와 슬라이더 위치가 어긋나지 않도록 마지막 측정값 표시
  const isReadingHeld = state.pumpMode === 'auto' && (isPumpWaiting || isLoopWaiting);
  const displayMoisture = isReadingHeld ? analogToMoisture(state.lastReadAo) : Math.round(state.moisture);
  const displayAo = isReadingHeld ? state.lastReadAo : analogVal;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3 sm:pb-4">
      {/* Collapse / Expand toggle button attached right on top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? '제어 패널 열기' : '제어 패널 숨기기'}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-lg rounded-b-sm border border-[#d6cfc2] bg-[#faf8f4]/96 px-3.5 py-1 text-[11.5px] font-semibold text-[#3c4148] shadow-sm transition-colors hover:bg-white hover:text-[#181c20] focus-visible:outline-2 focus-visible:outline-[#18527d]"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            컨트롤 열기
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            컨트롤 숨기기
          </>
        )}
      </button>

      {/* Main horizontal collapsible bottom dock (no backdrop-filter over WebGL) */}
      <div
        className={`pointer-events-auto w-full max-w-[900px] rounded-xl border border-[#d5cec0] bg-[#faf8f4]/96 px-4 py-3 text-[#1f2428] shadow-[0_10px_30px_rgba(30,24,16,0.14)] transition-all duration-200 ${
          collapsed ? 'pointer-events-none translate-y-[120%] opacity-0' : 'translate-y-0 opacity-100'
        }`}
        aria-hidden={collapsed}
      >
        <div className="flex flex-col gap-2.5">
          {/* Row 1: Generous Full-Width Soil Moisture Sensor & Quick Presets */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
            <div className="flex shrink-0 items-center justify-between gap-2.5 sm:w-[245px] sm:justify-start">
              <label
                htmlFor="soil-moisture-slider"
                className="whitespace-nowrap text-xs font-semibold text-[#23282e]"
              >
                토양 수분 (A1)
              </label>
              <div className="flex items-center gap-1.5 whitespace-nowrap text-[11.5px] text-[#555a61]">
                <span className="font-mono-tech font-semibold text-[#181d22]">
                  {displayMoisture}%
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className="font-mono-tech font-semibold text-[#18527d]"
                  title={
                    isReadingHeld
                      ? `센서 읽기 대기 중 (직전 측정값 AO ${state.lastReadAo})`
                      : `현재 측정값 AO ${displayAo}`
                  }
                >
                  AO {displayAo}
                </span>
              </div>
            </div>

            <input
              id="soil-moisture-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              disabled={isPumpWaiting}
              value={displayMoisture}
              onChange={(e) => onChangeMoisture(Number(e.target.value))}
              style={{ background: sliderGradient }}
              className={`farm-slider min-w-[140px] flex-1 ${
                isPumpWaiting ? 'cursor-not-allowed opacity-70' : ''
              }`}
            />

            <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
              <span
                className="whitespace-nowrap text-[11.5px] font-semibold"
                style={{ color: ledColorHex }}
              >
                {isPumpWaiting ? `건조 · 센서 대기 (${state.pumpTimerSec.toFixed(1)}초)` : statusLabel}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isPumpWaiting}
                  onClick={() => onChangeMoisture(1)}
                  title="AO 1015 (1000 초과: 빨강 + 모터 2초)"
                  className="whitespace-nowrap rounded-md border border-[#e3ddd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#b52d25] transition-colors hover:bg-[#fdf1f0] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  건조
                </button>
                <button
                  type="button"
                  disabled={isPumpWaiting}
                  onClick={() => onChangeMoisture(35)}
                  title="AO 742 (501~1000: 노랑 + 정지)"
                  className="whitespace-nowrap rounded-md border border-[#e3ddd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#996d08] transition-colors hover:bg-[#fcf8e8] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  적정
                </button>
                <button
                  type="button"
                  disabled={isPumpWaiting}
                  onClick={() => onChangeMoisture(82)}
                  title="AO 365 (500 이하: 초록 + 정지)"
                  className="whitespace-nowrap rounded-md border border-[#e3ddd2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1e783d] transition-colors hover:bg-[#eff9f2] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  충분
                </button>
              </div>
            </div>
          </div>

          <div className="h-px w-full bg-[#e6e0d5]" aria-hidden="true" />

          {/* Row 2: Pump Mode, Tank Refill, Evap Speed, Camera Presets & Circuit Modal */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {/* Left cluster: Pump + Tank + Evap */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg bg-[#eae4d8] p-0.5">
                <button
                  type="button"
                  onClick={() => onChangePumpMode('auto')}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                    state.pumpMode === 'auto'
                      ? 'bg-white text-[#1a1f24] shadow-sm'
                      : 'text-[#5b6068] hover:text-[#1a1f24]'
                  }`}
                >
                  자동 급수
                </button>
                <button
                  type="button"
                  onClick={() => onChangePumpMode('manual')}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                    state.pumpMode === 'manual'
                      ? 'bg-white text-[#1a1f24] shadow-sm'
                      : 'text-[#5b6068] hover:text-[#1a1f24]'
                  }`}
                >
                  수동
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleManualPump}
                aria-pressed={state.pumpRunning}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                  state.pumpRunning
                    ? 'bg-[#1a6fb3] text-white hover:bg-[#145c96]'
                    : 'border border-[#d5cec0] bg-white text-[#2f353b] hover:bg-[#f2eee7]'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {state.pumpRunning
                  ? isPumpWaiting
                    ? `펌프 ON (${state.pumpTimerSec.toFixed(1)}초)`
                    : '펌프 ON'
                  : isLoopWaiting
                    ? `펌프 OFF · 대기 ${state.pumpTimerSec.toFixed(1)}초`
                    : '펌프 OFF'}
              </button>

              <div className="mx-0.5 hidden h-5 w-px bg-[#dfd9ce] sm:block" aria-hidden="true" />

              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-1 whitespace-nowrap text-[11.5px] text-[#3a4046]">
                  <Droplets className="h-3.5 w-3.5 text-[#1a6fb3]" />
                  <span className="font-mono-tech font-semibold">
                    {Math.round(state.waterLevel)}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRefillTank}
                  aria-label="물탱크 보충"
                  className="flex items-center gap-1 whitespace-nowrap rounded-md border border-[#d5cec0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f567f] transition-colors hover:bg-[#edf5fb]"
                >
                  <RefreshCw className="h-3 w-3" />
                  물 보충
                </button>
              </div>

              <select
                aria-label="토양 건조 속도"
                value={state.evaporationRate}
                onChange={(e) => onChangeEvapRate(Number(e.target.value))}
                className="rounded-md border border-[#d5cec0] bg-white px-2 py-1 text-[11px] font-medium text-[#2f353b] outline-none focus-visible:border-[#18527d]"
              >
                <option value={0}>증발 정지</option>
                <option value={1}>보통 (1×)</option>
                <option value={3}>빠름 (3×)</option>
              </select>
            </div>

            {/* Right cluster: Camera Presets + Circuit/Code button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <Camera className="mr-0.5 h-3.5 w-3.5 shrink-0 text-[#686d75]" aria-hidden="true" />
                {CAMERA_OPTIONS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onSelectCamera(cam.id)}
                    className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      activeCamera === cam.id
                        ? 'bg-[#1f2428] text-white'
                        : 'text-[#4c5158] hover:bg-[#ece6db] hover:text-[#1a1f24]'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenCircuit}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#184e75] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#123c5b]"
              >
                <Cpu className="h-3.5 w-3.5" />
                회로도 · 코드
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
