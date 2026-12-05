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

type SelectedMapFeature =
  | { kind: 'event'; item: DisasterEvent }
  | { kind: 'report'; item: ReportRecord }
  | { kind: 'evidence'; item: EvidenceRecord }
  | { kind: 'infrastructure'; item: InfrastructureAsset };

interface GeoIntelligenceMapProps {
  events: DisasterEvent[];
  reports?: ReportRecord[];
  evidence?: EvidenceRecord[];
  infrastructure?: InfrastructureAsset[];
  focusedEventId?: string | null;
  basemapMode?: 'dark_tiles' | 'vector_only';
  timezone?: string;
  heightClass?: string;
  onOpenEvent?: (eventId: string) => void;
  onSelectEvidence?: (evidenceId: string) => void;
  onSelectReport?: (reportId: string) => void;
}

function makeSafeTooltipNode(primary: string, secondary?: string): HTMLElement {
  const wrap = document.createElement('div');
  const title = document.createElement('div');
  title.style.fontWeight = '600';
  title.style.color = '#f1f5f9';
  title.textContent = primary;
  wrap.appendChild(title);
  if (secondary) {
    const sub = document.createElement('div');
    sub.style.fontSize = '11px';
    sub.style.color = '#94a3b8';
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
  heightClass = 'h-[430px]',
  onOpenEvent,
  onSelectEvidence,
  onSelectReport,
}: GeoIntelligenceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [layers, setLayers] = useState({
    events: true,
    radii: true,
    evidence: true,
    reports: true,
    infrastructure: true,
  });
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selected, setSelected] = useState<SelectedMapFeature | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [18, 62],
      zoom: 2,
      minZoom: 2,
      maxZoom: 16,
      zoomControl: true,
      attributionControl: true,
      worldCopyJump: true,
    });

    // Offline-guaranteed tactical vector landmass layer underneath
    L.geoJSON(countriesGeoJson as GeoJSON.GeoJsonObject, {
      style: {
        fillColor: '#121c2e',
        fillOpacity: 0.92,
        color: '#253650',
        weight: 0.75,
      },
      interactive: false,
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);
    overlayGroupRef.current = overlayGroup;
    mapRef.current = map;

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.on('mouseout', () => {
      setCursorCoords(null);
    });
    map.on('click', () => {
      setSelected(null);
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
  }, []);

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
          opacity: 0.88,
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

  // Fit bounds when scoped event or event list changes
  const fitAllPoints = () => {
    const map = mapRef.current;
    if (!map) return;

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
          map.fitBounds(L.latLngBounds(pts), { padding: [52, 52], maxZoom: 10, animate: true });
        } else {
          map.setView([target.location.latitude, target.location.longitude], 7, { animate: true });
        }
        return;
      }
    }

    if (events.length === 1) {
      const e = events[0];
      map.setView([e.location.latitude, e.location.longitude], 7, { animate: true });
      return;
    }

    if (events.length > 1) {
      const bounds = L.latLngBounds(
        events.map((e) => [e.location.latitude, e.location.longitude] as L.LatLngExpression)
      );
      map.fitBounds(bounds, { padding: [54, 54], maxZoom: 6, animate: false });
    } else {
      map.setView([18, 20], 2, { animate: false });
    }
  };

  useEffect(() => {
    fitAllPoints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsSignature]);

  // Render vector markers safely
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (layers.radii) {
      for (const ev of events) {
        if (ev.location.radiusKm && ev.location.radiusKm > 0) {
          const color = eventStatusHexColor(ev.status);
          L.circle([ev.location.latitude, ev.location.longitude], {
            radius: ev.location.radiusKm * 1000,
            color,
            weight: 1,
            opacity: 0.45,
            dashArray: '4 4',
            fillColor: color,
            fillOpacity: 0.08,
            interactive: false,
          }).addTo(group);
        }
      }
    }

    if (layers.infrastructure) {
      for (const asset of infrastructure) {
        const color =
          asset.operationalStatus === 'offline'
            ? '#f43f5e'
            : asset.operationalStatus === 'degraded'
              ? '#fbbf24'
              : '#38bdf8';
        const marker = L.circleMarker([asset.location.latitude, asset.location.longitude], {
          radius: 5,
          color,
          weight: 1.5,
          fillColor: '#0d1522',
          fillOpacity: 1,
        });
        marker.bindTooltip(
          makeSafeTooltipNode(asset.name, `${asset.assetType.replace('_', ' ')} · ${asset.operationalStatus}`),
          { direction: 'top', offset: [0, -6] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected({ kind: 'infrastructure', item: asset });
        });
        marker.addTo(group);
      }
    }

    if (layers.reports) {
      for (const rpt of reports) {
        const marker = L.circleMarker([rpt.location.latitude, rpt.location.longitude], {
          radius: 4.5,
          color: '#7dd3fc',
          weight: 1,
          fillColor: '#0284c7',
          fillOpacity: 0.85,
        });
        marker.bindTooltip(
          makeSafeTooltipNode(rpt.title, `Report ${rpt.id} · ${rpt.source.name}`),
          { direction: 'top', offset: [0, -6] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected({ kind: 'report', item: rpt });
        });
        marker.addTo(group);
      }
    }

    if (layers.evidence) {
      for (const rec of evidence) {
        const color = verificationHexColor(rec.verificationStatus);
        // Subtle offset if exact coordinate overlaps event center
        const marker = L.circleMarker([rec.location.latitude, rec.location.longitude], {
          radius: 6,
          color: '#080d16',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.95,
        });
        marker.bindTooltip(
          makeSafeTooltipNode(rec.title, `${rec.id} · ${rec.verificationStatus.replace('_', ' ')}`),
          { direction: 'top', offset: [0, -7] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected({ kind: 'evidence', item: rec });
        });
        marker.addTo(group);
      }
    }

    if (layers.events) {
      for (const ev of events) {
        const color = eventStatusHexColor(ev.status);
        const outer = L.circleMarker([ev.location.latitude, ev.location.longitude], {
          radius: ev.id === focusedEventId ? 13 : 10,
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.22,
        });
        outer.bindTooltip(
          makeSafeTooltipNode(`${ev.code} · ${ev.name}`, `${ev.location.name}, ${ev.location.country}`),
          { direction: 'top', offset: [0, -10] }
        );
        outer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected({ kind: 'event', item: ev });
        });
        outer.addTo(group);

        const core = L.circleMarker([ev.location.latitude, ev.location.longitude], {
          radius: 4,
          color: '#f8fafc',
          weight: 1,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        });
        core.addTo(group);
      }
    }
  }, [events, reports, evidence, infrastructure, layers, focusedEventId]);

  const toggleLayer = (key: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className={`relative w-full ${heightClass} bg-[#070c14] overflow-hidden select-none`}>
      <div ref={containerRef} className="rl-map-container w-full h-full z-0" aria-label="Geospatial intelligence map" />

      {/* Top-right compact tactical controls */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowLayersMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0d1522]/92 hover:bg-[#162236] text-slate-200 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>Layers</span>
          </button>

          {showLayersMenu && (
            <div className="absolute right-0 mt-1.5 w-52 bg-[#0d1522] border border-slate-700/80 rounded-md p-2.5 shadow-xl text-xs space-y-1.5">
              <div className="text-[11px] font-medium text-slate-400 pb-1 border-b border-slate-800">
                Map overlays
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
                  className="flex items-center justify-between gap-2 py-1 px-1 rounded hover:bg-slate-800/60 cursor-pointer text-slate-200"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={() => toggleLayer(key)}
                    className="accent-sky-400 rounded"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={fitAllPoints}
          title="Reset map extent"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0d1522]/92 hover:bg-[#162236] text-slate-200 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap"
        >
          <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">Fit extent</span>
        </button>
      </div>

      {/* Bottom-left compact legend & live coordinate readout */}
      <div className="absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 bg-[#080d16]/88 border border-slate-800/90 rounded-md text-[11px] text-slate-300 pointer-events-none">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-rose-500 bg-rose-500/30" />
          Active event
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          Verified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-rose-400" />
          Disputed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full border border-sky-400 bg-[#0d1522]" />
          Infrastructure
        </span>
        {cursorCoords && (
          <span className="font-mono tabular-nums text-slate-400 pl-2 border-l border-slate-800 hidden md:inline">
            {formatCoords(cursorCoords.lat, cursorCoords.lng)}
          </span>
        )}
      </div>

      {/* Contextual selected-feature inspector overlay */}
      {selected && (
        <div className="absolute bottom-3 right-3 z-[450] w-80 max-w-[calc(100%-24px)] bg-[#0d1522]/96 border border-slate-700 rounded-md p-3.5 shadow-2xl text-xs">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
              <span>
                {selected.kind === 'event'
                  ? selected.item.code
                  : selected.item.id}
              </span>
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
              className="text-slate-400 hover:text-slate-100 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {selected.kind === 'event' && (
            <>
              <div className="text-sm font-semibold text-slate-100 leading-snug">
                {selected.item.name}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-slate-400">
                <EventStatusLabel status={selected.item.status} />
                <span aria-hidden="true">·</span>
                <span>{DISASTER_TYPE_LABELS[selected.item.disasterType]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatCoords(selected.item.location.latitude, selected.item.location.longitude)}
                </span>
              </div>
              <p className="text-slate-300 mt-2 line-clamp-2 leading-relaxed">
                {selected.item.description}
              </p>
              {selected.item.stats && (
                <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                  <span>{selected.item.stats.reportCount} reports</span>
                  <span>{selected.item.stats.evidenceCount} evidence</span>
                  <span>{selected.item.stats.openGapCount} open gaps</span>
                </div>
              )}
              {onOpenEvent && (
                <button
                  type="button"
                  onClick={() => onOpenEvent(selected.item.id)}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 rounded text-xs font-medium transition-colors"
                >
                  <span>Open Event Workspace</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          {selected.kind === 'evidence' && (
            <>
              <div className="text-sm font-semibold text-slate-100 leading-snug">
                {selected.item.title}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <VerificationLabel status={selected.item.verificationStatus} />
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400 font-mono tabular-nums">
                  {formatShortTime(selected.item.observedAt, timezone)}
                </span>
              </div>
              <p className="text-slate-300 mt-2 line-clamp-2 leading-relaxed">
                {selected.item.content}
              </p>
              <div className="text-[11px] text-slate-400 mt-1.5 truncate">
                Source: {selected.item.source.name}
              </div>
              {onSelectEvidence && (
                <button
                  type="button"
                  onClick={() => onSelectEvidence(selected.item.id)}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 rounded text-xs font-medium transition-colors"
                >
                  <span>Inspect in Evidence Ledger</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          {selected.kind === 'report' && (
            <>
              <div className="text-sm font-semibold text-slate-100 leading-snug">
                {selected.item.title}
              </div>
              <div className="flex items-center gap-2 mt-1.5 text-slate-400">
                <ReportStatusLabel status={selected.item.status} />
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatShortTime(selected.item.observationAt, timezone)}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5 truncate">
                Source: {selected.item.source.name}
              </div>
              {onSelectReport && (
                <button
                  type="button"
                  onClick={() => onSelectReport(selected.item.id)}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded text-xs font-medium transition-colors"
                >
                  <span>View Original Report</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          {selected.kind === 'infrastructure' && (
            <>
              <div className="text-sm font-semibold text-slate-100 leading-snug">
                {selected.item.name}
              </div>
              <div className="flex items-center gap-2 mt-1.5 text-slate-400">
                <InfraStatusLabel status={selected.item.operationalStatus} />
                <span aria-hidden="true">·</span>
                <span className="capitalize">{selected.item.assetType.replace('_', ' ')}</span>
              </div>
              {selected.item.dependencyNotes && (
                <p className="text-slate-300 mt-2 leading-relaxed">
                  {selected.item.dependencyNotes}
                </p>
              )}
              {selected.item.capacityNote && (
                <div className="text-[11px] text-slate-400 mt-1.5">
                  {selected.item.capacityNote}
                </div>
              )}
            </>
          )}
        </div>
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
        fillColor: '#121c2e',
        fillOpacity: 0.95,
        color: '#253650',
        weight: 0.7,
      },
      interactive: false,
    }).addTo(map);

    if (basemapMode === 'dark_tiles') {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 18,
        opacity: 0.85,
      }).addTo(map);
    }

    const marker = L.circleMarker([validLat, validLng], {
      radius: 7,
      color: '#38bdf8',
      weight: 2,
      fillColor: '#0ea5e9',
      fillOpacity: 0.45,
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
    <div className="relative h-44 w-full rounded-md overflow-hidden border border-slate-700/80">
      <div ref={containerRef} className="rl-map-container w-full h-full cursor-crosshair" />
      <div className="absolute bottom-2 left-2 z-[400] inline-flex items-center gap-1.5 px-2 py-1 bg-[#080d16]/90 border border-slate-800 rounded text-[11px] text-slate-300 pointer-events-none">
        <Crosshair className="w-3 h-3 text-sky-400" />
        <span>Click map to set coordinates</span>
      </div>
    </div>
  );
}
