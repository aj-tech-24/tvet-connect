'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';

export const MOTION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Unified 60-30-10 Navy / Royal Blue / Slate tonal palette for public & admin charts.
 */
export const INFOGRAPHIC_PALETTE = [
  '#1D4ED8',
  '#0F172A',
  '#2563EB',
  '#1E3A8A',
  '#3B82F6',
  '#334155',
  '#60A5FA',
  '#475569',
  '#93C5FD',
  '#64748B',
] as const;

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * Scroll-triggered easeOutExpo tabular numeral counter with reduced-motion fallback.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  durationMs = 850,
  prefix = '',
  suffix = '',
  className = '',
}: AnimatedNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 0.25 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!isInView) return;
    if (prefersReducedMotion || durationMs <= 0) {
      setDisplay(value);
      return;
    }

    let startTs: number | null = null;
    let rafId = 0;

    const tick = (now: number) => {
      if (startTs === null) startTs = now;
      const t = Math.min((now - startTs) / durationMs, 1);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = eased * value;
      setDisplay(
        decimals > 0
          ? Number(next.toFixed(decimals))
          : Math.round(next)
      );
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, decimals, durationMs, isInView, prefersReducedMotion]);

  const formatted =
    decimals > 0
      ? display.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(display).toLocaleString();

  return (
    <span ref={ref} className={`tabular-nums font-mono ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

interface StaggerGroupProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}

export function StaggerGroup({
  children,
  className = '',
  staggerDelay = 0.055,
}: StaggerGroupProps) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={prefersReducedMotion ? false : 'hidden'}
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.div
      variants={
        prefersReducedMotion
          ? undefined
          : {
              hidden: { opacity: 0, y: 14 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.42, ease: MOTION_EASE },
              },
            }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface ToggleOption<T extends string> {
  id: T;
  label: string;
}

interface SpringSegmentedToggleProps<T extends string> {
  layoutId: string;
  options: readonly ToggleOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  variant?: 'navy' | 'blue';
  size?: 'xs' | 'sm';
  dark?: boolean;
  className?: string;
}

/**
 * Tactile segmented control with Framer Motion spring pill indicator.
 */
export function SpringSegmentedToggle<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'navy',
  size = 'xs',
  dark = false,
  className = '',
}: SpringSegmentedToggleProps<T>) {
  const prefersReducedMotion = useReducedMotion();
  const activeBg =
    variant === 'blue' ? 'bg-[#1D4ED8]' : dark ? 'bg-[#334155]' : 'bg-[#0F172A]';
  const paddingClass = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-[11px]';
  const trackClass = dark
    ? 'border-slate-700 bg-[#1E293B]'
    : 'border-slate-300 bg-[#E4EBF3]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 rounded-md border p-0.5 ${trackClass} ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`relative rounded font-semibold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] whitespace-nowrap active:scale-[0.98] ${paddingClass} ${
              isActive
                ? 'text-[#F8FAFC]'
                : dark
                  ? 'text-slate-300 hover:text-[#F8FAFC]'
                  : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 36 }
                }
                className={`absolute inset-0 rounded ${activeBg} shadow-2xs`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface AnimatedProgressBarProps {
  percent: number;
  delay?: number;
  heightClass?: string;
  trackClass?: string;
  fillClass?: string;
}

/**
 * Scroll-triggered horizontal infographic progress bar with smooth easeOutExpo fill.
 */
export function AnimatedProgressBar({
  percent,
  delay = 0,
  heightClass = 'h-2',
  trackClass = 'bg-slate-100',
  fillClass = 'bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8]',
}: AnimatedProgressBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className={`w-full ${heightClass} ${trackClass} rounded-full overflow-hidden`}>
      <motion.div
        initial={prefersReducedMotion ? { width: `${clamped}%` } : { width: '0%' }}
        whileInView={{ width: `${clamped}%` }}
        viewport={{ once: true, amount: 0.2 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.72, delay, ease: MOTION_EASE }
        }
        className={`h-full rounded-full ${fillClass}`}
      />
    </div>
  );
}
