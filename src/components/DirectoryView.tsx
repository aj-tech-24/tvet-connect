'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback, memo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';
import PageHeader from '@/components/common/PageHeader';
import ResponsiveDrawer from '@/components/common/ResponsiveDrawer';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';
import { GroupedAssessmentCenter } from '@/lib/types';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { matchesMunicipalityFilter, normalizeMunicipalityKey, extractMunicipality } from '@/lib/dpa-mask';
import {
  DAVSUR_MUNICIPALITIES,
  NC_LEVELS_LIST,
  SECTORS_LIST,
  UnifiedDirectoryItem,
  buildAssessmentDirectoryItems,
  buildCbtvetDirectoryItems,
  buildTrainingCenterItems,
  formatInstitutionName,
  matchesPrecomputedCorpus,
  matchesSectorGroup,
  parseSearchQueryTokens,
  resolveAddressCoordinates,
  useDirectoryDataset,
  type DirectoryInitialDataset,
} from '@/lib/directory-data';

export type { UnifiedDirectoryItem };

// Lazy-load Leaflet Map chunk strictly on /assessment-centers and /training-centers
const MapLeaflet = dynamic(() => import('@/components/MapLeaflet'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[360px] bg-[#F8FAFC] flex items-center justify-center animate-pulse">
      <p className="text-xs font-medium text-slate-600">Loading interactive street map...</p>
    </div>
  ),
});

// Lazy-load Slide-Over Detail Drawer chunk strictly when a listing is inspected
const ListingDetailDrawer = dynamic(() => import('@/components/ListingDetailDrawer'), {
  ssr: false,
});

type DirectoryTab = 'all' | 'assessment' | 'training' | 'assessor' | 'cbtvet';

function parseTabParam(rawTab: string | null | undefined): DirectoryTab {
  const val = (rawTab || '').toLowerCase().trim();
  if (val === 'assessment' || val === 'assessment-centers') return 'assessment';
  if (val === 'training' || val === 'training-centers' || val === 'courses') return 'training';
  if (val === 'assessor' || val === 'assessors' || val === 'assessors-trainers') return 'assessor';
  if (val === 'cbtvet' || val === 'cbtvet-centers') return 'cbtvet';
  return 'all';
}

function normalizeMunicipalityParam(rawMuni: string | null | undefined): string {
  if (!rawMuni || rawMuni.trim().toLowerCase() === 'all') return 'all';
  const normKey = normalizeMunicipalityKey(rawMuni);
  const matched = DAVSUR_MUNICIPALITIES.find(
    (m) => normalizeMunicipalityKey(m) === normKey
  );
  return matched || rawMuni.trim();
}

