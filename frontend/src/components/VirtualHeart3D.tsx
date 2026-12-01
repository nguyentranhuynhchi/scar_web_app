import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Eye, Layers, RotateCcw } from 'lucide-react';
import type { Volume3DPayload } from '../types';

interface VirtualHeart3DProps {
  volume: Volume3DPayload | null;
  patientId?: string;
}

const COLORS = {
  myo: 0x2dd4bf,
  edema: 0xf59e0b,
  scar: 0xef4444,
};

export const VirtualHeart3D: React.FC<VirtualHeart3DProps> = ({ volume, patientId }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneGroupRef = useRef<THREE.Group | null>(null);

  const [source, setSource] = useState<'prediction' | 'ground_truth'>('prediction');
  const [showMyo, setShowMyo] = useState(true);
  const [showEdema, setShowEdema] = useState(true);
  const [showScar, setShowScar] = useState(true);
  const [showSliceFrames, setShowSliceFrames] = useState(true);
  const [zSpreadMultiplier, setZSpreadMultiplier] = useState<1 | 1.6>(1);
  const [autoRotate, setAutoRotate] = useState(false);

  // Reset source to prediction if current patient has no GT
  useEffect(() => {
    if (volume && !volume.has_ground_truth && source === 'ground_truth') {
      setSource('prediction');
    }
  }, [volume, source]);

  // Initialize Three.js renderer, scene, lights, camera, orbit controls
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a0f);

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 1000);
    camera.position.set(115, 75, 130);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 40;
    controls.maxDistance = 380;
    controlsRef.current = controls;

    // Clinical neutral studio lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.72);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    keyLight.position.set(120, 160, 140);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fillLight.position.set(-140, -60, -100);
    scene.add(fillLight);

    const heartGroup = new THREE.Group();
    scene.add(heartGroup);
    sceneGroupRef.current = heartGroup;

    let animId = 0;
    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(10, entry.contentRect.width);
        const h = Math.max(10, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    return () => {
      window.cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      sceneGroupRef.current = null;
    };
  }, []);

  // Toggle auto-rotate cleanly
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
      controlsRef.current.autoRotateSpeed = 1.4;
    }
  }, [autoRotate]);

  // Rebuild instanced 3D heart slabs whenever volume, source, visibility, or spacing multiplier changes
  useEffect(() => {
    const group = sceneGroupRef.current;
    if (!group) return;

    // Dispose previous meshes cleanly
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }

    if (!volume) return;

    const coordsSource =
      source === 'ground_truth' && volume.ground_truth ? volume.ground_truth : volume.prediction;

    const [H, W, D] = volume.shape;
    const [dxRaw, dyRaw, dzRaw] = volume.spacing;
    const dx = dxRaw > 0 ? dxRaw : 1.0;
    const dy = dyRaw > 0 ? dyRaw : 1.0;
    const dz = (dzRaw > 0 ? dzRaw : 8.0) * zSpreadMultiplier;

    // Keep physical thin slice slab so inter-slice gaps remain honestly EMPTY (no fake interpolation!)
    const slabThickness = Math.min(dz * 0.28, 2.2);

    // Compute foreground center of mass in XY so heart sits right at origin (0, 0, 0)
    const allArrays = [coordsSource.myo, coordsSource.edema, coordsSource.scar];
    let sumY = 0;
    let sumX = 0;
    let totalPts = 0;
    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    for (const arr of allArrays) {
      for (let i = 0; i < arr.length; i += 3) {
        const py = arr[i];
        const px = arr[i + 1];
        sumY += py;
        sumX += px;
        totalPts += 1;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }

    const cx = totalPts > 0 ? sumX / totalPts : W / 2;
    const cy = totalPts > 0 ? sumY / totalPts : H / 2;
    const cz = (D - 1) / 2;

    const dummy = new THREE.Object3D();

    const buildClassMesh = (
      flatCoords: number[],
      colorHex: number,
      opacity: number,
      visible: boolean
    ) => {
      if (!visible || flatCoords.length === 0) return;
      const count = Math.floor(flatCoords.length / 3);
      const geo = new THREE.BoxGeometry(dx * 0.96, dy * 0.96, slabThickness);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.42,
        metalness: 0.08,
        transparent: opacity < 1,
        opacity,
      });
      const inst = new THREE.InstancedMesh(geo, mat, count);
      for (let i = 0; i < count; i++) {
        const y = flatCoords[i * 3];
        const x = flatCoords[i * 3 + 1];
        const z = flatCoords[i * 3 + 2];
        dummy.position.set((x - cx) * dx, -(y - cy) * dy, (z - cz) * dz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    };

    buildClassMesh(coordsSource.myo, COLORS.myo, 0.84, showMyo);
    buildClassMesh(coordsSource.edema, COLORS.edema, 0.95, showEdema);
    buildClassMesh(coordsSource.scar, COLORS.scar, 1.0, showScar);

    // Subtle slice plane guides showing exact physical Z locations & empty gaps
    if (showSliceFrames && D > 0) {
      const boxHalfW = Math.max(26, ((maxX - minX) * dx) / 2 + 10);
      const boxHalfH = Math.max(26, ((maxY - minY) * dy) / 2 + 10);

      for (let z = 0; z < D; z++) {
        const zPos = (z - cz) * dz;
        const rectGeo = new THREE.EdgesGeometry(
          new THREE.PlaneGeometry(boxHalfW * 2, boxHalfH * 2)
        );
        const rectMat = new THREE.LineBasicMaterial({
          color: 0x2d3b52,
          transparent: true,
          opacity: 0.55,
        });
        const frame = new THREE.LineSegments(rectGeo, rectMat);
        frame.position.set(0, 0, zPos);
        group.add(frame);
      }

      // Long-axis reference spine through center of left ventricle
      const spinePoints = [
        new THREE.Vector3(0, 0, -cz * dz - 4),
        new THREE.Vector3(0, 0, cz * dz + 4),
      ];
      const spineGeo = new THREE.BufferGeometry().setFromPoints(spinePoints);
      const spineMat = new THREE.LineBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.4,
      });
      group.add(new THREE.Line(spineGeo, spineMat));
    }
  }, [volume, source, showMyo, showEdema, showScar, showSliceFrames, zSpreadMultiplier]);

  const resetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(115, 75, 130);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  if (!volume) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <Box className="w-8 h-8 text-pacs-muted mb-2" />
        <div className="text-xs font-semibold text-pacs-text">3D Virtual Heart Reconstruction</div>
        <p className="text-[11px] text-pacs-sub max-w-sm mt-1 leading-relaxed">
          Run patient segmentation to assemble the 3D short-axis cardiac stack positioned at its
          true physical spacing with empty inter-slice gaps (zero synthetic interpolation).
        </p>
      </div>
    );
  }

  const [dx, dy, dz] = volume.spacing;
  const totalDepth = ((volume.shape[2] - 1) * dz).toFixed(1);
  const unitLabel = volume.spacing_unit === 'mm' ? 'mm' : 'vx';

  return (
    <div className="h-full flex flex-col min-h-0 bg-[#070A0F]">
      {/* 3D Controls Bar */}
      <div className="shrink-0 px-3 py-2 bg-pacs-panel border-b border-pacs-border flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-pacs-text">Virtual Heart 3D</span>
          {patientId && (
            <span className="font-mono text-[11px] text-pacs-muted">{patientId}</span>
          )}
          {volume.has_ground_truth && (
            <div className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5 ml-1">
              <button
                type="button"
                onClick={() => setSource('prediction')}
                className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                  source === 'prediction'
                    ? 'bg-pacs-accent/20 text-pacs-accent'
                    : 'text-pacs-muted hover:text-pacs-sub'
                }`}
              >
                AI Pred
              </button>
              <button
                type="button"
                onClick={() => setSource('ground_truth')}
                className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                  source === 'ground_truth'
                    ? 'bg-pacs-myo/20 text-pacs-myo'
                    : 'text-pacs-muted hover:text-pacs-sub'
                }`}
              >
                Ground Truth
              </button>
            </div>
          )}
        </div>

        {/* Tissue Toggles & View Tools */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowMyo((v) => !v)}
            className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
              showMyo
                ? 'bg-pacs-myo/15 border-pacs-myo/50 text-pacs-myo'
                : 'bg-pacs-bg border-pacs-border text-pacs-muted'
            }`}
          >
            Myo
          </button>
          <button
            type="button"
            onClick={() => setShowEdema((v) => !v)}
            className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
              showEdema
                ? 'bg-pacs-edema/15 border-pacs-edema/50 text-pacs-edema'
                : 'bg-pacs-bg border-pacs-border text-pacs-muted'
            }`}
          >
            Edema
          </button>
          <button
            type="button"
            onClick={() => setShowScar((v) => !v)}
            className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
              showScar
                ? 'bg-pacs-scar/15 border-pacs-scar/50 text-pacs-scar'
                : 'bg-pacs-bg border-pacs-border text-pacs-muted'
            }`}
          >
            Scar
          </button>

          <button
            type="button"
            onClick={() => setShowSliceFrames((v) => !v)}
            className={`px-2 py-0.5 rounded text-[11px] border flex items-center gap-1 transition-colors ${
              showSliceFrames
                ? 'bg-pacs-surface border-pacs-borderStrong text-pacs-text'
                : 'bg-pacs-bg border-pacs-border text-pacs-muted'
            }`}
            title="Toggle slice plane position frames"
          >
            <Layers className="w-3 h-3" />
            <span>Planes</span>
          </button>

          <button
            type="button"
            onClick={() => setZSpreadMultiplier((m) => (m === 1 ? 1.6 : 1))}
            className="px-2 py-0.5 rounded text-[11px] font-mono bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            title="Switch between true physical Z spacing and expanded inspection spacing"
          >
            {zSpreadMultiplier === 1 ? 'Z: True' : 'Z: 1.6×'}
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-2 py-0.5 rounded text-[11px] border flex items-center gap-1 transition-colors ${
              autoRotate
                ? 'bg-pacs-accent/15 border-pacs-accent/40 text-pacs-accent'
                : 'bg-pacs-bg border-pacs-border text-pacs-muted hover:text-pacs-sub'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>Orbit</span>
          </button>

          <button
            type="button"
            onClick={resetCamera}
            className="p-1 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            title="Reset 3D Camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Three.js Canvas Host */}
      <div className="flex-1 relative min-h-0">
        <div ref={containerRef} className="w-full h-full" />

        {/* Physical Geometry HUD Overlay */}
        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between pointer-events-none text-[10px] font-mono text-pacs-sub">
          <div className="bg-pacs-panel/85 border border-pacs-border px-2.5 py-1.5 rounded space-y-0.5">
            <div className="text-pacs-text">
              True-Spacing Stack: {volume.shape[2]} slices · Δz = {dz.toFixed(1)} {unitLabel} ·
              Span = {totalDepth} {unitLabel}
            </div>
            <div className="text-pacs-muted">
              In-plane: {dx.toFixed(2)} × {dy.toFixed(2)} {unitLabel} · Inter-slice gaps left empty
              (no interpolation)
            </div>
          </div>
          <div className="bg-pacs-panel/85 border border-pacs-border px-2 py-1 rounded text-pacs-muted hidden sm:block">
            Left-drag: Rotate · Right-drag: Pan · Scroll: Zoom
          </div>
        </div>
      </div>
    </div>
  );
};
