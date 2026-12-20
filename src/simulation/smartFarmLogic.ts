export type LedState = 'red' | 'yellow' | 'green';

export type PumpMode = 'auto' | 'manual';

export type HardwarePartId =
  | 'arduino'
  | 'battery'
  | 'traffic-light'
  | 'motor-driver'
  | 'moisture-module'
  | 'moisture-probe'
  | 'water-tank'
  | 'water-pump'
  | 'plant-pot';

export type CameraPresetId = 'overview' | 'circuit' | 'plant' | 'top';

export type ProgramPhase = 'pump_wait' | 'loop_wait';

export interface SmartFarmState {
  moisture: number; // 0..100 (%) physical soil moisture
  waterLevel: number; // 0..100 (%)
  dryThreshold: number; // derived % for AO=1000
  wetThreshold: number; // derived % for AO=500
  pumpMode: PumpMode;
  manualPumpOn: boolean;
  pumpRunning: boolean;
  ledState: LedState;
  evaporationRate: number; // 0 (paused), 1 (normal), 3 (fast)
  totalWateredMl: number;
  elapsedSec: number;
  tankEmptyWarning: boolean;
  autoWaterLatch: boolean;
  pumpTimerSec: number; // remaining seconds in current blocking wait (pump_wait or loop_wait)
  programPhase: ProgramPhase; // 'pump_wait': 모터 2초 작동 중 센서 읽기 대기, 'loop_wait': 루프 끝 2초 측정 대기
  lastReadAo: number; // 아두이노가 직전에 읽은 A1 값 (대기 중에는 갱신되지 않음)
}

export interface WiringConnection {
  id: string;
  fromBoard: string;
  fromPin: string;
  toBoard: string;
  toPin: string;
  colorName: string;
  hex: string;
  purpose: string;
}

export interface HardwarePartInfo {
  id: HardwarePartId;
  name: string;
  subtitle: string;
  description: string;
  pins: string[];
  roleLabel: string;
}

export const DRY_AO_THRESHOLD = 1000; // A1 > 1000 -> 빨강 (건조)
export const OPTIMAL_AO_THRESHOLD = 500; // A1 > 500 -> 노랑 (적정), 그 외 -> 초록 (충분)
export const PUMP_BURST_DURATION_SEC = 2.0; // 모터 작동 후 2초 기다리기
export const LOOP_WAIT_DURATION_SEC = 2.0; // 계속 반복하기 마지막 2초 기다리기

export function analogToMoisture(analogValue: number): number {
  const clamped = Math.max(220, Math.min(1023, analogValue));
  return Math.round(((1023 - clamped) / (1023 - 220)) * 100);
}

// Slider/display thresholds corresponding to AO=1000 and AO=500
export const DRY_MOISTURE_PCT = ((1023 - DRY_AO_THRESHOLD) / (1023 - 220)) * 100; // ~2.86%
export const OPTIMAL_MOISTURE_PCT = ((1023 - OPTIMAL_AO_THRESHOLD) / (1023 - 220)) * 100; // ~65.13%

export const INITIAL_STATE: SmartFarmState = {
  moisture: 35, // AO ≈ 742 (적정 수분, Yellow LED matching prototype photo)
  waterLevel: 78,
  dryThreshold: Math.round(DRY_MOISTURE_PCT),
  wetThreshold: Math.round(OPTIMAL_MOISTURE_PCT),
  pumpMode: 'auto',
  manualPumpOn: false,
  pumpRunning: false,
  ledState: 'yellow',
  evaporationRate: 1,
  totalWateredMl: 0,
  elapsedSec: 0,
  tankEmptyWarning: false,
  autoWaterLatch: false,
  pumpTimerSec: LOOP_WAIT_DURATION_SEC,
  programPhase: 'loop_wait',
  lastReadAo: 742,
};

/**
 * Converts moisture percentage (0..100%) to FC-28 10-bit analogRead value.
 * In real FC-28 probes, completely dry air/soil reads ~1023 (high resistance)
 * and submerged/wet soil reads ~220 (low resistance).
 */
export function moistureToAnalog(moisture: number): number {
  const clamped = Math.max(0, Math.min(100, moisture));
  return Math.round(1023 - (clamped / 100) * (1023 - 220));
}

