import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildSmartFarmScene } from './components3d';
import { createProceduralTextures } from './textures';
import type { CameraPresetId, HardwarePartId, SmartFarmState } from '../simulation/smartFarmLogic';

interface SmartFarmCanvasProps {
  simStateRef: React.MutableRefObject<SmartFarmState>;
  cameraPreset: CameraPresetId;
  cameraRequestToken: number;
  onSelectPart: (partId: HardwarePartId | null) => void;
  onTickSimulation: (dtSec: number) => void;
}

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [0.4, 5.15, 10.6], target: [0.32, 1.15, 0.35] },
  circuit: { pos: [-0.85, 3.25, 5.95], target: [-0.55, 0.55, 1.35] },
  plant: { pos: [5.4, 3.85, 5.8], target: [1.95, 1.85, 0.1] },
  top: { pos: [0.2, 8.8, 2.4], target: [0.2, 0.5, 0.45] },
};

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _soilDryColor = new THREE.Color(0xb2987c);
const _soilMidColor = new THREE.Color(0x7c6047);
const _soilWetColor = new THREE.Color(0x423022);
const _soilTmpColor = new THREE.Color();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function SmartFarmCanvas({
  simStateRef,
  cameraPreset,
  cameraRequestToken,
  onSelectPart,
  onTickSimulation,
}: SmartFarmCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const onSelectPartRef = useRef(onSelectPart);
  onSelectPartRef.current = onSelectPart;

  const onTickRef = useRef(onTickSimulation);
  onTickRef.current = onTickSimulation;

  const camPresetRef = useRef<{ id: CameraPresetId; active: boolean }>({
    id: cameraPreset,
    active: false,
  });

  useEffect(() => {
    if (cameraRequestToken > 0) {
      camPresetRef.current = { id: cameraPreset, active: true };
    }
  }, [cameraPreset, cameraRequestToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe6dfd3);
    scene.fog = new THREE.Fog(0xe6dfd3, 14, 29);

    // Zero-dependency studio environment map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.6;
    controls.maxDistance = 14.5;
    controls.maxPolarAngle = Math.PI * 0.475;
    controls.minPolarAngle = 0.12;
    controls.update();

    const onControlStart = () => {
      camPresetRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Balanced 3-point warm/cool studio lighting rig (max 1 shadow caster)
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0x9b7e5c, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(5.5, 9.2, 6.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -6.5;
      keyLight.shadow.camera.right = 6.5;
      keyLight.shadow.camera.top = 6.5;
      keyLight.shadow.camera.bottom = -6.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcfe2ff, 0.65);
    rimLight.position.set(-5.8, 5.2, -5.2);
    scene.add(rimLight);

    // Procedural PBR textures & complete composite Smart Farm scene
    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const handles = buildSmartFarmScene(textures, isSoftwareGl);
    scene.add(handles.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer click raycasting on labeled hardware modules
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return; // drag/orbit, not click

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(handles.interactables, true);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as HardwarePartId | undefined;
        onSelectPartRef.current(partId ?? null);
      } else {
        onSelectPartRef.current(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize handling
    const onResize = () => {
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    // Animation loop with software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let flowPhase = 0;
    let blinkPhase = 0;
    const dropCount = handles.flowParticles.count;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const updateVisualsFromState = (s: SmartFarmState, dt: number) => {
      // 1. Traffic light LEDs (exact state match + crisp emissive glow)
      const isR = s.ledState === 'red';
      const isY = s.ledState === 'yellow';
      const isG = s.ledState === 'green';

      handles.ledRedMat.emissiveIntensity = isR ? 2.4 : 0.05;
      handles.ledRedMat.opacity = isR ? 1.0 : 0.65;
      handles.ledRedLight.intensity = isR ? 1.8 : 0;

      handles.ledYellowMat.emissiveIntensity = isY ? 2.4 : 0.05;
      handles.ledYellowMat.opacity = isY ? 1.0 : 0.65;
      handles.ledYellowLight.intensity = isY ? 1.8 : 0;

      handles.ledGreenMat.emissiveIntensity = isG ? 2.3 : 0.05;
      handles.ledGreenMat.opacity = isG ? 1.0 : 0.65;
      handles.ledGreenLight.intensity = isG ? 1.6 : 0;

      // 2. Module indicator LEDs
      blinkPhase += dt * (s.pumpRunning ? 8 : 2.2);
      handles.unoTxLedMat.emissiveIntensity = Math.sin(blinkPhase * 2.1) > 0.5 ? 1.4 : 0.1;
      handles.l9110LedMat.emissiveIntensity = s.pumpRunning ? 2.2 : 0.65;
      handles.fc28DoLedMat.emissiveIntensity = isR ? 2.0 : 0.06;

      // 3. Soil color dynamically darkens as moisture increases
      const mNorm = Math.max(0, Math.min(1, s.moisture / 100));
      if (mNorm < 0.5) {
        _soilTmpColor.lerpColors(_soilDryColor, _soilMidColor, mNorm * 2);
      } else {
        _soilTmpColor.lerpColors(_soilMidColor, _soilWetColor, (mNorm - 0.5) * 2);
      }
      handles.soilMat.color.copy(_soilTmpColor);
      handles.soilMat.roughness = THREE.MathUtils.lerp(0.96, 0.58, mNorm);

      // 4. Subtle plant leaf perk / droop based on soil moisture
      const wiltAngle = (1 - mNorm) * 0.16; // dry leaves gently droop downward
      const gentleBreeze = Math.sin(blinkPhase * 0.4) * 0.012;
      for (let i = 0; i < handles.leafMeshes.length; i++) {
        const entry = handles.leafMeshes[i];
        entry.mesh.rotation.x = entry.baseRotX + wiltAngle + gentleBreeze * (i % 2 === 0 ? 1 : -1);
      }

      // 5. Water tank level scaling (flush to bottom inside container)
      const wl = Math.max(0.01, s.waterLevel / 100);
      const waterH =
        handles.waterSurfaceYMin +
        (handles.waterSurfaceYMax - handles.waterSurfaceYMin) * wl;
      handles.waterMesh.scale.y = waterH;
      handles.waterMesh.position.y = waterH * 0.5 + 0.04;
      handles.waterMesh.visible = s.waterLevel > 0.3;

      // 6. Pump vibration + flowing droplets inside looped clear tube + falling drops
      if (s.pumpRunning) {
        handles.pumpGroup.position.x = 0.65 + Math.sin(blinkPhase * 16) * 0.012;
        handles.pumpGroup.position.z = 0.2 + Math.cos(blinkPhase * 18) * 0.01;
        flowPhase = (flowPhase + dt * 0.52) % 1;
        handles.flowParticles.visible = true;

        for (let i = 0; i < dropCount; i++) {
          const t = (flowPhase + i / dropCount) % 1;
          handles.tubeCurve.getPointAt(t, _vec3);
          const sPulse = 0.85 + 0.3 * Math.sin(t * 18 + blinkPhase * 2);
          _scale.set(sPulse, sPulse, sPulse);
          _mat4.compose(_vec3, _quat, _scale);
          handles.flowParticles.setMatrixAt(i, _mat4);
        }
        handles.flowParticles.instanceMatrix.needsUpdate = true;

        // Falling droplets from nozzle tip to potting soil
        for (let i = 0; i < handles.splashDrops.length; i++) {
          const d = handles.splashDrops[i];
          d.progress = (d.progress + dt * d.speed) % 1;
          const p = d.progress;
          d.mesh.visible = true;
          d.mesh.position.set(
            handles.nozzleTip.x + 0.14 * p + d.offsetX * p,
            THREE.MathUtils.lerp(handles.nozzleTip.y, handles.soilLandingY, p * p),
            handles.nozzleTip.z + d.offsetZ * p,
          );
          const sy = 0.85 + p * 0.55;
          d.mesh.scale.set(0.85, sy, 0.85);
        }
      } else {
        handles.pumpGroup.position.x = 0.65;
        handles.pumpGroup.position.z = 0.2;
        handles.flowParticles.visible = false;
        for (let i = 0; i < handles.splashDrops.length; i++) {
          handles.splashDrops[i].mesh.visible = false;
        }
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTimeMs) / 1000);
      lastTimeMs = now;

      // Advance simulation logic cleanly
      onTickRef.current(dt);

      // Smooth damped camera preset transitions
      if (camPresetRef.current.active) {
        const preset = CAMERA_PRESETS[camPresetRef.current.id];
        _camGoalPos.set(...preset.pos);
        _camGoalTarget.set(...preset.target);
        const lambda = isSoftwareGl ? 12 : 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, lambda, dt);

        if (
          camera.position.distanceTo(_camGoalPos) < 0.03 &&
          controls.target.distanceTo(_camGoalTarget) < 0.03
        ) {
          camPresetRef.current.active = false;
        }
      }

      controls.update();
      updateVisualsFromState(simStateRef.current, dt);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    // Initial render
    updateVisualsFromState(simStateRef.current, 0.016);
    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      handles.dispose();
      textures.dispose();
      scene.environment?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative h-full w-full" data-testid="smartfarm-viewport">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#e6dfd3] text-[#1f2428]">
          <div className="rounded-lg border border-black/10 bg-white px-6 py-4 text-center shadow-sm">
            <p className="text-sm font-semibold">3D 그래픽 컨텍스트가 일시 중지되었습니다.</p>
            <p className="mt-1 text-xs text-neutral-500">페이지를 새로고침하면 시뮬레이터가 복구됩니다.</p>
          </div>
        </div>
      )}
    </div>
  );
}
