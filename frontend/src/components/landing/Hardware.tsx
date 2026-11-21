"use client";

import { useEffect, useRef, useState } from "react";
import "./hardware.css";

/**
 * How the printed parts fit together, in the STL files' own frame (millimetres, Z up, the display faces -Y).
 * Worked out from the parts' flat faces:
 *  - stand_bottom sits on the table; its front face (normal 0,-0.86,0.52) is the 59° rest for the display.
 *  - stand_top is the cap on the upper end of the stand's back slope (normal 0,0.51,0.86).
 *  - camera_plate sits inside the stand's hollow underside.
 * The display itself has no STL, so it is modelled here: a 7" panel, 194 x 110 mm, showing the counter screen.
 */
const REST = { n: [0, -0.86, 0.52], d: 5 } as const; // front face of the stand base
const BACK = { n: [0, 0.51, 0.86], d: 72 } as const; // back slope of the stand base
const PANEL = { w: 194, h: 110, glass: 2.6, body: 13, screenW: 155, screenH: 86, screenLift: 1.5 };

const KIT: { name: string; note: string; size?: string }[] = [
  { name: "7-inch touch display", note: "1024 × 600, runs the counter screen" },
  { name: "Stand base", note: "Printed wedge, holds the screen at 59°", size: "110 × 161 × 75 mm" },
  { name: "Stand cap", note: "Closes the top of the stand", size: "110 × 51 × 9 mm" },
  { name: "Camera plate", note: "Sits inside the stand", size: "96 × 64 × 12 mm" },
];

/**
 * The assembled counter device in 3D: the three printed parts from /public/models, positioned as they fit
 * together, plus a modelled display showing the app. Three.js loads only when the section is near the
 * screen, and rendering pauses while it is off screen.
 */
