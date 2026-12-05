import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldCountries from 'world-atlas/countries-110m.json';
import {
  Crosshair,
  ExternalLink,
  Layers,
  Maximize2,
  X,
} from 'lucide-react';
import {
  DISASTER_TYPE_LABELS,
  type DisasterEvent,
  type EvidenceRecord,
  type InfrastructureAsset,
  type ReportRecord,
} from '../../shared/types.ts';
import { formatCoords, formatShortTime } from '../lib/format.ts';
import {
  EventStatusLabel,
  InfraStatusLabel,
  ReportStatusLabel,
  SampleMarker,
  VerificationLabel,
  eventStatusHexColor,
  verificationHexColor,
} from './StatusIndicators.tsx';

export type SelectedMapFeature =
  | { kind: 'event'; item: DisasterEvent }
  | { kind: 'report'; item: ReportRecord }
  | { kind: 'evidence'; item: EvidenceRecord }
  | { kind: 'infrastructure'; item: InfrastructureAsset };

export interface MapLayerState {
  events: boolean;
  radii: boolean;
  evidence: boolean;
  reports: boolean;
  infrastructure: boolean;
}

interface GeoIntelligenceMapProps {
  events: DisasterEvent[];
  reports?: ReportRecord[];
  evidence?: EvidenceRecord[];
  infrastructure?: InfrastructureAsset[];
  focusedEventId?: string | null;
  basemapMode?: 'dark_tiles' | 'vector_only';
  timezone?: string;
  heightClass?: string;
  /** When true, hides built-in controls/inspector so parent Command Workspace can compose floating glass overlays */
  immersiveMode?: boolean;
  externalLayers?: MapLayerState;
  fitTrigger?: number;
  zoomPosition?: 'topleft' | 'topright' | 'bottomleft' | 'bottomright';
  onFeatureSelect?: (feature: SelectedMapFeature | null) => void;
  onCursorMove?: (coords: { lat: number; lng: number } | null) => void;
  onOpenEvent?: (eventId: string) => void;
  onSelectEvidence?: (evidenceId: string) => void;
  onSelectReport?: (reportId: string) => void;
}

function makeSafeTooltipNode(primary: string, secondary?: string): HTMLElement {
  const wrap = document.createElement('div');
  const title = document.createElement('div');
  title.style.fontWeight = '500';
  title.style.color = '#F2F4F6';
  title.textContent = primary;
  wrap.appendChild(title);
  if (secondary) {
    const sub = document.createElement('div');
    sub.style.fontSize = '10.5px';
    sub.style.color = '#A6B0BA';
    sub.style.marginTop = '1px';
    sub.textContent = secondary;
    wrap.appendChild(sub);
  }
  return wrap;
}

const countriesGeoJson = (() => {
  const topo = worldCountries as unknown as Topology<{ countries: GeometryCollection }>;
  return feature(topo, topo.objects.countries);
})();

