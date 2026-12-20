import { useState } from 'react';
import { Check, Code2, Copy, Cpu, X } from 'lucide-react';
import {
  WIRING_CONNECTIONS,
  generateArduinoSketch,
  type SmartFarmState,
} from '../simulation/smartFarmLogic';

interface CircuitModalProps {
  open: boolean;
  onClose: () => void;
  state: SmartFarmState;
}

export function CircuitModal({ open, onClose, state }: CircuitModalProps) {
  const [tab, setTab] = useState<'schematic' | 'code'>('schematic');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const sketch = generateArduinoSketch(state.dryThreshold, state.wetThreshold);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sketch);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback textarea selection if clipboard permission is blocked in iframe
      const ta = document.createElement('textarea');
      ta.value = sketch;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="circuit-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#d6cfc2] bg-[#faf8f4] text-[#1f2428] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#e5dfd4] px-6 py-4">
          <div>
            <h2 id="circuit-modal-title" className="text-base font-bold tracking-tight text-[#1a1f24]">
              스마트팜 회로도 및 아두이노 코드
            </h2>
            <p className="mt-0.5 text-xs text-[#646970]">
              Arduino Uno R3 · FC-28 토양수분센서(A1) · L9110S(D5/D6) · 신호등 LED(D11~D13)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="창 닫기"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ded8cc] bg-white text-[#474c54] transition-colors hover:bg-[#f0ece4] hover:text-[#1a1f24] focus-visible:outline-2 focus-visible:outline-[#1f5d8b]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex items-center justify-between border-b border-[#e5dfd4] bg-[#f4f0e8] px-6 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#e8e2d7] p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'schematic'}
              onClick={() => setTab('schematic')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'schematic'
                  ? 'bg-white text-[#1a1f24] shadow-sm'
                  : 'text-[#5b6068] hover:text-[#1a1f24]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              회로도 및 배선표
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'code'}
              onClick={() => setTab('code')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'code'
                  ? 'bg-white text-[#1a1f24] shadow-sm'
                  : 'text-[#5b6068] hover:text-[#1a1f24]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              아두이노 스케치 (.ino)
            </button>
          </div>

          {tab === 'code' && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1d3f5e] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#16324b]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? '복사됨' : '코드 복사'}
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'schematic' ? (
            <div className="space-y-6">
              {/* Interactive Crisp SVG Schematic mirroring attached circuit diagram */}
              <div className="overflow-x-auto rounded-lg border border-[#e3ddd2] bg-white p-3">
                <svg
                  viewBox="0 0 820 420"
                  className="mx-auto w-full min-w-[680px]"
                  role="img"
                  aria-label="스마트팜 아두이노 회로도 배선 그림"
                >
                  {/* Subtle engineering grid background */}
                  <defs>
                    <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path
                        d="M 20 0 L 0 0 0 20"
                        fill="none"
                        stroke="#eef2f6"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect width="820" height="420" fill="url(#grid)" rx="6" />

                  {/* Arduino Uno Board */}
                  <g transform="translate(65,45)">
                    <rect width="235" height="260" rx="10" fill="#184e75" stroke="#0f3450" strokeWidth="2" />
                    <rect x="8" y="-12" width="38" height="32" rx="3" fill="#23262b" />
                    <rect x="155" y="-14" width="52" height="42" rx="3" fill="#c7ced4" stroke="#7d8790" />
                    <rect x="20" y="95" width="22" height="145" rx="3" fill="#1c2026" />
                    <text x="115" y="138" textAnchor="middle" fill="#eef5fa" fontSize="22" fontWeight="700">
                      UNO
                    </text>
                    <text x="115" y="156" textAnchor="middle" fill="#cbe0f0" fontSize="11" fontWeight="600">
                      ARDUINO R3
                    </text>

                    {/* Left POWER/ANALOG header */}
                    <text x="16" y="114" fill="#d8e7f2" fontSize="8.5" fontFamily="JetBrains Mono">
                      5V
                    </text>
                    <circle cx="8" cy="111" r="4" fill="#e04f2d" />
                    <text x="16" y="134" fill="#d8e7f2" fontSize="8.5" fontFamily="JetBrains Mono">
                      GND
                    </text>
                    <circle cx="8" cy="131" r="4" fill="#1e2228" />
                    <text x="16" y="186" fill="#d8e7f2" fontSize="8.5" fontFamily="JetBrains Mono">
                      A1
                    </text>
                    <circle cx="8" cy="183" r="4" fill="#46a149" />

                    {/* Right DIGITAL header */}
                    <text x="205" y="75" textAnchor="end" fill="#d8e7f2" fontSize="9" fontFamily="JetBrains Mono">
                      GND
                    </text>
                    <circle cx="227" cy="72" r="4" fill="#1c2430" />
                    <text x="205" y="95" textAnchor="end" fill="#d8e7f2" fontSize="9" fontFamily="JetBrains Mono">
                      13
                    </text>
                    <circle cx="227" cy="92" r="4" fill="#d93a32" />
                    <text x="205" y="115" textAnchor="end" fill="#d8e7f2" fontSize="9" fontFamily="JetBrains Mono">
                      12
                    </text>
                    <circle cx="227" cy="112" r="4" fill="#e0b326" />
                    <text x="205" y="135" textAnchor="end" fill="#d8e7f2" fontSize="9" fontFamily="JetBrains Mono">
                      ~11
                    </text>
                    <circle cx="227" cy="132" r="4" fill="#2ea054" />
                    <text x="205" y="182" textAnchor="end" fill="#d8e7f2" fontSize="9" fontFamily="JetBrains Mono">
                      ~6
                    </text>
                    <circle cx="227" cy="179" r="4" fill="#3ea84b" />
                    <text x="205" y="202" textAnchor="end" fill="#d8e7f2" fontSize="9" fontFamily="JetBrains Mono">
                      ~5
                    </text>
                    <circle cx="227" cy="199" r="4" fill="#d8b428" />
                  </g>

                  {/* Traffic Light LED Module (Top Right) */}
                  <g transform="translate(470,58)">
                    <rect width="230" height="68" rx="8" fill="#1e2228" />
                    <circle cx="72" cy="34" r="19" fill={state.ledState === 'green' ? '#2ee86c' : '#2c6b42'} stroke="#12151a" strokeWidth="2" />
                    <circle cx="128" cy="34" r="19" fill={state.ledState === 'yellow' ? '#ffd230' : '#856c26'} stroke="#12151a" strokeWidth="2" />
                    <circle cx="184" cy="34" r="19" fill={state.ledState === 'red' ? '#ff3b30' : '#7a2b28'} stroke="#12151a" strokeWidth="2" />
                    <text x="16" y="16" fill="#d9e0e8" fontSize="9" fontFamily="JetBrains Mono">G</text>
                    <text x="16" y="30" fill="#d9e0e8" fontSize="9" fontFamily="JetBrains Mono">Y</text>
                    <text x="16" y="44" fill="#d9e0e8" fontSize="9" fontFamily="JetBrains Mono">R</text>
                    <text x="16" y="58" fill="#d9e0e8" fontSize="9" fontFamily="JetBrains Mono">GND</text>
                    <text x="128" y="-12" textAnchor="middle" fill="#1f2428" fontSize="12" fontWeight="700">
                      신호등 LED 모듈
                    </text>
                  </g>

                  {/* L9110S Motor Driver (Middle Right) */}
                  <g transform="translate(385,178)">
                    <rect width="142" height="106" rx="6" fill="#1d4d8f" stroke="#12315c" strokeWidth="2" />
                    <rect x="114" y="12" width="22" height="36" rx="2" fill="#2f9b57" />
                    <rect x="114" y="58" width="22" height="36" rx="2" fill="#2f9b57" />
                    <text x="64" y="18" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">L9110S</text>
                    <text x="12" y="34" fill="#dbe9f9" fontSize="8" fontFamily="JetBrains Mono">GND</text>
                    <text x="12" y="52" fill="#dbe9f9" fontSize="8" fontFamily="JetBrains Mono">VCC</text>
                    <text x="12" y="70" fill="#dbe9f9" fontSize="8" fontFamily="JetBrains Mono">A-1A</text>
                    <text x="12" y="88" fill="#dbe9f9" fontSize="8" fontFamily="JetBrains Mono">A-1B</text>
                    <text x="108" y="80" textAnchor="end" fill="#dbe9f9" fontSize="7.5" fontFamily="JetBrains Mono">MOTOR A</text>
                    <text x="72" y="-8" textAnchor="middle" fill="#1f2428" fontSize="11" fontWeight="700">
                      모터 드라이버
                    </text>
                  </g>

                  {/* Mini Submersible Water Pump (Right) */}
                  <g transform="translate(610,188)">
                    <rect width="150" height="86" rx="10" fill={state.pumpRunning ? '#e6f4ff' : '#e8e0cf'} stroke={state.pumpRunning ? '#1e78be' : '#b8ae99'} strokeWidth="2" />
                    <rect x="148" y="16" width="22" height="24" rx="3" fill="#dcd3bf" stroke="#b8ae99" strokeWidth="1.5" />
                    <text x="75" y="42" textAnchor="middle" fill="#2a2d30" fontSize="12" fontWeight="700">
                      수중 워터펌프
                    </text>
                    <text x="75" y="60" textAnchor="middle" fill={state.pumpRunning ? '#1866a8' : '#6c6f74'} fontSize="10" fontWeight="600">
                      {state.pumpRunning ? '작동 중 (ON)' : '대기 (OFF)'}
                    </text>
                  </g>

                  {/* FC-28 LM393 Comparator Module (Bottom Left) */}
                  <g transform="translate(92,334)">
                    <rect width="152" height="62" rx="6" fill="#152b4a" stroke="#0d1c30" strokeWidth="2" />
                    <rect x="64" y="16" width="32" height="30" rx="2" fill="#2870d0" />
                    <circle cx="80" cy="31" r="8" fill="#d9b34a" />
                    <text x="12" y="16" fill="#eef4fa" fontSize="8" fontFamily="JetBrains Mono">AO</text>
                    <text x="12" y="34" fill="#eef4fa" fontSize="8" fontFamily="JetBrains Mono">GND</text>
                    <text x="12" y="52" fill="#eef4fa" fontSize="8" fontFamily="JetBrains Mono">VCC</text>
                    <text x="140" y="24" textAnchor="end" fill="#eef4fa" fontSize="9" fontFamily="JetBrains Mono">-</text>
                    <text x="140" y="48" textAnchor="end" fill="#eef4fa" fontSize="9" fontFamily="JetBrains Mono">+</text>
                  </g>

                  {/* FC-28 Soil Fork Probe (Bottom Center/Right) */}
                  <g transform="translate(335,332)">
                    <rect width="58" height="66" rx="4" fill="#202328" />
                    <path d="M58 8 H185 L202 18 L185 28 H58 Z" fill="#6f757c" />
                    <path d="M58 38 H185 L202 48 L185 58 H58 Z" fill="#6f757c" />
                    <text x="29" y="38" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="700">
                      FC-28
                    </text>
                    <text x="125" y="-10" textAnchor="middle" fill="#1f2428" fontSize="11" fontWeight="700">
                      토양수분 탐침
                    </text>
                  </g>

                  {/* Wiring Lines */}
                  <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    {/* LED Wires */}
                    <path d="M 292 177 H 345 V 70 H 470" stroke="#2ea054" opacity={state.ledState === 'green' ? 1 : 0.45} />
                    <path d="M 292 157 H 358 V 84 H 470" stroke="#e0b326" opacity={state.ledState === 'yellow' ? 1 : 0.45} />
                    <path d="M 292 137 H 370 V 98 H 470" stroke="#d93a32" opacity={state.ledState === 'red' ? 1 : 0.45} />
                    <path d="M 292 117 H 382 V 112 H 470" stroke="#1c2430" opacity="0.7" />

                    {/* L9110S Wires */}
                    <path d="M 292 224 H 340 V 244 H 385" stroke="#3ea84b" opacity={state.pumpRunning ? 1 : 0.6} />
                    <path d="M 292 244 H 330 V 262 H 385" stroke="#d8b428" opacity={state.pumpRunning ? 1 : 0.6} />
                    <path d="M 73 156 H 48 V 226 H 385" stroke="#df4d2d" opacity="0.85" />
                    <path d="M 73 176 H 36 V 208 H 385" stroke="#1e2228" opacity="0.8" />

                    {/* Pump Wires */}
                    <path d="M 527 248 H 572 V 218 H 610" stroke="#7b3aa2" opacity={state.pumpRunning ? 1 : 0.65} />
                    <path d="M 527 262 H 572 V 252 H 610" stroke="#23262b" opacity={state.pumpRunning ? 1 : 0.65} />

                    {/* FC-28 Comparator Wires */}
                    <path d="M 73 228 H 56 V 348 H 92" stroke="#46a149" />
                    <path d="M 73 176 H 36 V 366 H 92" stroke="#1e2228" />
                    <path d="M 73 156 H 24 V 384 H 92" stroke="#c9382e" />

                    {/* Comparator <-> Probe */}
                    <path d="M 244 352 H 335" stroke="#1e2228" />
                    <path d="M 244 378 H 335" stroke="#c9382e" />
                  </g>
                </svg>
              </div>

              {/* Clean Wiring Table */}
              <div>
                <h3 className="mb-3 text-xs font-bold text-[#3f444c]">전체 핀 연결표</h3>
                <div className="overflow-x-auto rounded-lg border border-[#e3ddd2] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#ece7dc] bg-[#f7f4ee] text-[#565b63]">
                      <tr>
                        <th className="px-3.5 py-2 font-semibold">출발 보드 / 핀</th>
                        <th className="px-3.5 py-2 font-semibold">도착 모듈 / 핀</th>
                        <th className="px-3.5 py-2 font-semibold">배선 색상</th>
                        <th className="px-3.5 py-2 font-semibold">역할</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0ece4] text-[#2a2f35]">
                      {WIRING_CONNECTIONS.map((w) => (
                        <tr key={w.id} className="hover:bg-[#faf8f3]">
                          <td className="px-3.5 py-2 font-medium">
                            {w.fromBoard} <span className="font-mono-tech text-[#18527d]">{w.fromPin}</span>
                          </td>
                          <td className="px-3.5 py-2 font-medium">
                            {w.toBoard} <span className="font-mono-tech text-[#18527d]">{w.toPin}</span>
                          </td>
                          <td className="px-3.5 py-2">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                                style={{ backgroundColor: w.hex }}
                              />
                              {w.colorName}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-[#5c6168]">{w.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-[#2a313a] bg-[#181c22]">
              <pre className="font-mono-tech overflow-x-auto p-5 text-[12.5px] leading-relaxed text-[#e6edf3]">
                <code>{sketch}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