export function Hardware() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let disposed = false;
    let cleanup = () => {};

    const start = async () => {
      setStatus("loading");
      try {
        const THREE = await import("three");
        const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        if (disposed) return;

        const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
        const disposables: { dispose: () => void }[] = [];
        const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;

        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0xb7c2d8, 1.5));
        const key = new THREE.DirectionalLight(0xffffff, 2.4);
        key.position.set(180, 320, 260);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0xa9d8ff, 1.2);
        rim.position.set(-260, 160, -220);
        scene.add(rim);

        const camera = new THREE.PerspectiveCamera(30, 1, 1, 6000);
        const controls = new OrbitControls(camera, canvas);
        controls.enableDamping = true;
        controls.enablePan = false;
        controls.enableZoom = false; // never steal the page's scroll wheel
        controls.minPolarAngle = 0.35;
        controls.maxPolarAngle = Math.PI / 2 - 0.04; // stay above the table
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        // Everything is placed in the STL frame (Z up), then turned to three.js's Y-up at the end.
        const rig = new THREE.Group();

        // ---- printed parts
        const white = keep(new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.78, metalness: 0 }));
        const loader = new STLLoader();
        const [base, cap, plate] = await Promise.all(
          ["stand_bottom", "stand_top", "camera_plate"].map((n) => loader.loadAsync(`/models/${n}.stl`)),
        );
        if (disposed) return renderer.dispose();
        [base, cap, plate].forEach((g) => keep(g));

        // place geometry authored in its own frame into a frame with axes X, Y, Z at origin O
        const placeIn = (g: import("three").BufferGeometry, X: number[], Y: number[], Z: number[], O: number[]) =>
          g.applyMatrix4(new THREE.Matrix4().makeBasis(V(X), V(Y), V(Z)).setPosition(V(O)));

        // stand base: already in place
        base.computeVertexNormals();
        rig.add(new THREE.Mesh(base, white));

        // stand cap: lies on the back slope, its top edge at the slope's upper end
        {
          const n = V(BACK.n).normalize();
          const up = new THREE.Vector3(0, -0.86, 0.51).normalize(); // up the slope, towards the apex
          const top = n.clone().multiplyScalar(BACK.d);
          placeIn(cap, [1, 0, 0], up.clone().negate().toArray(), n.toArray(), top.toArray());
          cap.computeVertexNormals();
          rig.add(new THREE.Mesh(cap, white));
        }

        // camera plate: inside the hollow stand, resting on the table
        plate.translate(7, 58, 1.5);
        plate.computeVertexNormals();
        rig.add(new THREE.Mesh(plate, white));

        // ---- the display, leaning on the stand's front face
        {
          const n = V(REST.n).normalize(); // out of the screen
          const up = new THREE.Vector3(0, 0.52, 0.86).normalize(); // up the screen
          const origin = n.clone().multiplyScalar(REST.d);
          origin.addScaledVector(up, -origin.z / up.z); // bottom edge on the table
          origin.x = 55; // centred on the 110 mm stand
          const panel = new THREE.Group();
          panel.matrixAutoUpdate = false;
          panel.matrix.makeBasis(new THREE.Vector3(1, 0, 0), up, n).setPosition(origin);

          // metal back body, a little inset from the glass
          const body = new THREE.Mesh(
            keep(new THREE.BoxGeometry(PANEL.w - 24, PANEL.h - 14, PANEL.body)),
            keep(new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.45, metalness: 0.6 })),
          );
          body.position.set(0, PANEL.h / 2, PANEL.body / 2);
          panel.add(body);

          // black glass front with rounded corners
          const r = 9;
          const [w, h] = [PANEL.w, PANEL.h];
          const s = new THREE.Shape();
          s.moveTo(-w / 2 + r, 0);
          s.lineTo(w / 2 - r, 0);
          s.quadraticCurveTo(w / 2, 0, w / 2, r);
          s.lineTo(w / 2, h - r);
          s.quadraticCurveTo(w / 2, h, w / 2 - r, h);
          s.lineTo(-w / 2 + r, h);
          s.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
          s.lineTo(-w / 2, r);
          s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
          const glass = new THREE.Mesh(
            keep(
              new THREE.ExtrudeGeometry(s, {
                depth: PANEL.glass,
                bevelEnabled: true,
                bevelSize: 0.6,
                bevelThickness: 0.6,
                bevelSegments: 3,
                curveSegments: 10,
              }),
            ),
            keep(
              new THREE.MeshPhysicalMaterial({
                color: 0x07080b,
                roughness: 0.12,
                metalness: 0.1,
                clearcoat: 1,
                clearcoatRoughness: 0.08,
              }),
            ),
          );
          glass.position.z = PANEL.body;
          panel.add(glass);

          // the counter screen itself, lit from within
          const tex = keep(await new THREE.TextureLoader().loadAsync("/models/screen.jpg"));
          if (disposed) return renderer.dispose();
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          const screen = new THREE.Mesh(
            keep(new THREE.PlaneGeometry(PANEL.screenW, PANEL.screenH)),
            keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })),
          );
          screen.position.set(0, PANEL.h / 2 + PANEL.screenLift, PANEL.body + PANEL.glass + 0.75);
          panel.add(screen);

          rig.add(panel);
        }

        // Z-up (STL) to Y-up; the screen then faces +Z, towards the default camera
        rig.rotation.x = -Math.PI / 2;
        scene.add(rig);
        rig.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(rig);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        rig.position.set(-center.x, -box.min.y, -center.z);
        rig.updateMatrixWorld(true);
        box.setFromObject(rig);
        box.getCenter(center);

        // soft contact shadow on the "table"
        const shadowTex = (() => {
          const c = document.createElement("canvas");
          c.width = c.height = 128;
          const g = c.getContext("2d")!;
          const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
          grd.addColorStop(0, "rgba(11,29,58,0.32)");
          grd.addColorStop(1, "rgba(11,29,58,0)");
          g.fillStyle = grd;
          g.fillRect(0, 0, 128, 128);
          return keep(new THREE.CanvasTexture(c));
        })();
        const shadow = new THREE.Mesh(
          keep(new THREE.PlaneGeometry(size.x * 1.6, size.z * 1.9)),
          keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(center.x, 0.3, center.z);
        scene.add(shadow);

        // three-quarter front view
        const radius = size.length() / 2;
        const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.82;
        controls.target.set(center.x, center.y * 0.9, center.z);
        const home = new THREE.Vector3(0.62, 0.42, 1).normalize().multiplyScalar(dist).add(controls.target);
        camera.position.copy(home);
        camera.near = dist / 40;
        camera.far = dist * 8;

        const resize = () => {
          const cw = canvas.clientWidth;
          const ch = canvas.clientHeight;
          if (!cw || !ch) return;
          renderer.setSize(cw, ch, false);
          camera.aspect = cw / ch;
          camera.updateProjectionMatrix();
        };
        resize();
        controls.update();
        const ro = new ResizeObserver(resize);
        ro.observe(canvas);

        // gentle sway around the front until someone grabs it; render only while on screen
        let touched = false;
        controls.addEventListener("start", () => (touched = true));
        let raf = 0;
        let onScreen = true;
        const t0 = performance.now();
        const sph = new THREE.Spherical().setFromVector3(home.clone().sub(controls.target));
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (!onScreen) return;
          if (!touched && !still) {
            const sw = sph.clone();
            sw.theta = sph.theta + Math.sin(((now - t0) / 1000) * 0.35) * 0.55;
            camera.position.setFromSpherical(sw).add(controls.target);
          }
          controls.update();
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(loop);
        const vis = new IntersectionObserver(([e]) => (onScreen = e.isIntersecting));
        vis.observe(canvas);

        setStatus("ready");

        cleanup = () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          vis.disconnect();
          controls.dispose();
          disposables.forEach((d) => d.dispose());
          renderer.dispose();
        };
      } catch (err) {
        console.error("Hardware viewer", err);
        if (!disposed) setStatus("error");
      }
    };

    // load three.js and the models only when the section is about to be seen
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        void start();
      },
      { rootMargin: "400px 0px" },
    );
    near.observe(wrap);

    return () => {
      disposed = true;
      near.disconnect();
      cleanup();
    };
  }, []);

  return (
    <section className="hw" id="hardware" aria-label="Counter hardware">
      <div className="hw-copy">
        <p className="eyebrow">Hardware</p>
        <h2>The counter, on the counter</h2>
        <p className="hw-lede">
          A 7-inch touch display on a 3D-printed stand, angled for the customer. Drag the model to look around it.
        </p>
        <ul className="hw-kit">
          {KIT.map((k) => (
            <li key={k.name}>
              <span className="tx">
                <strong>{k.name}</strong>
                <small>{k.note}</small>
              </span>
              {k.size && <span className="dim">{k.size}</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="hw-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className="hw-canvas" aria-label="3D model of the assembled TarangAI counter device" role="img" />
        {status !== "ready" && (
          <div className="hw-status" aria-live="polite">
            {status === "error" ? "3D preview isn't available in this browser" : "Loading 3D model…"}
          </div>
        )}
        <span className="hw-hint" aria-hidden>
          <svg viewBox="0 0 20 20">
            <path d="M3 10a7 3.2 0 0 0 14 0M17 10a7 3.2 0 0 0-14 0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2.4" />
            <path d="m14.6 6.6 2.4.9-.9 2.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Drag to rotate
        </span>
      </div>
    </section>
  );
}
