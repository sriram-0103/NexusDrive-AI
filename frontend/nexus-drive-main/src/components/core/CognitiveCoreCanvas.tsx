import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ModuleId } from '../../types/nexus';

export interface CoreNodeSpec {
  id: string;
  label: string;
  sublabel: string;
  targetModule: ModuleId;
  position: [number, number, number];
}

export const CORE_NODES: CoreNodeSpec[] = [
  {
    id: 'node-identity',
    label: 'Identity',
    sublabel: '09 Vault',
    targetModule: 'encrypted-vault',
    position: [0, 1.98, 0.25],
  },
  {
    id: 'node-memory',
    label: 'Memory',
    sublabel: '03 Matrix',
    targetModule: 'memory-matrix',
    position: [2.15, 0.92, 0.4],
  },
  {
    id: 'node-local-ai',
    label: 'Local AI',
    sublabel: '04 Network',
    targetModule: 'intelligence-network',
    position: [2.05, -0.98, -0.3],
  },
  {
    id: 'node-cloud-ai',
    label: 'Cloud AI',
    sublabel: '02 Interface',
    targetModule: 'neural-interface',
    position: [0, -1.85, 0.35],
  },
  {
    id: 'node-task-state',
    label: 'Task State',
    sublabel: '05 State',
    targetModule: 'cognitive-state',
    position: [-2.05, -0.98, -0.3],
  },
  {
    id: 'node-recovery',
    label: 'Context Recovery',
    sublabel: '07 Lab',
    targetModule: 'reconstruction-lab',
    position: [-2.15, 0.92, 0.4],
  },
];

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function SceneEnvironmentSetup() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.background = new THREE.Color('#090A0B');
    scene.fog = new THREE.FogExp2('#090A0B', 0.055);
    pmrem.dispose();

    return () => {
      envTarget.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);

  return null;
}

function RadialTickRing({ radius, count }: { radius: number; count: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      dummy.rotation.set(0, -angle, 0);
      const isMajor = i % 6 === 0;
      dummy.scale.set(isMajor ? 1.8 : 1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [count, radius]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[0.09, 0.015, 0.015]} />
      <meshStandardMaterial color="#D0BA90" metalness={0.8} roughness={0.3} />
    </instancedMesh>
  );
}

interface CoreAssemblyProps {
  hoveredNodeId: string | null;
  onHoverNode: (id: string | null) => void;
  onSelectNode: (node: CoreNodeSpec) => void;
  animate: boolean;
  dragRotation: React.RefObject<{ x: number; y: number }>;
}

