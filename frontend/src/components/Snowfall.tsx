import { useEffect, useRef } from "react";
import { isSnowSeason } from "../lib/season";

const FLAKE_AREA_PER_DOT = 15_000;
const MAX_DESKTOP_FLAKES = 120;
const MAX_MOBILE_FLAKES = 50;
const MOBILE_BREAKPOINT = 768;
const MAX_DEVICE_PIXEL_RATIO = 2;
const FLAKE_COLOR = "185, 205, 228";
const FLAKE_SHADOW = "rgba(120, 150, 190, 0.5)";

interface SnowBurstDetail {
  rect: DOMRect;
  amount: number;
}

interface Flake {
  x: number;
  y: number;
  radius: number;
  speed: number;
  sway: number;
  phase: number;
  opacity: number;
}

interface Chunk {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
}

function makeFlake(width: number, height: number, startAtRandomY = false): Flake {
  return {
    x: Math.random() * width,
    y: startAtRandomY ? Math.random() * height : -4,
    radius: 1 + Math.random() * 3,
    speed: 0.35 + Math.random() * 1.15,
    sway: 0.25 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    opacity: 0.42 + Math.random() * 0.42
  };
}

export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (
      !canvas ||
      !context ||
      !isSnowSeason() ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let width = 0;
    let height = 0;
    let frameId = 0;
    let elapsed = 0;
    const chunks: Chunk[] = [];
    let flakes: Flake[] = [];

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const maxFlakes = width < MOBILE_BREAKPOINT
        ? MAX_MOBILE_FLAKES
        : MAX_DESKTOP_FLAKES;
      const targetCount = Math.min(
        maxFlakes,
        Math.max(1, Math.ceil((width * height) / FLAKE_AREA_PER_DOT))
      );
      flakes = Array.from({ length: targetCount }, () => makeFlake(width, height, true));
    };

    const addBurst = (event: Event) => {
      const detail = (event as CustomEvent<SnowBurstDetail>).detail;
      if (!detail?.rect) return;
      const amount = Math.max(0, Math.min(28, Math.floor(detail.amount || 0)));
      for (let index = 0; index < amount; index += 1) {
        chunks.push({
          x: detail.rect.left + Math.random() * detail.rect.width,
          y: detail.rect.top + detail.rect.height * 0.75,
          vx: (Math.random() - 0.5) * 3.2,
          vy: -0.6 - Math.random() * 2.4,
          radius: 1.2 + Math.random() * 2.2,
          opacity: 0.85
        });
      }
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      context.shadowBlur = 3;
      context.shadowColor = FLAKE_SHADOW;

      flakes.forEach((flake) => {
        flake.y += flake.speed;
        flake.x += Math.sin(elapsed * 0.001 + flake.phase) * flake.sway;
        if (flake.y - flake.radius > height) {
          Object.assign(flake, makeFlake(width, height));
        }
        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(${FLAKE_COLOR}, ${flake.opacity})`;
        context.fill();
      });

      for (let index = chunks.length - 1; index >= 0; index -= 1) {
        const chunk = chunks[index];
        chunk.vy += 0.14;
        chunk.x += chunk.vx;
        chunk.y += chunk.vy;
        chunk.opacity -= 0.012;
        context.beginPath();
        context.arc(chunk.x, chunk.y, chunk.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(${FLAKE_COLOR}, ${Math.max(0, chunk.opacity)})`;
        context.fill();
        if (chunk.y > height + 8 || chunk.opacity <= 0) chunks.splice(index, 1);
      }

      context.shadowBlur = 0;
      elapsed += 16;
      frameId = window.requestAnimationFrame(draw);
    };

    const stop = () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
    };
    const start = () => {
      if (!frameId && document.visibilityState === "visible") {
        frameId = window.requestAnimationFrame(draw);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") stop();
      else start();
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("snow:burst", addBurst);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    start();

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      window.removeEventListener("snow:burst", addBurst);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      context.clearRect(0, 0, width, height);
    };
  }, []);

  if (!isSnowSeason()) return null;

  return <canvas ref={canvasRef} className="snowfall-canvas" aria-hidden="true" />;
}
