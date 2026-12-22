'use client';

import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';

export interface CenteredModalProps {
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  containerClassName?: string;
}

/**
 * Centered popup modal dialog with accessible keyboard handling (Escape),
 * backdrop click dismissal, body scroll lock, and crisp reduced-motion support.
 */
export default function CenteredModal({
  onClose,
  children,
  maxWidthClass = 'max-w-3xl',
  ariaLabel,
  ariaLabelledBy,
  containerClassName = '',
}: CenteredModalProps) {
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-hidden ${containerClassName}`}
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
        transition={{ duration: shouldReduceMotion ? 0.01 : 0.16 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#0F172A]/55 backdrop-blur-[1px]"
      />

      {/* Centered Dialog */}
      <motion.div
        initial={
          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }
        }
        animate={
          shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
        }
        exit={
          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }
        }
        transition={{
          duration: shouldReduceMotion ? 0.01 : 0.2,
          ease: MOTION_EASE,
        }}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[88dvh] bg-[#F8FAFC] border border-slate-300/90 rounded-lg shadow-2xl flex flex-col overflow-hidden`}
      >
        {children}
      </motion.div>
    </div>
  );
}
