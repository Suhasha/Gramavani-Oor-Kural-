import { useState } from 'react';
import { Crosshair, MapPin, Radio } from 'lucide-react';
import type { GramaVaniRole, LocationMode, ResolvedLocation } from '../../types/gramavani';
import { apiFetch } from '../../utils/api';

interface LiveLocationRouterProps {
  activeRole: GramaVaniRole;
  resolvedLocation: ResolvedLocation | null;
  onLocationResolved: (loc: ResolvedLocation) => void;
}

const CELL_TOWER_PRESETS = [
  { label: 'Somangalam GP (Ward 3 Tower)', lat: 12.9504, lng: 80.0472 },
  { label: 'Pazhanthandalam (Ward 5 Tower)', lat: 12.9448, lng: 80.0398 },
  { label: 'Mangadu GP Belt Tower', lat: 13.0402, lng: 80.1145 },
  { label: 'Sriperumbudur Block Tower', lat: 12.9675, lng: 79.9419 },
];

export function LiveLocationRouter({
  activeRole,
  resolvedLocation,
  onLocationResolved,
}: LiveLocationRouterProps) {
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);

  const resolveCoords = async (lat: number, lng: number, mode: LocationMode) => {
    setBusy(true);
    setStatusNote(null);
    const res = await apiFetch<ResolvedLocation>('/api/location/resolve', {
      method: 'POST',
      role: activeRole,
      body: { lat, lng, mode },
    });
    setBusy(false);
    if (res.ok && res.data) {
      onLocationResolved(res.data);
    } else {
      setStatusNote(res.error || 'Could not resolve nearest Gram Panchayat.');
    }
  };

  const handleUseLiveGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusNote('Browser geolocation unavailable — falling back to Rural Cell-Tower pin.');
      const preset = CELL_TOWER_PRESETS[selectedPresetIdx];
      resolveCoords(preset.lat, preset.lng, 'CELL_TOWER_EST');
      return;
    }

    setBusy(true);
    setStatusNote('Requesting device GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolveCoords(pos.coords.latitude, pos.coords.longitude, 'LIVE_GPS');
      },
      () => {
        setStatusNote(
          'GPS permission denied or unavailable in sandbox — snapped to Somangalam Cell-Tower triangulation.'
        );
        const preset = CELL_TOWER_PRESETS[selectedPresetIdx];
        resolveCoords(preset.lat, preset.lng, 'CELL_TOWER_EST');
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  const handleCellTowerSnap = (idx: number) => {
    setSelectedPresetIdx(idx);
    const p = CELL_TOWER_PRESETS[idx];
    resolveCoords(p.lat, p.lng, 'CELL_TOWER_EST');
  };

  return (
    <div className="gv-glass-card gv-glass-card-hover rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live Geolocation & Cell-Tower Jurisdiction Router
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              2G Feature Phones: Cell-Tower ID/LAC Triangulation · PSTN Landlines: Exchange Prefix + PCN Registry
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleUseLiveGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 dark:bg-sky-500 dark:hover:bg-sky-400 disabled:opacity-50 text-white dark:text-slate-950 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {busy ? 'Resolving...' : 'Detect Live Device GPS'}
          </button>

          <div className="gv-glass-panel inline-flex items-center gap-1.5 rounded-md px-2 py-1">
            <Radio className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
            <select
              aria-label="Select rural cell tower preset"
              value={selectedPresetIdx}
              onChange={(e) => handleCellTowerSnap(Number(e.target.value))}
              className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              {CELL_TOWER_PRESETS.map((p, idx) => (
                <option key={p.label} value={idx}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {statusNote && (
        <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-600/50 rounded-md px-3 py-1.5">
          {statusNote}
        </div>
      )}

      {resolvedLocation && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 text-xs">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Coordinates ({resolvedLocation.location_mode})</div>
            <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {resolvedLocation.caller_lat.toFixed(4)}° N, {resolvedLocation.caller_lng.toFixed(4)}° E
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Nearest Gram Panchayat Control</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {resolvedLocation.nearest_gp.gp_name}{' '}
              <span className="font-mono-tabular text-blue-700 dark:text-sky-400">
                ({resolvedLocation.distance_to_gp_km.toFixed(2)} km)
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Block Control Office (BDO)</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {resolvedLocation.nearest_gp.block_office_name}{' '}
              <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                ({resolvedLocation.distance_to_block_km.toFixed(2)} km)
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
