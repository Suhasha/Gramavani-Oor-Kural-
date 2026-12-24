import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Camera,
  CheckCircle2,
  CloudRain,
  Layers,
  MapPin,
  PhoneCall,
  Route,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  GisAsset,
  SarFloodZone,
  Ticket,
  TicketCoVerifySummary,
  UtilityLog,
} from '../types/gramavani';
import { apiFetch } from '../utils/api';
import { ShgAuditShieldPanel } from './v3/ShgAuditShieldPanel';

interface ModuleBTriangulationProps {
  centerLat: number;
  centerLng: number;
  assets: GisAsset[];
  sarZones: SarFloodZone[];
  utilityLogs: UtilityLog[];
  tickets: Ticket[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string) => void;
  onPhotoAuditComplete: (ticketId: string, photoDataUrl?: string) => Promise<void>;
  onNavigateToPortal: () => void;
  onNavigateToPhoneForCorroboration: () => void;
}

const ASSET_COLORS: Record<GisAsset['asset_type'], string> = {
  pipeline: '#1D4ED8',
  road: '#B45309',
  school: '#0F766E',
  anganwadi: '#7C3AED',
  streetlight: '#D97706',
  health: '#DC2626',
  burial_ground: '#475569',
  panchayat_bhawan: '#0369A1',
  csc: '#0284C7',
  community_hall: '#4338CA',
  shelter: '#BE123C',
  sanitation: '#15803D',
  playground: '#65A30D',
  library: '#9333EA',
  livestock: '#92400E',
};

const ASSET_LABELS: Record<GisAsset['asset_type'], string> = {
  pipeline: 'Water / Har Ghar Jal',
  road: 'Roads & Drains',
  school: 'Primary Schools',
  anganwadi: 'Anganwadis',
  streetlight: 'Streetlights',
  health: 'Health Sub-Centre',
  burial_ground: 'Burial Ground',
  panchayat_bhawan: 'GP Bhawan / CSC',
  csc: 'e-Sevai CSC',
  community_hall: 'Community Hall',
  shelter: 'Disaster Shelter',
  sanitation: 'ODF Plus SLWM',
  playground: 'Playground',
  library: 'Public Library',
  livestock: 'Livestock Center',
};

/**
 * Client-side Canvas image compression (max width 1024px, JPEG 0.75 quality, target < 200 KB)
 */
async function compressImageFileToJpeg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxWidth = 1024;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Adaptive quality pass to keep compressed data URL comfortably under 200 KB
        let quality = 0.75;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 260000 && quality > 0.4) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  });
}

