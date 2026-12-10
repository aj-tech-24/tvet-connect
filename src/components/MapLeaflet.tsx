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
  onSelectCenter: (center: GroupedAssessmentCenter) => void;
  entityType?: 'assessment' | 'training';
}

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

export default function MapLeaflet({
  centers,
  selectedCenter,
  onSelectCenter,
  entityType = 'assessment',
}: MapLeafletProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [key: string]: L.Marker }>({});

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

    // Custom Icon Generator showing qualifications count with pulsing active pin
    const createCustomIcon = (
      status: string,
      count: number,
      isSelected: boolean,
      isCbtvet = false
    ) => {
      let bgColor = '#0284C7'; // Cyan/Blue
      if (status === 'Expiring Soon') bgColor = '#F59E0B'; // Amber
      if (status === 'Expired') bgColor = '#EF4444'; // Red
      if (isSelected) bgColor = '#0038A8'; // Royal Blue selected

      const size = isSelected ? 38 : 30;

      return L.divIcon({
        className: 'custom-leaflet-marker',
        html: `
          <div style="position: relative; display: flex; align-items: center; justify-content: center; width: ${size}px; height: ${size}px;">
            ${
              isSelected
                ? `
              <div style="
                position: absolute;
                inset: -6px;
                border-radius: 9999px;
                background-color: rgba(0, 56, 168, 0.4);
                animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
                pointer-events: none;
              "></div>
              <div style="
                position: absolute;
                inset: -3px;
                border-radius: 9999px;
                background-color: rgba(2, 132, 199, 0.35);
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
                isSelected
                  ? '0 0 0 3px rgba(0, 56, 168, 0.4), 0 8px 20px rgba(0, 56, 168, 0.45)'
                  : '0 4px 12px rgba(15, 42, 86, 0.35)'
              };
              display: flex;
              align-items: center;
              justify-content: center;
              color: white;
              font-size: ${isSelected ? '13px' : '11px'};
              font-weight: 800;
              transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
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
    };

    // Filter and clamp pins to Davao Region envelope
    const bounds = L.latLngBounds([]);
    let validDavaoPinsCount = 0;

    centers.forEach((center) => {
      const rawLat = center.latitude;
      const rawLon = center.longitude;
      const lat = Number(rawLat);
      const lon = Number(rawLon);

      // Strict validation: Reject NaN, Infinity, and out-of-region coordinates
      const isValidCoord =
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        !Number.isNaN(lat) &&
        !Number.isNaN(lon) &&
        lat >= DAVAO_REGION_BOUNDS.minLat &&
        lat <= DAVAO_REGION_BOUNDS.maxLat &&
        lon >= DAVAO_REGION_BOUNDS.minLng &&
        lon <= DAVAO_REGION_BOUNDS.maxLng;

      if (isValidCoord) {
        const isSelected = selectedCenter?.id === center.id;
        const isCbtvet = center.id.startsWith('cbtvet-');
        const marker = L.marker([lat, lon], {
          icon: createCustomIcon(
            center.status_badge,
            center.qualifications.length,
            isSelected,
            isCbtvet
          ),
          zIndexOffset: isSelected ? 1000 : 0,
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
            <div style="font-size: 10px; font-weight: 600; color: #1d4ed8; text-transform: uppercase; margin-bottom: 2px;">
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
            <div style="border-top: 1px solid #f1f5f9; padding-top: 6px; margin-bottom: 8px; font-size: 11px; color: #334155; space-y: 2px;">
              <div style="font-size: 10px; font-weight: 700; color: #1d4ed8; text-transform: uppercase; margin-bottom: 4px;">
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
              <a href="https://www.google.com/maps/search/?api=1&query=${directionsQuery}" target="_blank" rel="noreferrer" style="font-size: 11px; color: #0284C7; text-decoration: none; font-weight: 700;">
                Directions &rarr;
              </a>
            </div>
          </div>
        `;

        marker.bindPopup(popupContent);
        marker.on('click', () => {
          onSelectCenter(center);
        });

        markersRef.current[center.id] = marker;
        bounds.extend([lat, lon]);
        validDavaoPinsCount++;
      }
    });

    // Auto-fit to Davao del Sur bounds with container dimension and bounds check
    const fitMap = () => {
      if (!mapInstanceRef.current) return;
      try {
        mapInstanceRef.current.invalidateSize();
        const size = mapInstanceRef.current.getSize();
        if (validDavaoPinsCount > 0 && !selectedCenter && size.x > 0 && size.y > 0 && bounds.isValid()) {
          mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
        } else if (!selectedCenter) {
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
  }, [centers, selectedCenter, entityType, onSelectCenter]);

  // Smoothly fly to selected center with NaN and bounds guard
  useEffect(() => {
    if (selectedCenter && mapInstanceRef.current) {
      const rawLat = selectedCenter.latitude;
      const rawLon = selectedCenter.longitude;
      const lat = Number(rawLat);
      const lon = Number(rawLon);

      const isValid =
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        !Number.isNaN(lat) &&
        !Number.isNaN(lon) &&
        lat >= DAVAO_REGION_BOUNDS.minLat &&
        lat <= DAVAO_REGION_BOUNDS.maxLat &&
        lon >= DAVAO_REGION_BOUNDS.minLng &&
        lon <= DAVAO_REGION_BOUNDS.maxLng;

      if (isValid) {
        try {
          mapInstanceRef.current.invalidateSize();
          mapInstanceRef.current.flyTo([lat, lon], 14, { duration: 1.0 });
          const marker =
            markersRef.current[selectedCenter.id] ||
            Object.values(markersRef.current).find((m) => {
              const mPos = m.getLatLng();
              return Math.abs(mPos.lat - lat) < 0.0001 && Math.abs(mPos.lng - lon) < 0.0001;
            });
          if (marker) {
            marker.openPopup();
          }
        } catch {
          try {
            mapInstanceRef.current.setView([lat, lon], 14);
          } catch {}
        }
      }
    }
  }, [selectedCenter]);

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

  return <div ref={mapContainerRef} className="w-full h-full min-h-[280px] rounded-2xl" />;
}
