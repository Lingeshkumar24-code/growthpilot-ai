"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function makeCanvas(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { c: el.getContext("2d")!, t, el };
}

function drawSocialIcon(c: CanvasRenderingContext2D, i: number, x: number, y: number) {
  c.save();
  c.translate(x, y);
  if (i === 0) {
    const g = c.createLinearGradient(0, 40, 40, 0);
    g.addColorStop(0, "#fd5949");
    g.addColorStop(0.5, "#d6249f");
    g.addColorStop(1, "#6a4fe0");
    roundRect(c, 0, 0, 40, 40, 11);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 3;
    roundRect(c, 8, 8, 24, 24, 8);
    c.stroke();
    c.beginPath();
    c.arc(20, 20, 6, 0, Math.PI * 2);
    c.stroke();
  } else if (i === 1) {
    roundRect(c, 0, 0, 40, 40, 8);
    c.fillStyle = "#000";
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(10, 9);
    c.lineTo(30, 31);
    c.moveTo(30, 9);
    c.lineTo(10, 31);
    c.stroke();
  } else if (i === 2) {
    roundRect(c, 0, 6, 40, 28, 9);
    c.fillStyle = "#ff1f1f";
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(16, 12);
    c.lineTo(16, 28);
    c.lineTo(29, 20);
    c.fill();
  } else {
    roundRect(c, 0, 0, 40, 40, 8);
    c.fillStyle = "#0a66c2";
    c.fill();
    c.fillStyle = "#fff";
    c.font = "bold 22px sans-serif";
    c.fillText("in", 9, 29);
  }
  c.restore();
}