function IntelligenceCoreAssembly({
  hoveredNodeId,
  onHoverNode,
  onSelectNode,
  animate,
  dragRotation,
}: CoreAssemblyProps) {
  const rootGroupRef = useRef<THREE.Group>(null);
  const outerCageRef = useRef<THREE.Group>(null);
  const innerCoreRef = useRef<THREE.Group>(null);
  const gimbalARef = useRef<THREE.Mesh>(null);
  const gimbalBRef = useRef<THREE.Mesh>(null);

  const outerEdgesGeo = useMemo(() => {
    const ico = new THREE.IcosahedronGeometry(1.18, 1);
    const edges = new THREE.EdgesGeometry(ico);
    ico.dispose();
    return edges;
  }, []);

  const innerEdgesGeo = useMemo(() => {
    const oct = new THREE.OctahedronGeometry(0.68, 0);
    const edges = new THREE.EdgesGeometry(oct);
    oct.dispose();
    return edges;
  }, []);

  const nodeHexEdgesGeo = useMemo(() => {
    const oct = new THREE.OctahedronGeometry(0.24, 0);
    const edges = new THREE.EdgesGeometry(oct);
    oct.dispose();
    return edges;
  }, []);

  const tetherGeometries = useMemo(() => {
    return CORE_NODES.map((node) => {
      const start = new THREE.Vector3(0, 0, 0);
      const end = new THREE.Vector3(...node.position);
      const mid = end.clone().multiplyScalar(0.55);
      mid.z += 0.25;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const pts = curve.getPoints(18);
      return new THREE.BufferGeometry().setFromPoints(pts);
    });
  }, []);

  useEffect(() => {
    return () => {
      outerEdgesGeo.dispose();
      innerEdgesGeo.dispose();
      nodeHexEdgesGeo.dispose();
      tetherGeometries.forEach((g) => g.dispose());
    };
  }, [outerEdgesGeo, innerEdgesGeo, nodeHexEdgesGeo, tetherGeometries]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rootGroupRef.current) {
      const targetY = dragRotation.current.y;
      const targetX = dragRotation.current.x;
      rootGroupRef.current.rotation.y = THREE.MathUtils.damp(
        rootGroupRef.current.rotation.y,
        targetY,
        6,
        dt
      );
      rootGroupRef.current.rotation.x = THREE.MathUtils.damp(
        rootGroupRef.current.rotation.x,
        targetX,
        6,
        dt
      );
    }
    if (!animate) return;
    if (outerCageRef.current) {
      outerCageRef.current.rotation.y += dt * 0.16;
      outerCageRef.current.rotation.x += dt * 0.05;
    }
    if (innerCoreRef.current) {
      innerCoreRef.current.rotation.y -= dt * 0.28;
      innerCoreRef.current.rotation.z += dt * 0.14;
    }
    if (gimbalARef.current) {
      gimbalARef.current.rotation.z += dt * 0.11;
    }
    if (gimbalBRef.current) {
      gimbalBRef.current.rotation.x -= dt * 0.09;
    }
  });

  return (
    <group ref={rootGroupRef}>
      {/* Central Composite Wireframe Monolith */}
      <group ref={outerCageRef}>
        <lineSegments geometry={outerEdgesGeo}>
          <lineBasicMaterial color="#D0BA90" transparent opacity={0.78} />
        </lineSegments>
        <mesh>
          <icosahedronGeometry args={[1.12, 1]} />
          <meshStandardMaterial
            color="#191B1C"
            metalness={0.85}
            roughness={0.32}
            transparent
            opacity={0.42}
          />
        </mesh>
      </group>

      {/* Counter-Rotating Inner Octahedral Core */}
      <group ref={innerCoreRef}>
        <mesh>
          <octahedronGeometry args={[0.64, 0]} />
          <meshStandardMaterial
            color="#26241F"
            metalness={0.92}
            roughness={0.18}
            emissive="#D0BA90"
            emissiveIntensity={0.08}
          />
        </mesh>
        <lineSegments geometry={innerEdgesGeo}>
          <lineBasicMaterial color="#E4E1D9" transparent opacity={0.9} />
        </lineSegments>
      </group>

      {/* Precision Calibrated Gimbal Rings */}
      <mesh ref={gimbalARef} rotation={[Math.PI / 2.25, 0.2, 0]}>
        <torusGeometry args={[1.65, 0.012, 12, 72]} />
        <meshStandardMaterial color="#D0BA90" metalness={0.9} roughness={0.22} />
      </mesh>
      <mesh ref={gimbalBRef} rotation={[Math.PI / 3, -0.55, 0.4]}>
        <torusGeometry args={[1.92, 0.008, 12, 72]} />
        <meshStandardMaterial color="#6A695E" metalness={0.75} roughness={0.4} />
      </mesh>

      {/* Horizontal Calibrated Tick Ring */}
      <group rotation={[0.18, 0, 0]}>
        <RadialTickRing radius={2.08} count={48} />
      </group>

      {/* Reference Coordinate Floor Grid */}
      <gridHelper
        args={[11, 22, '#383831', '#1D1E1B']}
        position={[0, -2.75, 0]}
      />

      {/* Tether Filaments & 6 Composite Interactive Satellite Nodes */}
      {CORE_NODES.map((node, index) => {
        const isHovered = hoveredNodeId === node.id;
        return (
          <group key={node.id}>
            <line>
              <primitive object={tetherGeometries[index]} attach="geometry" />
              <lineBasicMaterial
                color={isHovered ? '#D0BA90' : '#4C4B42'}
                transparent
                opacity={isHovered ? 0.95 : 0.6}
              />
            </line>

            <group
              position={node.position}
              scale={isHovered ? 1.2 : 1}
              onClick={(e) => {
                e.stopPropagation();
                onSelectNode(node);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverNode(node.id);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                onHoverNode(null);
                document.body.style.cursor = 'default';
              }}
            >
              {/* Node Core Housing */}
              <mesh>
                <octahedronGeometry args={[0.18, 0]} />
                <meshStandardMaterial
                  color={isHovered ? '#D0BA90' : '#232524'}
                  metalness={0.85}
                  roughness={0.25}
                  emissive={isHovered ? '#D0BA90' : '#000000'}
                  emissiveIntensity={isHovered ? 0.35 : 0}
                />
              </mesh>
              {/* Wireframe Cage */}
              <lineSegments geometry={nodeHexEdgesGeo}>
                <lineBasicMaterial color={isHovered ? '#E4E1D9' : '#D0BA90'} />
              </lineSegments>
              {/* Equatorial Orbital Halo */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.3, 0.008, 8, 32]} />
                <meshStandardMaterial
                  color={isHovered ? '#E4E1D9' : '#6A695E'}
                  metalness={0.8}
                  roughness={0.3}
                />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}

interface CognitiveCoreCanvasProps {
  hoveredNodeId: string | null;
  onHoverNode: (id: string | null) => void;
  onSelectNode: (node: CoreNodeSpec) => void;
  reducedMotion: boolean;
}

export function CognitiveCoreCanvas({
  hoveredNodeId,
  onHoverNode,
  onSelectNode,
  reducedMotion,
}: CognitiveCoreCanvasProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const [contextLost, setContextLost] = useState(false);
  const [dragTick, setDragTick] = useState(0);
  const dragRotationRef = useRef({ x: 0.14, y: 0.28 });
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const shouldAnimate = !isSoftwareGl && !reducedMotion;

  return (
    <div
      className="relative w-full h-full min-h-[420px] bg-[#090A0B] select-none"
      data-testid="cognitive-core-canvas"
      data-renderer-mode={isSoftwareGl ? 'software-demand' : 'gpu-realtime'}
      onPointerDown={(e) => {
        pointerDownRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!pointerDownRef.current) return;
        const dx = e.clientX - pointerDownRef.current.x;
        const dy = e.clientY - pointerDownRef.current.y;
        pointerDownRef.current = { x: e.clientX, y: e.clientY };
        dragRotationRef.current.y += dx * 0.006;
        dragRotationRef.current.x = Math.max(
          -0.6,
          Math.min(0.6, dragRotationRef.current.x + dy * 0.005)
        );
        if (!shouldAnimate) {
          setDragTick((n) => n + 1);
        }
      }}
      onPointerUp={() => {
        pointerDownRef.current = null;
      }}
      onPointerLeave={() => {
        pointerDownRef.current = null;
      }}
    >
      {contextLost ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center border border-[#383831]">
          <p className="font-display text-sm text-[#E4E1D9]">WebGL Viewport Suspended</p>
          <p className="text-xs text-[#969891] mt-1">
            Use the Orbital Module Node Dock below to navigate connected subsystems.
          </p>
        </div>
      ) : (
        <Canvas
          key={dragTick > -1 ? 'core-canvas' : 'core-canvas'}
          frameloop={shouldAnimate ? 'always' : 'demand'}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0, 0.15, 8.2], fov: 42 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.15,
          }}
          onCreated={({ gl, invalidate }) => {
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (ev) => {
              ev.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
              invalidate();
            });
            invalidate();
          }}
        >
          <SceneEnvironmentSetup />
          <ambientLight intensity={0.25} />
          <hemisphereLight args={['#B8C4D4', '#1A1815', 0.65]} />
          <directionalLight position={[5, 6, 5]} intensity={1.55} color="#EFE0C2" />
          <directionalLight position={[-5, -3, -4]} intensity={0.6} color="#9BA8B8" />
          <IntelligenceCoreAssembly
            hoveredNodeId={hoveredNodeId}
            onHoverNode={onHoverNode}
            onSelectNode={onSelectNode}
            animate={shouldAnimate}
            dragRotation={dragRotationRef}
          />
        </Canvas>
      )}
    </div>
  );
}
