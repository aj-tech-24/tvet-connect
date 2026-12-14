'use client';

import React, { useState, useEffect, useMemo, useRef, memo } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import MaterialIcon from '@/components/MaterialIcon';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';
import { formatReadableDate } from '@/lib/date-utils';
import { useDebounce } from '@/lib/hooks/useDebounce';
import {
  UnifiedDirectoryItem,
  getRouteForCategory,
  matchesSearchTokens,
} from '@/lib/directory-data';

function parseValidityDate(raw?: string): Date | null {
  if (!raw || raw === 'N/A') return null;
  const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function getQualificationValidityBadge(course: {
  validUntil?: string;
  status?: string;
}): { label: string; className: string } | null {
  const expiryDate = parseValidityDate(course.validUntil);
  if (expiryDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil(
      (expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (diffDays < 0) {
      return {
        label: 'Expired',
        className:
          'text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded shrink-0',
      };
    }
    if (diffDays <= 60) {
      return {
        label: 'Expiring soon',
        className:
          'text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded shrink-0',
      };
    }
    return {
      label: `Valid until ${formatReadableDate(course.validUntil)}`,
      className:
        'text-xs text-slate-700 bg-slate-100 px-2 py-0.5 rounded tabular-nums shrink-0',
    };
  }

  if (course.status === 'Expired') {
    return {
      label: 'Expired',
      className:
        'text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded shrink-0',
    };
  }
  if (course.status === 'Expiring Soon') {
    return {
      label: 'Expiring soon',
      className:
        'text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded shrink-0',
    };
  }
  if (course.status === 'WTR' || course.status === 'RTP') {
    return {
      label: course.status,
      className:
        'text-xs font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded shrink-0',
    };
  }

  return null;
}

export interface ListingDetailDrawerProps {
  item: UnifiedDirectoryItem;
  onClose: () => void;
}

const QUAL_PAGE_SIZE = 12;

const ListingDetailDrawer = memo(function ListingDetailDrawer({
  item,
  onClose,
}: ListingDetailDrawerProps) {
  const shouldReduceMotion = useReducedMotion();
  const [qualSearch, setQualSearch] = useState('');
  const debouncedQualSearch = useDebounce(qualSearch, 150);
  const [qualPage, setQualPage] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const copyLinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQualSearch('');
    setQualPage(1);
    setCopiedLink(false);
  }, [item.id]);

  useEffect(() => {
    setQualPage(1);
  }, [debouncedQualSearch]);

  useEffect(() => {
    return () => {
      if (copyLinkTimerRef.current) clearTimeout(copyLinkTimerRef.current);
    };
  }, []);

  const primaryPhone = item.phone?.split(/[\/;|]/)[0]?.trim() || '';
  const dialDigits = primaryPhone.replace(/[^+\d]/g, '');
  const hasDialablePhone = Boolean(primaryPhone && dialDigits.length >= 6);

  const cleanMuniDisplay =
    item.municipality === 'Regional / Davao City' ? 'Davao City' : item.municipality;

  const hasMapTarget =
    item.category === 'assessor'
      ? Boolean(item.streetAddress || item.affiliation)
      : Boolean(
          item.streetAddress ||
            item.institutionName ||
            (item.latitude && item.longitude)
        );

  const mapsHref = useMemo(() => {
    const mapQueryParts = [
      item.category === 'assessor'
        ? item.affiliation
        : item.institutionName || item.name,
      item.streetAddress,
      item.streetAddress?.toLowerCase().includes(cleanMuniDisplay.toLowerCase())
        ? ''
        : cleanMuniDisplay,
    ].filter(Boolean);

    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      mapQueryParts.join(', ')
    )}`;
  }, [item, cleanMuniDisplay]);

  const filteredDrawerCourses = useMemo(() => {
    if (!debouncedQualSearch.trim()) return item.courses;
    return item.courses.filter((c) =>
      matchesSearchTokens(`${c.title} ${c.sector}`, debouncedQualSearch)
    );
  }, [item.courses, debouncedQualSearch]);

  const totalQualPages = Math.max(
    1,
    Math.ceil(filteredDrawerCourses.length / QUAL_PAGE_SIZE)
  );
  const paginatedQualifications = useMemo(() => {
    const start = (qualPage - 1) * QUAL_PAGE_SIZE;
    return filteredDrawerCourses.slice(start, start + QUAL_PAGE_SIZE);
  }, [filteredDrawerCourses, qualPage]);

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    const categoryRoute = getRouteForCategory(item.category);
    const shareUrl = `${window.location.origin}${categoryRoute}?selected=${encodeURIComponent(item.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedLink(true);
    if (copyLinkTimerRef.current) clearTimeout(copyLinkTimerRef.current);
    copyLinkTimerRef.current = setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-item-title"
    >
      {/* Dark Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: shouldReduceMotion ? 0.01 : 0.22 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#0F172A]/60 backdrop-blur-[1px]"
      />

      {/* Right-Side 3-Zone Drawer Panel */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 0 } : { x: '100%' }}
        animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { x: '100%' }}
        transition={{ duration: shouldReduceMotion ? 0.01 : 0.28, ease: MOTION_EASE }}
        className="fixed inset-y-0 right-0 z-10 w-full sm:max-w-[480px] bg-white border-l border-slate-200 flex flex-col h-full shadow-2xl"
      >
        {/* 1. Fixed Top Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="bg-slate-100 text-slate-700 text-xs font-medium px-2 py-0.5 rounded">
                {item.drawerBadge}
              </span>
              {item.status === 'Expired' ? (
                <span className="text-xs font-medium px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                  Expired
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <MaterialIcon name="verified" className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Verified</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Close listing details"
            >
              <MaterialIcon name="close" className="w-4 h-4" />
            </button>
          </div>

          <h2
            id="drawer-item-title"
            className="font-display mt-2 text-lg font-bold text-[#0F172A] leading-snug tracking-tight"
          >
            {item.name}
          </h2>

          <p className="mt-0.5 text-sm text-slate-600">{item.locationContext}</p>

          {/* Quick Action Row */}
          <div className="mt-4 flex flex-wrap gap-2">
            {hasDialablePhone && (
              <a
                href={`tel:${dialDigits}`}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
              >
                <MaterialIcon name="call" className="w-3.5 h-3.5 shrink-0" />
                <span>Call {primaryPhone}</span>
              </a>
            )}

            {hasMapTarget && (
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
              >
                <span>Open in Maps</span>
                <MaterialIcon name="open_in_new" className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </a>
            )}

            {item.category === 'assessment' && (
              <Link
                href={`/schedules?center=${encodeURIComponent(item.id)}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-md border border-blue-200 bg-blue-50 text-[#1D4ED8] hover:bg-blue-100 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
              >
                <MaterialIcon name="fact_check" className="w-3.5 h-3.5 shrink-0" />
                <span>Assessment Schedules</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              {copiedLink ? (
                <>
                  <MaterialIcon name="check" className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-emerald-700">Copied!</span>
                </>
              ) : (
                <>
                  <MaterialIcon name="link" className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 2. Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6">
          {/* Section A: Clean Entity Metadata List */}
          <dl className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/40">
            {item.category !== 'assessor' ? (
              <>
                {item.category === 'training' &&
                  item.institutionName &&
                  item.institutionName !== item.name && (
                    <div className="px-4 py-3">
                      <dt className="text-xs font-medium text-slate-600">
                        Training institution
                      </dt>
                      <dd className="mt-0.5 text-sm font-medium text-slate-900 leading-snug">
                        {item.institutionName}
                      </dd>
                    </div>
                  )}

                {item.streetAddress && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">Street address</dt>
                    <dd className="mt-0.5 text-sm text-slate-900 leading-snug">
                      {item.streetAddress}
                    </dd>
                  </div>
                )}

                <div className="grid grid-cols-2 divide-x divide-slate-100">
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">
                      Municipality / City
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {cleanMuniDisplay}
                    </dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">Region</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {item.region}
                    </dd>
                  </div>
                </div>

                {item.district && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">District</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {item.district}
                    </dd>
                  </div>
                )}

                {item.manager && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">
                      {item.category === 'cbtvet' ? 'Focal person' : 'Center manager'}
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {item.manager}
                    </dd>
                  </div>
                )}

                {item.phone && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">Contact number</dt>
                    <dd className="mt-0.5">
                      {hasDialablePhone ? (
                        <a
                          href={`tel:${dialDigits}`}
                          className="font-mono text-sm text-blue-700 hover:underline"
                        >
                          {item.phone}
                        </a>
                      ) : (
                        <span className="font-mono text-sm text-slate-900">
                          {item.phone}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </>
            ) : (
              <>
                {item.affiliation && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">
                      Affiliation / Center
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900 leading-snug">
                      {item.affiliation}
                    </dd>
                  </div>
                )}

                <div className="grid grid-cols-2 divide-x divide-slate-100">
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">
                      Municipality / City
                    </dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {cleanMuniDisplay}
                    </dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">Region</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {item.region}
                    </dd>
                  </div>
                </div>

                {item.district && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">District</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {item.district}
                    </dd>
                  </div>
                )}

                {item.sector && (
                  <div className="px-4 py-3">
                    <dt className="text-xs font-medium text-slate-600">Sector</dt>
                    <dd className="mt-0.5 text-sm font-medium text-slate-900">
                      {item.sector}
                    </dd>
                  </div>
                )}

                <div className="px-4 py-3">
                  <dt className="text-xs font-medium text-slate-600">Accreditation</dt>
                  <dd className="mt-1">
                    {item.status === 'Expired' ? (
                      <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                        Expired
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <MaterialIcon name="verified" className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Verified</span>
                      </span>
                    )}
                  </dd>
                </div>
              </>
            )}
          </dl>

          {/* Section B: Accredited Qualifications / Programs (hidden for CBTVET help centers) */}
          {item.category === 'cbtvet' ? (
            <div className="rounded-lg border border-blue-200/80 bg-blue-50/50 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-[#1D4ED8] flex items-center gap-1.5">
                <MaterialIcon name="location_on" className="w-4 h-4" />
                <span>Provincial Extension &amp; Inquiry Desk</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                This CBTVET Center serves as an LGU help desk for public TVET inquiries, training guidance, and coordination with the Davao del Sur Provincial Office.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Accredited Qualifications ({item.courses.length})
              </h3>
              {totalQualPages > 1 && (
                <span className="text-xs text-slate-600 font-mono tabular-nums">
                  Page {qualPage}/{totalQualPages}
                </span>
              )}
            </div>

            {item.courses.length > 6 && (
              <div className="relative">
                <MaterialIcon
                  name="search"
                  className="w-4 h-4 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={qualSearch}
                  onChange={(e) => setQualSearch(e.target.value)}
                  placeholder="Filter qualifications or sectors..."
                  aria-label="Filter accredited qualifications"
                  className="w-full h-8 pl-8 pr-7 text-xs border border-slate-300 rounded-md bg-white text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                {qualSearch && (
                  <button
                    type="button"
                    onClick={() => setQualSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    aria-label="Clear qualification filter"
                  >
                    <MaterialIcon name="close" className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {filteredDrawerCourses.length === 0 ? (
              <div className="border border-slate-200 rounded-lg px-4 py-6 text-center text-xs text-slate-600 bg-white">
                No qualifications match &ldquo;{qualSearch}&rdquo;.
              </div>
            ) : (
              <>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 bg-white">
                  {paginatedQualifications.map((course, idx) => {
                    const validityBadge = getQualificationValidityBadge(course);

                    return (
                      <div key={`${course.title}-${idx}`} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-900 leading-snug">
                            {course.title}
                          </span>
                          {validityBadge && (
                            <span className={validityBadge.className}>
                              {validityBadge.label}
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-600">
                          <span className="truncate">
                            {course.sector}
                            {course.duration && course.duration !== 'N/A'
                              ? ` · ${course.duration}`
                              : ''}
                          </span>

                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                            <MaterialIcon name="verified" className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Verified</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {totalQualPages > 1 && (
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={qualPage <= 1}
                      onClick={() => setQualPage((p) => Math.max(1, p - 1))}
                      className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                    >
                      <MaterialIcon name="chevron_left" className="w-4 h-4" />
                      <span>Prev</span>
                    </button>
                    <span className="text-xs text-slate-600 tabular-nums">
                      Showing {(qualPage - 1) * QUAL_PAGE_SIZE + 1}&ndash;
                      {Math.min(qualPage * QUAL_PAGE_SIZE, filteredDrawerCourses.length)} of{' '}
                      {filteredDrawerCourses.length}
                    </span>
                    <button
                      type="button"
                      disabled={qualPage >= totalQualPages}
                      onClick={() => setQualPage((p) => Math.min(totalQualPages, p + 1))}
                      className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                    >
                      <span>Next</span>
                      <MaterialIcon name="chevron_right" className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
          )}
        </div>

        {/* 3. Compact Footer Note */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-600 shrink-0">
          {item.category === 'cbtvet'
            ? 'Community-Based TVET Help Center. Reach out directly to the LGU focal person for local inquiries.'
            : 'Public TESDA registry data. Confirm schedule and slot availability directly with the center.'}
        </div>
      </motion.div>
    </div>
  );
});

export default ListingDetailDrawer;