function parsePageParam(rawPage: string | null | undefined): number {
  const n = parseInt(rawPage || '1', 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

interface DirectoryListingCardProps {
  item: UnifiedDirectoryItem;
  isMapSelected: boolean;
  isMapHovered?: boolean;
  hideCategoryBadge?: boolean;
  showMapAction: boolean;
  cardRef?: (el: HTMLElement | null) => void;
  onActivate: (item: UnifiedDirectoryItem) => void;
  onOpenDetails: (item: UnifiedDirectoryItem) => void;
  onSelectMap: (item: UnifiedDirectoryItem) => void;
  onHoverStart?: (id: string) => void;
  onHoverEnd?: () => void;
}

const DirectoryListingCard = memo(function DirectoryListingCard({
  item,
  isMapSelected,
  isMapHovered = false,
  hideCategoryBadge = false,
  showMapAction,
  cardRef,
  onActivate,
  onOpenDetails,
  onSelectMap,
  onHoverStart,
  onHoverEnd,
}: DirectoryListingCardProps) {
  const visibleChips = item.chips.slice(0, 3);
  const hiddenChipCount = item.chips.length - visibleChips.length;
  const isHighlighted = isMapSelected || isMapHovered;

  return (
    <article
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={() => onActivate(item)}
      onMouseEnter={onHoverStart ? () => onHoverStart(item.id) : undefined}
      onMouseLeave={onHoverEnd}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onActivate(item);
        }
      }}
      className={`bg-[#F8FAFC] border rounded-lg p-3.5 sm:p-4 transition-all duration-150 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] active:scale-[0.995] ${
        isHighlighted
          ? 'border-[#1D4ED8] bg-blue-50/50 ring-1 ring-[#1D4ED8]/20 shadow-sm'
          : 'border-slate-300/85 hover:border-[#0F172A]/60 hover:bg-[#EEF3F9] hover:shadow-sm'
      }`}
    >
      {/* Tier 1: Title + Status Dot Badge */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          {!hideCategoryBadge && (
            <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              {item.categoryLabel}
            </span>
          )}
          <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug group-hover:text-[#1D4ED8] transition-colors line-clamp-2">
            {item.name}
          </h2>
        </div>

        {item.status === 'Expired' ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            <span>Expired</span>
          </span>
        ) : item.status === 'Expiring Soon' ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>Expiring</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/90 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Verified</span>
          </span>
        )}
      </div>

      {/* Tier 2: Compact Metadata Line + Subtitle */}
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
          <MaterialIcon name="location_on" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{item.municipality}</span>
        </span>
        {item.sector && (
          <>
            <span className="text-slate-300" aria-hidden="true">
              &middot;
            </span>
            <span className="truncate max-w-[180px] sm:max-w-[240px]">{item.sector}</span>
          </>
        )}
        {item.manager && item.category === 'assessment' && (
          <>
            <span className="text-slate-300" aria-hidden="true">
              &middot;
            </span>
            <span className="truncate max-w-[220px] text-slate-500">
              Mgr: <span className="font-medium text-slate-700">{item.manager}</span>
            </span>
          </>
        )}
      </div>

      {item.subtitle && (
        <p className="text-xs text-slate-500 mt-1 leading-snug line-clamp-1">{item.subtitle}</p>
      )}

      {/* Tier 3: Qualification Chips + Compact Actions */}
      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {visibleChips.map((chip, idx) => (
            <span
              key={`${item.id}-chip-${idx}`}
              className="border border-slate-300/80 bg-[#E4EBF3] text-[11px] text-slate-800 rounded px-2 py-0.5 max-w-[210px] truncate"
            >
              {chip}
            </span>
          ))}
          {hiddenChipCount > 0 && (
            <span className="text-[11px] font-mono font-medium text-slate-500 tabular-nums">
              +{hiddenChipCount} more
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {showMapAction && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectMap(item);
              }}
              aria-label={`Focus ${item.name} on map`}
              className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded border border-slate-300 bg-[#EEF3F9] hover:bg-[#0F172A] hover:border-[#0F172A] text-xs font-medium text-slate-800 hover:text-[#F8FAFC] transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] cursor-pointer"
            >
              <MaterialIcon name="map" className="w-3.5 h-3.5 text-slate-500" />
              <span>Map</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(item);
            }}
            className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-[#F8FAFC] transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] cursor-pointer"
          >
            <span>Details</span>
            <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
});

interface PractitionerCardProps {
  item: UnifiedDirectoryItem;
  onOpenDetails: (item: UnifiedDirectoryItem) => void;
}

const PractitionerCard = memo(function PractitionerCard({
  item,
  onOpenDetails,
}: PractitionerCardProps) {
  const visibleChips = item.chips.slice(0, 2);
  const hiddenChipCount = item.chips.length - visibleChips.length;
  const roleLabel = item.roleType || item.categoryLabel;
  const isAssessorRole = roleLabel.toLowerCase().includes('assessor');

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetails(item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetails(item);
        }
      }}
      className="bg-[#F8FAFC] border border-slate-300/85 hover:border-[#0F172A]/60 hover:bg-[#EEF3F9] hover:shadow-sm rounded-lg p-4 flex flex-col justify-between gap-3 transition-all duration-150 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] active:scale-[0.98]"
    >
      <div className="space-y-2.5">
        {/* Top Row: Role Badge + Municipality + Verified Dot */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 ${
                isAssessorRole
                  ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A]'
                  : 'bg-[#E4EBF3] text-slate-800 border-slate-300'
              }`}
            >
              {roleLabel}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 truncate">
              <MaterialIcon name="location_on" className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{item.municipality}</span>
            </span>
          </div>
          {item.status === 'Expired' ? (
            <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" title="Expired" aria-label="Expired" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Verified" aria-label="Verified" />
          )}
        </div>

        {/* Middle: Name + Affiliation */}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors leading-snug line-clamp-1">
            {item.name}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
            {item.affiliation || item.subtitle}
          </p>
        </div>
      </div>

      {/* Bottom: Up to 2 NC Qualification Badges + Inspect Action */}
      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {visibleChips.map((chip, idx) => (
            <span
              key={`${item.id}-pchip-${idx}`}
              className="border border-slate-300/80 bg-[#E4EBF3] text-[11px] text-slate-800 rounded px-1.5 py-0.5 max-w-[140px] truncate"
            >
              {chip}
            </span>
          ))}
          {hiddenChipCount > 0 && (
            <span className="text-[11px] font-mono font-medium text-slate-500 tabular-nums">
              +{hiddenChipCount}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] shrink-0 group-hover:translate-x-0.5 transition-transform">
          <span>Details</span>
          <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
        </span>
      </div>
    </article>
  );
});

interface FilterControlsProps {
  isMobile: boolean;
  selectedCategory: DirectoryTab;
  selectedRole: 'all' | 'assessor' | 'trainer';
  selectedProgramStatus: 'all' | 'WTR' | 'RTP';
  selectedMunicipality: string;
  selectedNcLevels: string[];
  selectedSectors: string[];
  onSelectRole: (role: 'all' | 'assessor' | 'trainer') => void;
  onSelectProgramStatus: (st: 'all' | 'WTR' | 'RTP') => void;
  onSelectMunicipality: (muni: string) => void;
  onToggleNcLevel: (lvl: string) => void;
  onToggleSector: (sec: string) => void;
}

const FilterControlsPanel = memo(function FilterControlsPanel({
  isMobile,
  selectedCategory,
  selectedRole,
  selectedProgramStatus,
  selectedMunicipality,
  selectedNcLevels,
  selectedSectors,
  onSelectRole,
  onSelectProgramStatus,
  onSelectMunicipality,
  onToggleNcLevel,
  onToggleSector,
}: FilterControlsProps) {
  return (
    <div className="space-y-5">
      {selectedCategory === 'assessor' && (
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
            Practitioner Role
          </span>
          <div className="grid grid-cols-3 gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'assessor', label: 'Assessors' },
                { id: 'trainer', label: 'Trainers' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRole(r.id)}
                className={`py-1.5 px-2 rounded border text-xs font-medium text-center transition-colors cursor-pointer ${
                  selectedRole === r.id
                    ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A] font-semibold'
                    : 'bg-[#F8FAFC] text-slate-800 border-slate-300 hover:bg-[#E4EBF3]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedCategory === 'training' && (
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
            Registration Type
          </span>
          <div className="grid grid-cols-3 gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'WTR', label: 'WTR' },
                { id: 'RTP', label: 'RTP' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectProgramStatus(st.id)}
                className={`py-1.5 px-2 rounded border text-xs font-medium text-center transition-colors cursor-pointer ${
                  selectedProgramStatus === st.id
                    ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A] font-semibold'
                    : 'bg-[#F8FAFC] text-slate-800 border-slate-300 hover:bg-[#E4EBF3]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        className={`space-y-2 ${
          selectedCategory === 'assessor' || selectedCategory === 'training'
            ? 'border-t border-slate-200 pt-4'
            : ''
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Municipality / City
          </span>
          {selectedMunicipality !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectMunicipality('all')}
              className="text-[11px] font-semibold text-blue-700 hover:underline"
            >
              All
            </button>
          )}
        </div>
        <div className="space-y-1 text-xs">
          {DAVSUR_MUNICIPALITIES.map((muni) => {
            const isChecked =
              normalizeMunicipalityKey(selectedMunicipality) ===
              normalizeMunicipalityKey(muni);
            return (
              <label
                key={`${isMobile ? 'm' : 'd'}-${muni}`}
                className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-slate-50 cursor-pointer select-none"
              >
                <input
                  type="radio"
                  name={isMobile ? 'muni-filter-mobile' : 'muni-filter-desktop'}
                  checked={isChecked}
                  onChange={() => onSelectMunicipality(muni)}
                  onClick={() => {
                    if (isChecked) onSelectMunicipality('all');
                  }}
                  className="w-3.5 h-3.5 text-blue-700 focus:ring-blue-600 border-slate-300"
                />
                <span
                  className={`text-xs ${
                    isChecked ? 'font-semibold text-blue-700' : 'text-slate-700'
                  }`}
                >
                  {muni}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
          Qualification Level
        </span>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          {NC_LEVELS_LIST.map((lvl) => {
            const isChecked = selectedNcLevels.includes(lvl);
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onToggleNcLevel(lvl)}
                className={`px-2.5 py-1.5 rounded border text-xs font-medium text-center transition-colors cursor-pointer ${
                  isChecked
                    ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A] font-semibold'
                    : 'bg-[#F8FAFC] text-slate-800 border-slate-300 hover:bg-[#E4EBF3]'
                }`}
              >
                {lvl}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
          Industry Sector
        </span>
        <div className="space-y-1 text-xs">
          {SECTORS_LIST.map((sec) => {
            const isChecked = selectedSectors.includes(sec);
            return (
              <label
                key={`${isMobile ? 'm' : 'd'}-sec-${sec}`}
                className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-slate-50 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => onToggleSector(sec)}
                  className="w-3.5 h-3.5 rounded text-blue-700 focus:ring-blue-600 border-slate-300"
                />
                <span
                  className={`text-xs ${
                    isChecked ? 'font-semibold text-blue-700' : 'text-slate-700'
                  }`}
                >
                  {sec}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
});

export interface DirectoryViewProps {
  mode?: 'search' | 'assessment' | 'training' | 'assessor' | 'cbtvet';
  initialData?: DirectoryInitialDataset;
}

export default function DirectoryView({ mode = 'search', initialData }: DirectoryViewProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const isDedicatedCategoryTab = mode !== 'search';
  const basePath =
    mode === 'assessment'
      ? '/assessment-centers'
      : mode === 'training'
        ? '/training-centers'
        : mode === 'assessor'
          ? '/assessors-trainers'
          : mode === 'cbtvet'
            ? '/cbtvet-centers'
            : '/search';

  const {
    groupedCenters,
    assessmentCenterItems,
    groupedTrainingCenters,
    trainingCenterItems,
    groupedPractitioners,
    groupedCbtvetCenters,
    cbtvetCenterItems,
    allItems,
    isLoading,
  } = useDirectoryDataset(mode === 'search' ? 'all' : mode, initialData);

  const [selectedCategory, setSelectedCategory] = useState<DirectoryTab>(() =>
    mode !== 'search'
      ? mode
      : parseTabParam(
          searchParams?.get('type') || searchParams?.get('tab') || searchParams?.get('category')
        )
  );
  const [searchTerm, setSearchTerm] = useState(
    () => searchParams?.get('q') ?? searchParams?.get('search') ?? ''
  );
  // Debounce search input so rapid keystrokes never block main-thread rendering
  const debouncedSearchTerm = useDebounce(searchTerm, 200);

  const [selectedMunicipality, setSelectedMunicipality] = useState(() =>
    normalizeMunicipalityParam(searchParams?.get('municipality'))
  );
  const [selectedNcLevels, setSelectedNcLevels] = useState<string[]>([]);
  const [selectedSectors, setSelectedSectors] = useState<string[]>(() => {
    const sec = searchParams?.get('sector');
    return sec ? [sec] : [];
  });
  const [selectedRole, setSelectedRole] = useState<'all' | 'assessor' | 'trainer'>(() => {
    const r = (searchParams?.get('role') || '').toLowerCase().trim();
    return r === 'assessor' || r === 'trainer' ? r : 'all';
  });
  const [selectedProgramStatus, setSelectedProgramStatus] = useState<'all' | 'WTR' | 'RTP'>('all');

  // Pagination state (synced with ?page=)
  const [currentPage, setCurrentPage] = useState<number>(() =>
    parsePageParam(searchParams?.get('page'))
  );
  const [pageSize, setPageSize] = useState<number>(12);

  // Interactive Map state when Assessment/Training/CBTVET tab is active
  const [selectedCenter, setSelectedCenter] = useState<GroupedAssessmentCenter | null>(null);
  const [mapFocusTick, setMapFocusTick] = useState(0);
  const [hoveredCenterId, setHoveredCenterId] = useState<string | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  // View toggle for Assessors & Trainers (Grid vs Compact Table)
  const [assessorViewMode, setAssessorViewMode] = useState<'grid' | 'table'>(() =>
    searchParams?.get('view') === 'table' ? 'table' : 'grid'
  );

  // Slide-Over Detail Drawer & Mobile Filter Drawer
  const [activeDrawerItem, setActiveDrawerItem] = useState<UnifiedDirectoryItem | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const lastSyncedSelectedRef = useRef<string>('');
  const prevRouteKeyRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const resultsScrollPaneRef = useRef<HTMLDivElement | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  // Close search suggestions on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const openDrawer = useCallback(
    (item: UnifiedDirectoryItem) => {
      lastSyncedSelectedRef.current = item.id;
      setActiveDrawerItem(item);

      const params = new URLSearchParams(searchParams?.toString() || '');
      params.delete('id');
      params.delete('type');
      params.delete('tab');
      params.delete('category');
      params.set('selected', item.id);
      const qs = params.toString();
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    },
    [searchParams, basePath, router]
  );

  const closeDrawer = useCallback(() => {
    lastSyncedSelectedRef.current = '';
    setActiveDrawerItem(null);

    const params = new URLSearchParams(searchParams?.toString() || '');
    if (params.has('selected') || params.has('id')) {
      params.delete('selected');
      params.delete('id');
      const qs = params.toString();
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    }
  }, [searchParams, basePath, router]);

  // Sync URL query parameters when route navigation changes
  useEffect(() => {
    const tabParam =
      searchParams?.get('type') ?? searchParams?.get('tab') ?? searchParams?.get('category');
    const q = searchParams?.get('q') ?? searchParams?.get('search');
    const muni = searchParams?.get('municipality');
    const sec = searchParams?.get('sector');
    const roleParam = (searchParams?.get('role') || '').toLowerCase().trim();
    const normalizedRole: 'all' | 'assessor' | 'trainer' =
      roleParam === 'assessor' || roleParam === 'trainer' ? roleParam : 'all';

    const routeKey = `${mode}|${tabParam ?? ''}|${q ?? ''}|${muni ?? ''}|${sec ?? ''}|${normalizedRole}`;
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      setSelectedCategory(mode !== 'search' ? mode : parseTabParam(tabParam));
      setSearchTerm(q ?? '');
      setSelectedMunicipality(normalizeMunicipalityParam(muni));
      setSelectedSectors(sec ? [sec] : []);
      setSelectedNcLevels([]);
      setSelectedRole(normalizedRole);
      setSelectedProgramStatus('all');
      setSelectedCenter(null);
      setCurrentPage(parsePageParam(searchParams?.get('page')));
    }
  }, [searchParams, mode]);

  // Sync deep-linked ?selected=[id] (or ?id=[id]) to open exact drawer item
  useEffect(() => {
    const selectedParam = searchParams?.get('selected') ?? searchParams?.get('id') ?? '';
    if (selectedParam && allItems.length > 0 && selectedParam !== lastSyncedSelectedRef.current) {
      const match = allItems.find((item) => item.id === selectedParam);
      if (match) {
        lastSyncedSelectedRef.current = selectedParam;
        setActiveDrawerItem(match);
      }
    } else if (!selectedParam && lastSyncedSelectedRef.current) {
      lastSyncedSelectedRef.current = '';
      setActiveDrawerItem(null);
    }
  }, [searchParams, allItems]);

  const activeCategoryMeta: {
    title: string;
    subtitle: string;
    icon: MaterialIconName;
    placeholder: string;
  } =
    selectedCategory === 'assessment'
      ? {
          title: 'Assessment Centers',
          subtitle: 'TESDA-accredited competency assessment venues in Davao del Sur',
          icon: 'domain',
          placeholder: 'Search center, qualification, or city...',
        }
      : selectedCategory === 'training'
        ? {
            title: 'Training Centers',
            subtitle: 'Registered TVET training institutions and programs in Davao del Sur',
            icon: 'school',
            placeholder: 'Search training center, course, or city...',
          }
        : selectedCategory === 'assessor'
          ? {
              title: 'Assessors & Trainers',
              subtitle: 'Certified competency assessors and TVET trainers',
              icon: 'badge',
              placeholder: 'Search practitioner, qualification, or affiliation...',
            }
          : selectedCategory === 'cbtvet'
            ? {
                title: 'CBTVET Centers',
                subtitle: 'Community-based LGU inquiry and help desks in Davao del Sur',
                icon: 'location_on',
                placeholder: 'Search CBTVET center, municipality, or focal...',
              }
            : {
                title: 'Directory',
                subtitle: 'Davao del Sur TVET registry',
                icon: 'search',
                placeholder: 'Search courses, centers, or practitioners...',
              };

  // Pre-tokenized debounced query for O(1)-allocation filtering across 940+ entries
  const queryTokens = useMemo(
    () => parseSearchQueryTokens(debouncedSearchTerm),
    [debouncedSearchTerm]
  );

  const filteredItems = useMemo(() => {
    let source: UnifiedDirectoryItem[];
    if (selectedCategory === 'assessment') {
      source = assessmentCenterItems;
    } else if (selectedCategory === 'training') {
      source = trainingCenterItems;
    } else if (selectedCategory === 'assessor') {
      source = groupedPractitioners;
    } else if (selectedCategory === 'cbtvet') {
      source = cbtvetCenterItems;
    } else {
      source = allItems;
    }

    return source.filter((item) => {
      if (!matchesPrecomputedCorpus(item.searchCorpus, queryTokens)) return false;

      if (
        !matchesMunicipalityFilter(
          item.municipality,
          `${item.address} ${item.subtitle}`,
          selectedMunicipality
        )
      ) {
        return false;
      }

      if (
        selectedNcLevels.length > 0 &&
        !item.courses.some((c) => selectedNcLevels.includes(c.ncLevel))
      ) {
        return false;
      }

      if (selectedSectors.length > 0) {
        if (!selectedSectors.some((sel) => matchesSectorGroup(item.sectorCorpus, sel))) {
          return false;
        }
      }

      if (selectedCategory === 'training' && selectedProgramStatus !== 'all') {
        const hasStatus = item.courses.some(
          (c) => c.status?.toUpperCase() === selectedProgramStatus
        );
        if (!hasStatus) return false;
      }

      if (selectedCategory === 'assessor' && selectedRole !== 'all') {
        const roleLower = (item.roleType || '').toLowerCase();
        if (selectedRole === 'assessor' && !roleLower.includes('assessor')) return false;
        if (selectedRole === 'trainer' && !roleLower.includes('trainer')) return false;
      }

      return true;
    });
  }, [
    selectedCategory,
    assessmentCenterItems,
    trainingCenterItems,
    groupedPractitioners,
    cbtvetCenterItems,
    allItems,
    queryTokens,
    selectedMunicipality,
    selectedNcLevels,
    selectedSectors,
    selectedProgramStatus,
    selectedRole,
  ]);

  const hasInteractiveMap =
    selectedCategory === 'assessment' ||
    selectedCategory === 'training' ||
    selectedCategory === 'cbtvet';

  const activeMapSource = useMemo(
    () =>
      selectedCategory === 'assessment'
        ? groupedCenters
        : selectedCategory === 'training'
          ? groupedTrainingCenters
          : selectedCategory === 'cbtvet'
            ? groupedCbtvetCenters
            : [],
    [selectedCategory, groupedCenters, groupedTrainingCenters, groupedCbtvetCenters]
  );

  // Synchronize map pins with filtered Assessment Centers or Training Centers
  const filteredMapCenters = useMemo(() => {
    if (!hasInteractiveMap) return [];
    const matchingIds = new Set(filteredItems.map((item) => item.id));
    return activeMapSource.filter((c) => matchingIds.has(c.id));
  }, [hasInteractiveMap, filteredItems, activeMapSource]);

  // Reset to page 1 whenever search/filters/pageSize change
  const filterSignature = `${selectedCategory}|${debouncedSearchTerm}|${selectedMunicipality}|${selectedNcLevels.join(',')}|${selectedSectors.join(',')}|${selectedRole}|${selectedProgramStatus}|${pageSize}`;
  const prevFilterSigRef = useRef(filterSignature);
  useEffect(() => {
    if (prevFilterSigRef.current !== filterSignature) {
      prevFilterSigRef.current = filterSignature;
      setCurrentPage(1);
    }
  }, [filterSignature]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const rangeStart = filteredItems.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredItems.length);
  const pageNumbers = useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const handleAssessorViewChange = useCallback(
    (next: 'grid' | 'table') => {
      setAssessorViewMode(next);
      const params = new URLSearchParams(searchParams?.toString() || '');
      if (next === 'table') {
        params.set('view', 'table');
      } else {
        params.delete('view');
      }
      const qs = params.toString();
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    },
    [searchParams, basePath, router]
  );

  const goToPage = useCallback(
    (nextPage: number, scrollTop = false) => {
      const clamped = Math.max(1, Math.min(totalPages, nextPage));
      setCurrentPage(clamped);

      const params = new URLSearchParams(searchParams?.toString() || '');
      if (clamped <= 1) {
        params.delete('page');
      } else {
        params.set('page', String(clamped));
      }
      const qs = params.toString();
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });

      if (scrollTop) {
        if (hasInteractiveMap && resultsScrollPaneRef.current && typeof window !== 'undefined' && window.innerWidth >= 1024) {
          resultsScrollPaneRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (resultsTopRef.current) {
          resultsTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    },
    [totalPages, searchParams, basePath, router, hasInteractiveMap]
  );

  const toggleNcLevel = useCallback((lvl: string) => {
    setSelectedNcLevels((prev) =>
      prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl]
    );
  }, []);

  const toggleSector = useCallback((sec: string) => {
    setSelectedSectors((prev) =>
      prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec]
    );
  }, []);

  const clearAllFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedMunicipality('all');
    setSelectedNcLevels([]);
    setSelectedSectors([]);
    setSelectedRole('all');
    setSelectedProgramStatus('all');
    setCurrentPage(1);
    if (searchParams?.toString()) {
      router.replace(basePath, { scroll: false });
    }
  }, [searchParams, basePath, router]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      selectedMunicipality !== 'all' ||
      selectedNcLevels.length > 0 ||
      selectedSectors.length > 0 ||
      (selectedCategory === 'assessor' && selectedRole !== 'all') ||
      (selectedCategory === 'training' && selectedProgramStatus !== 'all')
  );

  const activeFilterCount =
    (selectedMunicipality !== 'all' ? 1 : 0) +
    selectedNcLevels.length +
    selectedSectors.length +
    (selectedCategory === 'assessor' && selectedRole !== 'all' ? 1 : 0) +
    (selectedCategory === 'training' && selectedProgramStatus !== 'all' ? 1 : 0);

  const handleCardActivation = useCallback(
    (item: UnifiedDirectoryItem) => {
      if (hasInteractiveMap && typeof window !== 'undefined' && window.innerWidth >= 1024) {
        const centerMatch = activeMapSource.find((c) => c.id === item.id) || null;
        if (centerMatch) {
          setSelectedCenter(centerMatch);
          setMapFocusTick((t) => t + 1);
        }
        return;
      }
      openDrawer(item);
    },
    [hasInteractiveMap, activeMapSource, openDrawer]
  );

  const handleCardHoverStart = useCallback((id: string) => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      setHoveredCenterId(id);
    }, 50);
  }, []);

  const handleCardHoverEnd = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredCenterId(null);
  }, []);

  interface SearchSuggestion {
    id: string;
    type: 'center' | 'qualification' | 'municipality';
    title: string;
    subtitle: string;
    badge: string;
    icon: MaterialIconName;
    center?: GroupedAssessmentCenter;
    municipality?: string;
  }

  const searchSuggestions = useMemo<SearchSuggestion[]>(() => {
    const rawQuery = searchTerm.trim().toLowerCase();
    const suggestions: SearchSuggestion[] = [];

    // If empty search, provide quick popular suggestions based on registry
    if (!rawQuery) {
      const popularQuals = ['SMAW NC II', 'Driving NC II', 'Cookery NC II', 'Caregiving NC II'];
      for (const qual of popularQuals) {
        suggestions.push({
          id: `pop-qual-${qual}`,
          type: 'qualification',
          title: qual,
          subtitle: 'Accredited Qualification',
          badge: 'Popular',
          icon: 'school',
        });
      }
      for (const muni of ['Digos City', 'Santa Cruz', 'Bansalan']) {
        suggestions.push({
          id: `pop-muni-${muni}`,
          type: 'municipality',
          title: muni,
          subtitle: 'Davao del Sur Municipality',
          badge: 'Location',
          icon: 'location_on',
          municipality: muni,
        });
      }
      return suggestions;
    }

    // 1. Center / Institution matches
    const centersSource = activeMapSource.length > 0 ? activeMapSource : groupedCenters;
    const matchingCenters: GroupedAssessmentCenter[] = [];

    for (const center of centersSource) {
      const name = center.assessment_center.toLowerCase();
      const addr = (center.address || '').toLowerCase();
      if (name.includes(rawQuery) || addr.includes(rawQuery)) {
        matchingCenters.push(center);
        if (matchingCenters.length >= 4) break;
      }
    }

    for (const c of matchingCenters) {
      const formattedTitle = formatInstitutionName(c.assessment_center);
      suggestions.push({
        id: `sug-center-${c.id}`,
        type: 'center',
        title: formattedTitle,
        subtitle: c.address,
        badge: selectedCategory === 'training' ? 'Training Center' : 'Assessment Center',
        icon: 'domain',
        center: c,
      });
    }

    // 2. Qualification matches
    const seenQuals = new Set<string>();
    const qualMatches: { title: string; count: number }[] = [];

    for (const c of centersSource) {
      for (const q of c.qualifications) {
        const qTitle = q.qualification_title;
        if (!qTitle || seenQuals.has(qTitle.toLowerCase())) continue;
        if (qTitle.toLowerCase().includes(rawQuery)) {
          seenQuals.add(qTitle.toLowerCase());
          let count = 0;
          for (const other of centersSource) {
            if (other.qualifications.some((oq) => oq.qualification_title.toLowerCase() === qTitle.toLowerCase())) {
              count++;
            }
          }
          qualMatches.push({ title: qTitle, count });
          if (qualMatches.length >= 3) break;
        }
      }
      if (qualMatches.length >= 3) break;
    }

    for (const qm of qualMatches) {
      suggestions.push({
        id: `sug-qual-${qm.title}`,
        type: 'qualification',
        title: qm.title,
        subtitle: `${qm.count} center${qm.count > 1 ? 's' : ''} offering this`,
        badge: 'Qualification',
        icon: 'school',
      });
    }

    // 3. Municipality matches
    for (const muni of DAVSUR_MUNICIPALITIES) {
      if (muni.toLowerCase().includes(rawQuery)) {
        suggestions.push({
          id: `sug-muni-${muni}`,
          type: 'municipality',
          title: muni,
          subtitle: `Filter by ${muni}`,
          badge: 'Municipality',
          icon: 'location_on',
          municipality: muni,
        });
        if (suggestions.length >= 7) break;
      }
    }

    return suggestions.slice(0, 7);
  }, [searchTerm, activeMapSource, groupedCenters, selectedCategory]);

  const handleSelectSuggestion = useCallback(
    (sug: SearchSuggestion) => {
      setIsSearchFocused(false);

      if (sug.type === 'center') {
        const center = sug.center;
        if (center) {
          const [safeLat, safeLng] = resolveAddressCoordinates(
            center.address,
            center.assessment_center,
            extractMunicipality(center.address, center.assessment_center),
            center.latitude,
            center.longitude
          );
          setSelectedCenter({
            ...center,
            latitude: safeLat,
            longitude: safeLng,
          });
          setMapFocusTick((t) => t + 1);
        }
        setSearchTerm(sug.title);
        if (hasInteractiveMap) {
          setMobileView('map');
        }
      } else if (sug.type === 'qualification') {
        setSearchTerm(sug.title);
        setSelectedCenter(null);
      } else if (sug.type === 'municipality') {
        if (sug.municipality) {
          setSelectedMunicipality(sug.municipality);
        }
        setSearchTerm('');
        setSelectedCenter(null);
      }
    },
    [hasInteractiveMap]
  );

  const handleSelectMapFromCard = useCallback(
    (item: UnifiedDirectoryItem) => {
      let match = activeMapSource.find((c) => c.id === item.id);
      if (!match) {
        match = activeMapSource.find(
          (c) => c.assessment_center.toLowerCase() === item.name.toLowerCase()
        );
      }
      if (match) {
        const [safeLat, safeLng] = resolveAddressCoordinates(
          match.address,
          match.assessment_center,
          extractMunicipality(match.address, match.assessment_center),
          match.latitude,
          match.longitude
        );
        setSelectedCenter({
          ...match,
          latitude: safeLat,
          longitude: safeLng,
        });
        setMapFocusTick((t) => t + 1);
      } else {
        const [safeLat, safeLng] = resolveAddressCoordinates(
          item.address || item.municipality,
          item.name,
          item.municipality,
          item.latitude,
          item.longitude
        );
        setSelectedCenter({
          id: item.id,
          assessment_center: item.name,
          address: item.address || item.municipality,
          latitude: safeLat,
          longitude: safeLng,
          sectors: item.sector ? [item.sector] : [],
          qualifications: item.courses.map((c, idx) => ({
            accreditation_id: `${item.id}-qual-${idx}`,
            qualification_title: c.title,
            sector: c.sector,
            accreditation_number: c.regNo || '',
            status_badge: (c.status as any) || 'Active',
            valid_until: c.validUntil || '',
            reg_type: c.status,
            duration: c.duration,
          })),
          status_badge: (item.status as any) || 'Active',
        });
        setMapFocusTick((t) => t + 1);
      }
      setMobileView('map');
    },
    [activeMapSource]
  );

  const handleMapSelectCenter = useCallback(
    (center: GroupedAssessmentCenter) => {
      setSelectedCenter(center);
      setMapFocusTick((t) => t + 1);

      const idx = filteredItems.findIndex((i) => i.id === center.id);
      if (idx >= 0) {
        const targetPage = Math.floor(idx / pageSize) + 1;
        if (targetPage !== safePage) {
          setCurrentPage(targetPage);
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              cardRefs.current[center.id]?.scrollIntoView({
                behavior: 'smooth',
                block: 'nearest',
              });
            });
          });
          return;
        }
      }
      requestAnimationFrame(() => {
        cardRefs.current[center.id]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      });
    },
    [filteredItems, pageSize, safePage]
  );

  const openCenterDrawer = useCallback(
    (center: GroupedAssessmentCenter) => {
      if (selectedCategory === 'cbtvet') {
        const match = cbtvetCenterItems.find((i) => i.id === center.id);
        if (match) {
          openDrawer(match);
        } else {
          const built = buildCbtvetDirectoryItems([center])[0];
          if (built) openDrawer(built);
        }
        return;
      }
      if (selectedCategory === 'training') {
        const match = trainingCenterItems.find((i) => i.id === center.id);
        if (match) {
          openDrawer(match);
        } else {
          const built = buildTrainingCenterItems([center])[0];
          if (built) openDrawer(built);
        }
        return;
      }
      const match = assessmentCenterItems.find((i) => i.id === center.id);
      if (match) {
        openDrawer(match);
      } else {
        const built = buildAssessmentDirectoryItems([center])[0];
        if (built) openDrawer(built);
      }
    },
    [selectedCategory, cbtvetCenterItems, trainingCenterItems, assessmentCenterItems, openDrawer]
  );

  // On /search (selectedCategory === 'all'), do NOT dump all records until a keyword or filter is entered
  const isAwaitingSearchInput = selectedCategory === 'all' && !hasActiveFilters;

  const sectorSelectValue =
    selectedSectors.length === 0
      ? 'all'
      : selectedSectors.length === 1
        ? selectedSectors[0]
        : '__multi__';

  const headerSearchControls = (
    <div className="flex items-center gap-2 w-full md:w-auto md:shrink-0">
      <div ref={searchContainerRef} className="relative flex-1 md:flex-initial md:w-80 lg:w-96 xl:w-[26rem] min-w-[180px]">
        <MaterialIcon
          name="search"
          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          ref={searchInputRef}
          type="text"
          autoFocus={!isDedicatedCategoryTab}
          aria-label={`Search ${activeCategoryMeta.title.toLowerCase()}`}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onFocus={() => setIsSearchFocused(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsSearchFocused(false);
              searchInputRef.current?.blur();
            } else if (e.key === 'Enter' && isSearchFocused && searchSuggestions.length > 0) {
              e.preventDefault();
              handleSelectSuggestion(searchSuggestions[0]);
            }
          }}
          placeholder={activeCategoryMeta.placeholder}
          className="w-full h-10 bg-[#F8FAFC] border border-slate-600 rounded pl-10 pr-8 text-sm text-slate-950 placeholder:text-slate-500 shadow-2xs focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
        />
        {searchTerm && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setSearchTerm('');
              if (searchParams?.has('q') || searchParams?.has('search')) {
                const nextParams = new URLSearchParams(searchParams.toString());
                nextParams.delete('q');
                nextParams.delete('search');
                const qs = nextParams.toString();
                router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
              }
              searchInputRef.current?.focus();
            }}
            className="p-1 text-slate-400 hover:text-slate-900 absolute right-1.5 top-1/2 -translate-y-1/2 rounded"
          >
            <MaterialIcon name="close" className="w-4 h-4" />
          </button>
        )}

        {/* Suggestions Dropdown based on actual registry records */}
        {isSearchFocused && searchSuggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-[1000] bg-[#F8FAFC] rounded-md shadow-2xl border border-slate-300 overflow-hidden divide-y divide-slate-200 max-h-[320px] overflow-y-auto">
            <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>{searchTerm.trim() ? 'Record Suggestions' : 'Quick Suggestions'}</span>
              <span className="text-[9px] font-normal text-slate-400">Select to locate</span>
            </div>
            {searchSuggestions.map((sug) => (
              <button
                key={sug.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectSuggestion(sug)}
                className="w-full text-left px-3 py-2 hover:bg-blue-50/70 active:bg-blue-100/70 transition-colors flex items-center gap-2.5 group cursor-pointer"
              >
                <div className="w-7 h-7 rounded-md bg-slate-100 group-hover:bg-blue-100 flex items-center justify-center shrink-0 transition-colors text-slate-500 group-hover:text-blue-600">
                  <MaterialIcon name={sug.icon} className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-blue-700 truncate">
                      {sug.title}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded border font-medium shrink-0 bg-slate-50 text-slate-600 border-slate-200">
                      {sug.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {sug.subtitle}
                  </p>
                </div>
                <MaterialIcon
                  name="arrow_forward"
                  className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {!hasInteractiveMap && (
        <button
          type="button"
          onClick={() => setIsMobileFilterOpen(true)}
          className="lg:hidden h-10 px-3 rounded border border-slate-700 bg-[#1E293B] hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 flex-shrink-0 active:scale-[0.98] transition-all cursor-pointer"
        >
          <MaterialIcon name="tune" className="w-4 h-4 text-sky-400" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8] text-[#F8FAFC] text-[11px] font-mono font-bold tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
      )}
    </div>
  );

  const horizontalMapFilterBar =
    hasInteractiveMap && selectedCategory !== 'cbtvet' ? (
      <div className="hidden lg:flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by municipality"
          value={selectedMunicipality}
          onChange={(e) => setSelectedMunicipality(e.target.value)}
          className="h-8 px-2.5 rounded border border-slate-300 bg-[#F8FAFC] text-xs font-medium text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 cursor-pointer"
        >
          <option value="all">All Municipalities</option>
          {DAVSUR_MUNICIPALITIES.map((muni) => (
            <option key={muni} value={muni}>
              {muni}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by industry sector"
          value={sectorSelectValue}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'all') {
              setSelectedSectors([]);
            } else if (val !== '__multi__') {
              setSelectedSectors([val]);
            }
          }}
          className="h-8 px-2.5 rounded border border-slate-300 bg-[#F8FAFC] text-xs font-medium text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 cursor-pointer max-w-[200px]"
        >
          <option value="all">All Sectors</option>
          {selectedSectors.length > 1 && (
            <option value="__multi__" disabled>
              {selectedSectors.length} sectors selected
            </option>
          )}
          {SECTORS_LIST.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>

        <span className="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />

        <div className="inline-flex items-center gap-1" role="group" aria-label="Filter by NC level">
          {NC_LEVELS_LIST.map((lvl) => {
            const isChecked = selectedNcLevels.includes(lvl);
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => toggleNcLevel(lvl)}
                className={`h-8 px-2.5 rounded border text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                  isChecked
                    ? 'bg-[#1D4ED8] text-[#F8FAFC] border-[#1D4ED8] font-semibold'
                    : 'bg-[#F8FAFC] text-slate-800 border-slate-300 hover:bg-[#EEF3F9]'
                }`}
              >
                {lvl}
              </button>
            );
          })}
        </div>

        {selectedCategory === 'training' && (
          <>
            <span className="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
            <div className="inline-flex items-center gap-1" role="group" aria-label="Filter by registration type">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'WTR', label: 'WTR' },
                  { id: 'RTP', label: 'RTP' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedProgramStatus(st.id)}
                  className={`h-8 px-2.5 rounded border text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                    selectedProgramStatus === st.id
                      ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A] font-semibold'
                      : 'bg-[#F8FAFC] text-slate-800 border-slate-300 hover:bg-[#EEF3F9]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="ml-auto h-8 px-2.5 rounded text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100/60 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <MaterialIcon name="restart_alt" className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>
    ) : undefined;

  const resultsContent = isAwaitingSearchInput ? (
    <div className="bg-[#F8FAFC] rounded-lg border border-slate-300/90 px-6 py-12 text-center space-y-4">
      <MaterialIcon name="search" className="w-6 h-6 text-slate-400 mx-auto" />
      <p className="text-sm font-medium text-slate-700">
        Start typing or pick a filter
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-md mx-auto">
        {[
          'SMAW NC II',
          'Driving NC II',
          'Cookery NC II',
          'Caregiving NC II',
          'Bread & Pastry NC II',
          'Digos City',
        ].map((term) => (
          <button
            key={term}
            type="button"
            onClick={() => setSearchTerm(term)}
            className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-[#1D4ED8] text-xs font-medium text-slate-700 transition-colors cursor-pointer"
          >
            {term}
          </button>
        ))}
      </div>
    </div>
  ) : (
    <>
      {/* Active Dismissible Filter Chips */}
      {hasActiveFilters && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x sm:flex-wrap sm:overflow-visible py-0.5">
          <AnimatePresence mode="popLayout">
            {searchTerm.trim() && (
              <motion.button
                key="chip-search"
                layout="position"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                type="button"
                onClick={() => setSearchTerm('')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100/70 text-xs font-medium text-[#1D4ED8] cursor-pointer"
              >
                <span>&ldquo;{searchTerm.trim()}&rdquo;</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5" />
              </motion.button>
            )}

            {selectedMunicipality !== 'all' && (
              <motion.button
                key="chip-muni"
                layout="position"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                type="button"
                onClick={() => setSelectedMunicipality('all')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span>{selectedMunicipality}</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
              </motion.button>
            )}

            {selectedCategory === 'assessor' && selectedRole !== 'all' && (
              <motion.button
                key="chip-role"
                layout="position"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                type="button"
                onClick={() => setSelectedRole('all')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span>{selectedRole === 'assessor' ? 'Assessors' : 'Trainers'}</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
              </motion.button>
            )}

            {selectedCategory === 'training' && selectedProgramStatus !== 'all' && (
              <motion.button
                key="chip-prog-status"
                layout="position"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                type="button"
                onClick={() => setSelectedProgramStatus('all')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span>{selectedProgramStatus}</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
              </motion.button>
            )}

            {selectedNcLevels.map((lvl) => (
              <motion.button
                key={`chip-nc-${lvl}`}
                layout="position"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                type="button"
                onClick={() => toggleNcLevel(lvl)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span>{lvl}</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
              </motion.button>
            ))}

            {selectedSectors.map((sec) => (
              <motion.button
                key={`chip-sec-${sec}`}
                layout="position"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
                type="button"
                onClick={() => toggleSector(sec)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span>{sec}</span>
                <MaterialIcon name="close" className="w-3.5 h-3.5 text-slate-500" />
              </motion.button>
            ))}
          </AnimatePresence>

          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 ml-1 cursor-pointer"
          >
            <MaterialIcon name="restart_alt" className="w-3.5 h-3.5" />
            <span>Clear all</span>
          </button>
        </div>
      )}

      {/* TOP PAGINATION, VIEW TOGGLE & COUNT TOOLBAR */}
      <div className="bg-[#F8FAFC] border border-slate-300/90 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-800 shadow-2xs">
        <div className="tabular-nums">
          {filteredItems.length === 0 ? (
            <span>0 matching entries</span>
          ) : (
            <span>
              Showing{' '}
              <strong className="font-mono font-semibold text-slate-900">
                {rangeStart.toLocaleString()}&ndash;{rangeEnd.toLocaleString()}
              </strong>{' '}
              of{' '}
              <strong className="font-mono font-semibold text-slate-900">
                {filteredItems.length.toLocaleString()}
              </strong>{' '}
              entries
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {selectedCategory === 'assessor' && (
            <div
              role="group"
              aria-label="Practitioners view mode"
              className="inline-flex items-center p-0.5 rounded-md border border-slate-300 bg-[#E4EBF3]"
            >
              <button
                type="button"
                onClick={() => handleAssessorViewChange('grid')}
                aria-pressed={assessorViewMode === 'grid'}
                className={`h-7 px-2 rounded text-xs font-semibold inline-flex items-center gap-1 transition-all cursor-pointer active:scale-[0.98] ${
                  assessorViewMode === 'grid'
                    ? 'bg-[#0F172A] text-[#F8FAFC] shadow-2xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <MaterialIcon name="grid_view" className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => handleAssessorViewChange('table')}
                aria-pressed={assessorViewMode === 'table'}
                className={`h-7 px-2 rounded text-xs font-semibold inline-flex items-center gap-1 transition-all cursor-pointer active:scale-[0.98] ${
                  assessorViewMode === 'table'
                    ? 'bg-[#0F172A] text-[#F8FAFC] shadow-2xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <MaterialIcon name="table_rows" className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5">
            <label htmlFor="page-size-select" className="text-slate-500">
              Rows:
            </label>
            <select
              id="page-size-select"
              aria-label="Entries per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-7 px-2 rounded border border-slate-300 bg-[#F8FAFC] text-xs font-mono font-medium text-slate-900 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
            >
              <option value={12}>12</option>
              <option value={24}>24</option>
              <option value={48}>48</option>
            </select>
          </div>

          {totalPages > 1 && (
            <nav aria-label="Top pagination" className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => goToPage(safePage - 1, false)}
                aria-label="Previous page"
                className="h-7 px-2 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-0.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <MaterialIcon name="chevron_left" className="w-4 h-4" />
                <span className="hidden sm:inline">Prev</span>
              </button>
              <span className="px-2 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => goToPage(safePage + 1, false)}
                aria-label="Next page"
                className="h-7 px-2 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-0.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <span className="hidden sm:inline">Next</span>
                <MaterialIcon name="chevron_right" className="w-4 h-4" />
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && filteredItems.length === 0 ? (
        <div
          className={
            selectedCategory === 'assessor' && assessorViewMode === 'grid'
              ? 'grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 animate-pulse'
              : 'space-y-3 animate-pulse'
          }
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={`dir-skel-${idx}`}
              className="bg-[#F8FAFC] border border-slate-300 rounded-lg p-4 h-[132px] space-y-2.5"
            >
              <div className="h-3 bg-slate-100 rounded w-28" />
              <div className="h-4 bg-slate-200 rounded w-2/3" />
              <div className="h-3 bg-slate-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-[#F8FAFC] rounded-lg p-10 text-center border border-slate-300/90 space-y-3">
          <p className="font-semibold text-slate-900 text-sm">
            No matching results
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] rounded text-xs font-medium transition-colors cursor-pointer"
          >
            <MaterialIcon name="restart_alt" className="w-3.5 h-3.5" />
            <span>Reset filters</span>
          </button>
        </div>
      ) : (
        <>
          <motion.div
            key={`${selectedCategory}-${safePage}-${pageSize}-${selectedCategory === 'assessor' ? assessorViewMode : 'list'}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
          >
            {selectedCategory === 'assessor' && assessorViewMode === 'table' ? (
              <div className="bg-[#F8FAFC] border border-slate-300/90 rounded-lg overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#1E293B] border-b border-slate-700 text-[11px] font-semibold uppercase tracking-wider text-slate-200 sticky top-0 z-10">
                      <tr>
                        <th className="py-3 px-4 whitespace-nowrap">Practitioner</th>
                        <th className="py-3 px-3 whitespace-nowrap">Role</th>
                        <th className="py-3 px-3 whitespace-nowrap">Affiliation</th>
                        <th className="py-3 px-3 whitespace-nowrap">Municipality</th>
                        <th className="py-3 px-3 whitespace-nowrap">Qualifications</th>
                        <th className="py-3 px-3 whitespace-nowrap">Status</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-[#F8FAFC]">
                      {paginatedItems.map((item) => {
                        const roleLabel = item.roleType || item.categoryLabel;
                        const isAssessorRole = roleLabel.toLowerCase().includes('assessor');
                        const visibleChips = item.chips.slice(0, 2);
                        const extraCount = item.chips.length - visibleChips.length;

                        return (
                          <tr
                            key={item.id}
                            onClick={() => openDrawer(item)}
                            className="hover:bg-blue-50/35 transition-colors cursor-pointer group"
                          >
                            <td className="py-3 px-4 font-semibold text-slate-900 group-hover:text-[#1D4ED8] whitespace-nowrap">
                              {item.name}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                  isAssessorRole
                                    ? 'bg-blue-50 text-[#1D4ED8] border-blue-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {roleLabel}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-600 max-w-[240px] truncate">
                              {item.affiliation || item.subtitle}
                            </td>
                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                              {item.municipality}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1 flex-wrap max-w-[260px]">
                                {visibleChips.map((chip, idx) => (
                                  <span
                                    key={`${item.id}-tchip-${idx}`}
                                    className="border border-slate-300/80 bg-[#E4EBF3] text-[11px] text-slate-800 rounded px-1.5 py-0.5 max-w-[140px] truncate"
                                  >
                                    {chip}
                                  </span>
                                ))}
                                {extraCount > 0 && (
                                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                    +{extraCount}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {item.status === 'Expired' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                  <span>Expired</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/90">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  <span>Verified</span>
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDrawer(item);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                              >
                                <span>Details</span>
                                <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : selectedCategory === 'assessor' && assessorViewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5">
                {paginatedItems.map((item) => (
                  <PractitionerCard
                    key={item.id}
                    item={item}
                    onOpenDetails={openDrawer}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {paginatedItems.map((item) => (
                  <DirectoryListingCard
                    key={item.id}
                    item={item}
                    isMapSelected={
                      hasInteractiveMap && selectedCenter?.id === item.id
                    }
                    isMapHovered={
                      hasInteractiveMap && hoveredCenterId === item.id
                    }
                    hideCategoryBadge={
                      isDedicatedCategoryTab && selectedCategory !== 'assessor'
                    }
                    showMapAction={hasInteractiveMap}
                    cardRef={(el) => {
                      cardRefs.current[item.id] = el;
                    }}
                    onActivate={handleCardActivation}
                    onOpenDetails={openDrawer}
                    onSelectMap={handleSelectMapFromCard}
                    onHoverStart={hasInteractiveMap ? handleCardHoverStart : undefined}
                    onHoverEnd={hasInteractiveMap ? handleCardHoverEnd : undefined}
                  />
                ))}
              </div>
            )}
          </motion.div>

          {/* BOTTOM NUMBERED PAGINATION BAR */}
          {totalPages > 1 ? (
            <nav
              aria-label="Bottom pagination"
              className="pt-4 mt-2 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 pb-2"
            >
              <span className="text-xs text-slate-600 tabular-nums">
                Page <strong className="font-mono text-slate-900">{safePage}</strong> of{' '}
                <strong className="font-mono text-slate-900">{totalPages}</strong> (
                <span className="font-mono">{filteredItems.length.toLocaleString()}</span> total)
              </span>

              <div className="inline-flex items-center gap-1 flex-wrap justify-center">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(safePage - 1, true)}
                  className="h-8 px-2.5 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  <MaterialIcon name="chevron_left" className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                {pageNumbers.map((p, idx) =>
                  p === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-1.5 text-xs text-slate-500 select-none"
                    >
                      &hellip;
                    </span>
                  ) : (
                    <button
                      key={p}
                      type="button"
                      aria-current={p === safePage ? 'page' : undefined}
                      onClick={() => goToPage(p, true)}
                      className={`h-8 min-w-[32px] px-2 rounded border text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                        p === safePage
                          ? 'bg-[#0F172A] border-[#0F172A] text-[#F8FAFC] font-semibold'
                          : 'bg-[#F8FAFC] border-slate-300 text-slate-800 hover:bg-[#E4EBF3] font-medium'
                      }`}
                    >
                      {p}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(safePage + 1, true)}
                  className="h-8 px-2.5 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#E4EBF3] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  <span>Next</span>
                  <MaterialIcon name="chevron_right" className="w-4 h-4" />
                </button>
              </div>
            </nav>
          ) : (
            <div className="py-4 text-center text-xs text-slate-500 border-t border-slate-200 mt-2 tabular-nums">
              Showing all <span className="font-mono font-semibold text-slate-700">{filteredItems.length.toLocaleString()}</span> matching entries
            </div>
          )}
        </>
      )}
    </>
  );

  return (
    <div
      className={
        hasInteractiveMap
          ? 'w-full bg-[#E9EEF5] flex flex-col min-h-[calc(100dvh-3.5rem)] lg:h-[calc(100dvh-4rem)] lg:overflow-hidden'
          : 'w-full min-h-screen bg-[#E9EEF5] flex flex-col'
      }
    >
      {/* 1. UNIFIED WORKSPACE HEADER */}
      <PageHeader
        eyebrow="Provincial TVET Registry"
        eyebrowIcon={activeCategoryMeta.icon}
        title={activeCategoryMeta.title}
        count={filteredItems.length}
        subtitle={activeCategoryMeta.subtitle}
        fullWidth={hasInteractiveMap}
        rightSlot={headerSearchControls}
        subBar={horizontalMapFilterBar}
      />

      {/* 2. MAIN WORKSPACE BODY */}
      {hasInteractiveMap ? (
        <div
          ref={resultsTopRef}
          className="flex-1 min-h-0 w-full flex flex-col lg:flex-row lg:overflow-hidden"
        >
          {/* LEFT SCROLLABLE RESULTS PANE */}
          <div
            ref={resultsScrollPaneRef}
            className={`w-full lg:w-[52%] xl:w-[50%] flex-1 lg:flex-none lg:h-full lg:overflow-y-auto overscroll-contain px-4 sm:px-6 pt-4 pb-24 lg:pb-4 space-y-3.5 ${
              mobileView === 'map' ? 'hidden lg:block' : 'block'
            }`}
          >
            {resultsContent}
          </div>

          {/* RIGHT PERSISTENT FULL-HEIGHT MAP PANE */}
          <div
            className={`w-full lg:w-[48%] xl:w-[50%] h-[calc(100dvh-11rem)] min-h-[420px] lg:h-full lg:min-h-0 flex-shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-100 relative overflow-hidden ${
              mobileView === 'list' ? 'hidden lg:block' : 'block'
            }`}
          >
            <MapLeaflet
              centers={filteredMapCenters}
              selectedCenter={selectedCenter}
              selectionTrigger={mapFocusTick}
              hoveredCenterId={hoveredCenterId}
              onSelectCenter={handleMapSelectCenter}
              onHoverCenter={setHoveredCenterId}
              entityType={selectedCategory === 'training' ? 'training' : 'assessment'}
            />

            {selectedCenter && (
              <div className="absolute bottom-20 lg:bottom-3 left-3 right-3 z-[500] bg-[#F8FAFC] rounded-lg p-3 border border-slate-300 shadow-lg flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                    {selectedCenter.assessment_center}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 truncate mt-0.5">
                    {selectedCenter.address}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openCenterDrawer(selectedCenter)}
                  className="h-8 px-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] rounded text-xs font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer active:scale-[0.98] transition-all"
                >
                  <span>Details</span>
                  <MaterialIcon name="arrow_forward" className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={resultsTopRef}
          className="scroll-mt-20 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 flex-1 flex flex-col lg:flex-row gap-6 items-start"
        >
          {/* STICKY LEFT SIDEBAR: Filters */}
          <aside className="hidden lg:block w-60 xl:w-64 flex-shrink-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
            <div className="bg-[#F8FAFC] rounded-lg border border-slate-300/90 shadow-2xs overflow-hidden">
              <div className="flex items-center justify-between bg-[#0F172A] text-[#F8FAFC] px-4 py-3 border-b border-slate-800">
                <span className="font-semibold text-sm flex items-center gap-1.5">
                  <MaterialIcon name="tune" className="w-4 h-4 text-sky-400" />
                  <span>Filters</span>
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-xs font-semibold text-sky-400 hover:text-sky-300 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="p-4">
              <FilterControlsPanel
                isMobile={false}
                selectedCategory={selectedCategory}
                selectedRole={selectedRole}
                selectedProgramStatus={selectedProgramStatus}
                selectedMunicipality={selectedMunicipality}
                selectedNcLevels={selectedNcLevels}
                selectedSectors={selectedSectors}
                onSelectRole={setSelectedRole}
                onSelectProgramStatus={setSelectedProgramStatus}
                onSelectMunicipality={setSelectedMunicipality}
                onToggleNcLevel={toggleNcLevel}
                onToggleSector={toggleSector}
              />
              </div>
            </div>
          </aside>

          {/* MAIN RESULTS COLUMN */}
          <div className="flex-1 min-w-0 w-full space-y-4">
            {resultsContent}
          </div>
        </div>
      )}

      {/* 3. MOBILE THUMB-ZONE FLOATING ACTION DOCK (MAP-ENABLED DIRECTORIES) */}
      {hasInteractiveMap && (
        <div className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-1 p-1 rounded-md bg-[#0F172A] text-[#F8FAFC] shadow-xl border border-slate-700">
          <button
            type="button"
            onClick={() => setMobileView((v) => (v === 'list' ? 'map' : 'list'))}
            className="min-h-[40px] px-4 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] text-xs font-semibold inline-flex items-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer"
          >
            <MaterialIcon name={mobileView === 'list' ? 'map' : 'view_list'} className="w-4 h-4" />
            <span>{mobileView === 'list' ? 'Map' : `List (${filteredItems.length})`}</span>
          </button>
          {selectedCategory !== 'cbtvet' && (
            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className="min-h-[40px] px-3.5 rounded hover:bg-[#1E293B] text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer"
            >
              <MaterialIcon name="tune" className="w-4 h-4 text-slate-300" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500 text-[#0F172A] text-[10px] font-mono font-bold tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}
        </div>
      )}

      {/* 4. LAZY-LOADED SLIDE-OVER DETAIL DRAWER */}
      <AnimatePresence>
        {activeDrawerItem && (
          <ListingDetailDrawer
            key={activeDrawerItem.id}
            item={activeDrawerItem}
            onClose={closeDrawer}
          />
        )}
      </AnimatePresence>

      {/* 5. MOBILE FILTER BOTTOM SHEET */}
      <AnimatePresence>
        {selectedCategory !== 'cbtvet' && isMobileFilterOpen && (
          <ResponsiveDrawer
            key="mobile-filter-sheet"
            containerClassName="lg:hidden"
            maxWidthClass="md:max-w-sm"
            ariaLabel="Filter directory"
            onClose={() => setIsMobileFilterOpen(false)}
          >
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between shrink-0 bg-[#0F172A] text-[#F8FAFC]">
              <span className="font-bold text-sm flex items-center gap-1.5">
                <MaterialIcon name="tune" className="w-4 h-4 text-sky-400" />
                <span>Refine Results</span>
              </span>
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="w-8 h-8 rounded bg-[#1E293B] border border-slate-700 hover:bg-slate-700 flex items-center justify-center text-slate-200 hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Close filters"
              >
                <MaterialIcon name="close" className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 bg-[#F8FAFC]">
              <FilterControlsPanel
                isMobile={true}
                selectedCategory={selectedCategory}
                selectedRole={selectedRole}
                selectedProgramStatus={selectedProgramStatus}
                selectedMunicipality={selectedMunicipality}
                selectedNcLevels={selectedNcLevels}
                selectedSectors={selectedSectors}
                onSelectRole={setSelectedRole}
                onSelectProgramStatus={setSelectedProgramStatus}
                onSelectMunicipality={setSelectedMunicipality}
                onToggleNcLevel={toggleNcLevel}
                onToggleSector={toggleSector}
              />
            </div>

            <div className="px-5 py-3.5 border-t border-slate-300/80 bg-[#E4EBF3] flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  clearAllFilters();
                  setIsMobileFilterOpen(false);
                }}
                className="min-h-[40px] px-4 rounded border border-slate-300 bg-[#F8FAFC] hover:bg-[#EEF3F9] text-slate-800 text-xs font-semibold cursor-pointer active:scale-[0.98] transition-all"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="flex-1 min-h-[40px] px-4 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] text-xs font-semibold cursor-pointer active:scale-[0.98] transition-all font-mono tabular-nums"
              >
                Apply Filters ({filteredItems.length.toLocaleString()})
              </button>
            </div>
          </ResponsiveDrawer>
        )}
      </AnimatePresence>
    </div>
  );
}
