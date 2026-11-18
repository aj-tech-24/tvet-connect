'use client';

import React, { useEffect, useRef } from 'react';

interface BlueprintBackgroundProps {
  /** Ref toggled true when an <input> is focused (zero React re-renders) */
  attenuatedRef: React.MutableRefObject<boolean>;
  /** Refs to card elements that receive --card-x / --card-y / --card-border-opacity */
  cardRefs: React.RefObject<HTMLElement | null>[];
}

interface BreathingNode {
  x: number;
  y: number;
  elapsed: number;
  duration: number;
}

const MAJOR_GRID = 96;
const LERP_FACTOR = 0.15;

const VIGNETTE_MASK =
  'radial-gradient(ellipse 70% 65% at 50% 50%, #000 35%, transparent 100%)';

export default function BlueprintBackground({
  attenuatedRef,
  cardRefs,
}: BlueprintBackgroundProps) {
  const revealLayerRef = useRef<HTMLDivElement | null>(null);
  const glowLayerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointerMq = window.matchMedia('(pointer: coarse)');

    let rafId = 0;
    let cleanupCurrentRun: (() => void) | null = null;

    const resetDynamicStyles = () => {
      if (revealLayerRef.current) {
        revealLayerRef.current.style.opacity = '0';
      }
      if (glowLayerRef.current) {
        glowLayerRef.current.style.opacity = '0';
      }
      cardRefs.forEach((ref) => {
        if (ref.current) {
          ref.current.style.setProperty('--card-border-opacity', '0');
        }
      });
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    const startOrStop = () => {
      if (cleanupCurrentRun) {
        cleanupCurrentRun();
        cleanupCurrentRun = null;
      }

      // Static fallback when reduced motion is requested or on coarse touch screens
      if (reducedMotionMq.matches || coarsePointerMq.matches) {
        resetDynamicStyles();
        return;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      let viewW = window.innerWidth;
      let viewH = window.innerHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);

      let cardRects: (DOMRect | null)[] = [];
      const refreshCardRects = () => {
        cardRects = cardRefs.map((ref) =>
          ref.current ? ref.current.getBoundingClientRect() : null
        );
      };

      const updateLayoutMetrics = () => {
        viewW = window.innerWidth;
        viewH = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewW * dpr);
        canvas.height = Math.floor(viewH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        refreshCardRects();
      };

      updateLayoutMetrics();

      const pickRandomIntersection = (): { x: number; y: number } => {
        const cols = Math.max(2, Math.floor(viewW / MAJOR_GRID));
        const rows = Math.max(2, Math.floor(viewH / MAJOR_GRID));
        const col = 1 + Math.floor(Math.random() * Math.max(1, cols - 1));
        const row = 1 + Math.floor(Math.random() * Math.max(1, rows - 1));
        return { x: col * MAJOR_GRID, y: row * MAJOR_GRID };
      };

      const nodes: BreathingNode[] = Array.from({ length: 4 }, (_, idx) => {
        const pos = pickRandomIntersection();
        const duration = 4000 + Math.random() * 2000;
        return {
          x: pos.x,
          y: pos.y,
          elapsed: (duration * idx) / 4,
          duration,
        };
      });

      let hasPointer = false;
      let initializedPos = false;
      let targetX = viewW * 0.5;
      let targetY = viewH * 0.5;
      let currX = targetX;
      let currY = targetY;
      let presence = 0;
      let attenuation = 1;
      let lastTime = performance.now();

      const onMouseMove = (e: MouseEvent) => {
        targetX = e.clientX;
        targetY = e.clientY;
        if (!initializedPos) {
          currX = targetX;
          currY = targetY;
          initializedPos = true;
        }
        hasPointer = true;
      };

      const onMouseLeave = () => {
        hasPointer = false;
      };

      const resizeObserver = new ResizeObserver(refreshCardRects);
      cardRefs.forEach((ref) => {
        if (ref.current) resizeObserver.observe(ref.current);
      });

      window.addEventListener('mousemove', onMouseMove, { passive: true });
      document.documentElement.addEventListener('mouseleave', onMouseLeave);
      window.addEventListener('resize', updateLayoutMetrics, { passive: true });
      window.addEventListener('scroll', refreshCardRects, { passive: true });

      const tick = (now: number) => {
        const dt = Math.min(now - lastTime, 64);
        lastTime = now;

        // 1. Smooth cursor lerp (0.15)
        currX += (targetX - currX) * LERP_FACTOR;
        currY += (targetY - currY) * LERP_FACTOR;

        // 2. Smooth presence & input-focus attenuation
        const targetPresence = hasPointer ? 1 : 0;
        presence += (targetPresence - presence) * 0.12;

        const targetAttenuation = attenuatedRef.current ? 0.3 : 1.0;
        attenuation += (targetAttenuation - attenuation) * 0.12;

        const spotOpacity = presence * attenuation;

        // 3. Direct DOM updates via CSS custom properties (zero React re-renders)
        const mx = `${currX.toFixed(1)}px`;
        const my = `${currY.toFixed(1)}px`;

        if (revealLayerRef.current) {
          revealLayerRef.current.style.setProperty('--mouse-x', mx);
          revealLayerRef.current.style.setProperty('--mouse-y', my);
          revealLayerRef.current.style.opacity = spotOpacity.toFixed(3);
        }

        if (glowLayerRef.current) {
          glowLayerRef.current.style.setProperty('--mouse-x', mx);
          glowLayerRef.current.style.setProperty('--mouse-y', my);
          glowLayerRef.current.style.opacity = spotOpacity.toFixed(3);
        }

        const borderOpacity = spotOpacity.toFixed(3);
        for (let i = 0; i < cardRefs.length; i++) {
          const el = cardRefs[i]?.current;
          const rect = cardRects[i];
          if (el && rect) {
            el.style.setProperty('--card-x', `${(currX - rect.left).toFixed(1)}px`);
            el.style.setProperty('--card-y', `${(currY - rect.top).toFixed(1)}px`);
            el.style.setProperty('--card-border-opacity', borderOpacity);
          }
        }

        // 4. Ambient idle breathing 7px crosshairs at 96px major intersections
        ctx.clearRect(0, 0, viewW, viewH);
        ctx.lineWidth = 1;

        const ambientAtten = attenuatedRef.current ? 0.4 : 1.0;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          n.elapsed += dt;
          if (n.elapsed >= n.duration) {
            const nextPos = pickRandomIntersection();
            n.x = nextPos.x;
            n.y = nextPos.y;
            n.elapsed = 0;
            n.duration = 4000 + Math.random() * 2000;
          }

          const phase = n.elapsed / n.duration;
          const alpha = Math.sin(phase * Math.PI) * 0.25 * ambientAtten;
          if (alpha > 0.005) {
            const cx = n.x + 0.5;
            const cy = n.y + 0.5;
            ctx.strokeStyle = `rgba(29, 78, 216, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(cx - 7, cy);
            ctx.lineTo(cx + 7, cy);
            ctx.moveTo(cx, cy - 7);
            ctx.lineTo(cx, cy + 7);
            ctx.stroke();
          }
        }

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);

      cleanupCurrentRun = () => {
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        window.removeEventListener('mousemove', onMouseMove);
        document.documentElement.removeEventListener('mouseleave', onMouseLeave);
        window.removeEventListener('resize', updateLayoutMetrics);
        window.removeEventListener('scroll', refreshCardRects);
      };
    };

    startOrStop();

    reducedMotionMq.addEventListener('change', startOrStop);
    coarsePointerMq.addEventListener('change', startOrStop);

    return () => {
      if (cleanupCurrentRun) cleanupCurrentRun();
      reducedMotionMq.removeEventListener('change', startOrStop);
      coarsePointerMq.removeEventListener('change', startOrStop);
    };
  }, [attenuatedRef, cardRefs]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#F8FAFC]"
    >
      {/* 1. Static Base Layer with Radial Vignette Mask */}
      <div
        className="absolute inset-0"
        style={{
          WebkitMaskImage: VIGNETTE_MASK,
          maskImage: VIGNETTE_MASK,
        }}
      >
        <svg className="w-full h-full">
          <defs>
            <pattern
              id="bp-static-microgrid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="rgba(148, 163, 184, 0.22)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#bp-static-microgrid)" />
        </svg>
      </div>

      {/* 2. Subtle Ambient Breathing Canvas (Masked with matching vignette) */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{
          WebkitMaskImage: VIGNETTE_MASK,
          maskImage: VIGNETTE_MASK,
        }}
      />

      {/* 3. Ultra-faint 260px Cursor Radial Glow */}
      <div
        ref={glowLayerRef}
        className="absolute inset-0 opacity-0 will-change-[opacity]"
        style={{
          background:
            'radial-gradient(260px circle at var(--mouse-x, -999px) var(--mouse-y, -999px), rgba(37, 99, 235, 0.05), transparent 100%)',
        }}
      />

      {/* 4. Interactive 260px Radial Blueprint Grid & 7px Precision Crosshairs Reveal */}
      <div
        ref={revealLayerRef}
        className="absolute inset-0 opacity-0 will-change-[opacity]"
        style={{
          WebkitMaskImage:
            'radial-gradient(260px circle at var(--mouse-x, -999px) var(--mouse-y, -999px), #000 0%, rgba(0,0,0,0.6) 55%, transparent 100%)',
          maskImage:
            'radial-gradient(260px circle at var(--mouse-x, -999px) var(--mouse-y, -999px), #000 0%, rgba(0,0,0,0.6) 55%, transparent 100%)',
        }}
      >
        <svg className="w-full h-full">
          <defs>
            <pattern
              id="bp-cursor-reveal"
              width="96"
              height="96"
              patternUnits="userSpaceOnUse"
            >
              {/* Crisp blue-slate 24px blueprint sub-grid */}
              <path
                d="M 24 0 L 24 96 M 48 0 L 48 96 M 72 0 L 72 96 M 0 24 L 96 24 M 0 48 L 96 48 M 0 72 L 96 72 M 96 0 L 0 0 0 96"
                fill="none"
                stroke="rgba(29, 78, 216, 0.20)"
                strokeWidth="1"
              />
              {/* 7px precision + crosshairs at major 96px intersections */}
              <path
                d="M 0 0.5 L 7 0.5 M 89 0.5 L 96 0.5 M 0.5 0 L 0.5 7 M 0.5 89 L 0.5 96"
                fill="none"
                stroke="rgba(29, 78, 216, 0.42)"
                strokeWidth="1.15"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#bp-cursor-reveal)" />
        </svg>
      </div>
    </div>
  );
}
