import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Check, Eye, Layers, RotateCcw } from 'lucide-react';
import type { Volume3DPayload } from '../types';

interface VirtualHeart3DProps {
  volume: Volume3DPayload | null;
  patientId?: string;
}

function readCssColorHex(varName: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (raw.startsWith('#') && raw.length === 7) {
    const parsed = Number.parseInt(raw.slice(1), 16);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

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
    scene.background = new THREE.Color(readCssColorHex('--cmr-bg', 0x0b0d11));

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

    // Neutral studio lighting
    const ambient = new THREE.AmbientLight(0xe8ebf1, 0.72);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    keyLight.position.set(120, 160, 140);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa3abbb, 0.45);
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

    const myoHex = readCssColorHex('--myo', 0x3fa796);
    const edemaHex = readCssColorHex('--edema', 0xd99a3e);
    const scarHex = readCssColorHex('--scar', 0xd9534f);
    const borderHex = readCssColorHex('--border', 0x2e3441);
    const accentHex = readCssColorHex('--accent', 0x4c8df6);

    const coordsSource =
      source === 'ground_truth' && volume.ground_truth ? volume.ground_truth : volume.prediction;

    const [H, W, D] = volume.shape;
    const [dxRaw, dyRaw, dzRaw] = volume.spacing;
    const dx = dxRaw > 0 ? dxRaw : 1.0;
    const dy = dyRaw > 0 ? dyRaw : 1.0;
    const dz = (dzRaw > 0 ? dzRaw : 8.0) * zSpreadMultiplier;

    const slabThickness = Math.min(dz * 0.28, 2.2);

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

    buildClassMesh(coordsSource.myo, myoHex, 0.84, showMyo);
    buildClassMesh(coordsSource.edema, edemaHex, 0.95, showEdema);
    buildClassMesh(coordsSource.scar, scarHex, 1.0, showScar);

    if (showSliceFrames && D > 0) {
      const boxHalfW = Math.max(26, ((maxX - minX) * dx) / 2 + 10);
      const boxHalfH = Math.max(26, ((maxY - minY) * dy) / 2 + 10);

      for (let z = 0; z < D; z++) {
        const zPos = (z - cz) * dz;
        const rectGeo = new THREE.EdgesGeometry(
          new THREE.PlaneGeometry(boxHalfW * 2, boxHalfH * 2)
        );
        const rectMat = new THREE.LineBasicMaterial({
          color: borderHex,
          transparent: true,
          opacity: 0.75,
        });
        const frame = new THREE.LineSegments(rectGeo, rectMat);
        frame.position.set(0, 0, zPos);
        group.add(frame);
      }

      const spinePoints = [
        new THREE.Vector3(0, 0, -cz * dz - 4),
        new THREE.Vector3(0, 0, cz * dz + 4),
      ];
      const spineGeo = new THREE.BufferGeometry().setFromPoints(spinePoints);
      const spineMat = new THREE.LineBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.5,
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
      <div className="h-full flex items-center justify-center p-[2rem] text-center bg-bg">
        <p className="text-body text-muted">
          Chạy phân đoạn để xem chồng lát 3D của ca bệnh.
        </p>
      </div>
    );
  }

  const [dx, dy, dz] = volume.spacing;
  const totalDepth = ((volume.shape[2] - 1) * dz).toFixed(1);
  const unitLabel = volume.spacing_unit === 'mm' ? 'mm' : 'vx';

  return (
    <div className="h-full flex flex-col min-h-0 bg-cmr-bg">
      {/* 3D Controls Bar */}
      <div className="shrink-0 px-[1.25rem] py-[0.625rem] bg-surface border-b border-border flex flex-wrap items-center justify-between gap-[0.625rem]">
        <div className="flex items-center gap-[0.625rem]">
          <span className="text-panel font-semibold text-text">Khung 3D</span>
          {patientId && <span className="font-mono text-label text-muted">{patientId}</span>}
          {volume.has_ground_truth && (
            <div className="flex items-center bg-bg border border-border rounded-md p-[0.2rem]">
              <button
                type="button"
                onClick={() => setSource('prediction')}
                className={`h-[1.95rem] px-[0.625rem] rounded text-label font-medium border transition-colors ${
                  source === 'prediction'
                    ? 'bg-surface-2 text-text border-accent'
                    : 'bg-transparent text-muted border-transparent hover:text-text'
                }`}
              >
                AI
              </button>
              <button
                type="button"
                onClick={() => setSource('ground_truth')}
                className={`h-[1.95rem] px-[0.625rem] rounded text-label font-medium border transition-colors ${
                  source === 'ground_truth'
                    ? 'bg-surface-2 text-text border-accent'
                    : 'bg-transparent text-muted border-transparent hover:text-text'
                }`}
              >
                GT
              </button>
            </div>
          )}
        </div>

        {/* Tissue Toggles (shape + check + color) & View Tools */}
        <div className="flex items-center gap-[0.4rem] flex-wrap">
          <button
            type="button"
            onClick={() => setShowMyo((v) => !v)}
            className={`h-[2.222rem] px-[0.625rem] rounded-md text-label font-medium border flex items-center gap-[0.35rem] transition-colors ${
              showMyo
                ? 'bg-surface-2 border-accent text-text'
                : 'bg-bg border-border text-muted hover:text-text'
            }`}
          >
            <svg className="w-[0.65rem] h-[0.65rem] shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <circle cx="6" cy="6" r="5" fill="var(--myo)" />
            </svg>
            <span>Myo</span>
            {showMyo && <Check className="w-[0.8rem] h-[0.8rem] text-accent" />}
          </button>

          <button
            type="button"
            onClick={() => setShowEdema((v) => !v)}
            className={`h-[2.222rem] px-[0.625rem] rounded-md text-label font-medium border flex items-center gap-[0.35rem] transition-colors ${
              showEdema
                ? 'bg-surface-2 border-accent text-text'
                : 'bg-bg border-border text-muted hover:text-text'
            }`}
          >
            <svg className="w-[0.65rem] h-[0.65rem] shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <polygon points="6,1 11,11 1,11" fill="var(--edema)" />
            </svg>
            <span>Edema</span>
            {showEdema && <Check className="w-[0.8rem] h-[0.8rem] text-accent" />}
          </button>

          <button
            type="button"
            onClick={() => setShowScar((v) => !v)}
            className={`h-[2.222rem] px-[0.625rem] rounded-md text-label font-medium border flex items-center gap-[0.35rem] transition-colors ${
              showScar
                ? 'bg-surface-2 border-accent text-text'
                : 'bg-bg border-border text-muted hover:text-text'
            }`}
          >
            <svg className="w-[0.65rem] h-[0.65rem] shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="1.5" y="1.5" width="9" height="9" fill="var(--scar)" />
            </svg>
            <span>Scar</span>
            {showScar && <Check className="w-[0.8rem] h-[0.8rem] text-accent" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSliceFrames((v) => !v)}
            className={`h-[2.222rem] px-[0.625rem] rounded-md text-label font-medium border flex items-center gap-[0.35rem] transition-colors ${
              showSliceFrames
                ? 'bg-surface-2 border-accent text-text'
                : 'bg-bg border-border text-muted hover:text-text'
            }`}
            title="Bật/tắt khung mặt phẳng lát cắt"
          >
            <Layers className="w-[0.9rem] h-[0.9rem]" />
            <span>Mặt phẳng</span>
          </button>

          <button
            type="button"
            onClick={() => setZSpreadMultiplier((m) => (m === 1 ? 1.6 : 1))}
            className="h-[2.222rem] px-[0.625rem] rounded-md text-label font-mono bg-surface-2 border border-border text-text hover:border-muted"
            title="Đổi độ giãn trục Z"
          >
            {zSpreadMultiplier === 1 ? 'Z: 1×' : 'Z: 1.6×'}
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`h-[2.222rem] px-[0.625rem] rounded-md text-label font-medium border flex items-center gap-[0.35rem] transition-colors ${
              autoRotate
                ? 'bg-surface-2 border-accent text-text'
                : 'bg-bg border-border text-muted hover:text-text'
            }`}
          >
            <Eye className="w-[0.9rem] h-[0.9rem]" />
            <span>Xoay</span>
          </button>

          <button
            type="button"
            onClick={resetCamera}
            aria-label="Đặt lại góc nhìn 3D"
            className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted"
          >
            <RotateCcw className="w-[0.95rem] h-[0.95rem]" />
          </button>
        </div>
      </div>

      {/* Three.js Canvas Host */}
      <div className="flex-1 relative min-h-0">
        <div ref={containerRef} className="w-full h-full" />

        <div className="absolute bottom-[0.75rem] left-[0.75rem] pointer-events-none">
          <div className="bg-surface/90 border border-border px-[0.75rem] py-[0.5rem] rounded-md font-mono text-label text-muted tabular-nums">
            {volume.shape[2]} lát · {dx.toFixed(1)}×{dy.toFixed(1)}×{dz.toFixed(1)} {unitLabel} ·
            Tổng trục Z {totalDepth} {unitLabel}
          </div>
        </div>
      </div>
    </div>
  );
};
