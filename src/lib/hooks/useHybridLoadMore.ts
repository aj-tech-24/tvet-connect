import { useState, useEffect, useCallback, useRef } from 'react';

export interface UseHybridLoadMoreOptions {
  totalItems: number;
  initialBatchSize?: number;
  batchIncrement?: number;
  maxAutoBatches?: number; // Number of batches to auto-load on scroll before pausing for manual user click
  scrollThreshold?: number; // Distance in px from viewport bottom to trigger auto-load
}

export function useHybridLoadMore({
  totalItems,
  initialBatchSize = 18,
  batchIncrement = 18,
  maxAutoBatches = 2,
  scrollThreshold = 250,
}: UseHybridLoadMoreOptions) {
  const [visibleCount, setVisibleCount] = useState(initialBatchSize);
  const [autoBatchCount, setAutoBatchCount] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Reset batching when totalItems changes (e.g., search or filter applied)
  const prevTotalRef = useRef(totalItems);
  useEffect(() => {
    if (prevTotalRef.current !== totalItems) {
      setVisibleCount(initialBatchSize);
      setAutoBatchCount(0);
      prevTotalRef.current = totalItems;
    }
  }, [totalItems, initialBatchSize]);

  const hasMore = visibleCount < totalItems;
  const isAutoLoadingAllowed = autoBatchCount < maxAutoBatches;
  const isWaitingForManualClick = hasMore && !isAutoLoadingAllowed;

  // Manual click handler to fetch/reveal next batch
  const loadNextBatch = useCallback(() => {
    if (!hasMore || isLoadingMore) return;
    setIsLoadingMore(true);

    setTimeout(() => {
      setVisibleCount((prev) => Math.min(totalItems, prev + batchIncrement));
      setAutoBatchCount(0); // Reset auto counter so user gets another smooth scroll cycle if desired
      setIsLoadingMore(false);
    }, 180);
  }, [hasMore, isLoadingMore, totalItems, batchIncrement]);

  // Load all remaining items for power users
  const loadAll = useCallback(() => {
    if (!hasMore || isLoadingMore) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleCount(totalItems);
      setIsLoadingMore(false);
    }, 220);
  }, [hasMore, isLoadingMore, totalItems]);

  // IntersectionObserver on sentinelRef to auto-load while autoBatchCount < maxAutoBatches
  useEffect(() => {
    if (!hasMore || !isAutoLoadingAllowed) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first && first.isIntersecting && !isLoadingMore && isAutoLoadingAllowed) {
          setIsLoadingMore(true);
          setTimeout(() => {
            setVisibleCount((prev) => Math.min(totalItems, prev + batchIncrement));
            setAutoBatchCount((prev) => prev + 1);
            setIsLoadingMore(false);
          }, 150);
        }
      },
      { rootMargin: `0px 0px ${scrollThreshold}px 0px` }
    );

    const el = sentinelRef.current;
    if (el) observer.observe(el);

    return () => {
      if (el) observer.unobserve(el);
    };
  }, [hasMore, isAutoLoadingAllowed, isLoadingMore, totalItems, batchIncrement, scrollThreshold]);

  return {
    visibleCount: Math.min(visibleCount, totalItems),
    hasMore,
    isWaitingForManualClick,
    isLoadingMore,
    loadNextBatch,
    loadAll,
    sentinelRef,
    remainingCount: Math.max(0, totalItems - visibleCount),
  };
}