export function getAnalogVoltage(analogValue: number): number {
  const clamped = Math.max(0, Math.min(1023, analogValue));
  return Number(((clamped / 1023) * 5.0).toFixed(2));
}

/**
 * Determines traffic light state strictly from FC-28 AO value matching block code:
 * - AO > 1000 : 건조 (red)
 * - AO > 500  : 적정 (yellow)
 * - else      : 충분 (green)
 */
export function computeLedStateFromAo(ao: number): LedState {
  if (ao > DRY_AO_THRESHOLD) return 'red';
  if (ao > OPTIMAL_AO_THRESHOLD) return 'yellow';
  return 'green';
}

export function computeLedState(
  moisture: number,
  _dryThreshold?: number,
  _wetThreshold?: number,
): LedState {
  return computeLedStateFromAo(moistureToAnalog(moisture));
}

export function getMoistureStatusLabel(ledState: LedState): string {
  switch (ledState) {
    case 'red':
      return '건조 (급수 필요)';
    case 'yellow':
      return '적정 수분';
    case 'green':
      return '충분한 수분';
  }
}

/**
 * Executes one cycle of the user's mBlock "계속 반복하기" block immediately:
 *  1. Read analogRead(A1) -> store in lastReadAo
 *  2. If > 1000: LED red, motor ON, wait 2s (no sensor reading during wait)
 *  3. Else if > 500: LED yellow, motor OFF, wait 2s (loop end delay)
 *  4. Else: LED green, motor OFF, wait 2s (loop end delay)
 */
export function runArduinoReadCycle(state: SmartFarmState): SmartFarmState {
  const readAo = moistureToAnalog(state.moisture);
  const ledState = computeLedStateFromAo(readAo);
  const hasWater = state.waterLevel > 0.5;

  if (readAo > DRY_AO_THRESHOLD) {
    return {
      ...state,
      lastReadAo: readAo,
      ledState: 'red',
      programPhase: 'pump_wait',
      pumpTimerSec: PUMP_BURST_DURATION_SEC,
      pumpRunning: hasWater,
      autoWaterLatch: hasWater,
      tankEmptyWarning: !hasWater,
    };
  }

  return {
    ...state,
    lastReadAo: readAo,
    ledState,
    programPhase: 'loop_wait',
    pumpTimerSec: LOOP_WAIT_DURATION_SEC,
    pumpRunning: false,
    autoWaterLatch: false,
    tankEmptyWarning: !hasWater,
  };
}

export function evaluateActuators(
  prev: SmartFarmState,
): Pick<SmartFarmState, 'ledState' | 'pumpRunning' | 'tankEmptyWarning' | 'autoWaterLatch'> {
  const ledState =
    prev.pumpMode === 'auto' ? computeLedStateFromAo(prev.lastReadAo) : computeLedState(prev.moisture);
  const hasWater = prev.waterLevel > 0.5;
  const autoActive =
    prev.pumpMode === 'auto' && prev.programPhase === 'pump_wait' && prev.pumpTimerSec > 0;
  const wantsPump = prev.pumpMode === 'auto' ? autoActive : prev.manualPumpOn;
  const pumpRunning = wantsPump && hasWater;
  const tankEmptyWarning = !hasWater;

  return { ledState, pumpRunning, tankEmptyWarning, autoWaterLatch: autoActive && hasWater };
}

