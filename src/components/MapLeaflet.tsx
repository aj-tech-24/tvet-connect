'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GroupedAssessmentCenter } from '@/lib/types';
import { formatReadableDate } from '@/lib/date-utils';
import { formatInstitutionName } from '@/lib/directory-data';

interface MapLeafletProps {
  centers: GroupedAssessmentCenter[];
  selectedCenter: GroupedAssessmentCenter | null;
  selectionTrigger?: number;
  hoveredCenterId?: string | null;
  onSelectCenter: (center: GroupedAssessmentCenter) => void;
  onHoverCenter?: (centerId: string | null) => void;
  entityType?: 'assessment' | 'training';
}

interface MarkerMeta {
  center: GroupedAssessmentCenter;
  isCbtvet: boolean;
  lat: number;
  lon: number;
}

type MarkerVisualState = 'default' | 'hovered' | 'selected';

// Default viewport coordinates: Davao del Sur provincial anchor (Digos City)
const DAVAO_CENTER: [number, number] = [6.75, 125.35];
const DEFAULT_ZOOM = 9;

// Coordinate bounds envelope for Davao del Sur & adjacent Region XI area
const DAVAO_REGION_BOUNDS = {
  minLat: 5.3,
  maxLat: 7.8,
  minLng: 125.0,
  maxLng: 126.3,
};

function isValidDavaoCoord(rawLat: unknown, rawLon: unknown): { valid: true; lat: number; lon: number } | { valid: false } {
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lon) &&
    lat >= DAVAO_REGION_BOUNDS.minLat &&
    lat <= DAVAO_REGION_BOUNDS.maxLat &&
    lon >= DAVAO_REGION_BOUNDS.minLng &&
    lon <= DAVAO_REGION_BOUNDS.maxLng
  ) {
    return { valid: true, lat, lon };
  }
  return { valid: false };
}