export function ThreeRobotScene({ width, height }: { width: number; height: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFallback(true);
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setSize(width, height);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0.35, 0.9, 8.8);
    camera.lookAt(0.35, 0.55, 0);

    // Environment map
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    es.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(30, 30, 30),
        new THREE.MeshBasicMaterial({ color: 0x14121a, side: THREE.BackSide }),
      ),
    );
    (
      [
        [0, 8, 6, 0xffffff, 6],
        [-9, 3, 4, 0xffb43a, 5],
        [9, 2, -2, 0x66aaff, 3],
        [0, 4, -9, 0xff7ab8, 3],
      ] as [number, number, number, number, number][]
    ).forEach(([x, y, z, c, s]) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 4),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s), side: THREE.DoubleSide }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      es.add(m);
    });
    scene.environment = pm.fromScene(es).texture;
    pm.dispose();

    scene.add(new THREE.HemisphereLight(0xfff0d8, 0x181420, 0.65));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(2, 4, 6);
    scene.add(key);
    const rim = new THREE.PointLight(0xffa030, 2.5, 16);
    rim.position.set(-4, 2, -3);
    scene.add(rim);
    const fill = new THREE.PointLight(0x6aa8ff, 1.2, 14);
    fill.position.set(4, 1, 3);
    scene.add(fill);

    const white = new THREE.MeshPhysicalMaterial({ color: 0xfaf6f0, metalness: 0.1, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffb43a, metalness: 1, roughness: 0.22 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15151d, metalness: 0.8, roughness: 0.3 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x020203, metalness: 0.2, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02 });
    const B = (c: number, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, toneMapped: false });
    const S = (r: number) => new THREE.SphereGeometry(r, 32, 24);
    const C = (r: number, r2: number, h: number, s = 32) => new THREE.CylinderGeometry(r, r2, h, s);

    const robot = new THREE.Group();
    robot.position.x = -1.2;
    scene.add(robot);

    const mk = (g: THREE.BufferGeometry, m: THREE.Material, p?: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      (p || robot).add(o);
      return o;
    };

    const gt = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.3, "rgba(255,255,255,.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    const halo = (p: THREE.Object3D, col: number, s: number, o: number, x: number, y: number, z: number) => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: gt, color: col, blending: THREE.AdditiveBlending, transparent: true, opacity: o, depthWrite: false }),
      );
      sp.scale.set(s, s, 1);
      sp.position.set(x, y, z);
      p.add(sp);
      return sp;
    };

    const TAB = makeCanvas(512, 336);
    const HOL = makeCanvas(800, 560);
    const CA = makeCanvas(300, 230);
    const CB = makeCanvas(300, 230);
    const GT = makeCanvas(128, 128);

    // Body
    mk(C(1, 0.22, 2.8, 40), white, robot, 0, 0, 0);
    mk(new THREE.TorusGeometry(0.36, 0.035, 12, 40), B(0xffc760), robot, 0, -1.52, 0).rotation.x = Math.PI / 2;
    mk(S(0.14), B(0xffd68a), robot, 0, -1.42, 0);
    halo(robot, 0xffa83a, 1.6, 0.9, 0, -1.5, 0);
    mk(C(0.26, 0.3, 0.4), dark, robot, 0, 1.5, 0);

    // Head
    const head = new THREE.Group();
    head.position.set(0, 2.35, 0);
    head.rotation.order = "YXZ";
    robot.add(head);
    mk(S(0.85), white, head).scale.set(1.15, 0.95, 1);
    mk(S(0.86), glass, head, 0, -0.03, 0.28).scale.set(1, 0.72, 0.72);
    mk(S(0.31), gold, head, 0, 0.8, 0.12).scale.set(1, 0.1, 0.58);
    mk(S(0.27), dark, head, 0, 0.815, 0.12).scale.set(1, 0.1, 0.5);

    const gc = GT.c;
    gc.fillStyle = "#15110a";
    gc.fillRect(0, 0, 128, 128);
    gc.strokeStyle = "#ffc760";
    gc.lineWidth = 6;
    gc.beginPath();
    gc.arc(64, 64, 52, 0, Math.PI * 2);
    gc.stroke();
    gc.fillStyle = "#ffc760";
    gc.font = "bold 78px sans-serif";
    gc.textAlign = "center";
    gc.fillText("G", 64, 90);
    GT.t.needsUpdate = true;

    [-1, 1].forEach((s) => {
      mk(C(0.34, 0.34, 0.26), gold, head, s * 1.02, 0, 0).rotation.z = Math.PI / 2;
      mk(new THREE.CircleGeometry(0.27, 32), new THREE.MeshBasicMaterial({ map: GT.t, toneMapped: false }), head, s * 1.16, 0, 0).rotation.y =
        (s * Math.PI) / 2;
      halo(head, 0xffa83a, 1, 0.5, s * 1.2, 0, 0);
    });
    mk(C(0.025, 0.025, 0.5, 8), dark, head, -0.45, 1.02, -0.1).rotation.z = 0.4;
    const aring = mk(new THREE.TorusGeometry(0.17, 0.022, 12, 32), B(0xffc760), head, -0.55, 1.35, -0.1);
    const ah = halo(head, 0xffa83a, 0.9, 0.8, -0.55, 1.35, -0.1);

    const fz = (x: number, y: number) => 0.28 + 0.62 * Math.sqrt(Math.max(0, 1 - (x / 0.86) ** 2 - ((y + 0.03) / 0.62) ** 2)) + 0.014;
    const place = (g: THREE.Group, x: number, y: number) => {
      g.position.set(x, y, fz(x, y) + 0.03);
      head.add(g);
      return g;
    };

    const eyes = [-1, 1].map((s) => {
      const g = place(new THREE.Group(), s * 0.37, 0.03);
      const ir = new THREE.Group();
      ir.position.z = 0.004;
      g.add(ir);
      mk(new THREE.CircleGeometry(0.25, 32), B(0xffffff), g).scale.y = 1.12;
      mk(new THREE.CircleGeometry(0.175, 28), B(0x3a1c0c), ir, 0, 0, 0.001);
      mk(new THREE.CircleGeometry(0.115, 24), B(0x050505), ir, 0, 0, 0.002);
      mk(new THREE.CircleGeometry(0.058, 16), B(0xffffff), ir, -0.06, 0.07, 0.008);
      mk(new THREE.CircleGeometry(0.026, 14), B(0xffffff), ir, 0.06, -0.06, 0.008);
      g.userData.ir = ir;
      return g;
    });

    const brows = [-1, 1].map((s) => {
      const g = place(new THREE.Group(), s * 0.4, 0.41);
      const t = mk(new THREE.TorusGeometry(0.13, 0.014, 8, 20, Math.PI * 0.55), B(0xffffff), g);
      t.rotation.z = Math.PI / 2 - Math.PI * 0.275 - s * 0.15;
      return g;
    });
    const mouth = place(new THREE.Group(), 0, -0.24);
    mk(new THREE.CircleGeometry(0.12, 24, Math.PI, Math.PI), B(0xff6b8b), mouth);
    mk(new THREE.CircleGeometry(0.06, 16, Math.PI, Math.PI), B(0xffa3b6), mouth, 0, -0.07, 0.002);
    [-1, 1].forEach((s) => {
      const b = place(new THREE.Group(), s * 0.64, -0.1);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) mk(new THREE.CircleGeometry(0.015, 8), B(0xff4f7a), b, (i - 1.5) * 0.042, (j - 1) * 0.042, 0);
    });

    // Tablet
    const rrS = (w: number, h: number, r: number) => {
      const s = new THREE.Shape();
      const x = -w / 2;
      const y = -h / 2;
      s.moveTo(x + r, y);
      s.lineTo(x + w - r, y);
      s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r);
      s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h);
      s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r);
      s.quadraticCurveTo(x, y, x + r, y);
      return s;
    };
    const ex = (w: number, h: number, r: number, d: number) => {
      const g = new THREE.ExtrudeGeometry(rrS(w, h, r), { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 });
      g.translate(0, 0, -d / 2);
      return g;
    };
    const tablet = new THREE.Group();
    tablet.position.set(0, 0.35, 1.25);
    tablet.rotation.x = -0.25;
    robot.add(tablet);
    mk(ex(1.95, 1.32, 0.14, 0.08), new THREE.MeshStandardMaterial({ color: 0xe3d2ae, metalness: 1, roughness: 0.28 }), tablet);
    mk(new THREE.PlaneGeometry(1.84, 1.22), B(0x050506), tablet, 0, 0, 0.064);
    mk(new THREE.PlaneGeometry(1.72, 1.1), new THREE.MeshBasicMaterial({ map: TAB.t, toneMapped: false }), tablet, 0, 0, 0.07);
    [-1, 1].forEach((s) => {
      const h = new THREE.Group();
      h.position.set(s * 1.0, -0.1, 0);
      tablet.add(h);
      mk(S(0.22), white, h, 0, 0, -0.05).scale.set(1, 1.1, 0.8);
      for (let i = 0; i < 3; i++) mk(S(0.1), white, h, -s * 0.1, 0.15 - i * 0.12, 0.1).scale.set(1.5, 0.8, 0.8);
      mk(S(0.1), white, h, s * 0.02, -0.2, -0.14).scale.set(0.9, 1.4, 0.8);
    });

    // Arms
    const Y = new THREE.Vector3(0, 1, 0);
    const limb = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
      m.position.copy(a).add(b).multiplyScalar(0.5);
      const d = b.clone().sub(a);
      m.scale.set(1, d.length(), 1);
      m.quaternion.setFromUnitVectors(Y, d.normalize());
    };
    const arms = [-1, 1].map((s) => {
      mk(S(0.34), white, robot, s * 1.12, 1, 0);
      return {
        s,
        sh: new THREE.Vector3(s * 1.12, 1, 0),
        up: mk(C(0.2, 0.2, 1, 20), white),
        fo: mk(C(0.17, 0.17, 1, 20), white),
        el: mk(S(0.2), dark),
        wr: mk(C(0.19, 0.19, 0.14), dark),
      };
    });

    // Hologram
    const holo = new THREE.Group();
    holo.position.set(2.9, 1.35, 0.2);
    robot.add(holo);
    const hm = (t: THREE.Texture) =>
      new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    mk(new THREE.PlaneGeometry(2.9, 2.03), hm(HOL.t), holo);
    const cardA = mk(new THREE.PlaneGeometry(1.2, 0.92), hm(CA.t), holo, -0.75, -1.55, 0.05);
    const cardB = mk(new THREE.PlaneGeometry(1.2, 0.92), hm(CB.t), holo, 0.75, -1.55, 0.05);
    const hl = new THREE.PointLight(0x5aa8ff, 1.4, 8);
    hl.position.set(0, 0, 0.8);
    holo.add(hl);

    // Sparkles
    const pg = new THREE.BufferGeometry();
    const pp = new Float32Array(120 * 3);
    for (let i = 0; i < pp.length; i += 3) {
      pp[i] = (Math.random() - 0.5) * 12;
      pp[i + 1] = Math.random() * 6 - 1.5;
      pp[i + 2] = (Math.random() - 0.5) * 5;
    }
    pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
    const spark = new THREE.Points(
      pg,
      new THREE.PointsMaterial({ color: 0xffc760, size: 0.05, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    spark.position.x = -1.2;
    scene.add(spark);

    // Live Data
    const P = [
      { n: "Instagram", c: "#ff6fb1", f: 91400, v: 0.75, g: 7.2 },
      { n: "X / Twitter", c: "#4d8dff", f: 62100, v: 0.5, g: 5.1 },
      { n: "YouTube", c: "#ff7a3d", f: 47800, v: 0.55, g: 3.9 },
      { n: "LinkedIn", c: "#5fd6ff", f: 28500, v: 0.5, g: 6.3 },
    ];
    const series = Array.from({ length: 14 }, (_, i) => 50 + Math.sin(i / 2) * 16 + Math.random() * 8);
    let likes = 27500;
    let coms = 6700;
    const fmt = (n: number) => (n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n | 0));

    function drawCard(m: ReturnType<typeof makeCanvas>, l: string, v: string, sub: string, col: string, fill: string, heart: boolean) {
      const c = m.c;
      c.clearRect(0, 0, 300, 230);
      c.shadowColor = col;
      c.shadowBlur = 18;
      roundRect(c, 10, 10, 280, 210, 24);
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = col;
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = col;
      if (heart) {
        c.beginPath();
        c.moveTo(82, 76);
        c.bezierCurveTo(60, 60, 62, 40, 76, 40);
        c.bezierCurveTo(80, 40, 82, 44, 82, 46);
        c.bezierCurveTo(82, 44, 84, 40, 88, 40);
        c.bezierCurveTo(102, 40, 104, 60, 82, 76);
        c.fill();
      } else {
        roundRect(c, 62, 40, 40, 30, 13);
        c.fill();
        c.beginPath();
        c.moveTo(74, 68);
        c.lineTo(72, 80);
        c.lineTo(86, 69);
        c.fill();
        c.fillStyle = "#3a2a08";
        c.fillRect(74, 52, 4, 4);
        c.fillRect(86, 52, 4, 4);
      }
      c.fillStyle = "#fff";
      c.font = "bold 27px sans-serif";
      c.textAlign = "left";
      c.fillText(l, 114, 66);
      c.textAlign = "center";
      c.font = "bold 70px sans-serif";
      c.fillText(v, 150, 142);
      c.font = "22px sans-serif";
      c.fillStyle = "#e9dcc8";
      c.fillText(`last 24h  ▲ ${sub}`, 150, 190);
      c.textAlign = "left";
      m.t.needsUpdate = true;
    }

    function tick() {
      P.forEach((p) => {
        p.f += (Math.random() * 9) | 0;
        p.v = clamp(p.v + (Math.random() - 0.5) * 0.06, 0.25, 0.9);
      });
      series.shift();
      series.push(clamp(series[series.length - 1] + (Math.random() - 0.45) * 10, 25, 90));
      likes += (Math.random() * 14) | 0;
      coms += (Math.random() * 4) | 0;

      let c = TAB.c;
      c.fillStyle = "#0a0e18";
      c.fillRect(0, 0, 512, 336);
      c.fillStyle = "#fff";
      c.font = "bold 28px sans-serif";
      c.fillText("SocialPulse", 20, 40);
      c.fillStyle = "#35e0c0";
      c.beginPath();
      c.arc(484, 30, 7, 0, Math.PI * 2);
      c.fill();
      c.font = "13px sans-serif";
      c.fillStyle = "#7fd6c8";
      c.fillText("LIVE", 440, 35);
      P.forEach((p, i) => {
        const y = 56 + i * 69;
        roundRect(c, 10, y, 492, 60, 12);
        c.fillStyle = "#141b2b";
        c.fill();
        drawSocialIcon(c, i, 22, y + 10);
        c.fillStyle = "#fff";
        c.font = "bold 18px sans-serif";
        c.fillText(p.n, 76, y + 26);
        c.font = "13px sans-serif";
        c.fillStyle = "#8fb7d9";
        c.fillText(`${fmt(p.f)} Followers`, 76, y + 47);
        roundRect(c, 270, y + 20, 210, 10, 5);
        c.fillStyle = "#232d44";
        c.fill();
        roundRect(c, 270, y + 20, 210 * p.v, 10, 5);
        c.fillStyle = p.c;
        c.fill();
        c.fillStyle = "#c8f06a";
        c.fillText(`+${p.g}%`, 274, y + 49);
      });
      TAB.t.needsUpdate = true;

      c = HOL.c;
      c.clearRect(0, 0, 800, 560);
      const tot = P.reduce((a, p) => a + p.f, 0);
      c.shadowColor = "#4aa8ff";
      c.shadowBlur = 26;
      roundRect(c, 14, 14, 772, 532, 40);
      c.fillStyle = "rgba(10,20,46,.9)";
      c.fill();
      const bg = c.createLinearGradient(0, 0, 800, 0);
      bg.addColorStop(0, "#4ac8ff");
      bg.addColorStop(0.8, "#5a8cff");
      bg.addColorStop(1, "#ffb43a");
      c.lineWidth = 6;
      c.strokeStyle = bg;
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = "#ff4fa3";
      c.beginPath();
      c.arc(52, 60, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#fff";
      c.font = "bold 30px sans-serif";
      c.fillText("LIVE SOCIAL ANALYTICS", 74, 72);
      c.font = "bold 96px sans-serif";
      c.fillText(tot.toLocaleString(), 40, 170);
      c.font = "24px sans-serif";
      c.fillStyle = "#bfe6ff";
      c.fillText("TOTAL FOLLOWERS", 44, 214);
      c.fillStyle = "#34e0d0";
      c.fillText(`▲ ${(series[13] / 10).toFixed(1)}% ENGAGEMENT`, 290, 214);
      c.strokeStyle = "rgba(120,200,255,.14)";
      c.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        c.beginPath();
        c.moveTo(44 + i * 68, 240);
        c.lineTo(44 + i * 68, 440);
        c.stroke();
      }
      for (let i = 0; i <= 4; i++) {
        c.beginPath();
        c.moveTo(44, 240 + i * 50);
        c.lineTo(588, 240 + i * 50);
        c.stroke();
      }
      const px = (i: number) => 44 + i * (544 / 13);
      const py = (v: number) => 440 - v * 2.1;
      c.beginPath();
      series.forEach((v, i) => (i ? c.lineTo(px(i), py(v)) : c.moveTo(px(i), py(v))));
      c.strokeStyle = "#2fe9d0";
      c.lineWidth = 4;
      c.stroke();
      c.lineTo(px(13), 440);
      c.lineTo(44, 440);
      const fg = c.createLinearGradient(0, 240, 0, 440);
      fg.addColorStop(0, "rgba(47,233,208,.35)");
      fg.addColorStop(1, "rgba(47,233,208,0)");
      c.fillStyle = fg;
      c.fill();
      c.fillStyle = "#bff7ee";
      series.forEach((v, i) => {
        c.beginPath();
        c.arc(px(i), py(v), 5, 0, Math.PI * 2);
        c.fill();
      });
      let a = -Math.PI / 2;
      P.forEach((p) => {
        const s = (p.f / tot) * Math.PI * 2;
        c.beginPath();
        c.arc(690, 300, 82, a, a + s - 0.05);
        c.strokeStyle = p.c;
        c.lineWidth = 36;
        c.stroke();
        a += s;
      });
      c.fillStyle = "#fff";
      c.font = "bold 28px sans-serif";
      c.textAlign = "center";
      c.fillText("REACH", 690, 310);
      c.textAlign = "left";
      c.font = "22px sans-serif";
      [44, 230, 420, 610].forEach((x, i) => {
        c.fillStyle = P[i].c;
        c.beginPath();
        c.arc(x, 505, 11, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#e8f2ff";
        c.fillText(P[i].n, x + 20, 513);
      });
      HOL.t.needsUpdate = true;

      drawCard(CA, "LIKES", fmt(likes), "+8.4%", "#ff5fae", "rgba(60,15,45,.9)", true);
      drawCard(CB, "COMMENTS", fmt(coms), "+5.9%", "#ffc23a", "rgba(55,38,8,.9)", false);
    }
    tick();
    const tickId = window.setInterval(tick, 450);

    const ptr = { x: 0, y: 0.2 };
    const clock = new THREE.Clock();
    let last = -9;
    let bounce = 0;
    const look = new THREE.Vector3(0, 2, 8);
    const tw = new THREE.Vector3();
    let blink = 0;
    let nextBlink = 2;

    const onMove = (e: PointerEvent) => {
      ptr.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      ptr.y = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
      last = clock.getElapsedTime();
    };
    const onDown = () => {
      bounce = 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });

    let raf = 0;
    function loop() {
      raf = window.requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      bounce *= 0.93;
      robot.position.y = Math.sin(t * 1.2) * 0.06 + Math.abs(Math.sin(bounce * 6)) * bounce * 0.25;
      robot.scale.y = 1 - Math.sin(bounce * 9) * bounce * 0.04;
      head.position.y = 2.35 + Math.sin(t * 1.6) * 0.02;
      head.rotation.z = Math.sin(t * 0.8) * 0.03;
      tablet.position.y = 0.35 + Math.sin(t * 1.5) * 0.015;

      const idle = t - last;
      let m = "cursor";
      if (idle > 3) m = ["tablet", "holo", "tablet", "cursor"][Math.floor((idle - 3) / 2.3) % 4];
      if (m === "cursor") tw.set(ptr.x, ptr.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(8).add(camera.position);
      else if (m === "tablet") tablet.getWorldPosition(tw);
      else holo.getWorldPosition(tw);

      look.lerp(tw, 0.09);
      robot.updateMatrixWorld(true);
      const lv = robot.worldToLocal(look.clone()).sub(head.position);
      const yaw = Math.atan2(lv.x, lv.z);
      const pit = Math.atan2(-lv.y, Math.hypot(lv.x, lv.z));
      head.rotation.y += (clamp(yaw * 0.4, -0.6, 0.6) - head.rotation.y) * 0.1;
      head.rotation.x += (clamp(pit * 0.4, -0.35, 0.4) - head.rotation.x) * 0.1;
      head.updateMatrixWorld(true);

      eyes.forEach((g) => {
        const v = head.worldToLocal(look.clone()).sub(g.position);
        const ir = g.userData.ir as THREE.Group;
        const ox = clamp(Math.atan2(v.x, v.z) / 0.6, -1, 1) * 0.065;
        const oy = clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)) / 0.5, -1, 1) * 0.055;
        ir.position.x += (ox - ir.position.x) * 0.3;
        ir.position.y += (oy - ir.position.y) * 0.3;
      });
      if (t > nextBlink) {
        blink = t;
        nextBlink = t + 2 + Math.random() * 3;
      }
      const b = t - blink < 0.14 ? 0.08 : 1;
      eyes.forEach((e) => {
        e.scale.y += (b - e.scale.y) * 0.5;
      });
      brows.forEach((g, i) => {
        g.position.y = 0.41 + Math.sin(t * 1.7 + i) * 0.006 + bounce * 0.05 + (m === "holo" ? 0.03 : 0);
      });
      mouth.scale.set(1 + bounce * 0.3, 1 + Math.sin(t * 2.2) * 0.05 + bounce * 0.5, 1);
      aring.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
      ah.material.opacity = 0.65 + Math.sin(t * 3) * 0.2;

      arms.forEach((a) => {
        const hp = robot.worldToLocal(tablet.localToWorld(new THREE.Vector3(a.s * 1.0, -0.1, -0.06)));
        const d = hp.clone().sub(a.sh);
        const L = Math.min(d.length(), 1.96);
        const dir = d.normalize();
        const pole = new THREE.Vector3(a.s * 0.7, -1, -0.2);
        pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
        const el = a.sh.clone().addScaledVector(dir, L / 2).addScaledVector(pole, Math.sqrt(Math.max(0, 1 - (L * L) / 4)));
        const wr = a.sh.clone().addScaledVector(dir, L);
        limb(a.up, a.sh, el);
        limb(a.fo, el, wr);
        a.el.position.copy(el);
        a.wr.position.copy(wr);
        a.wr.quaternion.copy(a.fo.quaternion);
      });

      holo.rotation.y = -0.12 + Math.sin(t * 0.6) * 0.06;
      holo.position.y = 1.35 + Math.sin(t * 1.3) * 0.05;
      cardA.position.y = -1.55 + Math.sin(t * 1.8) * 0.04;
      cardB.position.y = -1.55 + Math.cos(t * 1.8) * 0.04;
      const pa = pg.attributes.position as THREE.BufferAttribute;
      for (let i = 1; i < pa.array.length; i += 3) {
        (pa.array as Float32Array)[i] += 0.004;
        if ((pa.array as Float32Array)[i] > 5.2) (pa.array as Float32Array)[i] = -1.8;
      }
      pa.needsUpdate = true;
      renderer.render(scene, camera);
    }
    loop();

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(tickId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      renderer.dispose();
    };
  }, [width, height]);

  if (fallback) {
    return (
      <img
        src="/mascot.jpg"
        alt=""
        style={{ width, height, objectFit: "contain", borderRadius: 12 }}
      />
    );
  }

  return <div ref={hostRef} style={{ width, height }} aria-hidden="true" />;
}