export function stepSmartFarm(state: SmartFarmState, dtSec: number): SmartFarmState {
  const safeDt = Math.max(0, Math.min(0.25, dtSec));
  if (safeDt === 0) return state;

  const evalBefore = evaluateActuators(state);
  let moisture = state.moisture;
  let waterLevel = state.waterLevel;
  let totalWateredMl = state.totalWateredMl;
  let pumpTimerSec = state.pumpTimerSec;
  let programPhase: ProgramPhase = state.programPhase;
  let lastReadAo = state.lastReadAo;
  let ledState = evalBefore.ledState;

  // Gentle soil evaporation based on user speed multiplier (0 = paused, 1 = realistic demo, 3 = fast)
  const evapPerSec = state.evaporationRate * 1.15;
  moisture -= evapPerSec * safeDt;

  // Active watering pump transfers water from tank to soil
  if (evalBefore.pumpRunning) {
    const soilGainPerSec = 10.5; // % per second when pump runs
    const tankDrainPerSec = 2.8; // % per second of reservoir capacity
    const flowMlPerSec = 14; // mL/s typical mini 5V submersible pump

    moisture += soilGainPerSec * safeDt;
    waterLevel -= tankDrainPerSec * safeDt;
    totalWateredMl += flowMlPerSec * safeDt;
  }

  moisture = Math.max(0, Math.min(100, moisture));
  waterLevel = Math.max(0, Math.min(100, waterLevel));

  // Blocking block-code timer progression (does NOT read sensor during wait!)
  if (state.pumpMode === 'auto') {
    const remaining = pumpTimerSec - safeDt;
    if (remaining > 1e-6) {
      pumpTimerSec = remaining;
    } else if (programPhase === 'pump_wait') {
      // Finished "모터_작동 -> 2초 기다리기" -> execute "모터_정지" -> enter loop-end "2초 기다리기"
      pumpTimerSec = LOOP_WAIT_DURATION_SEC;
      programPhase = 'loop_wait';
    } else {
      // Finished loop-end "2초 기다리기" -> read A1 sensor again at top of "계속 반복하기"
      const readState = runArduinoReadCycle({
        ...state,
        moisture,
        waterLevel,
        totalWateredMl,
        elapsedSec: state.elapsedSec + safeDt,
      });
      return readState;
    }
  } else {
    lastReadAo = moistureToAnalog(moisture);
    ledState = computeLedStateFromAo(lastReadAo);
  }

  const updatedBase: SmartFarmState = {
    ...state,
    moisture,
    waterLevel,
    totalWateredMl,
    elapsedSec: state.elapsedSec + safeDt,
    pumpTimerSec,
    programPhase,
    lastReadAo,
    ledState,
  };

  const evalAfter = evaluateActuators(updatedBase);
  return {
    ...updatedBase,
    ledState: evalAfter.ledState,
    pumpRunning: evalAfter.pumpRunning,
    tankEmptyWarning: evalAfter.tankEmptyWarning,
    autoWaterLatch: evalAfter.autoWaterLatch,
  };
}

export function setManualMoisture(state: SmartFarmState, moisture: number): SmartFarmState {
  const clamped = Math.max(0, Math.min(100, moisture));
  const updatedPhysical: SmartFarmState = {
    ...state,
    moisture: clamped,
  };

  // While the motor is running its blocking 2s wait (pump_wait), sensor reads MUST wait!
  // Do NOT update lastReadAo or interrupt the 2s motor run.
  if (state.pumpMode === 'auto' && state.programPhase === 'pump_wait' && state.pumpTimerSec > 0) {
    const evalKeep = evaluateActuators(updatedPhysical);
    return { ...updatedPhysical, ...evalKeep };
  }

  // Otherwise, perform a fresh sensor read only if in manual mode or idle loop_wait (so presets respond cleanly)
  if (state.pumpMode === 'auto') {
    return runArduinoReadCycle(updatedPhysical);
  }

  const liveAo = moistureToAnalog(clamped);
  const next: SmartFarmState = { ...updatedPhysical, lastReadAo: liveAo };
  const evalNext = evaluateActuators(next);
  return { ...next, ...evalNext };
}

export function setThresholds(
  state: SmartFarmState,
  dryThreshold: number,
  wetThreshold: number,
): SmartFarmState {
  const safeDry = Math.max(0, Math.min(60, Math.round(dryThreshold)));
  const safeWet = Math.max(safeDry + 15, Math.min(95, Math.round(wetThreshold)));
  const next: SmartFarmState = {
    ...state,
    dryThreshold: safeDry,
    wetThreshold: safeWet,
  };
  const evalNext = evaluateActuators(next);
  return { ...next, ...evalNext };
}

export function refillTank(state: SmartFarmState): SmartFarmState {
  const next: SmartFarmState = {
    ...state,
    waterLevel: 100,
  };
  const evalNext = evaluateActuators(next);
  return { ...next, ...evalNext };
}

