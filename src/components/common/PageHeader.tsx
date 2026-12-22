'use client';

import React from 'react';
import MaterialIcon, { type MaterialIconName } from '@/components/MaterialIcon';

export interface PageHeaderProps {
  eyebrow?: string;
  eyebrowIcon?: MaterialIconName;
  title: string;
  count?: number | string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  subBar?: React.ReactNode;
  fullWidth?: boolean;
}

export default function PageHeader({
  eyebrow,
  eyebrowIcon,
  title,
  count,
  subtitle,
  rightSlot,
  subBar,
  fullWidth = false,
}: PageHeaderProps) {
  const containerClass = fullWidth ? 'w-full' : 'max-w-7xl mx-auto';

  return (
    <div className="w-full bg-[#0F172A] text-[#F8FAFC] border-b border-slate-800 shrink-0">
      <div className={`${containerClass} px-4 sm:px-6 lg:px-8 py-4 sm:py-5`}>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            {eyebrow && (
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-400 mb-1">
                {eyebrowIcon && <MaterialIcon name={eyebrowIcon} className="w-3.5 h-3.5 shrink-0" />}
                <span>{eyebrow}</span>
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#F8FAFC] leading-tight">
                {title}
              </h1>
              {count !== undefined && (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#1E293B] border border-slate-700 font-mono text-xs font-semibold text-slate-200 tabular-nums">
                  {typeof count === 'number' ? count.toLocaleString() : count}
                </span>
              )}
            </div>

            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-snug max-w-2xl">
                {subtitle}
              </p>
            )}
          </div>

          {rightSlot && <div className="w-full md:w-auto md:shrink-0">{rightSlot}</div>}
        </div>
      </div>

      {subBar && (
        <div className="border-t border-slate-800 bg-[#E4EBF3] border-b border-slate-300/80 text-[#0F172A]">
          <div className={`${containerClass} px-4 sm:px-6 lg:px-8 py-2.5`}>{subBar}</div>
        </div>
      )}
    </div>
  );
}
