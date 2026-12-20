import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { HardwarePartId } from '../simulation/smartFarmLogic';
import type { ProceduralTextureSet } from './textures';

export interface SmartFarmSceneHandles {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  waterMesh: THREE.Mesh;
  waterSurfaceYMin: number;
  waterSurfaceYMax: number;
  pumpGroup: THREE.Group;
  ledRedMat: THREE.MeshStandardMaterial;
  ledYellowMat: THREE.MeshStandardMaterial;
  ledGreenMat: THREE.MeshStandardMaterial;
  ledRedLight: THREE.PointLight;
  ledYellowLight: THREE.PointLight;
  ledGreenLight: THREE.PointLight;
  l9110LedMat: THREE.MeshStandardMaterial;
  fc28DoLedMat: THREE.MeshStandardMaterial;
  unoTxLedMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  plantLeavesGroup: THREE.Group;
  leafMeshes: { mesh: THREE.Mesh; baseRotX: number; baseRotZ: number }[];
  tubeCurve: THREE.CatmullRomCurve3;
  flowParticles: THREE.InstancedMesh;
  splashDrops: { mesh: THREE.Mesh; progress: number; speed: number; offsetX: number; offsetZ: number }[];
  nozzleTip: THREE.Vector3;
  soilLandingY: number;
  contactShadows: THREE.Mesh[];
  dispose: () => void;
}

function tagInteractive(obj: THREE.Object3D, partId: HardwarePartId, list: THREE.Object3D[]) {
  obj.userData.partId = partId;
  obj.traverse((child) => {
    child.userData.partId = partId;
  });
  list.push(obj);
}

function createContactShadow(
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  x: number,
  z: number,
  opacity = 0.42,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.008, z);
  mesh.renderOrder = 1;
  return mesh;
}

function addWire(
  parent: THREE.Group,
  points: THREE.Vector3[],
  color: number,
  radius = 0.024,
  roughness = 0.55,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, Math.max(20, points.length * 10), radius, 8, false);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

