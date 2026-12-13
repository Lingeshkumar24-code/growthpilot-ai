"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

const NODE_COUNT = 5;
const ORBIT_RADIUS = 2.3;

type Pointer = { x: number; y: number };

function Core({ reduced }: { reduced: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (!reduced && mesh.current) {
      mesh.current.rotation.y += delta * 0.4;
      mesh.current.rotation.x += delta * 0.15;
    }
  });
  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[0.75, 1]} />
      <meshStandardMaterial color="#5c7cfa" emissive="#3b5bdb" emissiveIntensity={0.7} wireframe />
    </mesh>
  );
}

function Orbit({ reduced }: { reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const nodes = useMemo(
    () =>
      Array.from({ length: NODE_COUNT }, (_, index) => {
        const angle = (index / NODE_COUNT) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(angle) * ORBIT_RADIUS, Math.sin(angle * 2) * 0.35, Math.sin(angle) * ORBIT_RADIUS);
      }),
    [],
  );
  const lines = useMemo(
    () =>
      nodes.map((point) => {
        const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), point]);
        return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: "#748ffc", transparent: true, opacity: 0.55 }));
      }),
    [nodes],
  );
  useFrame((_, delta) => {
    if (!reduced && group.current) group.current.rotation.y += delta * 0.2;
  });
  return (
    <group ref={group}>
      {lines.map((line, index) => (
        <primitive key={`line-${index}`} object={line} />
      ))}
      {nodes.map((point, index) => (
        <mesh key={`node-${index}`} position={point}>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshStandardMaterial color={index % 2 === 0 ? "#38d9a9" : "#da77f2"} emissive="#1b1f3a" />
        </mesh>
      ))}
    </group>
  );
}

function Particles() {
  const points = useMemo(() => {
    const positions = new Float32Array(180 * 3);
    for (let i = 0; i < positions.length; i += 1) positions[i] = (Math.random() - 0.5) * 9;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(geometry, new THREE.PointsMaterial({ color: "#91a7ff", size: 0.03, transparent: true, opacity: 0.6 }));
  }, []);
  return <primitive object={points} />;
}

export const ANIMATION_FPS = 30;

/** Requests redraws at ANIMATION_FPS while animating. On demand-only rendering, nothing draws between ticks. */
function FrameTicker({ enabled }: { enabled: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!enabled) return undefined;
    const id = window.setInterval(() => invalidate(), 1000 / ANIMATION_FPS);
    return () => window.clearInterval(id);
  }, [enabled, invalidate]);
  return null;
}

/** Eases the camera toward the pointer for a subtle parallax. Frozen under reduced motion. */
function CameraRig({ pointer, reduced }: { pointer: { current: Pointer }; reduced: boolean }) {
  const { camera } = useThree();
  useFrame(() => {
    if (reduced) return;
    camera.position.x += (pointer.current.x * 0.8 - camera.position.x) * 0.04;
    camera.position.y += (-pointer.current.y * 0.5 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
  });
  return null;
}

function OnContextLost({ fallback }: { fallback?: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    if (!fallback) return undefined;
    canvas.addEventListener("webglcontextlost", fallback);
    return () => canvas.removeEventListener("webglcontextlost", fallback);
  }, [canvas, fallback]);
  return null;
}

export default function HeroScene({ reduced = false, onContextLost }: { reduced?: boolean; onContextLost?: () => void }) {
  const pointer = useRef<Pointer>({ x: 0, y: 0 });
  const container = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);

  // Render continuously only while the hero is on screen. Off-screen, the scene draws nothing until it returns.
  useEffect(() => {
    const node = container.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const animate = !reduced && onScreen;
  return (
    <div
      ref={container}
      className="hero-scene"
      data-motion={reduced ? "reduced" : "full"}
      data-rendering={animate ? "continuous" : "on-demand"}
      role="img"
      aria-label="3D diagram of an AI core connected to leads, customers, content, campaigns and revenue"
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        pointer.current = {
          x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
          y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
        };
      }}
      onPointerLeave={() => {
        pointer.current = { x: 0, y: 0 };
      }}
    >
      <Canvas
        dpr={[1, 1.5]}
        frameloop="demand"
        camera={{ position: [0, 0.6, 6.5], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
      >
        <OnContextLost fallback={onContextLost} />
        <ambientLight intensity={0.5} />
        <pointLight position={[4, 4, 4]} intensity={1.2} color="#91a7ff" />
        <Core reduced={reduced} />
        <Orbit reduced={reduced} />
        <Particles />
        <CameraRig pointer={pointer} reduced={reduced} />
        <FrameTicker enabled={animate} />
      </Canvas>
    </div>
  );
}