function createCustomIcon(
  status: string,
  count: number,
  state: MarkerVisualState,
  isCbtvet = false
) {
  let bgColor = '#0F172A'; // Slate-900 active default
  if (status === 'Expiring Soon') bgColor = '#D97706'; // Amber-600
  if (status === 'Expired') bgColor = '#DC2626'; // Red-600
  if (state === 'hovered' || state === 'selected') bgColor = '#1D4ED8'; // Royal Blue

  const size = state === 'selected' ? 38 : state === 'hovered' ? 36 : 30;
  const isHighlighted = state === 'selected' || state === 'hovered';

  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="position: relative; display: flex; align-items: center; justify-content: center; width: ${size}px; height: ${size}px;">
        ${
          state === 'selected'
            ? `
          <div style="
            position: absolute;
            inset: -6px;
            border-radius: 9999px;
            background-color: rgba(29, 78, 216, 0.34);
            animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;
            pointer-events: none;
          "></div>
          <div style="
            position: absolute;
            inset: -3px;
            border-radius: 9999px;
            background-color: rgba(29, 78, 216, 0.24);
            pointer-events: none;
          "></div>
        `
            : state === 'hovered'
              ? `
          <div style="
            position: absolute;
            inset: -5px;
            border-radius: 9999px;
            background-color: rgba(29, 78, 216, 0.22);
            pointer-events: none;
          "></div>
        `
              : ''
        }
        <div style="
          position: relative;
          z-index: 10;
          background-color: ${bgColor};
          width: ${size}px;
          height: ${size}px;
          border-radius: 50%;
          border: 2.5px solid white;
          box-shadow: ${
            isHighlighted
              ? '0 0 0 2px rgba(29, 78, 216, 0.32), 0 8px 18px rgba(15, 23, 42, 0.28)'
              : '0 3px 10px rgba(15, 23, 42, 0.28)'
          };
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-size: ${state === 'selected' ? '13px' : state === 'hovered' ? '12px' : '11px'};
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease, box-shadow 0.18s ease;
        ">
          <span>${
            isCbtvet
              ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>'
              : count
          }</span>
        </div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function MapLeaflet({
  centers,
  selectedCenter,
  selectionTrigger = 0,
  hoveredCenterId = null,
  onSelectCenter,
  onHoverCenter,
  entityType = 'assessment',
}: MapLeafletProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const markerMetaRef = useRef<Record<string, MarkerMeta>>({});
  const markerStateRef = useRef<Record<string, MarkerVisualState>>({});
  const onSelectCenterRef = useRef(onSelectCenter);
  const onHoverCenterRef = useRef(onHoverCenter);
  const selectedCenterRef = useRef<GroupedAssessmentCenter | null>(selectedCenter);
  const hoveredCenterIdRef = useRef<string | null>(hoveredCenterId);

  // Keep latest callbacks and active ids accessible without tearing down markers
  onSelectCenterRef.current = onSelectCenter;
  onHoverCenterRef.current = onHoverCenter;
  selectedCenterRef.current = selectedCenter;
  hoveredCenterIdRef.current = hoveredCenterId;

  // Effect 1: Initialize map once & rebuild markers ONLY when centers or entityType change
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: DAVAO_CENTER,
        zoom: DEFAULT_ZOOM,
        minZoom: 8,
        maxZoom: 18,
      });
      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }).addTo(map);
    }

    const map = mapInstanceRef.current;

    // Clear old markers
    Object.values(markersRef.current).forEach((marker) => marker.remove());
    markersRef.current = {};
    markerMetaRef.current = {};
    markerStateRef.current = {};

    const bounds = L.latLngBounds([]);
    let validDavaoPinsCount = 0;
    const currentSelectedId = selectedCenterRef.current?.id ?? null;
    const currentHoveredId = hoveredCenterIdRef.current ?? null;

    centers.forEach((center) => {
      const coord = isValidDavaoCoord(center.latitude, center.longitude);
      if (!coord.valid) return;

      const { lat, lon } = coord;
      const isSelected = currentSelectedId === center.id;
      const isHovered = !isSelected && currentHoveredId === center.id;
      const visualState: MarkerVisualState = isSelected
        ? 'selected'
        : isHovered
          ? 'hovered'
          : 'default';
      const isCbtvet = center.id.startsWith('cbtvet-');

      const marker = L.marker([lat, lon], {
        icon: createCustomIcon(
          center.status_badge,
          center.qualifications.length,
          visualState,
          isCbtvet
        ),
        zIndexOffset: isSelected ? 1000 : isHovered ? 900 : 0,
      }).addTo(map);

      const cleanCenterTitle = formatInstitutionName(center.assessment_center);
      const directionsQuery = encodeURIComponent(
        center.address ? `${cleanCenterTitle}, ${center.address}` : `${lat},${lon}`
      );
      const qualificationsListHtml = center.qualifications
        .map((q) => {
          const metaRight = q.valid_until
            ? `<span>Valid: ${formatReadableDate(q.valid_until)}</span>`
            : q.reg_type
              ? `<span>${q.reg_type}${q.duration ? ` &middot; ${q.duration}` : ''}</span>`
              : '';
          return `
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px; font-size: 11px; margin-bottom: 4px;">
            <div style="font-weight: 600; color: #0f172a; line-height: 1.3;">${q.qualification_title}</div>
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 10px; color: #475569; margin-top: 2px; flex-wrap: wrap;">
              <span style="color: #047857; font-weight: 600;">&#10003; Verified</span>
              ${metaRight}
            </div>
          </div>
        `;
        })
        .join('');

      const popupContent = `
        <div style="min-width: 260px; max-width: 320px; font-family: inherit; padding: 4px;">
          <div style="font-size: 10px; font-weight: 600; color: #1D4ED8; text-transform: uppercase; margin-bottom: 2px;">
            ${center.sectors.slice(0, 2).join(' • ')}
          </div>
          <div style="font-size: 13px; font-weight: 600; color: #0f172a; margin-bottom: 4px; line-height: 1.3;">
            ${cleanCenterTitle}
          </div>
          <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">
            ${center.address}
          </div>
          ${
            !isCbtvet && center.center_manager
              ? `<div style="font-size: 11px; color: #334155; margin-bottom: 6px;"><span style="color:#64748b;">Center Manager:</span> <strong>${center.center_manager}</strong></div>`
              : ''
          }
          
          ${
            isCbtvet
              ? `
          <div style="border-top: 1px solid #f1f5f9; padding-top: 6px; margin-bottom: 8px; font-size: 11px; color: #334155;">
            <div style="font-size: 10px; font-weight: 700; color: #1D4ED8; text-transform: uppercase; margin-bottom: 4px;">
              Help &amp; Inquiry Desk
            </div>
            ${center.center_manager ? `<div style="margin-bottom: 2px;"><span style="color:#64748b;">Focal:</span> <strong>${center.center_manager}</strong></div>` : ''}
            ${center.telephone ? `<div><span style="color:#64748b;">Contact:</span> <span style="font-family: monospace;">${center.telephone}</span></div>` : ''}
          </div>
          `
              : `
          <div style="font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 4px; border-top: 1px solid #f1f5f9; padding-top: 6px;">
            Accredited Qualifications (${center.qualifications.length})
          </div>
          <div style="max-height: 160px; overflow-y: auto; margin-bottom: 8px;">
            ${qualificationsListHtml}
          </div>
          `
          }

          <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #f1f5f9; padding-top: 6px;">
            <span style="
              padding: 2px 8px;
              border-radius: 9999px;
              font-size: 10px;
              font-weight: 700;
              background-color: ${
                center.status_badge === 'Active'
                  ? '#dcfce7'
                  : center.status_badge === 'Expiring Soon'
                    ? '#fef3c7'
                    : '#fee2e2'
              };
              color: ${
                center.status_badge === 'Active'
                  ? '#15803d'
                  : center.status_badge === 'Expiring Soon'
                    ? '#b45309'
                    : '#b91c1c'
              };
            ">
              ${entityType === 'training' ? 'Registered TVI' : center.status_badge}
            </span>
            <a href="https://www.google.com/maps/search/?api=1&query=${directionsQuery}" target="_blank" rel="noreferrer" style="font-size: 11px; color: #1D4ED8; text-decoration: none; font-weight: 700;">
              Directions &rarr;
            </a>
          </div>
        </div>
      `;

      marker.bindPopup(popupContent, {
        autoPan: false,
        closeOnClick: false,
        maxWidth: 340,
      });
      marker.bindTooltip(cleanCenterTitle, {
        direction: 'top',
        offset: [0, -16],
        opacity: 0.96,
      });
      marker.on('click', () => {
        marker.closeTooltip();
        marker.openPopup();
        onSelectCenterRef.current(center);
      });
      marker.on('mouseover', () => {
        onHoverCenterRef.current?.(center.id);
      });
      marker.on('mouseout', () => {
        onHoverCenterRef.current?.(null);
      });

      markersRef.current[center.id] = marker;
      markerMetaRef.current[center.id] = { center, isCbtvet, lat, lon };
      markerStateRef.current[center.id] = visualState;
      bounds.extend([lat, lon]);
      validDavaoPinsCount++;
    });

    // Reopen active center's popup if it survived a filter rebuild
    if (currentSelectedId && markersRef.current[currentSelectedId]) {
      try {
        markersRef.current[currentSelectedId].closeTooltip();
        markersRef.current[currentSelectedId].openPopup();
      } catch {}
    }

    // Auto-fit to filtered pins when no center is selected
    const fitMap = () => {
      if (!mapInstanceRef.current) return;
      try {
        mapInstanceRef.current.invalidateSize();
        const size = mapInstanceRef.current.getSize();
        if (
          validDavaoPinsCount > 0 &&
          !selectedCenterRef.current &&
          size.x > 0 &&
          size.y > 0 &&
          bounds.isValid()
        ) {
          mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
        } else if (!selectedCenterRef.current) {
          mapInstanceRef.current.setView(DAVAO_CENTER, DEFAULT_ZOOM);
        }
      } catch {
        try {
          mapInstanceRef.current.setView(DAVAO_CENTER, DEFAULT_ZOOM);
        } catch {}
      }
    };

    fitMap();
    const timer = setTimeout(fitMap, 200);
    return () => clearTimeout(timer);
  }, [centers, entityType]);

  // Effect 2: In-place icon/zIndex/tooltip/pan updates on hover or selection (never tears down open popup)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const selectedId = selectedCenter?.id ?? null;

    Object.entries(markersRef.current).forEach(([id, marker]) => {
      const meta = markerMetaRef.current[id];
      if (!meta) return;

      const isSelected = selectedId === id;
      const isHovered = !isSelected && hoveredCenterId === id;
      const visualState: MarkerVisualState = isSelected
        ? 'selected'
        : isHovered
          ? 'hovered'
          : 'default';

      if (markerStateRef.current[id] !== visualState) {
        marker.setIcon(
          createCustomIcon(
            meta.center.status_badge,
            meta.center.qualifications.length,
            visualState,
            meta.isCbtvet
          )
        );
        markerStateRef.current[id] = visualState;
      }
      marker.setZIndexOffset(isSelected ? 1000 : isHovered ? 900 : 0);

      if (isHovered) {
        marker.openTooltip();
      } else {
        marker.closeTooltip();
      }
    });

    // Pan smoothly without changing zoom when a hovered card's pin is outside the viewport
    if (hoveredCenterId && hoveredCenterId !== selectedId) {
      const meta = markerMetaRef.current[hoveredCenterId];
      if (meta) {
        try {
          const pos = L.latLng(meta.lat, meta.lon);
          if (!map.getBounds().contains(pos)) {
            map.panTo(pos, { animate: true, duration: 0.35 });
          }
        } catch {}
      }
    }
  }, [selectedCenter, hoveredCenterId]);

  // Effect 3: Always focus & open popup on explicit selection or re-click (isolated from hover churn)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedCenter) return;

    const coord = isValidDavaoCoord(selectedCenter.latitude, selectedCenter.longitude);
    if (!coord.valid) return;

    const selectedId = selectedCenter.id;
    const marker =
      markersRef.current[selectedId] ||
      Object.values(markersRef.current).find((m) => {
        const mPos = m.getLatLng();
        return (
          Math.abs(mPos.lat - coord.lat) < 0.0001 &&
          Math.abs(mPos.lng - coord.lon) < 0.0001
        );
      });

    if (!marker) return;

    const safeOpenPopup = () => {
      if (!mapInstanceRef.current) return;
      const currentMarker =
        markersRef.current[selectedId] === marker ? marker : null;
      if (!currentMarker) return;
      try {
        currentMarker.closeTooltip();
        currentMarker.openPopup();
      } catch {}
    };

    const computePopupCenteredLatLng = (lat: number, lon: number, zoom: number) => {
      const mapHeight = map.getSize().y || 600;
      const popupEl = marker.getPopup()?.getElement();
      const popupHeight = popupEl?.offsetHeight || 280;
      // Shift map center north (negative pixel Y) by half popup height (+14px for pin tip)
      // so the popup details box itself lands centered vertically without clipping at the top.
      const offsetY = Math.min(
        Math.round(popupHeight / 2 + 14),
        Math.round(mapHeight * 0.34)
      );
      const pinPoint = map.project([lat, lon], zoom);
      return map.unproject(L.point(pinPoint.x, pinPoint.y - offsetY), zoom);
    };

    try {
      map.invalidateSize();
      const size = map.getSize();
      if (size.x > 0 && size.y > 0) {
        safeOpenPopup();
      }

      const targetZoom = Math.max(map.getZoom(), 14);
      let rafId = 0;
      const onMoveEnd = () => {
        safeOpenPopup();
      };
      map.once('moveend', onMoveEnd);

      // Measure actual rendered popup height on the next frame before flying so tall/short cards center accurately
      rafId = requestAnimationFrame(() => {
        if (!mapInstanceRef.current || markersRef.current[selectedId] !== marker) return;
        const centerTarget = computePopupCenteredLatLng(coord.lat, coord.lon, targetZoom);
        mapInstanceRef.current.flyTo(centerTarget, targetZoom, { duration: 0.45 });
      });

      const fallbackTimer = setTimeout(safeOpenPopup, 140);

      return () => {
        cancelAnimationFrame(rafId);
        clearTimeout(fallbackTimer);
        try {
          map.off('moveend', onMoveEnd);
        } catch {}
      };
    } catch {
      try {
        map.setView(
          computePopupCenteredLatLng(coord.lat, coord.lon, 14),
          14
        );
        safeOpenPopup();
      } catch {}
    }
  }, [selectedCenter, selectionTrigger]);

  // Resize observer to ensure Leaflet renders full-bleed tiles upon flex resize or tab switches
  useEffect(() => {
    if (!mapContainerRef.current) return;
    const observer = new ResizeObserver(() => {
      try {
        if (mapInstanceRef.current && mapContainerRef.current) {
          const { clientWidth, clientHeight } = mapContainerRef.current;
          if (clientWidth > 0 && clientHeight > 0) {
            mapInstanceRef.current.invalidateSize();
          }
        }
      } catch {}
    });
    observer.observe(mapContainerRef.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Cleanup Leaflet instance on unmount to prevent leaks across route changes
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markersRef.current = {};
      markerMetaRef.current = {};
      markerStateRef.current = {};
    };
  }, []);

  return <div ref={mapContainerRef} className="w-full h-full min-h-[320px]" />;
}