export function ModuleBTriangulation({
  centerLat,
  centerLng,
  assets,
  sarZones,
  utilityLogs,
  tickets,
  selectedTicketId,
  onSelectTicket,
  onPhotoAuditComplete,
  onNavigateToPortal,
  onNavigateToPhoneForCorroboration,
}: ModuleBTriangulationProps) {
  const activeTicket =
    tickets.find((t) => t.ticket_id === selectedTicketId) || tickets[0] || null;

  const [showSarOverlay, setShowSarOverlay] = useState(true);
  const [tilesOffline, setTilesOffline] = useState(false);
  const [visibleTypes, setVisibleTypes] = useState<Record<string, boolean>>({
    pipeline: true,
    road: true,
    school: true,
    anganwadi: true,
    streetlight: true,
    health: true,
    burial_ground: true,
    panchayat_bhawan: true,
    csc: true,
    community_hall: true,
    shelter: true,
    sanitation: true,
    playground: true,
    library: true,
    livestock: true,
  });
  const [animStep, setAnimStep] = useState<number>(3);
  const [auditing, setAuditing] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [coVerify, setCoVerify] = useState<TicketCoVerifySummary | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!activeTicket) return;
    setAnimStep(1);
    const t1 = window.setTimeout(() => setAnimStep(2), 220);
    const t2 = window.setTimeout(() => setAnimStep(3), 440);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [activeTicket?.ticket_id]);

  useEffect(() => {
    if (!activeTicket) {
      setCoVerify(null);
      return;
    }
    let cancelled = false;
    void apiFetch<TicketCoVerifySummary>(
      `/api/tickets/${encodeURIComponent(activeTicket.ticket_id)}/co-verify`,
      { method: 'GET', role: 'CITIZEN' }
    ).then((res) => {
      if (!cancelled && res.ok && res.data) {
        setCoVerify(res.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTicket?.ticket_id]);

  // Initialize Leaflet Map once with tileerror offline detection
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [centerLat, centerLng],
      zoom: 14,
      scrollWheelZoom: false,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · Gram Manchitra / TNGIS Overlay',
      maxZoom: 19,
    });

    let tileErrorCount = 0;
    tileLayer.on('tileerror', () => {
      tileErrorCount += 1;
      if (tileErrorCount >= 2) {
        setTilesOffline(true);
      }
    });
    tileLayer.on('tileload', () => {
      setTilesOffline(false);
    });
    tileLayer.addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layersGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layersGroupRef.current = null;
    };
  }, [centerLat, centerLng]);

  // Sync GIS Asset Markers, Sentinel-1 SAR Zones & Live Complaint -> GP -> Block Routing Polyline
  useEffect(() => {
    const map = mapRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Embedded Vector Village Ward Boundary & Road Grid (always subtle; crisp fallback when OSM tiles fail)
    const somangalamBoundary: [number, number][] = [
      [12.9565, 80.0365],
      [12.9568, 80.0545],
      [12.9412, 80.0552],
      [12.9405, 80.0362],
    ];
    L.polygon(somangalamBoundary, {
      color: tilesOffline ? '#475569' : '#94A3B8',
      weight: tilesOffline ? 2 : 1,
      dashArray: '6, 6',
      fillColor: '#E2E8F0',
      fillOpacity: tilesOffline ? 0.25 : 0.04,
    })
      .bindTooltip('Somangalam Gram Panchayat Boundary (LGD 221409)')
      .addTo(group);

    if (tilesOffline) {
      // Draw offline rural road arteries so spatial context stays readable without external tiles
      L.polyline(
        [
          [12.942, 80.038],
          [12.9482, 80.0446],
          [12.9525, 80.051],
        ],
        { color: '#64748B', weight: 2.5, opacity: 0.7 }
      ).addTo(group);
      L.polyline(
        [
          [12.954, 80.041],
          [12.9482, 80.0446],
          [12.9435, 80.049],
        ],
        { color: '#94A3B8', weight: 2, opacity: 0.7 }
      ).addTo(group);
    }

    // Sentinel-1 SAR Monsoon Flood Overlay Polygons
    if (showSarOverlay) {
      sarZones.forEach((zone) => {
        const poly = L.polygon(zone.coordinates, {
          color: zone.severity === 'HIGH' ? '#1D4ED8' : '#3B82F6',
          fillColor: '#2563EB',
          fillOpacity: zone.severity === 'HIGH' ? 0.26 : 0.15,
          weight: 2,
          dashArray: '5, 5',
        });
        poly.bindPopup(
          `<div style="font-size:12px;line-height:1.4">
            <strong>Sentinel-1 SAR Flood Overlay</strong><br/>
            ${zone.name}<br/>
            Ward ${zone.ward_number} · Backscatter: ${zone.backscatter_db} dB · 24h Rain: ${zone.rainfall_24h_mm} mm
          </div>`
        );
        poly.addTo(group);
      });
    }

    // Render Gram Manchitra / TNGIS Asset Markers
    assets.forEach((asset) => {
      if (!visibleTypes[asset.asset_type]) return;
      const isMatched = activeTicket?.asset_id === asset.asset_id;
      const color = ASSET_COLORS[asset.asset_type];

      const marker = L.circleMarker([asset.lat, asset.lng], {
        radius: isMatched ? 10 : 6,
        color: isMatched ? '#0F172A' : '#FFFFFF',
        weight: isMatched ? 3 : 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });

      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45;min-width:190px">
          <div style="font-weight:700;color:#0F172A">${asset.name}</div>
          <div style="color:#475569;margin-top:2px">${asset.asset_id} · Ward ${asset.ward_number} · ${asset.source_layer}</div>
          <div style="margin-top:4px">${asset.metadata_note}</div>
          <div style="margin-top:4px;font-weight:600;color:${asset.status === 'OPERATIONAL' ? '#15803D' : '#B91C1C'}">Status: ${asset.status}</div>
        </div>`
      );
      marker.addTo(group);
    });

    // Plot Live Complaint Pin -> Nearest GP Control Office -> Block Control Office Routing Polyline
    if (activeTicket) {
      const matchedAsset = assets.find((a) => a.asset_id === activeTicket.asset_id);
      const complaintLat = activeTicket.caller_lat ?? matchedAsset?.lat ?? centerLat;
      const complaintLng = activeTicket.caller_lng ?? matchedAsset?.lng ?? centerLng;
      const gpLat = activeTicket.gp_lat || centerLat;
      const gpLng = activeTicket.gp_lng || centerLng;
      const blockLat = activeTicket.block_lat || 12.9977;
      const blockLng = activeTicket.block_lng || 80.0972;

      // Dashed routing polyline: Complaint -> GP -> Block
      const routePoints: [number, number][] = [
        [complaintLat, complaintLng],
        [gpLat, gpLng],
        [blockLat, blockLng],
      ];

      L.polyline(routePoints, {
        color: activeTicket.status === 'HOLD_NEEDS_CORROBORATION' ? '#B45309' : '#1D4ED8',
        weight: 3,
        dashArray: '8, 6',
        opacity: 0.9,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>Active Escalation Route</strong><br/>Complaint (${activeTicket.location_mode}) → ${activeTicket.nearest_gp_name} → ${activeTicket.nearest_block_name}</div>`
        )
        .addTo(group);

      // 1. Caller Complaint Pin
      L.circleMarker([complaintLat, complaintLng], {
        radius: 11,
        color: '#FFFFFF',
        weight: 3,
        fillColor: activeTicket.status === 'HOLD_NEEDS_CORROBORATION' ? '#D97706' : '#DC2626',
        fillOpacity: 1,
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45">
            <strong>Complaint Origin (${activeTicket.ticket_id})</strong><br/>
            ${activeTicket.pai_indicator_code} · Ward ${activeTicket.ward_number}<br/>
            Mode: ${activeTicket.location_mode}<br/>
            Coords: ${complaintLat.toFixed(4)}° N, ${complaintLng.toFixed(4)}° E
          </div>`
        )
        .addTo(group);

      // 2. Nearest GP Control Pin
      L.circleMarker([gpLat, gpLng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#1D4ED8',
        fillOpacity: 1,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>Nearest GP Control</strong><br/>${activeTicket.nearest_gp_name}</div>`
        )
        .addTo(group);

      // 3. Block Control (BDO) Pin
      L.circleMarker([blockLat, blockLng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#0F172A',
        fillOpacity: 1,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>Block Control Office (BDO)</strong><br/>${activeTicket.nearest_block_name}</div>`
        )
        .addTo(group);

      const bounds = L.latLngBounds(routePoints);
      map.fitBounds(bounds.pad(0.28), { maxZoom: 15, animate: true });
    }
  }, [assets, sarZones, showSarOverlay, visibleTypes, activeTicket, centerLat, centerLng, tilesOffline]);

  const handleToggleType = (t: string) => {
    setVisibleTypes((prev) => ({ ...prev, [t]: !prev[t] }));
  };

  const handleSimulatePhotoAudit = async () => {
    if (!activeTicket) return;
    setAuditing(true);
    setUploadNote(null);
    try {
      await onPhotoAuditComplete(activeTicket.ticket_id);
    } finally {
      setAuditing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeTicket) return;
    setAuditing(true);
    setUploadNote('Compressing field photo via client Canvas (<200 KB JPEG)...');
    try {
      const compressedDataUrl = await compressImageFileToJpeg(file);
      const kb = Math.round((compressedDataUrl.length * 3) / 4 / 1024);
      setUploadNote(`Compressed to ~${kb} KB JPEG (max 1024px) & uploaded.`);
      await onPhotoAuditComplete(activeTicket.ticket_id, compressedDataUrl);
    } catch {
      setUploadNote('Could not compress image. Please choose a standard JPEG/PNG photo.');
    } finally {
      setAuditing(false);
      e.target.value = '';
    }
  };

  if (!activeTicket) {
    return (
      <div className="gv-glass-card rounded-xl p-8 text-center text-sm text-slate-600 dark:text-slate-300">
        No grievances available to triangulate. Submit a call from Citizen Telephony first.
      </div>
    );
  }

  const tri = activeTicket.triangulation;
  const isHeld = activeTicket.status === 'HOLD_NEEDS_CORROBORATION';

  return (
    <div className="space-y-5">
      {/* Ticket Selector & Active Triangulation Summary */}
      <div className="gv-glass-card rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono-tabular font-semibold text-blue-700 dark:text-sky-400">{activeTicket.ticket_id}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{activeTicket.pcn}</span>
            <span aria-hidden="true">·</span>
            <span>Ward {activeTicket.ward_number}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
              {activeTicket.pai_indicator_code}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`inline-flex items-center gap-1.5 font-semibold ${isHeld ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'}`}>
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isHeld ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${isHeld ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              </span>
              {activeTicket.status}
            </span>
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{activeTicket.category}</h2>
          <p className="text-xs text-slate-700 dark:text-slate-200">{activeTicket.transcript_english}</p>
          {activeTicket.transcript_original &&
            activeTicket.transcript_original !== activeTicket.transcript_english && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Original Spoken Transcript: {activeTicket.transcript_original}
              </p>
            )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Select ticket to triangulate"
            value={activeTicket.ticket_id}
            onChange={(e) => onSelectTicket(e.target.value)}
            className="h-9 px-3 text-xs font-medium bg-white/90 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
          >
            {tickets.map((t) => (
              <option key={t.ticket_id} value={t.ticket_id}>
                {t.ticket_id} · W{t.ward_number} · {t.pai_indicator_code} · {t.status}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onNavigateToPortal}
            className="gv-pill-active px-4 py-2 text-xs font-semibold rounded-md transition-all hover:brightness-105 whitespace-nowrap cursor-pointer"
          >
            Open Action Portal &amp; Scheme Match
          </button>
        </div>
      </div>

      {/* Prominent Amber Anti-Spam Hold Banner when HOLD_NEEDS_CORROBORATION */}
      {isHeld && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-amber-950">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-sm text-amber-950">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Held Pending Corroboration (Anti-Spam Guard — Layer 2 Passed: False)</span>
            </div>
            <p className="text-amber-900 leading-relaxed max-w-3xl">
              {tri.hold_reason ||
                'Single uncorroborated claim detected with zero matching utility telemetry or independent neighbor reports. Blocked from official closure or PAI penalty until corroborated by either a 2nd independent household PCN within 6 hours or a 48-hour geo-tagged SHG/BRP field photo audit.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateToPhoneForCorroboration}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 rounded-md whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              File 2nd Independent PCN Call
            </button>
            <button
              type="button"
              disabled={auditing}
              onClick={handleSimulatePhotoAudit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white rounded-md whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {auditing ? 'Auditing...' : 'Complete 48h SHG/BRP Photo Audit to Release'}
            </button>
          </div>
        </div>
      )}

      {/* Three-Layer Truth Triangulation Pipeline Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`gv-glass-card gv-glass-card-hover rounded-xl p-5 transition-opacity duration-200 ${
            animStep >= 1 ? 'opacity-100' : 'opacity-40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-blue-700 dark:text-sky-400" />
              01. Spatial &amp; GIS Asset Verification
            </span>
            <span className={tri.layer1_spatial.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
              {tri.layer1_spatial.passed ? 'Spatial Valid' : 'Needs Review'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">{tri.layer1_spatial.summary}</p>
          <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{tri.layer1_spatial.gis_source}</span>
            <span className="font-mono-tabular">
              {tri.layer1_spatial.sar_flood_overlap
                ? 'SAR Flood Match'
                : tri.layer1_spatial.matched_asset_id || 'Ward Pin'}
            </span>
          </div>
        </div>

        <div
          className={`gv-glass-card gv-glass-card-hover rounded-xl p-5 transition-opacity duration-200 ${
            animStep >= 2 ? 'opacity-100' : 'opacity-40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-blue-700 dark:text-sky-400" />
              02. Utility Logs &amp; Crowd Consensus
            </span>
            <span className={tri.layer2_consensus.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-400'}>
              {!tri.layer2_consensus.passed
                ? 'Anti-Spam Hold'
                : tri.layer2_consensus.cluster_count >= 3
                  ? 'Cluster Locked'
                  : 'Corroborated'}
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-2.5">
            {tri.layer2_consensus.consensus_label}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{tri.layer2_consensus.utility_summary}</p>
          <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            <span>Other Indep. HH: {tri.layer2_consensus.independent_other_households}</span>
            <span>Window: {tri.layer2_consensus.window_hours}h</span>
          </div>
        </div>

        <div
          className={`gv-glass-card gv-glass-card-hover rounded-xl p-5 transition-opacity duration-200 ${
            animStep >= 3 ? 'opacity-100' : 'opacity-40'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-blue-700 dark:text-sky-400" />
              03. Institutional Photo &amp; BRP Audit
            </span>
            <span
              className={
                tri.layer3_institutional.status === 'PHOTO_VERIFIED'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : tri.layer3_institutional.required
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
              }
            >
              {tri.layer3_institutional.status === 'PHOTO_VERIFIED'
                ? 'Photo Verified'
                : tri.layer3_institutional.required
                  ? '48h Photo Required'
                  : 'Optional Field Check'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
            Verifier: <strong className="text-slate-800 dark:text-slate-100">{tri.layer3_institutional.assigned_verifier}</strong>
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
            {tri.layer3_institutional.brp_audit_reason}
          </p>
          <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-xs">
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              {tri.layer3_institutional.geo_tag ||
                `${(activeTicket.caller_lat ?? centerLat).toFixed(4)}° N, ${(activeTicket.caller_lng ?? centerLng).toFixed(4)}° E`}
            </span>
            <span
              className={
                tri.layer3_institutional.brp_spot_audit_flagged
                  ? 'font-semibold text-amber-800 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }
            >
              {tri.layer3_institutional.brp_spot_audit_flagged ? 'BRP Spot-Audit Flagged' : 'Standard Audit'}
            </span>
          </div>
        </div>
      </div>

      {/* Layer 4: Oor-Sakshi Community Co-Verification Consensus Strip */}
      <div className="gv-glass-card rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-slate-900">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              04. Oor-Sakshi Community Co-Verification (Ward {activeTicket.ward_number} Social Audit)
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                coVerify?.consensus_status === 'CONTESTED_BY_WARD'
                  ? 'bg-red-50 text-red-800 border-red-200'
                  : coVerify?.consensus_status === 'VERIFIED_BY_COMMUNITY'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {coVerify?.consensus_status === 'CONTESTED_BY_WARD'
                ? 'Contested Closure ⚠ (CONTESTED_BY_WARD)'
                : coVerify?.consensus_status === 'VERIFIED_BY_COMMUNITY'
                  ? 'Community Verified ✓ (VERIFIED_BY_COMMUNITY)'
                  : coVerify && coVerify.audits.length > 0
                    ? `Awaiting Peers (${coVerify.confirmed_count} Confirmed · ${coVerify.disputed_count} Disputed · ${coVerify.pending_count} Pending)`
                    : 'Not Yet Dispatched (Ready upon Resolution)'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Independent 3-peer ward voice check complements Satellite SAR, Gram Manchitra GIS, and Utility Telemetry to prevent phantom closures.
          </p>
        </div>

        {coVerify && coVerify.audits.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
            {coVerify.audits.map((a) => (
              <span
                key={a.id}
                className={`px-2 py-1 rounded border font-medium ${
                  a.verdict === 'CONFIRMED'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : a.verdict === 'DISPUTED'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {a.auditor_name.split(' ')[0]}: {a.verdict}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Leaflet Map + Layer 2/3 Verification Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT: Leaflet GIS Map with Routing Polyline & Offline Fallback */}
        <div className="lg:col-span-8 gv-glass-card rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Route className="w-4 h-4 text-blue-700 dark:text-sky-400" />
                Live Complaint → GP → Block Routing Map
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeTicket.nearest_gp_name} → {activeTicket.nearest_block_name}
                {tilesOffline ? ' · Offline Vector Ward Overlay Active' : ' · OpenStreetMap + Gram Manchitra / TNGIS'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSarOverlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-all whitespace-nowrap cursor-pointer ${
                showSarOverlay
                  ? 'gv-pill-active border-transparent'
                  : 'bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-slate-400'
              }`}
            >
              <CloudRain className="w-3.5 h-3.5" />
              Sentinel-1 SAR Flood Overlay: {showSarOverlay ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Routing Legend + Layer Filters */}
          <div className="flex flex-wrap items-center gap-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
              </span>
              Complaint Pin
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-700 dark:bg-sky-400" />
              Nearest GP Office
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-200" />
              Block Office (BDO)
            </span>
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              Mode: {activeTicket.location_mode}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 py-2.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-500 font-medium mr-1">
              <Layers className="w-3.5 h-3.5" />
              Assets:
            </span>
            {Object.entries(ASSET_LABELS).map(([type, label]) => {
              const active = visibleTypes[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleToggleType(type)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ASSET_COLORS[type as GisAsset['asset_type']] }}
                    aria-hidden="true"
                  />
                  {label}
                </button>
              );
            })}
          </div>

          <div
            ref={mapContainerRef}
            className="w-full h-[410px] rounded-md border border-slate-200 overflow-hidden bg-slate-100"
          />
        </div>

        {/* RIGHT: Layer 3 Institutional Photo Audit Card + Layer 2 Utility Logs */}
        <div className="lg:col-span-4 space-y-5 flex flex-col justify-between">
          <div className="gv-glass-card rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Geo-Tagged SHG / Field Audit Photo
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {tri.layer3_institutional.deadline_hours > 0 ? '48h SLA' : 'Field Ref'}
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 aspect-[4/3]">
              {tri.layer3_institutional.photo_url ? (
                <img
                  src={tri.layer3_institutional.photo_url}
                  alt={`Field inspection photograph for ${activeTicket.category}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-center p-4 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                  <Camera className="w-5 h-5 text-slate-400" />
                  <div className="font-semibold text-slate-700 dark:text-slate-200">No field photo uploaded yet</div>
                  <p className="text-[11px] max-w-[220px]">
                    Upload a real site photo (auto-compressed via Canvas &lt;200 KB) or simulate SHG +
                    BRP verification below.
                  </p>
                </div>
              )}
              {tri.layer3_institutional.photo_url && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-3 text-white text-xs">
                  <div className="font-mono-tabular font-semibold">
                    GPS: {tri.layer3_institutional.geo_tag || `${(activeTicket.caller_lat ?? centerLat).toFixed(4)}° N, ${(activeTicket.caller_lng ?? centerLng).toFixed(4)}° E`} · Ward {activeTicket.ward_number}
                  </div>
                  <div className="text-[11px] text-slate-200 mt-0.5">
                    {tri.layer3_institutional.status === 'PHOTO_VERIFIED'
                      ? 'Verified by SHG & BRP Spot-Audit'
                      : 'Pending SHG field verification confirmation'}
                  </div>
                </div>
              )}
            </div>

            {uploadNote && (
              <div className="text-[11px] text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-sky-950/50 border border-blue-200 dark:border-sky-700/60 rounded px-2.5 py-1.5">
                {uploadNote}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSimulatePhotoAudit}
                disabled={auditing}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {tri.layer3_institutional.status === 'PHOTO_VERIFIED'
                  ? 'Re-Confirm SHG & BRP Audit'
                  : auditing
                    ? 'Verifying...'
                    : 'Verify SHG Photo + BRP Audit'}
              </button>
              <label className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-600 hover:border-slate-400 rounded-md cursor-pointer whitespace-nowrap">
                Upload Photo
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          {/* Layer 2 Departmental Utility & Telemetry Log Feed */}
          <div className="gv-glass-card rounded-xl p-5 flex-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-2.5 border-b border-slate-200/80 dark:border-slate-700/70">
              Departmental Supply, Power &amp; SAR Logs
            </h3>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60 mt-1">
              {utilityLogs.map((log) => (
                <div key={log.log_id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{log.department}</span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono-tabular font-semibold ${
                        log.anomaly_detected
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {log.anomaly_detected && (
                        <span className="relative flex h-2 w-2" aria-hidden="true">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                        </span>
                      )}
                      {log.anomaly_detected ? 'Anomaly' : 'Nominal'} · W{log.ward_number}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">{log.reading_summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* v3.0C Mahalir Thittam PLF Certified SHG Social Audit & CAG Audit Shield */}
      <ShgAuditShieldPanel />
    </div>
  );
}