function buildRoundedLeafGeometry(length = 1.05, width = 0.62): THREE.BufferGeometry {
  // Sculpted thick Clusia rosea obovate leaf with gentle upward curl & midrib V-trough
  const segU = 10;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base stem, 1 = rounded tip
    // Obovate profile: narrow at base, widest around v = 0.65, softly rounded tip
    const profile =
      Math.sin(Math.pow(v, 0.72) * Math.PI) * (0.68 + 0.36 * Math.sin(v * Math.PI * 0.65));
    const halfW = (width * 0.5) * Math.max(0.015, profile);
    const z = v * length;
    // Gentle arch along length
    const archY = Math.sin(v * Math.PI * 0.9) * 0.14 - v * v * 0.1;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0..1 across width
      const s = (u - 0.5) * 2; // -1..1
      const x = s * halfW;
      // Subtle cup curvature upward toward edges
      const cupY = s * s * 0.08 * Math.sin(v * Math.PI);
      positions.push(x, archY + cupY, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildSmartFarmScene(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): SmartFarmSceneHandles {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const contactShadows: THREE.Mesh[] = [];

  // Shared materials
  const metalChromeMat = new THREE.MeshStandardMaterial({
    color: 0xd4dae0,
    metalness: 0.9,
    roughness: 0.22,
  });
  const blackPlasticMat = new THREE.MeshStandardMaterial({
    color: 0x202328,
    roughness: 0.62,
    metalness: 0.08,
  });
  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    roughness: 0.78,
    metalness: 0.04,
  });
  const goldPinMat = new THREE.MeshStandardMaterial({
    color: 0xd9b34a,
    metalness: 0.85,
    roughness: 0.28,
  });
  const greenTerminalMat = new THREE.MeshStandardMaterial({
    color: 0x2f9b57,
    roughness: 0.45,
    metalness: 0.04,
  });
  const creamPumpMat = new THREE.MeshStandardMaterial({
    color: 0xe6decb,
    roughness: 0.48,
    metalness: 0.05,
  });

  // =========================================================
  // 1. Warm Oak Wooden Desk Surface + Subtle Studio Backdrop
  // =========================================================
  const deskGroup = new THREE.Group();
  const deskTopGeo = new RoundedBoxGeometry(16, 0.55, 11.5, 3, 0.06);
  const deskMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.025,
    roughness: 0.66,
    metalness: 0.02,
    color: 0xffffff,
  });
  const deskTop = new THREE.Mesh(deskTopGeo, deskMat);
  deskTop.position.set(0.3, -0.275, 0.3);
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  // Desk mat / workbench subtle recessed grain border accent (far back studio wall)
  const backWallMat = new THREE.MeshStandardMaterial({
    color: 0xded9cf,
    roughness: 0.95,
    metalness: 0.0,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 20), backWallMat);
  backWall.position.set(0, 7.0, -6.5);
  backWall.receiveShadow = true;
  deskGroup.add(backWall);

  root.add(deskGroup);

  // =========================================================
  // 2. 4×AA Battery Holder (Front-left upright tilted back like photo)
  // =========================================================
  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(-2.65, 0, 1.65);
  batteryGroup.rotation.y = 0.08;

  const holderBody = new THREE.Group();
  holderBody.position.set(0, 0.56, 0);
  holderBody.rotation.x = -0.16;

  // Main black tray
  const trayBack = new THREE.Mesh(
    new RoundedBoxGeometry(1.76, 1.12, 0.34, 3, 0.04),
    blackPlasticMat,
  );
  trayBack.castShadow = true;
  trayBack.receiveShadow = true;
  holderBody.add(trayBack);

  // Inner cavity dividers (5 walls for 4 slots)
  const wallGeo = new THREE.BoxGeometry(0.05, 1.06, 0.38);
  for (let i = 0; i < 5; i++) {
    const wall = new THREE.Mesh(wallGeo, matteBlackMat);
    wall.position.set(-0.82 + i * 0.41, 0, 0.06);
    wall.castShadow = true;
    holderBody.add(wall);
  }
  const topLip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.07, 0.4), blackPlasticMat);
  topLip.position.set(0, 0.53, 0.06);
  const botLip = topLip.clone();
  botLip.position.y = -0.53;
  holderBody.add(topLip, botLip);

  // 4 cylindrical AA batteries with Korean sleeve texture
  const batGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.94, 20);
  const batMat = new THREE.MeshStandardMaterial({
    map: textures.batteryLabel,
    roughness: 0.32,
    metalness: 0.18,
    color: 0xffffff,
  });
  const capGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12);
  for (let i = 0; i < 4; i++) {
    const x = -0.615 + i * 0.41;
    const bat = new THREE.Mesh(batGeo, batMat);
    bat.position.set(x, 0, 0.09);
    // Rotate cylinder seam so Korean navy stripe ('센도리 AA') faces forward cleanly
    bat.rotation.y = -Math.PI * 0.5 + (i % 2 === 0 ? 0.08 : -0.08);
    bat.castShadow = true;
    holderBody.add(bat);

    // Alternating +/- orientation
    const cap = new THREE.Mesh(capGeo, metalChromeMat);
    cap.position.set(x, i % 2 === 0 ? 0.49 : -0.49, 0.09);
    holderBody.add(cap);

    // Metallic flat contact spring pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.16), metalChromeMat);
    pad.position.set(x, i % 2 === 0 ? -0.48 : 0.48, 0.09);
    holderBody.add(pad);
  }

  batteryGroup.add(holderBody);
  root.add(batteryGroup);
  tagInteractive(batteryGroup, 'battery', interactables);
  const batShadow = createContactShadow(textures.contactShadow, 2.3, 1.35, -2.65, 1.65, 0.42);
  root.add(batShadow);
  contactShadows.push(batShadow);

  // =========================================================
  // 3. Traffic Light LED Module (Above/behind battery pack, Red-Yellow-Green)
  // =========================================================
  const ledGroup = new THREE.Group();
  ledGroup.position.set(-2.65, 1.34, 1.48);
  ledGroup.rotation.y = 0.08;
  ledGroup.rotation.x = -0.14;

  // Support bracket arm connecting to back of battery pack
  const bracketStem = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.65, 0.08),
    matteBlackMat,
  );
  bracketStem.position.set(0.65, -0.26, -0.14);
  ledGroup.add(bracketStem);

  // Black Traffic Light PCB housing
  const ledPcb = new THREE.Mesh(
    new RoundedBoxGeometry(1.72, 0.48, 0.1, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.55, metalness: 0.1 }),
  );
  ledPcb.castShadow = true;
  ledPcb.receiveShadow = true;
  ledGroup.add(ledPcb);

  // Heat-shrink wrapped harness collar on the right end (matching Image 2 black tape)
  const collar = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.34, 0.18, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.72, metalness: 0.05 }),
  );
  collar.position.set(0.95, 0, -0.02);
  collar.castShadow = true;
  ledGroup.add(collar);

  // Three beveled domed LEDs: Red (left), Yellow (center), Green (right)
  const createLedBulb = (x: number, baseColor: number, emissiveHex: number) => {
    const bulbMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: emissiveHex,
      emissiveIntensity: 0.08,
      roughness: 0.16,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    });
    const bulbHolder = new THREE.Group();
    bulbHolder.position.set(x, 0, 0.05);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.19, 0.05, 18),
      matteBlackMat,
    );
    rim.rotation.x = Math.PI / 2;
    bulbHolder.add(rim);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 0.2, 20),
      bulbMat,
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.12;
    bulbHolder.add(shaft);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      bulbMat,
    );
    dome.rotation.x = Math.PI / 2;
    dome.position.z = 0.22;
    bulbHolder.add(dome);

    ledGroup.add(bulbHolder);

    const light = new THREE.PointLight(emissiveHex, 0, 2.2, 2);
    light.position.set(x, 0.06, 0.48);
    ledGroup.add(light);

    return { mat: bulbMat, light };
  };

  const redLed = createLedBulb(-0.52, 0xb82c2c, 0xff2b2b);
  const yellowLed = createLedBulb(0.0, 0xd4a422, 0xffc824);
  const greenLed = createLedBulb(0.52, 0x249448, 0x22e060);

  root.add(ledGroup);
  tagInteractive(ledGroup, 'traffic-light', interactables);

  // =========================================================
  // 4. Arduino Uno R3 (Center-front grounded on wooden desk)
  // =========================================================
  const unoGroup = new THREE.Group();
  unoGroup.position.set(-0.62, 0.0, 1.56);
  unoGroup.rotation.y = 0.04;

  // Rubber standoff feet
  const footGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10);
  [
    [-0.95, -0.68],
    [0.95, -0.68],
    [-0.95, 0.68],
    [0.95, 0.68],
  ].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, matteBlackMat);
    foot.position.set(fx, 0.03, fz);
    unoGroup.add(foot);
  });

  // Main PCB slab with silkscreen texture on top
  const pcbGeo = new THREE.BoxGeometry(2.26, 0.075, 1.66);
  const pcbEdgeMat = new THREE.MeshStandardMaterial({ color: 0x0f2d45, roughness: 0.65, metalness: 0.1 });
  const pcbTopMat = new THREE.MeshStandardMaterial({
    map: textures.arduinoPcb,
    roughness: 0.36,
    metalness: 0.08,
    color: 0xffffff,
  });
  const unoPcb = new THREE.Mesh(pcbGeo, [
    pcbEdgeMat,
    pcbEdgeMat,
    pcbTopMat,
    pcbEdgeMat,
    pcbEdgeMat,
    pcbEdgeMat,
  ]);
  unoPcb.position.y = 0.098;
  unoPcb.castShadow = true;
  unoPcb.receiveShadow = true;
  unoGroup.add(unoPcb);

  // Metallic USB-B port (top-left back edge)
  const usbPort = new THREE.Mesh(
    new RoundedBoxGeometry(0.54, 0.36, 0.42, 2, 0.03),
    metalChromeMat,
  );
  usbPort.position.set(-0.88, 0.31, -0.44);
  usbPort.castShadow = true;
  unoGroup.add(usbPort);

  // Black DC barrel jack (left edge facing battery pack)
  const dcJack = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.32, 0.28),
    matteBlackMat,
  );
  dcJack.position.set(-0.92, 0.29, 0.46);
  dcJack.castShadow = true;
  unoGroup.add(dcJack);

  // Inserted DC barrel plug (matching Image 2 cable plugged into Arduino)
  const barrelPlug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.38, 14),
    blackPlasticMat,
  );
  barrelPlug.rotation.z = Math.PI / 2;
  barrelPlug.position.set(-1.3, 0.29, 0.46);
  barrelPlug.castShadow = true;
  unoGroup.add(barrelPlug);

  // ATmega328P DIP-28 chip + socket
  const icSocket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.28), matteBlackMat);
  icSocket.position.set(0.32, 0.175, 0.34);
  icSocket.castShadow = true;
  unoGroup.add(icSocket);

  // Reset tactile button
  const resetBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), metalChromeMat);
  resetBase.position.set(-0.84, 0.175, -0.74);
  const resetCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12),
    new THREE.MeshStandardMaterial({ color: 0xb8352f, roughness: 0.45 }),
  );
  resetCap.position.set(-0.84, 0.23, -0.74);
  unoGroup.add(resetBase, resetCap);

  // Twin electrolytic capacitors near DC jack
  const capBodyGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.24, 16);
  [-0.36, -0.14].forEach((cz) => {
    const cap = new THREE.Mesh(capBodyGeo, metalChromeMat);
    cap.position.set(-0.46, 0.25, cz + 0.56);
    cap.castShadow = true;
    unoGroup.add(cap);
  });

  // Female black pin headers (DIGITAL top edge, POWER + ANALOG bottom edge)
  const digHeader = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.1), matteBlackMat);
  digHeader.position.set(0.16, 0.22, -0.72);
  const pwrHeader = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.1), matteBlackMat);
  pwrHeader.position.set(-0.24, 0.22, 0.72);
  const anHeader = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.1), matteBlackMat);
  anHeader.position.set(0.58, 0.22, 0.72);
  unoGroup.add(digHeader, pwrHeader, anHeader);

  // Glowing ON Power LED (bright red/amber like prototype clone photo) & TX activity LED
  const unoOnMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2b20,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const unoOnLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), unoOnMat);
  unoOnLed.position.set(0.78, 0.155, -0.14);
  unoGroup.add(unoOnLed);

  const unoTxLedMat = new THREE.MeshStandardMaterial({
    color: 0xffaa22,
    emissive: 0xff9500,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  const unoTxLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), unoTxLedMat);
  unoTxLed.position.set(-0.42, 0.155, -0.3);
  unoGroup.add(unoTxLed);

  root.add(unoGroup);
  tagInteractive(unoGroup, 'arduino', interactables);
  const unoShadow = createContactShadow(textures.contactShadow, 2.8, 2.1, -0.62, 1.56, 0.4);
  root.add(unoShadow);
  contactShadows.push(unoShadow);

  // =========================================================
  // 5. L9110S Dual H-Bridge Motor Driver Module
  // =========================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(1.12, 0, 0.56);
  driverGroup.rotation.y = -0.22;

  const drvPcbMat = new THREE.MeshStandardMaterial({
    map: textures.l9110sPcb,
    roughness: 0.36,
    metalness: 0.08,
    color: 0xffffff,
  });
  const drvSideMat = new THREE.MeshStandardMaterial({ color: 0x163868, roughness: 0.6 });
  const drvPcb = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.07, 0.92), [
    drvSideMat,
    drvSideMat,
    drvPcbMat,
    drvSideMat,
    drvSideMat,
    drvSideMat,
  ]);
  drvPcb.position.y = 0.08;
  drvPcb.castShadow = true;
  drvPcb.receiveShadow = true;
  driverGroup.add(drvPcb);

  // Green 2x2 screw terminal block on right side (MOTOR A / MOTOR B)
  const termA = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.24, 0.34, 2, 0.02), greenTerminalMat);
  termA.position.set(0.32, 0.22, 0.19);
  termA.castShadow = true;
  const termB = termA.clone();
  termB.position.z = -0.19;
  driverGroup.add(termA, termB);

  // Brass screws on terminals
  [-0.27, -0.11, 0.11, 0.27].forEach((sz) => {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), metalChromeMat);
    screw.position.set(0.32, 0.345, sz);
    driverGroup.add(screw);
  });

  // Two L9110S driver ICs
  [-0.21, 0.18].forEach((cz) => {
    const ic = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.2), matteBlackMat);
    ic.position.set(0.0, 0.145, cz);
    ic.castShadow = true;
    driverGroup.add(ic);
  });

  // Left 6-pin male header
  const drvHeader = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.68), matteBlackMat);
  drvHeader.position.set(-0.4, 0.16, 0);
  driverGroup.add(drvHeader);

  // Power / Motor active indicator LED (red when idle, brighter when pump active)
  const l9110LedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2218,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const l9110Led = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.055), l9110LedMat);
  l9110Led.position.set(-0.08, 0.13, 0.38);
  driverGroup.add(l9110Led);

  root.add(driverGroup);
  tagInteractive(driverGroup, 'motor-driver', interactables);
  const drvShadow = createContactShadow(textures.contactShadow, 1.35, 1.3, 1.12, 0.56, 0.38);
  root.add(drvShadow);
  contactShadows.push(drvShadow);

  // =========================================================
  // 6. FC-28 LM393 Soil Moisture Comparator Module
  // =========================================================
  const fcModuleGroup = new THREE.Group();
  fcModuleGroup.position.set(1.06, 0, 1.98);
  fcModuleGroup.rotation.y = 0.06;

  const fcTopMat = new THREE.MeshStandardMaterial({
    map: textures.fc28ModulePcb,
    roughness: 0.38,
    metalness: 0.08,
    color: 0xffffff,
  });
  const fcEdgeMat = new THREE.MeshStandardMaterial({ color: 0x0e2038, roughness: 0.65 });
  const fcPcb = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.065, 0.62), [
    fcEdgeMat,
    fcEdgeMat,
    fcTopMat,
    fcEdgeMat,
    fcEdgeMat,
    fcEdgeMat,
  ]);
  fcPcb.position.y = 0.075;
  fcPcb.castShadow = true;
  fcPcb.receiveShadow = true;
  fcModuleGroup.add(fcPcb);

  // Blue trimmer potentiometer with brass cross screw
  const potBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.2, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x2268c8, roughness: 0.42 }),
  );
  potBox.position.set(0.08, 0.2, 0.04);
  potBox.castShadow = true;
  fcModuleGroup.add(potBox);

  const potScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), goldPinMat);
  potScrew.position.set(0.08, 0.31, 0.04);
  fcModuleGroup.add(potScrew);

  // LM393 chip
  const lmChip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.14), matteBlackMat);
  lmChip.position.set(-0.18, 0.13, -0.06);
  fcModuleGroup.add(lmChip);

  // PWR-LED (always on green) & DO-LED (lights up when soil is dry)
  const pwrLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.035, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x30d158, emissive: 0x24c84d, emissiveIntensity: 1.4 }),
  );
  pwrLed.position.set(-0.12, 0.12, 0.22);
  fcModuleGroup.add(pwrLed);

  const fc28DoLedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2a20,
    emissiveIntensity: 0.08,
  });
  const doLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.05), fc28DoLedMat);
  doLed.position.set(-0.12, 0.12, -0.2);
  fcModuleGroup.add(doLed);

  root.add(fcModuleGroup);
  tagInteractive(fcModuleGroup, 'moisture-module', interactables);
  const fcShadow = createContactShadow(textures.contactShadow, 1.38, 0.96, 1.06, 1.98, 0.36);
  root.add(fcShadow);
  contactShadows.push(fcShadow);

  // =========================================================
  // 7. Transparent Plastic Water Tank & Submerged Mini Pump
  // =========================================================
  const tankGroup = new THREE.Group();
  tankGroup.position.set(-1.55, 0, -1.05);

  const tankW = 3.05;
  const tankH = 1.66;
  const tankD = 2.48;

  // Frosted PP translucent container shell (zero transmission pass on software WebGL)
  const plasticShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xd0e0ec,
    roughness: 0.24,
    metalness: 0.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.36 : 0.38,
    depthWrite: false,
    clearcoat: 0.9,
    clearcoatRoughness: 0.16,
    side: THREE.DoubleSide,
  });

  const tankOuter = new THREE.Mesh(
    new RoundedBoxGeometry(tankW, tankH, tankD, 4, 0.14),
    plasticShellMat,
  );
  tankOuter.position.y = tankH * 0.5;
  tankOuter.renderOrder = 3;
  tankGroup.add(tankOuter);

  // Subtle rim edge accent so container silhouette reads cleanly on light desk backdrop
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xc2d4e2,
    roughness: 0.32,
    transparent: true,
    opacity: 0.72,
  });
  const lidRim = new THREE.Mesh(
    new RoundedBoxGeometry(tankW + 0.16, 0.13, tankD + 0.16, 3, 0.06),
    rimMat,
  );
  lidRim.position.y = tankH + 0.04;
  lidRim.castShadow = true;
  lidRim.renderOrder = 4;
  tankGroup.add(lidRim);

  // Side snap latches
  [-1.58, 1.58].forEach((lx) => {
    const latch = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.22, 0.72, 2, 0.03), rimMat);
    latch.position.set(lx, tankH - 0.06, 0);
    latch.renderOrder = 4;
    tankGroup.add(latch);
  });

  // Animated water body inside tank
  const waterSurfaceYMin = 0.12;
  const waterSurfaceYMax = tankH - 0.22;
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b96d6,
    roughness: 0.12,
    metalness: 0.02,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const waterMesh = new THREE.Mesh(new THREE.BoxGeometry(tankW - 0.18, 1.0, tankD - 0.18), waterMat);
  waterMesh.position.y = 0.56;
  waterMesh.renderOrder = 2;
  tankGroup.add(waterMesh);

  // Submerged Cream/Beige Mini Water Pump inside bottom-right of tank
  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(0.65, 0.34, 0.2);

  const pumpBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.62, 18),
    creamPumpMat,
  );
  pumpBody.rotation.z = Math.PI / 2;
  pumpBody.castShadow = true;
  pumpGroup.add(pumpBody);

  // Pump intake housing on right/front face
  const pumpHead = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.62, 0.68, 2, 0.05),
    creamPumpMat,
  );
  pumpHead.position.x = 0.34;
  pumpGroup.add(pumpHead);

  // Vertical outlet nozzle pointing up toward coiled hose
  const pumpOut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.36, 14),
    creamPumpMat,
  );
  pumpOut.position.set(0.34, 0.44, 0.08);
  pumpGroup.add(pumpOut);

  tankGroup.add(pumpGroup);
  tagInteractive(pumpGroup, 'water-pump', interactables);

  root.add(tankGroup);
  tagInteractive(tankOuter, 'water-tank', interactables);
  const tankShadow = createContactShadow(textures.contactShadow, 3.8, 3.1, -1.55, -1.05, 0.38);
  root.add(tankShadow);
  contactShadows.push(tankShadow);

  // =========================================================
  // 8. White Cylindrical Flower Pot, Saucer, Soil & Clusia Plant
  // =========================================================
  const potGroup = new THREE.Group();
  potGroup.position.set(2.65, 0, 0.15);

  const saucerMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8eb,
    roughness: 0.44,
    metalness: 0.02,
  });
  const potMat = new THREE.MeshStandardMaterial({
    color: 0xdcdfe3,
    roughness: 0.42,
    metalness: 0.02,
  });

  // Saucer dish via LatheGeometry
  const saucerPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.95, 0),
    new THREE.Vector2(1.16, 0.14),
    new THREE.Vector2(1.18, 0.3),
    new THREE.Vector2(1.12, 0.31),
    new THREE.Vector2(0.94, 0.08),
    new THREE.Vector2(0, 0.08),
  ];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 36), saucerMat);
  saucer.castShadow = true;
  saucer.receiveShadow = true;
  potGroup.add(saucer);

  // Tapered White Pot with Upper Ribbed Lip
  const potPts = [
    new THREE.Vector2(0.72, 0.08),
    new THREE.Vector2(0.86, 1.35),
    new THREE.Vector2(0.95, 1.56),
    new THREE.Vector2(1.01, 1.62),
    new THREE.Vector2(1.02, 1.72),
    new THREE.Vector2(0.92, 1.73),
    new THREE.Vector2(0.87, 1.52),
  ];
  const potMesh = new THREE.Mesh(new THREE.LatheGeometry(potPts, 36), potMat);
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  potGroup.add(potMesh);

  // Rich organic potting soil mound (color shifts dynamically with moisture!)
  const soilMat = new THREE.MeshStandardMaterial({
    map: textures.soilAlbedo,
    bumpMap: textures.soilBump,
    bumpScale: 0.055,
    roughness: 0.94,
    metalness: 0.0,
    color: new THREE.Color(0x9b8268),
  });
  const soilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.89, 0.85, 0.18, 32), soilMat);
  soilDisc.position.y = 1.48;
  soilDisc.receiveShadow = true;
  potGroup.add(soilDisc);

  const soilLandingY = 1.58;

  // Black plastic nozzle clip stake sitting on left side of potting soil
  const clipStake = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.82, 10), matteBlackMat);
  clipStake.position.set(-0.56, 1.76, 0.04);
  clipStake.rotation.z = 0.18;
  clipStake.castShadow = true;
  potGroup.add(clipStake);

  const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), matteBlackMat);
  nozzleRing.position.set(-0.62, 2.1, 0.04);
  nozzleRing.rotation.y = Math.PI / 2;
  potGroup.add(nozzleRing);

  // Lush Broadleaf Clusia Plant (matching Image 2's thick glossy oval leaves)
  const plantGroup = new THREE.Group();
  plantGroup.position.set(0.08, 1.52, -0.02);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c7f36, roughness: 0.56, metalness: 0.0 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leafAlbedo,
    bumpMap: textures.leafBump,
    bumpScale: 0.015,
    roughness: 0.28,
    metalness: 0.02,
    side: THREE.DoubleSide,
    color: 0xffffff,
  });

  // Main upright stem
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.04, 0.9, 0.05),
    new THREE.Vector3(0.05, 1.9, -0.03),
    new THREE.Vector3(0.0, 2.75, 0.0),
  ]);
  const mainStem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 18, 0.075, 10, false), stemMat);
  mainStem.castShadow = true;
  plantGroup.add(mainStem);

  // Tiny blue metallic twist-tie clip around stem (authentic detail from Image 2!)
  const twistTie = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.022, 8, 18),
    new THREE.MeshStandardMaterial({ color: 0x1a56b8, metalness: 0.72, roughness: 0.25 }),
  );
  twistTie.position.set(-0.01, 0.62, 0.03);
  twistTie.rotation.x = Math.PI / 2 + 0.15;
  plantGroup.add(twistTie);

  // Secondary stem branch
  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, 0.72, 0.03),
    new THREE.Vector3(0.28, 1.38, 0.18),
    new THREE.Vector3(0.54, 1.95, 0.24),
  ]);
  const sideBranch = new THREE.Mesh(
    new THREE.TubeGeometry(branchCurve, 14, 0.05, 8, false),
    stemMat,
  );
  sideBranch.castShadow = true;
  plantGroup.add(sideBranch);

  const plantLeavesGroup = new THREE.Group();
  const leafGeo = buildRoundedLeafGeometry(1.12, 0.68);
  const leafMeshes: { mesh: THREE.Mesh; baseRotX: number; baseRotZ: number }[] = [];

  const leafSpecs: { pos: [number, number, number]; yaw: number; pitch: number; scale: number }[] = [
    // Lower tier leaves
    { pos: [-0.03, 0.56, 0.03], yaw: -1.45, pitch: -0.45, scale: 0.92 },
    { pos: [0.02, 0.62, 0.04], yaw: 1.55, pitch: -0.48, scale: 0.95 },
    { pos: [0.0, 0.76, -0.02], yaw: 3.1, pitch: -0.58, scale: 0.85 },
    // Mid tier lush leaves
    { pos: [-0.02, 1.18, 0.02], yaw: -0.82, pitch: -0.78, scale: 1.05 },
    { pos: [0.01, 1.24, 0.02], yaw: 0.65, pitch: -0.68, scale: 1.02 },
    { pos: [0.01, 1.48, 0.0], yaw: 2.35, pitch: -0.72, scale: 1.08 },
    { pos: [-0.02, 1.56, -0.02], yaw: -2.25, pitch: -0.65, scale: 0.98 },
    // Side branch leaves
    { pos: [0.34, 1.48, 0.19], yaw: 1.05, pitch: -0.7, scale: 0.86 },
    { pos: [0.54, 1.92, 0.24], yaw: 0.55, pitch: -0.92, scale: 0.92 },
    { pos: [0.52, 1.88, 0.22], yaw: -0.95, pitch: -0.8, scale: 0.82 },
    // Upper crown leaves (tall silhouette)
    { pos: [0.03, 2.02, -0.02], yaw: -0.35, pitch: -0.98, scale: 1.04 },
    { pos: [0.04, 2.15, 0.0], yaw: 1.95, pitch: -1.04, scale: 0.94 },
    { pos: [0.02, 2.46, -0.01], yaw: -1.85, pitch: -1.12, scale: 0.98 },
    { pos: [0.01, 2.66, 0.0], yaw: 0.45, pitch: -1.18, scale: 0.96 },
    { pos: [-0.01, 2.72, 0.0], yaw: -0.75, pitch: -1.24, scale: 0.88 },
  ];

  leafSpecs.forEach((spec) => {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.y = spec.yaw;
    leaf.rotation.x = spec.pitch;
    leaf.scale.setScalar(spec.scale);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    plantLeavesGroup.add(leaf);
    leafMeshes.push({ mesh: leaf, baseRotX: spec.pitch, baseRotZ: 0 });
  });

  plantGroup.add(plantLeavesGroup);
  potGroup.add(plantGroup);

  // =========================================================
  // 9. FC-28 Soil Moisture 2-Prong Probe inserted into soil edge
  // =========================================================
  const probeGroup = new THREE.Group();
  probeGroup.position.set(0.66, 1.56, 0.2);
  probeGroup.rotation.z = -0.14;

  const probeHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.34, 0.34),
    matteBlackMat,
  );
  probeHead.position.y = 0.24;
  probeHead.castShadow = true;
  probeGroup.add(probeHead);

  // Twin metallic nickel-plated prongs plunging into the potting soil
  [-0.08, 0.08].forEach((pz) => {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.44, 0.075), metalChromeMat);
    prong.position.set(0, -0.02, pz);
    probeGroup.add(prong);
  });

  potGroup.add(probeGroup);
  tagInteractive(probeGroup, 'moisture-probe', interactables);

  root.add(potGroup);
  tagInteractive(potMesh, 'plant-pot', interactables);
  tagInteractive(plantLeavesGroup, 'plant-pot', interactables);
  const potShadow = createContactShadow(textures.contactShadow, 2.8, 2.8, 2.65, 0.15, 0.46);
  root.add(potShadow);
  contactShadows.push(potShadow);

  // =========================================================
  // 10. Coiled Clear Silicone Water Tube + Flowing Droplets
  // =========================================================
  const tubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 0.92, -0.77), // submerged pump outlet inside tank
    new THREE.Vector3(-0.46, 1.72, -0.72), // rising out of lid cutout
    new THREE.Vector3(-0.18, 2.52, -0.64),
    new THREE.Vector3(0.45, 2.94, -0.58), // top of loop
    new THREE.Vector3(0.76, 2.38, -0.34), // right side of curl
    new THREE.Vector3(0.28, 1.98, -0.2), // bottom front of curl
    new THREE.Vector3(-0.24, 2.28, -0.36), // left return closing the iconic circular curl
    new THREE.Vector3(-0.02, 2.74, -0.42), // crossing cleanly upward
    new THREE.Vector3(0.84, 2.62, -0.2), // sweeping toward pot
    new THREE.Vector3(1.62, 2.3, 0.05),
    new THREE.Vector3(2.04, 2.1, 0.18), // inside black nozzle clip
    new THREE.Vector3(2.26, 2.02, 0.18), // nozzle tip aimed right over soil
  ]);

  const tubeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2d9e8,
    roughness: 0.16,
    metalness: 0.02,
    transparent: true,
    opacity: 0.58,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(tubeCurve, 84, 0.095, 14, false), tubeMat);
  tubeMesh.renderOrder = 4;
  root.add(tubeMesh);

  // Instanced water flow droplets gliding smoothly inside the silicone tube when pump runs
  const dropCount = 30;
  const dropGeo = new THREE.SphereGeometry(0.056, 10, 8);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0x38a6f0,
    emissive: 0x1e6ca8,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.9,
  });
  const flowParticles = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  flowParticles.frustumCulled = false;
  flowParticles.renderOrder = 3;
  root.add(flowParticles);

  // Falling water drops leaving nozzle tip and landing onto potting soil
  const nozzleTip = new THREE.Vector3(2.26, 2.02, 0.18);
  const splashDrops: SmartFarmSceneHandles['splashDrops'] = [];
  const splashMat = new THREE.MeshStandardMaterial({
    color: 0x45b0f5,
    emissive: 0x1c659c,
    emissiveIntensity: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  for (let i = 0; i < 8; i++) {
    const dm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), splashMat);
    dm.visible = false;
    root.add(dm);
    splashDrops.push({
      mesh: dm,
      progress: i / 8,
      speed: 2.2 + Math.random() * 0.6,
      offsetX: (Math.random() - 0.5) * 0.08,
      offsetZ: (Math.random() - 0.5) * 0.08,
    });
  }

  // =========================================================
  // 11. Exact Color-Coded Wiring Harness (matching Image 1 circuit diagram)
  // =========================================================
  const wiresGroup = new THREE.Group();

  // Battery DC barrel power cable looping cleanly behind/right side of battery holder into Arduino DC plug
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-2.3, 1.0, 1.24),
      new THREE.Vector3(-2.1, 1.56, 0.92),
      new THREE.Vector3(-1.75, 1.38, 1.18),
      new THREE.Vector3(-1.95, 0.34, 1.98),
    ],
    0x181b20,
    0.048,
    0.58,
  );

  // Traffic Light LED module -> Arduino D13(Red), D12(Yellow), D11(Green), GND(Black)
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-1.55, 1.36, 1.42),
      new THREE.Vector3(-1.25, 1.05, 0.96),
      new THREE.Vector3(-0.85, 0.55, 0.86),
      new THREE.Vector3(-0.62, 0.28, 0.84), // D13
    ],
    0xd63930,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-1.55, 1.31, 1.44),
      new THREE.Vector3(-1.18, 0.95, 0.92),
      new THREE.Vector3(-0.76, 0.48, 0.84),
      new THREE.Vector3(-0.5, 0.28, 0.84), // D12
    ],
    0xe4b828,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-1.55, 1.26, 1.46),
      new THREE.Vector3(-1.08, 0.85, 0.98),
      new THREE.Vector3(-0.64, 0.44, 0.86),
      new THREE.Vector3(-0.38, 0.28, 0.84), // D11
    ],
    0x2ea054,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-1.55, 1.21, 1.48),
      new THREE.Vector3(-1.25, 0.82, 1.04),
      new THREE.Vector3(-0.92, 0.46, 0.9),
      new THREE.Vector3(-0.74, 0.28, 0.84), // GND
    ],
    0x1d232b,
  );

  // Arduino -> L9110S Motor Driver: ~6(Green)->A-1A, ~5(Yellow)->A-1B, 5V(Orange)->VCC, GND(Black)->GND
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-0.08, 0.28, 0.84), // ~6
      new THREE.Vector3(0.32, 0.34, 0.72),
      new THREE.Vector3(0.7, 0.24, 0.62), // A-1A
    ],
    0x3ea84b,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(0.06, 0.28, 0.84), // ~5
      new THREE.Vector3(0.4, 0.26, 0.92),
      new THREE.Vector3(0.72, 0.24, 0.74), // A-1B
    ],
    0xd8b428,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-0.88, 0.28, 2.28), // 5V
      new THREE.Vector3(-0.3, 0.14, 2.66),
      new THREE.Vector3(0.68, 0.18, 2.48),
      new THREE.Vector3(0.65, 0.22, 0.44), // VCC
    ],
    0xe0512c,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-0.72, 0.28, 2.28), // GND
      new THREE.Vector3(-0.18, 0.12, 2.52),
      new THREE.Vector3(0.56, 0.16, 2.32),
      new THREE.Vector3(0.68, 0.22, 0.34), // GND
    ],
    0x20242a,
  );

  // Arduino -> FC-28 LM393 Comparator: A1(Green)->AO, 5V(Red)->VCC, GND(Black)->GND
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-0.08, 0.28, 2.28), // A1
      new THREE.Vector3(0.22, 0.24, 2.48),
      new THREE.Vector3(0.56, 0.22, 2.15), // AO
    ],
    0x46a149,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-0.88, 0.28, 2.28), // 5V
      new THREE.Vector3(-0.4, 0.1, 2.78),
      new THREE.Vector3(0.45, 0.12, 2.62),
      new THREE.Vector3(0.56, 0.18, 1.88), // VCC
    ],
    0xc9382e,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(-0.72, 0.28, 2.28), // GND
      new THREE.Vector3(-0.24, 0.08, 2.68),
      new THREE.Vector3(0.42, 0.1, 2.48),
      new THREE.Vector3(0.56, 0.18, 1.98), // GND
    ],
    0x1d2024,
  );

  // LM393 Comparator (+/-) -> FC-28 soil probe stuck in pot right edge (pink/yellow-green arching like photo)
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(1.52, 0.16, 1.92),
      new THREE.Vector3(2.8, 0.15, 1.85),
      new THREE.Vector3(3.86, 1.05, 0.85),
      new THREE.Vector3(3.38, 1.95, 0.3),
    ],
    0xe06896,
    0.022,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(1.52, 0.16, 2.04),
      new THREE.Vector3(2.96, 0.14, 1.98),
      new THREE.Vector3(3.98, 1.0, 0.72),
      new THREE.Vector3(3.38, 1.95, 0.42),
    ],
    0xcfd64a,
    0.022,
  );

  // L9110S MOTOR A -> Submerged water pump (Purple & Black exiting tank lid)
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(1.42, 0.3, 0.66), // MOTOR A +
      new THREE.Vector3(1.32, 0.92, -0.1),
      new THREE.Vector3(-0.18, 1.84, -0.46),
      new THREE.Vector3(-0.78, 0.62, -0.78),
    ],
    0x7e3da8,
  );
  addWire(
    wiresGroup,
    [
      new THREE.Vector3(1.45, 0.3, 0.78), // MOTOR A -
      new THREE.Vector3(1.38, 0.86, -0.02),
      new THREE.Vector3(-0.12, 1.8, -0.4),
      new THREE.Vector3(-0.84, 0.62, -0.72),
    ],
    0x1c2026,
  );

  root.add(wiresGroup);

  // Disposal helper
  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
  };

  return {
    root,
    interactables,
    waterMesh,
    waterSurfaceYMin,
    waterSurfaceYMax,
    pumpGroup,
    ledRedMat: redLed.mat,
    ledYellowMat: yellowLed.mat,
    ledGreenMat: greenLed.mat,
    ledRedLight: redLed.light,
    ledYellowLight: yellowLed.light,
    ledGreenLight: greenLed.light,
    l9110LedMat,
    fc28DoLedMat,
    unoTxLedMat,
    soilMat,
    plantLeavesGroup,
    leafMeshes,
    tubeCurve,
    flowParticles,
    splashDrops,
    nozzleTip,
    soilLandingY,
    contactShadows,
    dispose,
  };
}
