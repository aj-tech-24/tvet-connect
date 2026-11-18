'use client';

import React from 'react';
import { ChevronDown, CheckCircle2, Layers } from 'lucide-react';

interface LoadMoreTriggerProps {
  currentCount: number;
  totalCount: number;
  remainingCount: number;
  hasMore: boolean;
  isLoadingMore: boolean;
  isWaitingForManualClick: boolean;
  onLoadMore: () => void;
  onLoadAll?: () => void;
  entityName?: string;
  sentinelRef?: React.RefObject<HTMLDivElement>;
}

export function LoadMoreTrigger({
  currentCount,
  totalCount,
  remainingCount,
  hasMore,
  isLoadingMore,
  isWaitingForManualClick,
  onLoadMore,
  onLoadAll,
  entityName = 'items',
  sentinelRef,
}: LoadMoreTriggerProps) {
  if (totalCount === 0) return null;

  const percent = Math.min(100, Math.round((currentCount / totalCount) * 100));

  return (
    <div className="py-6 flex flex-col items-center justify-center space-y-3 w-full animate-in fade-in duration-200">
      {/* Invisible sentinel for IntersectionObserver auto-loading */}
      {sentinelRef && hasMore && (
        <div ref={sentinelRef} className="h-2 w-full pointer-events-none" aria-hidden="true" />
      )}

      {/* Progress pill indicator */}
      <div className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
        <div className="w-28 sm:w-36 bg-slate-200 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-tesda-blue h-1.5 rounded-full transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
        <span>
          Showing <strong className="text-slate-800 font-mono">{currentCount}</strong> of{' '}
          <strong className="text-slate-800 font-mono">{totalCount}</strong> {entityName} ({percent}%)
        </span>
      </div>

      {/* When more items exist */}
      {hasMore ? (
        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={isLoadingMore}
            className={`inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all shadow-xs cursor-pointer ${
              isWaitingForManualClick
                ? 'bg-tesda-navy text-white hover:bg-slate-900 ring-2 ring-tesda-blue/30 scale-102 hover:scale-105'
                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
            } disabled:opacity-50`}
          >
            {isLoadingMore ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                <span>Loading more {entityName}...</span>
              </>
            ) : (
              <>
                <span>Load More ({remainingCount} remaining)</span>
                <ChevronDown className="w-4 h-4 text-slate-400 group-hover:translate-y-0.5 transition-transform" />
              </>
            )}
          </button>

          {onLoadAll && remainingCount > 15 && (
            <button
              type="button"
              onClick={onLoadAll}
              disabled={isLoadingMore}
              className="text-[11px] text-slate-500 hover:text-tesda-blue font-semibold px-2 py-1 transition-colors hover:underline cursor-pointer"
            >
              Show all ({totalCount})
            </button>
          )}
        </div>
      ) : (
        <div className="inline-flex items-center space-x-1.5 text-xs text-slate-500 font-medium bg-slate-50 px-3.5 py-1.5 rounded-full border border-slate-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>All {totalCount} {entityName} displayed</span>
        </div>
      )}
    </div>
  );
}