export function togglePumpMode(state: SmartFarmState, mode: PumpMode): SmartFarmState {
  if (mode === 'auto') {
    return runArduinoReadCycle({
      ...state,
      pumpMode: 'auto',
      manualPumpOn: false,
    });
  }
  const next: SmartFarmState = {
    ...state,
    pumpMode: 'manual',
    manualPumpOn: state.pumpRunning,
    pumpTimerSec: 0,
    programPhase: 'loop_wait',
    lastReadAo: moistureToAnalog(state.moisture),
  };
  const evalNext = evaluateActuators(next);
  return { ...next, ...evalNext };
}

export function setManualPump(state: SmartFarmState, on: boolean): SmartFarmState {
  const next: SmartFarmState = {
    ...state,
    pumpMode: 'manual',
    manualPumpOn: on,
    pumpTimerSec: 0,
    programPhase: 'loop_wait',
    lastReadAo: moistureToAnalog(state.moisture),
  };
  const evalNext = evaluateActuators(next);
  return { ...next, ...evalNext };
}

export const WIRING_CONNECTIONS: WiringConnection[] = [
  {
    id: 'led-r',
    fromBoard: 'Arduino Uno',
    fromPin: 'D13',
    toBoard: '신호등 LED',
    toPin: 'R',
    colorName: '빨강',
    hex: '#d93a32',
    purpose: '건조 경고 적색 LED 출력',
  },
  {
    id: 'led-y',
    fromBoard: 'Arduino Uno',
    fromPin: 'D12',
    toBoard: '신호등 LED',
    toPin: 'Y',
    colorName: '노랑',
    hex: '#e0b326',
    purpose: '적정 수분 황색 LED 출력',
  },
  {
    id: 'led-g',
    fromBoard: 'Arduino Uno',
    fromPin: 'D11',
    toBoard: '신호등 LED',
    toPin: 'G',
    colorName: '초록',
    hex: '#2ea054',
    purpose: '충분 수분 녹색 LED 출력',
  },
  {
    id: 'led-gnd',
    fromBoard: 'Arduino Uno',
    fromPin: 'GND (상단)',
    toBoard: '신호등 LED',
    toPin: 'GND',
    colorName: '검정',
    hex: '#1c2430',
    purpose: 'LED 공통 접지',
  },
  {
    id: 'drv-a1a',
    fromBoard: 'Arduino Uno',
    fromPin: 'D5 (~)',
    toBoard: 'L9110S 드라이버',
    toPin: 'A-1A',
    colorName: '노랑',
    hex: '#d8b428',
    purpose: '펌프 모터 정방향 PWM 제어',
  },
  {
    id: 'drv-a1b',
    fromBoard: 'Arduino Uno',
    fromPin: 'D6 (~)',
    toBoard: 'L9110S 드라이버',
    toPin: 'A-1B',
    colorName: '초록',
    hex: '#3ea84b',
    purpose: '펌프 모터 방향 제어 (LOW)',
  },
  {
    id: 'drv-vcc',
    fromBoard: 'Arduino Uno',
    fromPin: '5V',
    toBoard: 'L9110S 드라이버',
    toPin: 'VCC',
    colorName: '주황/빨강',
    hex: '#df4d2d',
    purpose: '모터 드라이버 로직/전원 공급',
  },
  {
    id: 'drv-gnd',
    fromBoard: 'Arduino Uno',
    fromPin: 'GND (전원)',
    toBoard: 'L9110S 드라이버',
    toPin: 'GND',
    colorName: '검정',
    hex: '#1e2024',
    purpose: '모터 드라이버 접지',
  },
  {
    id: 'soil-ao',
    fromBoard: 'Arduino Uno',
    fromPin: 'A1',
    toBoard: 'FC-28 비교기',
    toPin: 'AO',
    colorName: '초록',
    hex: '#46a149',
    purpose: '토양수분 아날로그 값 입력',
  },
  {
    id: 'soil-vcc',
    fromBoard: 'Arduino Uno',
    fromPin: '5V',
    toBoard: 'FC-28 비교기',
    toPin: 'VCC',
    colorName: '빨강',
    hex: '#c9382e',
    purpose: '수분센서 5V 전원',
  },
  {
    id: 'soil-gnd',
    fromBoard: 'Arduino Uno',
    fromPin: 'GND (전원)',
    toBoard: 'FC-28 비교기',
    toPin: 'GND',
    colorName: '검정',
    hex: '#1e2024',
    purpose: '수분센서 접지',
  },
  {
    id: 'pump-pos',
    fromBoard: 'L9110S MOTOR A',
    fromPin: '단자 +',
    toBoard: '수중 워터펌프',
    toPin: '전원 (+)',
    colorName: '보라',
    hex: '#7b3aa2',
    purpose: '워터펌프 구동 출력',
  },
  {
    id: 'pump-neg',
    fromBoard: 'L9110S MOTOR A',
    fromPin: '단자 -',
    toBoard: '수중 워터펌프',
    toPin: '전원 (-)',
    colorName: '검정',
    hex: '#23262b',
    purpose: '워터펌프 귀환 라인',
  },
];

