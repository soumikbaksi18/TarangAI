"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "paid";

/*
 * Shader orb. WebGL port of the ElevenLabs UI Orb (github.com/elevenlabs/ui),
 * MIT License, Copyright (c) 2025 Eleven Labs Inc.
 * Falls back to the CSS glass orb when WebGL2 isn't available.
 */
const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform float uTime; uniform float uAnimation; uniform float uOffsets[7];
uniform vec3 uColor1; uniform vec3 uColor2; uniform float uInputVolume; uniform float uOutputVolume; uniform float uOpacity; uniform float uEdge;
uniform sampler2D uPerlinTexture;
in vec2 vUv; out vec4 outColor;
const float PI = 3.14159265358979323846;
bool drawOval(vec2 p, float a, float b, bool rev, float soft, out vec4 color) {
  float oval = (p.x * p.x) / (a * a) + (p.y * p.y) / (b * b);
  float edge = smoothstep(1.0, 1.0 - soft, oval);
  if (edge > 0.0) {
    float g = rev ? (1.0 - (p.x / a + 1.0) / 2.0) : ((p.x / a + 1.0) / 2.0);
    g = mix(0.5, g, 0.1);
    color = vec4(vec3(g), 0.85 * edge);
    return true;
  }
  color = vec4(0.0);
  return false;
}
vec3 colorRamp(float g, vec3 c1, vec3 c2, vec3 c3, vec3 c4) {
  if (g < 0.33) return mix(c1, c2, g * 3.0);
  else if (g < 0.66) return mix(c2, c3, (g - 0.33) * 3.0);
  return mix(c3, c4, (g - 0.66) * 3.0);
}
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float noise2D(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float n = mix(mix(dot(hash2(i), f), dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
                mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
  return 0.5 + 0.5 * n;
}
float sharpRing(vec3 d, float t) { float n = mix(noise2D(vec2(d.x, t) * 5.0), noise2D(vec2(d.y, t) * 5.0), d.z); return 1.0 + (n - 0.5) * 2.5 * 0.45; }
float smoothRing(vec3 d, float t) { float n = mix(noise2D(vec2(d.x, t) * 6.0), noise2D(vec2(d.y, t) * 6.0), d.z); return 0.9 + (n - 0.5) * 5.0 * 0.2; }
float flow(vec3 d, float t) { return mix(texture(uPerlinTexture, vec2(t, d.x / 2.0)).r, texture(uPerlinTexture, vec2(t, d.y / 2.0)).r, d.z); }
void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  float radius = length(uv);
  float theta = atan(uv.y, uv.x);
  if (theta < 0.0) theta += 2.0 * PI;
  vec3 dec = vec3(theta / (2.0 * PI), mod(theta / (2.0 * PI) + 0.5, 1.0) + 1.0, abs(theta / PI - 1.0));
  float nz = flow(dec, radius * 0.03 - uAnimation * 0.2) - 0.5;
  theta += nz * mix(0.08, 0.25, uOutputVolume);
  vec4 color = vec4(1.0);
  float oc[7] = float[7](0.0, 0.5 * PI, 1.0 * PI, 1.5 * PI, 2.0 * PI, 2.5 * PI, 3.0 * PI);
  vec4 ov;
  for (int i = 0; i < 7; i++) {
    float c = oc[i] + 0.5 * sin(uTime / 20.0 + uOffsets[i]);
    float n = texture(uPerlinTexture, vec2(mod(c + uTime * 0.05, 1.0), 0.5)).r;
    float a = 0.5 + n * 0.3;
    float b = n * mix(3.5, 2.5, uInputVolume);
    float dt = min(abs(theta - c), min(abs(theta + 2.0 * PI - c), abs(theta - 2.0 * PI - c)));
    if (drawOval(vec2(dt, radius), a, b, i % 2 == 1, 0.6, ov)) {
      color.rgb = mix(color.rgb, ov.rgb, ov.a);
      color.a = max(color.a, ov.a);
    }
  }
  float r1 = sharpRing(dec, uTime * 0.1);
  float r2 = smoothRing(dec, uTime * 0.1);
  float in1 = radius + uInputVolume * 0.2;
  float in2 = radius + uInputVolume * 0.15;
  float ra1 = (in2 >= r1) ? mix(0.2, 0.6, uInputVolume) : 0.0;
  float ra2 = smoothstep(r2 - 0.05, r2 + 0.05, in1) * mix(0.15, 0.45, uInputVolume);
  color.rgb = 1.0 - (1.0 - color.rgb) * (1.0 - vec3(1.0) * max(ra1, ra2));
  color.rgb = colorRamp(color.r, vec3(0.0), uColor1, uColor2, vec3(1.0));
  float alpha = color.a * uOpacity * (1.0 - smoothstep(1.0 - uEdge, 1.0, radius));
  outColor = vec4(color.rgb * alpha, alpha);
}`;

const PALETTE: Record<"brand" | "paid", [string, string]> = {
  brand: ["#9C8CFF", "#BFE3FF"],
  paid: ["#3ccf8a", "#c8f3dc"],
};

const linear = (hex: string) => {
  const h = parseInt(hex.slice(1), 16);
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
};

/** Tileable value noise, the texture the shader flows over. */
function noiseTexture(N = 256) {
  const data = new Uint8Array(N * N * 4);
  const octaves: [number, number][] = [
    [4, 0.5],
    [8, 0.3],
    [16, 0.2],
  ];
  const grids = octaves.map(([g]) => Array.from({ length: g * g }, Math.random));
  const sm = (x: number) => x * x * (3 - 2 * x);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0;
      octaves.forEach(([G, w], q) => {
        const g = grids[q];
        const fx = (x / N) * G, fy = (y / N) * G;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = sm(fx - ix), ty = sm(fy - iy);
        const x1 = (ix + 1) % G, y1 = (iy + 1) % G;
        const a = g[iy * G + ix], b = g[iy * G + x1], c = g[y1 * G + ix], d = g[y1 * G + x1];
        const top = a + (b - a) * tx, bot = c + (d - c) * tx;
        v += w * (top + (bot - top) * ty);
      });
      const i = (y * N + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(v * 255);
      data[i + 3] = 255;
    }
  return { data, N };
}

export function Orb({ state, level = 0, size = 220 }: { state: OrbState; level?: number; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ state, level });
  const [noGL, setNoGL] = useState(false);

  useEffect(() => {
    live.current = { state, level };
  }, [state, level]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) {
      setNoGL(true);
      return;
    }
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = shader(gl.VERTEX_SHADER, VS);
    const fs = shader(gl.FRAGMENT_SHADER, FS);
    const pr = gl.createProgram()!;
    if (!vs || !fs) return setNoGL(true);
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return setNoGL(true);
    gl.useProgram(pr);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const { data, N } = noiseTexture();
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const U = (n: string) => gl.getUniformLocation(pr, n);
    gl.uniform1i(U("uPerlinTexture"), 0);
    gl.uniform1f(U("uEdge"), 2.5 / cv.width);
    gl.uniform1fv(U("uOffsets[0]"), Float32Array.from({ length: 7 }, () => Math.random() * Math.PI * 2));
    const uT = U("uTime"), uA = U("uAnimation"), uI = U("uInputVolume"), uO = U("uOutputVolume"), uOp = U("uOpacity");
    const uC1 = U("uColor1"), uC2 = U("uColor2");
    gl.viewport(0, 0, cv.width, cv.height);

    const st = { time: 0, anim: 0.1, cin: 0, cout: 0, speed: 0.1, op: 0, c1: linear(PALETTE.brand[0]), c2: linear(PALETTE.brand[1]) };
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      st.time += dt * 0.5;
      st.op = Math.min(1, st.op + dt * 2);
      const { state: s, level: lv } = live.current;
      const t = st.time * 2;
      let tIn = 0, tOut = 0.3;
      if (s === "listening") {
        tIn = clamp(0.25 + lv * 1.4 + Math.sin(t * 3.2) * 0.08);
        tOut = 0.45;
      } else if (s === "speaking") {
        tIn = clamp(0.2 + Math.abs(Math.sin(t * 4.1)) * 0.35);
        tOut = clamp(0.55 + Math.sin(t * 5.3) * 0.25);
      } else if (s === "thinking") {
        tIn = 0.15;
        tOut = 0.8;
      }
      st.cin += (tIn - st.cin) * 0.2;
      st.cout += (tOut - st.cout) * 0.2;
      st.speed += (0.1 + (1 - (st.cout - 1) ** 2) * 0.9 - st.speed) * 0.12;
      st.anim += dt * st.speed;
      // ease the colours toward green on payment
      const pal = PALETTE[s === "paid" ? "paid" : "brand"];
      const t1 = linear(pal[0]), t2 = linear(pal[1]);
      for (let i = 0; i < 3; i++) {
        st.c1[i] += (t1[i] - st.c1[i]) * 0.06;
        st.c2[i] += (t2[i] - st.c2[i]) * 0.06;
      }
      gl.uniform3fv(uC1, st.c1);
      gl.uniform3fv(uC2, st.c2);
      gl.uniform1f(uT, st.time);
      gl.uniform1f(uA, st.anim);
      gl.uniform1f(uI, st.cin);
      gl.uniform1f(uO, st.cout);
      gl.uniform1f(uOp, st.op);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(pr);
    };
  }, [size]);

  const active = state === "listening" || state === "speaking";
  return (
    <div
      className="orb-shell relative shrink-0 rounded-full bg-white"
      data-active={active}
      style={{ width: size, height: size } as CSSProperties}
      aria-hidden
    >
      <canvas ref={canvasRef} className="block size-full rounded-full" />
      {noGL && (
        <div className="orb absolute inset-0" data-state={state} style={{ position: "absolute", "--level": level, "--orb-size": `${size}px` } as CSSProperties}>
          <span className="orb-swirl" />
          <span className="orb-core" />
        </div>
      )}
    </div>
  );
}
