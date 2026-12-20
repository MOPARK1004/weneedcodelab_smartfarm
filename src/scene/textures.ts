import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor = true,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  arduinoPcb: THREE.CanvasTexture;
  l9110sPcb: THREE.CanvasTexture;
  fc28ModulePcb: THREE.CanvasTexture;
  batteryLabel: THREE.CanvasTexture;
  soilAlbedo: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  leafAlbedo: THREE.CanvasTexture;
  leafBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Warm Oak Wooden Desk (matching Image 2 natural light oak desk)
  const [woodC, wctx] = createCanvas(512, 512);
  const [woodBC, wbctx] = createCanvas(512, 512);
  wctx.fillStyle = '#c59d6d';
  wctx.fillRect(0, 0, 512, 512);
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 512, 512);

  // Subtle plank strips & wood grain lines
  for (let y = 0; y < 512; y++) {
    const wave = Math.sin(y * 0.08) * 14 + Math.sin(y * 0.27) * 6;
    const tone = Math.sin((y + wave) * 0.16);
    const r = Math.round(196 + tone * 14 + (Math.random() - 0.5) * 6);
    const g = Math.round(156 + tone * 12 + (Math.random() - 0.5) * 5);
    const b = Math.round(108 + tone * 10 + (Math.random() - 0.5) * 4);
    wctx.fillStyle = `rgb(${r},${g},${b})`;
    wctx.fillRect(0, y, 512, 1);

    const bv = Math.round(128 + tone * 26);
    wbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    wbctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 60; i++) {
    const y = Math.random() * 512;
    const h = 1 + Math.random() * 2.5;
    wctx.fillStyle = `rgba(110, 72, 36, ${0.06 + Math.random() * 0.1})`;
    wctx.fillRect(0, y, 512, h);
    wbctx.fillStyle = `rgba(70, 70, 70, 0.2)`;
    wbctx.fillRect(0, y, 512, h);
  }
  // Subtle wood plank seam
  wctx.fillStyle = 'rgba(92, 60, 30, 0.22)';
  wctx.fillRect(0, 255, 512, 2);

  const woodAlbedo = configureTexture(woodC, maxAnisotropy, true, true);
  woodAlbedo.repeat.set(3.2, 2.2);
  const woodBump = configureTexture(woodBC, maxAnisotropy, false, true);
  woodBump.repeat.set(3.2, 2.2);

  // 2. Arduino Uno R3 Deep Navy-Blue PCB Silkscreen (matching Image 2 navy clone + Image 1 labels)
  const [ardC, actx] = createCanvas(512, 384);
  actx.fillStyle = '#153b59';
  actx.fillRect(0, 0, 512, 384);
  // Subtle copper traces beneath solder mask
  actx.strokeStyle = '#1d4c70';
  actx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    actx.beginPath();
    actx.moveTo(40 + i * 26, 20);
    actx.lineTo(60 + i * 26, 110);
    actx.lineTo(40 + i * 26, 210);
    actx.stroke();
  }
  // Crisp white silkscreen border
  actx.strokeStyle = 'rgba(235,242,248,0.65)';
  actx.lineWidth = 3;
  actx.strokeRect(8, 8, 496, 368);

  // UNO graphic & text
  actx.fillStyle = '#f0f5f8';
  actx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
  actx.fillText('UNO', 250, 175);
  actx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  actx.fillText('ARDUINO', 240, 128);
  actx.font = '14px "JetBrains Mono", monospace';
  actx.fillStyle = '#d4e2ee';
  actx.fillText('R3  SMART FARM', 240, 198);

  // Infinity logo emblem
  actx.strokeStyle = '#f0f5f8';
  actx.lineWidth = 5;
  actx.beginPath();
  actx.arc(210, 148, 16, 0, Math.PI * 2);
  actx.stroke();
  actx.beginPath();
  actx.arc(210, 184, 16, 0, Math.PI * 2);
  actx.stroke();
  actx.font = 'bold 18px sans-serif';
  actx.fillText('+', 204, 190);
  actx.fillText('-', 205, 154);

  // Pin label rows (top = DIGITAL, bottom = POWER + ANALOG IN)
  actx.font = 'bold 12px "JetBrains Mono", monospace';
  actx.fillStyle = '#eef5fa';
  actx.fillText('DIGITAL (PWM~)', 195, 36);
  const topLabels = ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '~11', '~10', '~9', '8', '7', '~6', '~5', '4', '~3', '2', 'TX1', 'RX0'];
  actx.font = '10px "JetBrains Mono", monospace';
  topLabels.forEach((lbl, idx) => {
    const x = 66 + idx * 23;
    actx.save();
    actx.translate(x, 62);
    actx.rotate(-Math.PI / 2);
    actx.fillText(lbl, 0, 0);
    actx.restore();
  });

  actx.font = 'bold 12px "JetBrains Mono", monospace';
  actx.fillText('POWER', 135, 350);
  actx.fillText('ANALOG IN', 330, 350);
  const pwrLabels = ['IOREF', 'RST', '3.3V', '5V', 'GND', 'GND', 'VIN'];
  actx.font = '10px "JetBrains Mono", monospace';
  pwrLabels.forEach((lbl, idx) => {
    actx.save();
    actx.translate(108 + idx * 24, 330);
    actx.rotate(-Math.PI / 2);
    actx.fillText(lbl, 0, 0);
    actx.restore();
  });
  const anLabels = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  anLabels.forEach((lbl, idx) => {
    actx.save();
    actx.translate(316 + idx * 24, 330);
    actx.rotate(-Math.PI / 2);
    actx.fillText(lbl, 0, 0);
    actx.restore();
  });

  // LED silkscreen labels
  actx.fillText('TX', 130, 128);
  actx.fillText('RX', 130, 152);
  actx.fillText('L', 130, 102);
  actx.fillText('ON', 415, 198);

  const arduinoPcb = configureTexture(ardC, maxAnisotropy, true);

  // 3. L9110S Motor Driver Module PCB (blue PCB matching both images)
  const [l9C, lctx] = createCanvas(256, 256);
  lctx.fillStyle = '#1b4785';
  lctx.fillRect(0, 0, 256, 256);
  lctx.strokeStyle = 'rgba(235,244,255,0.6)';
  lctx.lineWidth = 3;
  lctx.strokeRect(8, 8, 240, 240);
  lctx.fillStyle = '#f2f7fd';
  lctx.font = 'bold 20px "JetBrains Mono", monospace';
  lctx.fillText('L9110S', 80, 42);
  lctx.font = 'bold 14px "JetBrains Mono", monospace';
  const drvPins = ['B-1A', 'B-1B', 'GND', 'VCC', 'A-1A', 'A-1B'];
  drvPins.forEach((p, idx) => {
    lctx.fillText(p, 20, 72 + idx * 29);
  });
  lctx.font = 'bold 13px "JetBrains Mono", monospace';
  lctx.fillText('MOTOR B', 160, 88);
  lctx.fillText('MOTOR A', 160, 194);
  lctx.fillText('PWR', 112, 224);
  const l9110sPcb = configureTexture(l9C, maxAnisotropy, true);

  // 4. FC-28 LM393 Comparator Module PCB (dark blue PCB matching Image 1)
  const [fcC, fctx] = createCanvas(256, 160);
  fctx.fillStyle = '#132847';
  fctx.fillRect(0, 0, 256, 160);
  fctx.strokeStyle = 'rgba(235,242,250,0.65)';
  fctx.lineWidth = 3;
  fctx.strokeRect(6, 6, 244, 148);
  fctx.fillStyle = '#eef4fa';
  fctx.font = 'bold 16px "JetBrains Mono", monospace';
  fctx.fillText('FC-28', 100, 32);
  fctx.font = 'bold 13px "JetBrains Mono", monospace';
  ['AO', 'DO', 'GND', 'VCC'].forEach((p, idx) => {
    fctx.fillText(p, 16, 48 + idx * 28);
  });
  fctx.fillText('-', 226, 62);
  fctx.fillText('+', 226, 112);
  fctx.font = '11px "JetBrains Mono", monospace';
  fctx.fillText('PWR-LED', 82, 140);
  fctx.fillText('DO-LED', 82, 54);
  const fc28ModulePcb = configureTexture(fcC, maxAnisotropy, true);

  // 5. AA Battery Sleeve Texture (inspired by Korean white/navy batteries in Image 2)
  const [batC, bctx] = createCanvas(256, 256);
  bctx.fillStyle = '#eef1f5';
  bctx.fillRect(0, 0, 256, 256);
  // Navy top & bottom bands
  bctx.fillStyle = '#1f2b5c';
  bctx.fillRect(0, 0, 256, 46);
  bctx.fillRect(0, 210, 256, 46);
  // Vertical accent stripe
  bctx.fillStyle = '#253473';
  bctx.fillRect(88, 46, 80, 164);
  bctx.fillStyle = '#f2b824';
  bctx.fillRect(82, 46, 6, 164);
  bctx.fillRect(168, 46, 6, 164);
  // Korean branding text stylized like prototype photo
  bctx.save();
  bctx.translate(128, 128);
  bctx.rotate(Math.PI / 2);
  bctx.fillStyle = '#ffffff';
  bctx.font = 'bold 28px "Noto Sans KR", sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('센도리 AA', 0, 10);
  bctx.restore();
  bctx.fillStyle = '#1f2b5c';
  bctx.font = 'bold 14px "JetBrains Mono", monospace';
  bctx.fillText('LR6  1.5V  ALKALINE', 48, 232);
  bctx.fillStyle = '#d9e0f2';
  bctx.fillText('+    AA    -', 74, 30);
  const batteryLabel = configureTexture(batC, maxAnisotropy, true);

  // 6. Potting Soil Texture + Bump
  const [soilC, sctx] = createCanvas(512, 512);
  const [soilBC, sbctx] = createCanvas(512, 512);
  sctx.fillStyle = '#6c523c';
  sctx.fillRect(0, 0, 512, 512);
  sbctx.fillStyle = '#707070';
  sbctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 4.5;
    const shade = Math.random();
    if (shade < 0.06) {
      // Perlite / small mineral flecks like real potting soil in Image 2
      sctx.fillStyle = `rgba(218, 212, 198, ${0.45 + Math.random() * 0.35})`;
      sbctx.fillStyle = 'rgba(230,230,230,0.7)';
    } else if (shade < 0.5) {
      const v = Math.round(52 + Math.random() * 34);
      sctx.fillStyle = `rgb(${v + 18}, ${v + 8}, ${v - 2})`;
      sbctx.fillStyle = `rgb(${40 + Math.random() * 50},${40 + Math.random() * 50},${40 + Math.random() * 50})`;
    } else {
      const v = Math.round(88 + Math.random() * 42);
      sctx.fillStyle = `rgb(${v + 24}, ${v + 12}, ${v - 4})`;
      sbctx.fillStyle = `rgb(${150 + Math.random() * 75},${150 + Math.random() * 75},${150 + Math.random() * 75})`;
    }
    sctx.beginPath();
    sctx.arc(x, y, r, 0, Math.PI * 2);
    sctx.fill();
    sbctx.beginPath();
    sbctx.arc(x, y, r, 0, Math.PI * 2);
    sbctx.fill();
  }
  const soilAlbedo = configureTexture(soilC, maxAnisotropy, true);
  const soilBump = configureTexture(soilBC, maxAnisotropy, false);

  // 7. Glossy Clusia Leaf Texture with subtle central midrib & side veins
  const [leafC, lfctx] = createCanvas(256, 256);
  const [leafBC, lfbctx] = createCanvas(256, 256);
  const lg = lfctx.createLinearGradient(0, 0, 256, 256);
  lg.addColorStop(0, '#4e7a37');
  lg.addColorStop(0.5, '#5b8a3f');
  lg.addColorStop(1, '#3f6829');
  lfctx.fillStyle = lg;
  lfctx.fillRect(0, 0, 256, 256);
  lfbctx.fillStyle = '#808080';
  lfbctx.fillRect(0, 0, 256, 256);

  // Midrib
  lfctx.strokeStyle = 'rgba(135, 178, 92, 0.72)';
  lfctx.lineWidth = 6;
  lfctx.beginPath();
  lfctx.moveTo(128, 256);
  lfctx.lineTo(128, 10);
  lfctx.stroke();

  lfbctx.strokeStyle = 'rgba(210, 210, 210, 0.8)';
  lfbctx.lineWidth = 6;
  lfbctx.beginPath();
  lfbctx.moveTo(128, 256);
  lfbctx.lineTo(128, 10);
  lfbctx.stroke();

  // Soft lateral veins
  lfctx.lineWidth = 2;
  lfctx.strokeStyle = 'rgba(128, 168, 86, 0.35)';
  lfbctx.lineWidth = 2;
  lfbctx.strokeStyle = 'rgba(165, 165, 165, 0.45)';
  for (let i = 0; i < 8; i++) {
    const y = 230 - i * 26;
    lfctx.beginPath();
    lfctx.moveTo(128, y);
    lfctx.quadraticCurveTo(80, y - 8, 24, y - 34);
    lfctx.moveTo(128, y);
    lfctx.quadraticCurveTo(176, y - 8, 232, y - 34);
    lfctx.stroke();
    lfbctx.beginPath();
    lfbctx.moveTo(128, y);
    lfbctx.quadraticCurveTo(80, y - 8, 24, y - 34);
    lfbctx.moveTo(128, y);
    lfbctx.quadraticCurveTo(176, y - 8, 232, y - 34);
    lfbctx.stroke();
  }
  const leafAlbedo = configureTexture(leafC, maxAnisotropy, true);
  const leafBump = configureTexture(leafBC, maxAnisotropy, false);

  // 8. Soft Radial Contact Shadow Disc
  const [csC, csctx] = createCanvas(256, 256);
  const grad = csctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(32, 22, 12, 0.52)');
  grad.addColorStop(0.55, 'rgba(32, 22, 12, 0.22)');
  grad.addColorStop(1, 'rgba(32, 22, 12, 0)');
  csctx.fillStyle = grad;
  csctx.fillRect(0, 0, 256, 256);
  const contactShadow = configureTexture(csC, maxAnisotropy, true);

  return {
    woodAlbedo,
    woodBump,
    arduinoPcb,
    l9110sPcb,
    fc28ModulePcb,
    batteryLabel,
    soilAlbedo,
    soilBump,
    leafAlbedo,
    leafBump,
    contactShadow,
    dispose: () => {
      woodAlbedo.dispose();
      woodBump.dispose();
      arduinoPcb.dispose();
      l9110sPcb.dispose();
      fc28ModulePcb.dispose();
      batteryLabel.dispose();
      soilAlbedo.dispose();
      soilBump.dispose();
      leafAlbedo.dispose();
      leafBump.dispose();
      contactShadow.dispose();
    },
  };
}