export const HARDWARE_PARTS: Record<HardwarePartId, HardwarePartInfo> = {
  arduino: {
    id: 'arduino',
    name: '아두이노 우노 R3',
    subtitle: 'ATmega328P 메인 컨트롤러',
    roleLabel: '제어',
    description:
      'A1 핀으로 토양수분센서의 아날로그 값을 읽고, 기준치에 따라 D11~D13 신호등 LED와 D5~D6 L9110S 워터펌프를 자동으로 제어합니다.',
    pins: ['A1 (AO)', 'D5 / D6 (PWM)', 'D11 (G)', 'D12 (Y)', 'D13 (R)', '5V / GND'],
  },
  battery: {
    id: 'battery',
    name: '4×AA 건전지 홀더 (6V)',
    subtitle: 'DC 배럴 잭 외부 전원',
    roleLabel: '전원',
    description:
      '1.5V AA 알카라인 건전지 4개를 직렬 연결하여 6V를 아두이노 DC 잭에 공급합니다. USB 연결 없이도 독립 동작이 가능합니다.',
    pins: ['DC Barrel Plug (+6V / GND)'],
  },
  'traffic-light': {
    id: 'traffic-light',
    name: '신호등 LED 모듈',
    subtitle: 'R / Y / G 상태 표시등',
    roleLabel: '출력',
    description:
      '토양의 수분 상태를 한눈에 구분할 수 있는 3색 LED 모듈입니다. 빨강(건조), 노랑(적정), 초록(충분) 순으로 점등됩니다.',
    pins: ['R → D13', 'Y → D12', 'G → D11', 'GND → GND'],
  },
  'motor-driver': {
    id: 'motor-driver',
    name: 'L9110S 모터 드라이버',
    subtitle: '듀얼 H-브리지 DC 모터 제어',
    roleLabel: '구동',
    description:
      '아두이노 디지털 핀의 낮은 전류로 워터펌프를 직접 돌릴 수 없기 때문에 L9110S 드라이버의 MOTOR A 단자를 통해 안전하게 전류를 증폭합니다.',
    pins: ['A-1A → D5', 'A-1B → D6', 'VCC → 5V', 'GND → GND', 'MOTOR A → 펌프'],
  },
  'moisture-module': {
    id: 'moisture-module',
    name: 'LM393 비교기 모듈',
    subtitle: 'FC-28 신호 증폭 보드',
    roleLabel: '센서',
    description:
      '화분에 꽂힌 탐침의 저항 변화를 아날로그(AO)와 디지털(DO) 신호로 변환합니다. 파란 가변저항으로 임계값을 미세 조정할 수 있습니다.',
    pins: ['AO → A1', 'VCC → 5V', 'GND → GND', '+/- → 탐침'],
  },
  'moisture-probe': {
    id: 'moisture-probe',
    name: 'FC-28 토양수분 탐침',
    subtitle: '저항식 2-프롱 센서',
    roleLabel: '센서',
    description:
      '흙 속의 수분이 많을수록 전류가 잘 흘러 아날로그 값이 낮아지고(약 220), 마를수록 저항이 커져 값이 높아집니다(약 1023).',
    pins: ['+ / - → LM393 비교기'],
  },
  'water-tank': {
    id: 'water-tank',
    name: '투명 물탱크 & 실리콘 호스',
    subtitle: '저수통 및 루프형 급수관',
    roleLabel: '급수',
    description:
      '투명 사각 용기에 물과 수중 펌프를 담고, 루프 형태로 감긴 실리콘 튜브를 통해 화분 노즐로 물을 끌어올립니다.',
    pins: ['수위 센서 없음 (시각 확인 & 보충)'],
  },
  'water-pump': {
    id: 'water-pump',
    name: '미니 수중 워터펌프',
    subtitle: 'DC 3~6V 원심 펌프',
    roleLabel: '구동',
    description:
      '물탱크 바닥에 잠겨 있으며 L9110S MOTOR A에서 전원이 인가되면 임펠러가 회전해 화분 노즐 끝으로 물을 공급합니다.',
    pins: ['+ (보라) / - (검정) → MOTOR A'],
  },
  'plant-pot': {
    id: 'plant-pot',
    name: '실내 화분 (클루시아)',
    subtitle: '화분 · 받침 · 배양토',
    roleLabel: '환경',
    description:
      '수분량에 따라 배양토 색상이 마른 갈색에서 촉촉한 짙은 갈색으로 변하며, 잎의 각도와 생기가 미세하게 반응합니다.',
    pins: ['급수 노즐 거치대', '토양수분 탐침 삽입'],
  },
};