export function GeoIntelligenceMap({
  events,
  reports = [],
  evidence = [],
  infrastructure = [],
  focusedEventId = null,
  basemapMode = 'dark_tiles',
  timezone = 'UTC',
  heightClass = 'h-[440px]',
  immersiveMode = false,
  externalLayers,
  fitTrigger = 0,
  zoomPosition = 'topright',
  onFeatureSelect,
  onCursorMove,
  onOpenEvent,
  onSelectEvidence,
  onSelectReport,
}: GeoIntelligenceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const onFeatureSelectRef = useRef(onFeatureSelect);
  const onCursorMoveRef = useRef(onCursorMove);

  onFeatureSelectRef.current = onFeatureSelect;
  onCursorMoveRef.current = onCursorMove;

  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [internalLayers, setInternalLayers] = useState<MapLayerState>({
    events: true,
    radii: true,
    evidence: true,
    reports: true,
    infrastructure: true,
  });
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selected, setSelected] = useState<SelectedMapFeature | null>(null);

  const activeLayers = externalLayers ?? internalLayers;

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [18, 48],
      zoom: 2,
      minZoom: 2,
      maxZoom: 16,
      zoomControl: false,
      attributionControl: true,
      worldCopyJump: true,
    });

    if (!immersiveMode) {
      L.control.zoom({ position: zoomPosition }).addTo(map);
    }

    // Offline-guaranteed graphite vector landmass basemap
    L.geoJSON(countriesGeoJson as GeoJSON.GeoJsonObject, {
      style: {
        fillColor: '#161D25',
        fillOpacity: 0.94,
        color: '#2A3542',
        weight: 0.7,
      },
      interactive: false,
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);
    overlayGroupRef.current = overlayGroup;
    mapRef.current = map;

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      const next = { lat: e.latlng.lat, lng: e.latlng.lng };
      setCursorCoords(next);
      onCursorMoveRef.current?.(next);
    });
    map.on('mouseout', () => {
      setCursorCoords(null);
      onCursorMoveRef.current?.(null);
    });
    map.on('click', () => {
      setSelected(null);
      onFeatureSelectRef.current?.(null);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, [immersiveMode, zoomPosition]);

  // Toggle dark tile basemap overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    if (basemapMode === 'dark_tiles') {
      const tiles = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          attribution: '&copy; OpenStreetMap &copy; CARTO',
          subdomains: 'abcd',
          maxZoom: 19,
          opacity: 0.84,
        }
      );
      tiles.addTo(map);
      tiles.bringToBack();
      tileLayerRef.current = tiles;
    }
  }, [basemapMode]);

  const pointsSignature = useMemo(() => {
    return `${focusedEventId ?? 'all'}|${events.map((e) => `${e.id}:${e.location.latitude}:${e.location.longitude}`).join(',')}`;
  }, [events, focusedEventId]);

  const fitAllPoints = (animate = true) => {
    const map = mapRef.current;
    if (!map) return;

    const padTopLeft: L.PointExpression = immersiveMode ? [330, 88] : [48, 48];
    const padBottomRight: L.PointExpression = immersiveMode ? [60, 125] : [48, 48];

    if (focusedEventId) {
      const target = events.find((e) => e.id === focusedEventId);
      if (target) {
        const pts: L.LatLngExpression[] = [[target.location.latitude, target.location.longitude]];
        for (const r of reports) {
          if (r.eventId === target.id) pts.push([r.location.latitude, r.location.longitude]);
        }
        for (const ev of evidence) {
          if (ev.eventId === target.id) pts.push([ev.location.latitude, ev.location.longitude]);
        }
        for (const inf of infrastructure) {
          if (inf.eventId === target.id) pts.push([inf.location.latitude, inf.location.longitude]);
        }
        if (pts.length > 1) {
          map.fitBounds(L.latLngBounds(pts), {
            paddingTopLeft: padTopLeft,
            paddingBottomRight: padBottomRight,
            maxZoom: 9,
            animate,
          });
        } else {
          map.setView([target.location.latitude, target.location.longitude], 7, { animate });
        }
        return;
      }
    }

    if (events.length === 1) {
      const e = events[0];
      map.setView([e.location.latitude, e.location.longitude], 7, { animate });
      return;
    }

    if (events.length > 1) {
      const bounds = L.latLngBounds(
        events.map((e) => [e.location.latitude, e.location.longitude] as L.LatLngExpression)
      );
      map.fitBounds(bounds, {
        paddingTopLeft: immersiveMode ? [280, 90] : [56, 56],
        paddingBottomRight: immersiveMode ? [70, 115] : [56, 56],
        maxZoom: 5,
        animate,
      });
    } else {
      map.setView([20, 18], 2, { animate });
    }
  };

  useEffect(() => {
    fitAllPoints(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsSignature]);

  useEffect(() => {
    if (fitTrigger > 0) fitAllPoints(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTrigger]);

  // Render vector overlays safely
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const emitSelect = (feat: SelectedMapFeature) => {
      if (immersiveMode && onFeatureSelectRef.current) {
        onFeatureSelectRef.current(feat);
      } else {
        setSelected(feat);
        onFeatureSelectRef.current?.(feat);
      }
    };

    if (activeLayers.radii) {
      for (const ev of events) {
        if (ev.location.radiusKm && ev.location.radiusKm > 0) {
          const color = eventStatusHexColor(ev.status);
          L.circle([ev.location.latitude, ev.location.longitude], {
            radius: ev.location.radiusKm * 1000,
            color,
            weight: 1,
            opacity: 0.42,
            dashArray: '4 5',
            fillColor: color,
            fillOpacity: 0.06,
            interactive: false,
          }).addTo(group);
        }
      }
    }

    if (activeLayers.infrastructure) {
      for (const asset of infrastructure) {
        const color =
          asset.operationalStatus === 'offline'
            ? '#FF555B'
            : asset.operationalStatus === 'degraded'
              ? '#F2A65A'
              : '#78A9E8';
        const marker = L.circleMarker([asset.location.latitude, asset.location.longitude], {
          radius: 5,
          color,
          weight: 1.5,
          fillColor: '#141A21',
          fillOpacity: 1,
        });
        marker.bindTooltip(
          makeSafeTooltipNode(
            asset.name,
            `${asset.assetType.replace('_', ' ')} · ${asset.operationalStatus}`
          ),
          { direction: 'top', offset: [0, -6] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          emitSelect({ kind: 'infrastructure', item: asset });
        });
        marker.addTo(group);
      }
    }

    if (activeLayers.reports) {
      for (const rpt of reports) {
        const marker = L.circleMarker([rpt.location.latitude, rpt.location.longitude], {
          radius: 4.5,
          color: '#0D1117',
          weight: 1.2,
          fillColor: '#78A9E8',
          fillOpacity: 0.9,
        });
        marker.bindTooltip(
          makeSafeTooltipNode(rpt.title, `Report ${rpt.id} · ${rpt.source.name}`),
          { direction: 'top', offset: [0, -6] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          emitSelect({ kind: 'report', item: rpt });
        });
        marker.addTo(group);
      }
    }

    if (activeLayers.evidence) {
      for (const rec of evidence) {
        const color = verificationHexColor(rec.verificationStatus);
        const marker = L.circleMarker([rec.location.latitude, rec.location.longitude], {
          radius: 6,
          color: '#0D1117',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.95,
        });
        marker.bindTooltip(
          makeSafeTooltipNode(
            rec.title,
            `${rec.id} · ${rec.verificationStatus.replace('_', ' ')}`
          ),
          { direction: 'top', offset: [0, -7] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          emitSelect({ kind: 'evidence', item: rec });
        });
        marker.addTo(group);
      }
    }

    if (activeLayers.events) {
      for (const ev of events) {
        const color = eventStatusHexColor(ev.status);
        const isFocused = ev.id === focusedEventId;

        // Subtle outer halo ring for active/focused events
        const halo = L.circleMarker([ev.location.latitude, ev.location.longitude], {
          radius: isFocused ? 20 : 14,
          color,
          weight: isFocused ? 1.5 : 1,
          opacity: isFocused ? 0.65 : 0.32,
          fillColor: color,
          fillOpacity: isFocused ? 0.14 : 0.08,
          interactive: false,
        });
        halo.addTo(group);

        const outer = L.circleMarker([ev.location.latitude, ev.location.longitude], {
          radius: isFocused ? 10 : 8.5,
          color,
          weight: 1.75,
          fillColor: '#141A21',
          fillOpacity: 0.85,
        });
        outer.bindTooltip(
          makeSafeTooltipNode(`${ev.code} · ${ev.name}`, `${ev.location.name}, ${ev.location.country}`),
          { direction: 'top', offset: [0, -10] }
        );
        outer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          emitSelect({ kind: 'event', item: ev });
        });
        outer.addTo(group);

        const core = L.circleMarker([ev.location.latitude, ev.location.longitude], {
          radius: 3.5,
          color,
          weight: 0,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        });
        core.addTo(group);
      }
    }
  }, [events, reports, evidence, infrastructure, activeLayers, focusedEventId, immersiveMode]);

  const toggleInternalLayer = (key: keyof MapLayerState) => {
    setInternalLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className={`relative w-full ${heightClass} bg-[#0B0F14] overflow-hidden select-none`}>
      <div
        ref={containerRef}
        className="rl-map-container w-full h-full z-0"
        aria-label="Geospatial intelligence map"
      />

      {/* Built-in floating controls for embedded maps (Event Workspace) */}
      {!immersiveMode && (
        <>
          <div className="absolute top-3 left-3 z-[400] flex items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowLayersMenu((v) => !v)}
                className="rl-glass inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium text-[#F2F4F6] hover:bg-[#1B232C] rounded-lg transition-colors whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-[#78A9E8]" />
                <span>Layers</span>
              </button>

              {showLayersMenu && (
                <div className="rl-glass-strong absolute left-0 mt-1.5 w-52 rounded-xl p-2.5 text-xs space-y-1">
                  <div className="text-[10.5px] font-medium text-[#75818D] pb-1.5 px-1 border-b border-white/[0.08]">
                    Geographic layers
                  </div>
                  {(
                    [
                      ['events', `Events (${events.length})`],
                      ['radii', 'Impact radii'],
                      ['evidence', `Evidence (${evidence.length})`],
                      ['reports', `Reports (${reports.length})`],
                      ['infrastructure', `Infrastructure (${infrastructure.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 py-1 px-1.5 rounded-md hover:bg-white/[0.05] cursor-pointer text-[#F2F4F6] text-[11.5px]"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={activeLayers[key]}
                        onChange={() => toggleInternalLayer(key)}
                        className="accent-[#78A9E8] rounded"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => fitAllPoints(true)}
              title="Reset map view"
              className="rl-glass inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium text-[#A6B0BA] hover:text-[#F2F4F6] hover:bg-[#1B232C] rounded-lg transition-colors whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Fit view</span>
            </button>
          </div>

          <div className="rl-glass absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-x-3.5 gap-y-1 px-3 py-1.5 rounded-lg text-[10.5px] text-[#A6B0BA] pointer-events-none">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full border border-[#FF555B] bg-[#FF555B]/30" />
              Active
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#65C58A]" />
              Verified
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#F2A65A]" />
              Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#FF555B]" />
              Disputed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full border border-[#78A9E8] bg-[#141A21]" />
              Infra
            </span>
            {cursorCoords && (
              <span className="font-mono tabular-nums text-[#75818D] pl-2.5 border-l border-white/[0.1] hidden md:inline">
                {formatCoords(cursorCoords.lat, cursorCoords.lng)}
              </span>
            )}
          </div>

          {selected && (
            <div className="rl-glass-strong absolute bottom-3 right-3 z-[450] w-80 max-w-[calc(100%-24px)] rounded-xl p-4 text-xs">
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 text-[10.5px] text-[#75818D] font-mono">
                  <span>{selected.kind === 'event' ? selected.item.code : selected.item.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize font-sans">{selected.kind}</span>
                  {selected.item.isSample && (
                    <>
                      <span aria-hidden="true">·</span>
                      <SampleMarker />
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Close map inspector"
                  className="text-[#75818D] hover:text-[#F2F4F6] p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {selected.kind === 'event' && (
                <>
                  <div className="text-[13px] font-medium text-[#F2F4F6] leading-snug">
                    {selected.item.name}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[#A6B0BA]">
                    <EventStatusLabel status={selected.item.status} />
                    <span aria-hidden="true">·</span>
                    <span>{DISASTER_TYPE_LABELS[selected.item.disasterType]}</span>
                  </div>
                  <p className="text-[#A6B0BA] mt-2 line-clamp-2 leading-relaxed">
                    {selected.item.description}
                  </p>
                  {onOpenEvent && (
                    <button
                      type="button"
                      onClick={() => onOpenEvent(selected.item.id)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg text-[11.5px] font-medium transition-colors"
                    >
                      <span>Open event workspace</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}

              {selected.kind === 'evidence' && (
                <>
                  <div className="text-[13px] font-medium text-[#F2F4F6] leading-snug">
                    {selected.item.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <VerificationLabel status={selected.item.verificationStatus} />
                    <span className="text-white/20" aria-hidden="true">·</span>
                    <span className="text-[#75818D] font-mono tabular-nums text-[11px]">
                      {formatShortTime(selected.item.observedAt, timezone)}
                    </span>
                  </div>
                  <p className="text-[#A6B0BA] mt-2 line-clamp-2 leading-relaxed">
                    {selected.item.content}
                  </p>
                  {onSelectEvidence && (
                    <button
                      type="button"
                      onClick={() => onSelectEvidence(selected.item.id)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg text-[11.5px] font-medium transition-colors"
                    >
                      <span>Inspect in Evidence Ledger</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}

              {selected.kind === 'report' && (
                <>
                  <div className="text-[13px] font-medium text-[#F2F4F6] leading-snug">
                    {selected.item.title}
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 text-[#75818D]">
                    <ReportStatusLabel status={selected.item.status} />
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[11px]">
                      {formatShortTime(selected.item.observationAt, timezone)}
                    </span>
                  </div>
                  {onSelectReport && (
                    <button
                      type="button"
                      onClick={() => onSelectReport(selected.item.id)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg text-[11.5px] font-medium transition-colors"
                    >
                      <span>View original report</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}

              {selected.kind === 'infrastructure' && (
                <>
                  <div className="text-[13px] font-medium text-[#F2F4F6] leading-snug">
                    {selected.item.name}
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 text-[#A6B0BA]">
                    <InfraStatusLabel status={selected.item.operationalStatus} />
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selected.item.assetType.replace('_', ' ')}</span>
                  </div>
                  {selected.item.dependencyNotes && (
                    <p className="text-[#A6B0BA] mt-2 leading-relaxed">
                      {selected.item.dependencyNotes}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Interactive click-to-pick coordinate mini-map used in Event and Report forms.
 */
export function CoordinatePickerMap({
  latitude,
  longitude,
  onChange,
  basemapMode = 'dark_tiles',
}: {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  basemapMode?: 'dark_tiles' | 'vector_only';
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const validLat = Number.isFinite(latitude) ? latitude : 20;
    const validLng = Number.isFinite(longitude) ? longitude : 0;

    const map = L.map(el, {
      center: [validLat, validLng],
      zoom: 3,
      minZoom: 1,
      maxZoom: 15,
      attributionControl: false,
    });

    L.geoJSON(countriesGeoJson as GeoJSON.GeoJsonObject, {
      style: {
        fillColor: '#161D25',
        fillOpacity: 0.95,
        color: '#2A3542',
        weight: 0.7,
      },
      interactive: false,
    }).addTo(map);

    if (basemapMode === 'dark_tiles') {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 18,
        opacity: 0.84,
      }).addTo(map);
    }

    const marker = L.circleMarker([validLat, validLng], {
      radius: 7,
      color: '#78A9E8',
      weight: 2,
      fillColor: '#78A9E8',
      fillOpacity: 0.35,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(Math.max(-90, Math.min(90, e.latlng.lat)).toFixed(4));
      let rawLng = e.latlng.lng;
      while (rawLng > 180) rawLng -= 360;
      while (rawLng < -180) rawLng += 360;
      const nextLng = Number(rawLng.toFixed(4));
      onChange(nextLat, nextLng);
    });

    markerRef.current = marker;
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!markerRef.current || !mapRef.current) return;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return;
    markerRef.current.setLatLng([latitude, longitude]);
  }, [latitude, longitude]);

  return (
    <div className="relative h-44 w-full rounded-lg overflow-hidden border border-white/[0.1]">
      <div ref={containerRef} className="rl-map-container w-full h-full cursor-crosshair" />
      <div className="rl-glass absolute bottom-2 left-2 z-[400] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10.5px] text-[#A6B0BA] pointer-events-none">
        <Crosshair className="w-3 h-3 text-[#78A9E8]" />
        <span>Click map to set coordinates</span>
      </div>
    </div>
  );
}
