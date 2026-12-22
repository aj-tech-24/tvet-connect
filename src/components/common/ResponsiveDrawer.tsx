'use client';

import React, { useEffect, useState } from 'react';
import { motion, useDragControls, useReducedMotion } from 'framer-motion';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';

export interface ResponsiveDrawerProps {
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  containerClassName?: string;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    setIsDesktop(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

/**
 * Unified slide-over drawer (desktop >= 768px) and swipe-to-dismiss bottom sheet (mobile < 768px).
 * Uses dragControls so vertical scrolling inside the sheet never accidentally dismisses it.
 */
export default function ResponsiveDrawer({
  onClose,
  children,
  maxWidthClass = 'md:max-w-[500px]',
  ariaLabel,
  ariaLabelledBy,
  containerClassName = '',
}: ResponsiveDrawerProps) {
  const isDesktop = useIsDesktop();
  const shouldReduceMotion = useReducedMotion();
  const dragControls = useDragControls();

  // Lock body scroll while open and restore previous value on unmount
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Escape key closes drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const canDrag = !isDesktop && !shouldReduceMotion;

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden ${containerClassName}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[1px]"
      />

      {/* Drawer (Desktop) / Bottom Sheet (Mobile) */}
      <motion.div
        initial={
          shouldReduceMotion
            ? { opacity: 0 }
            : isDesktop
              ? { x: '100%' }
              : { y: '100%' }
        }
        animate={
          shouldReduceMotion
            ? { opacity: 1 }
            : isDesktop
              ? { x: 0 }
              : { y: 0 }
        }
        exit={
          shouldReduceMotion
            ? { opacity: 0 }
            : isDesktop
              ? { x: '100%' }
              : { y: '100%' }
        }
        transition={{
          duration: shouldReduceMotion ? 0.01 : isDesktop ? 0.24 : 0.26,
          ease: MOTION_EASE,
        }}
        drag={canDrag ? 'y' : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.05, bottom: 0.5 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 500) {
            onClose();
          }
        }}
        className={
          isDesktop
            ? `fixed inset-y-0 right-0 z-10 w-full ${maxWidthClass} bg-[#F8FAFC] border-l border-slate-300 flex flex-col h-full shadow-2xl`
            : 'fixed inset-x-0 bottom-0 z-10 w-full max-h-[88dvh] bg-[#F8FAFC] border-t border-slate-300 rounded-t-lg flex flex-col shadow-2xl overflow-hidden'
        }
      >
        {/* Mobile Drag Handle Strip (44px touch area) */}
        <div
          onPointerDown={(e) => {
            if (canDrag) dragControls.start(e);
          }}
          className="md:hidden flex items-center justify-center min-h-[36px] py-2.5 shrink-0 cursor-grab active:cursor-grabbing touch-none bg-[#0F172A]"
          aria-hidden="true"
        >
          <span className="w-10 h-1 rounded-sm bg-slate-500" />
        </div>

        {children}
      </motion.div>
    </div>
  );
}