export function generateArduinoSketch(_dryThreshold?: number, _wetThreshold?: number): string {
  return `// 스마트팜 자동 급수 아두이노 스케치 (블록 코딩 동일 동작)
// 회로도 핀 매핑:
//  - FC-28 토양수분센서 (AO)  -> A1
//  - 신호등 LED 모듈 (R/Y/G) -> D13 / D12 / D11
//  - L9110S 모터드라이버 (A-1A/A-1B) -> D5 / D6

const int PIN_SOIL   = A1;
const int PIN_LED_R  = 13;
const int PIN_LED_Y  = 12;
const int PIN_LED_G  = 11;
const int PIN_PUMP_A = 5;   // L9110S A-1A (PWM)
const int PIN_PUMP_B = 6;   // L9110S A-1B

// 블록 코드 기준값:
//  - A1 > 1000 : 빨강 (건조) -> 모터_작동 -> 2초 기다리기(센서 읽기 대기) -> 모터_정지
//  - A1 > 500  : 노랑 (적정) -> 모터_정지
//  - 그 외     : 초록 (충분) -> 모터_정지
//  - 루프 끝   : 2초 기다리기(다음 측정 대기)
const int DRY_AO     = ${DRY_AO_THRESHOLD};
const int OPTIMAL_AO = ${OPTIMAL_AO_THRESHOLD};
const unsigned long PUMP_DURATION_MS = ${Math.round(PUMP_BURST_DURATION_SEC * 1000)};
const unsigned long LOOP_WAIT_MS     = ${Math.round(LOOP_WAIT_DURATION_SEC * 1000)};

void setup() {
  Serial.begin(9600);
  pinMode(PIN_LED_R, OUTPUT);
  pinMode(PIN_LED_Y, OUTPUT);
  pinMode(PIN_LED_G, OUTPUT);
  pinMode(PIN_PUMP_A, OUTPUT);
  pinMode(PIN_PUMP_B, OUTPUT);
  stopPump();
}

void runPump() {
  analogWrite(PIN_PUMP_A, 220);
  digitalWrite(PIN_PUMP_B, LOW);
}

void stopPump() {
  digitalWrite(PIN_PUMP_A, LOW);
  digitalWrite(PIN_PUMP_B, LOW);
}

void setTrafficLight(bool r, bool y, bool g) {
  digitalWrite(PIN_LED_R, r ? HIGH : LOW);
  digitalWrite(PIN_LED_Y, y ? HIGH : LOW);
  digitalWrite(PIN_LED_G, g ? HIGH : LOW);
}

void loop() {
  // 업로드 모드 메시지 보내기 (message 값으로 A1 읽기)
  int message = analogRead(PIN_SOIL);
  Serial.println(message);

  if (message > DRY_AO) {
    setTrafficLight(true, false, false);  // 빨강
    runPump();                            // 모터_작동
    delay(PUMP_DURATION_MS);              // 2초 기다리기 (센서 읽기 대기)
    stopPump();                           // 모터_정지
  } else {
    if (message > OPTIMAL_AO) {
      setTrafficLight(false, true, false); // 노랑
      stopPump();                          // 모터_정지
    } else {
      setTrafficLight(false, false, true); // 초록
      stopPump();                          // 모터_정지
    }
  }

  delay(LOOP_WAIT_MS);                    // 2초 기다리기
}`;
}
