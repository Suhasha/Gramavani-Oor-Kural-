import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Droplets,
  Landmark,
  MapPin,
  Route,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useAppLanguage } from '../../utils/i18n';
import { useV3Theme } from '../../context/V3ThemeContext';
import type {
  ComfortMetricKey,
  ComfortTier,
  GpPai42Record,
  Pai42Dataset,
} from '../../utils/v3Pai42Data';

interface Pai42AnalyticsDashboardProps {
  dataset: Pai42Dataset;
  selectedGpName: string; // 'ALL_42' or exact GP name
  onSelectGp: (gpName: string) => void;
}

type DistributionFilter = 'ALL_42' | 'TOP_10' | 'BOTTOM_10';

export function Pai42AnalyticsDashboard({
  dataset,
  selectedGpName,
  onSelectGp,
}: Pai42AnalyticsDashboardProps) {
  const { lang, t } = useAppLanguage();
  const { isDark } = useV3Theme();
  const [distFilter, setDistFilter] = useState<DistributionFilter>('ALL_42');
  const [chartMetric, setChartMetric] = useState<ComfortMetricKey>('compositeComfortIndex');
  const [hoveredGpName, setHoveredGpName] = useState<string | null>(null);

  const isBlockOverview = selectedGpName === 'ALL_42';
  const activeGp: GpPai42Record | null = isBlockOverview
    ? null
    : dataset.byName[selectedGpName] || dataset.stats.somangalamGp;

  const { stats, panchayats } = dataset;
  const mean = stats.blockMean;

  // Values for the active selection (either individual GP or Block Mean when ALL_42)
  const activeMetrics = useMemo(() => {
    if (activeGp) {
      return {
        label: lang === 'ta' ? activeGp.gpNameTa : activeGp.gpName,
        waterSanitationComfort: activeGp.waterSanitationComfort,
        mobilityStreetComfort: activeGp.mobilityStreetComfort,
        civicSlaSafetyComfort: activeGp.civicSlaSafetyComfort,
        governanceWelfareComfort: activeGp.governanceWelfareComfort,
        compositeComfortIndex: activeGp.compositeComfortIndex,
        livePaiScore: activeGp.livePaiScore,
        tier: activeGp.comfortTier,
        rank: activeGp.comfortRank,
      };
    }
    return {
      label: t('All 42 Block Mean', 'அனைத்து 42 ஊராட்சிகள் சராசரி'),
      waterSanitationComfort: mean.waterSanitationComfort,
      mobilityStreetComfort: mean.mobilityStreetComfort,
      civicSlaSafetyComfort: mean.civicSlaSafetyComfort,
      governanceWelfareComfort: mean.governanceWelfareComfort,
      compositeComfortIndex: mean.compositeComfortIndex,
      livePaiScore: mean.livePaiScore,
      tier: (mean.compositeComfortIndex >= 78
        ? 'HIGH_COMFORT'
        : mean.compositeComfortIndex >= 64
          ? 'MODERATE_COMFORT'
          : 'NEEDS_ATTENTION') as ComfortTier,
      rank: null as number | null,
    };
  }, [activeGp, lang, mean, t]);

  const metricLabel = (key: ComfortMetricKey): string => {
    switch (key) {
      case 'compositeComfortIndex':
        return t('Composite Comfortability Index', 'ஒருங்கிணைந்த ஊராட்சி வசதி குறியீடு');
      case 'livePaiScore':
        return t('Live PAI 2.0 Score', 'நேரடி PAI 2.0 மதிப்பெண்');
      case 'waterSanitationComfort':
        return t('Water & Sanitation Comfort', 'குடிநீர் & சுகாதார வசதி');
      case 'mobilityStreetComfort':
        return t('Mobility & Street Comfort', 'சாலை & தெருவிளக்கு வசதி');
      case 'civicSlaSafetyComfort':
        return t('Civic SLA & Safety Comfort', 'சேவை காலக்கெடு & பாதுகாப்பு வசதி');
      case 'governanceWelfareComfort':
        return t('Governance & Welfare Comfort', 'ஆளுமை & நலத்திட்ட வசதி');
    }
  };

  const tierLabel = (tier: ComfortTier): string => {
    switch (tier) {
      case 'HIGH_COMFORT':
        return t('High Comfort', 'உயர் வசதி நிலை');
      case 'MODERATE_COMFORT':
        return t('Moderate Comfort', 'மிதமான வசதி நிலை');
      case 'NEEDS_ATTENTION':
        return t('Needs Attention', 'கவனம் தேவை');
    }
  };

  const tierColorClass = (tier: ComfortTier): string => {
    switch (tier) {
      case 'HIGH_COMFORT':
        return 'text-emerald-700';
      case 'MODERATE_COMFORT':
        return 'text-amber-700';
      case 'NEEDS_ATTENTION':
        return 'text-red-700';
    }
  };

  const benchmarkRows = useMemo(() => {
    const compareRecord = activeGp || stats.somangalamGp;
    return [
      {
        key: 'waterSanitationComfort',
        label: t('Water & Sanitation', 'குடிநீர் & சுகாதாரம்'),
        selected: compareRecord.waterSanitationComfort,
        blockMean: mean.waterSanitationComfort,
        top: Math.max(...panchayats.map((g) => g.waterSanitationComfort)),
      },
      {
        key: 'mobilityStreetComfort',
        label: t('Mobility & Streets', 'சாலை & தெருவிளக்கு'),
        selected: compareRecord.mobilityStreetComfort,
        blockMean: mean.mobilityStreetComfort,
        top: Math.max(...panchayats.map((g) => g.mobilityStreetComfort)),
      },
      {
        key: 'civicSlaSafetyComfort',
        label: t('Civic SLA & Safety', 'காலக்கெடு & பாதுகாப்பு'),
        selected: compareRecord.civicSlaSafetyComfort,
        blockMean: mean.civicSlaSafetyComfort,
        top: Math.max(...panchayats.map((g) => g.civicSlaSafetyComfort)),
      },
      {
        key: 'governanceWelfareComfort',
        label: t('Governance & Welfare', 'ஆளுமை & நலத்திட்டம்'),
        selected: compareRecord.governanceWelfareComfort,
        blockMean: mean.governanceWelfareComfort,
        top: Math.max(...panchayats.map((g) => g.governanceWelfareComfort)),
      },
      {
        key: 'compositeComfortIndex',
        label: t('Composite Comfort', 'ஒருங்கிணைந்த வசதி'),
        selected: compareRecord.compositeComfortIndex,
        blockMean: mean.compositeComfortIndex,
        top: stats.topGp.compositeComfortIndex,
      },
      {
        key: 'livePaiScore',
        label: t('PAI 2.0 Live Uptime', 'PAI 2.0 நேரடி நிலை'),
        selected: compareRecord.livePaiScore,
        blockMean: mean.livePaiScore,
        top: Math.max(...panchayats.map((g) => g.livePaiScore)),
      },
    ];
  }, [activeGp, mean, panchayats, stats.somangalamGp, stats.topGp.compositeComfortIndex, t]);

  const sortedForChart = useMemo(() => {
    const sorted = [...panchayats].sort((a, b) => b[chartMetric] - a[chartMetric]);
    if (distFilter === 'TOP_10') return sorted.slice(0, 10);
    if (distFilter === 'BOTTOM_10') return sorted.slice(-10);
    return sorted;
  }, [panchayats, chartMetric, distFilter]);

  const activeChartMean = useMemo(() => {
    const sum = panchayats.reduce((acc, g) => acc + g[chartMetric], 0);
    return Math.round((sum / Math.max(panchayats.length, 1)) * 10) / 10;
  }, [panchayats, chartMetric]);

  const hoveredGp = hoveredGpName ? dataset.byName[hoveredGpName] : null;
  const focusPreviewGp = hoveredGp || activeGp || stats.somangalamGp;

  const highPct = Math.round((stats.tierCounts.high / stats.totalGps) * 100);
  const modPct = Math.round((stats.tierCounts.moderate / stats.totalGps) * 100);
  const lowPct = Math.max(0, 100 - highPct - modPct);

  const deltaText = (val: number, base: number) => {
    const diff = Math.round((val - base) * 10) / 10;
    if (Math.abs(diff) < 0.05) return t('On block mean', 'வட்டார சராசரி');
    return `${diff > 0 ? '+' : ''}${diff.toFixed(1)} ${t('vs mean', 'சராசரியுடன்')}`;
  };

  return (
    <section
      aria-label={t(
        'All-42 Kundrathur Block PAI 2.0 & Comfortability Analytics',
        'குன்றத்தூர் வட்டாரம் அனைத்து 42 ஊராட்சிகள் PAI 2.0 & வசதி பகுப்பாய்வு'
      )}
      className="space-y-6"
    >
      {/* 1. Panchayat Selector Bar (All 42 GPs + Individual GP 1-42) */}
      <div className="gv-glass-hero rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-sky-400">
              <MapPin className="w-4 h-4 shrink-0" />
              <span>
                {t(
                  'Kundrathur Block · 42 Gram Panchayats PAI 2.0 & Comfortability Observatory',
                  'குன்றத்தூர் வட்டாரம் · 42 கிராம ஊராட்சிகள் PAI 2.0 & வசதி கண்காணிப்பகம்'
                )}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isBlockOverview
                ? t(
                    'All 42 Gram Panchayats — Block Overview & Comparative Analytics',
                    'அனைத்து 42 கிராம ஊராட்சிகள் — வட்டார பார்வை & ஒப்பீட்டு பகுப்பாய்வு'
                  )
                : `${lang === 'ta' ? activeGp?.gpNameTa : activeGp?.gpName} ${t('Gram Panchayat', 'கிராம ஊராட்சி')} — ${t('PAI 2.0 & Comfortability Profile', 'PAI 2.0 & வசதி சுயவிவரம்')}`}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-300">
              {isBlockOverview ? (
                <>
                  <span>{t('42 GPs Monitored', '42 ஊராட்சிகள் கண்காணிப்பு')}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t('Somangalam Live SQLite Blended', 'சோமங்கலம் நேரடி தரவுத்தளம் இணைப்பு')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="gv-tabular-num text-slate-700 dark:text-slate-200 font-medium">
                    {stats.grantUnlockedCount}/42 {t('Grant Tier Unlocked', 'மானிய தகுதி பெற்றவை')}
                  </span>
                </>
              ) : (
                activeGp && (
                  <>
                    <span className="gv-tabular-num">LGD {activeGp.lgdCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeGp.wardCount} {t('Wards', 'வார்டுகள்')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="gv-tabular-num">
                      {activeGp.households.toLocaleString('en-IN')} {t('Households', 'குடும்பங்கள்')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="gv-tabular-num font-semibold text-blue-700 dark:text-sky-400">
                      {t('Comfort Rank', 'வசதி தரம்')} #{activeGp.comfortRank}/42
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="gv-tabular-num font-semibold text-slate-800 dark:text-slate-200">
                      {t('PAI Rank', 'PAI தரம்')} #{activeGp.paiRank}/42
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${tierColorClass(activeGp.comfortTier)}`}>
                      {activeGp.comfortTier === 'HIGH_COMFORT' && (
                        <span className="gv-pulse-dot text-emerald-500" aria-hidden="true" />
                      )}
                      {tierLabel(activeGp.comfortTier)}
                    </span>
                  </>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-700 whitespace-nowrap">
                {t('Select Panchayat:', 'ஊராட்சியைத் தேர்ந்தெடு:')}
              </span>
              <select
                aria-label={t('Select Gram Panchayat out of 42', '42 ஊராட்சிகளில் ஒன்றைத் தேர்ந்தெடு')}
                value={selectedGpName}
                onChange={(e) => onSelectGp(e.target.value)}
                className="h-9 min-w-[260px] px-3 text-xs font-semibold bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="ALL_42">
                  {t(
                    'All 42 Panchayats (Block Overview)',
                    'அனைத்து 42 ஊராட்சிகள் (வட்டார பார்வை)'
                  )}
                </option>
                {panchayats.map((gp) => (
                  <option key={gp.gpName} value={gp.gpName}>
                    {String(gp.index).padStart(2, '0')}. {lang === 'ta' ? gp.gpNameTa : gp.gpName} ·{' '}
                    {t('Comfort', 'வசதி')} {gp.compositeComfortIndex.toFixed(1)} · #{gp.comfortRank}/42
                    {gp.isSomangalam ? ` (${t('Live DB', 'நேரடி')})` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Quick-Jump Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 text-xs">
          <span className="text-slate-500 font-medium mr-1">
            {t('Quick Compare:', 'விரைவு ஒப்பீடு:')}
          </span>
          <button
            type="button"
            onClick={() => onSelectGp('ALL_42')}
            className={`px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap ${
              selectedGpName === 'ALL_42'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {t('All 42 Block Overview', 'அனைத்து 42 வட்டார பார்வை')}
          </button>
          <button
            type="button"
            onClick={() => onSelectGp('Somangalam')}
            className={`px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap ${
              selectedGpName === 'Somangalam'
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {t('Somangalam (Live DB)', 'சோமங்கலம் (நேரடி தரவு)')} · #
            {stats.somangalamGp.comfortRank}/42
          </button>
          <button
            type="button"
            onClick={() => onSelectGp(stats.topGp.gpName)}
            className={`px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap ${
              selectedGpName === stats.topGp.gpName
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {t('Top Benchmark', 'முதல் தரம்')}: {lang === 'ta' ? stats.topGp.gpNameTa : stats.topGp.gpName} (
            {stats.topGp.compositeComfortIndex.toFixed(1)})
          </button>
          <button
            type="button"
            onClick={() => onSelectGp(stats.lowestGp.gpName)}
            className={`px-2.5 py-1 rounded-md font-medium border transition-colors whitespace-nowrap ${
              selectedGpName === stats.lowestGp.gpName
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {t('Priority Focus', 'முன்னுரிமை கவனம்')}:{' '}
            {lang === 'ta' ? stats.lowestGp.gpNameTa : stats.lowestGp.gpName} (
            {stats.lowestGp.compositeComfortIndex.toFixed(1)})
          </button>
        </div>
      </div>

      {/* 2. Pictorial Comfortability Tier & Block Statistical Summary Tiles */}
      <div className="gv-glass-card rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/70 bg-slate-50/60 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t(
              '42-Panchayat Comfortability Tier Distribution & Statistical Summary',
              '42-ஊராட்சி வசதி நிலை பரவல் & புள்ளிவிவர சுருக்கம்'
            )}
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 font-mono-tabular">
            <span>
              {t('Block Mean', 'வட்டார சராசரி')}:{' '}
              <strong className="text-slate-900 dark:text-slate-100">{mean.compositeComfortIndex.toFixed(1)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('Median', 'இடைநிலை')}:{' '}
              <strong className="text-slate-900 dark:text-slate-100">{stats.medianComposite.toFixed(1)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('Spread', 'வீச்சு')}:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {stats.lowestGp.compositeComfortIndex.toFixed(1)}–
                {stats.topGp.compositeComfortIndex.toFixed(1)} ({stats.spreadComposite.toFixed(1)} pts)
              </strong>
            </span>
          </div>
        </div>

        {/* Proportional Tier Bar */}
        <div className="px-5 pt-4 pb-3 space-y-2">
          <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-200/80 dark:bg-slate-800 shadow-inner">
            <div
              className="gv-bar-fill gv-bar-shimmer h-full bg-emerald-600"
              style={{ width: `${(stats.tierCounts.high / stats.totalGps) * 100}%` }}
              title={`${t('High Comfort', 'உயர் வசதி நிலை')}: ${stats.tierCounts.high} GPs`}
            />
            <div
              className="gv-bar-fill h-full bg-amber-500"
              style={{ width: `${(stats.tierCounts.moderate / stats.totalGps) * 100}%` }}
              title={`${t('Moderate Comfort', 'மிதமான வசதி நிலை')}: ${stats.tierCounts.moderate} GPs`}
            />
            <div
              className="gv-bar-fill h-full bg-red-600"
              style={{ width: `${(stats.tierCounts.needsAttention / stats.totalGps) * 100}%` }}
              title={`${t('Needs Attention', 'கவனம் தேவை')}: ${stats.tierCounts.needsAttention} GPs`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono-tabular">
            <span>
              {t('High Comfort (>= 78)', 'உயர் வசதி (>= 78)')}: {stats.tierCounts.high} ({highPct}%)
            </span>
            <span>
              {t('Moderate Comfort (64–77.9)', 'மிதமான வசதி (64–77.9)')}: {stats.tierCounts.moderate} (
              {modPct}%)
            </span>
            <span>
              {t('Needs Attention (< 64)', 'கவனம் தேவை (< 64)')}: {stats.tierCounts.needsAttention} (
              {lowPct}%)
            </span>
          </div>
        </div>

        {/* 4 Pictorial Summary Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-t border-slate-200">
          <div className="p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="gv-pulse-dot text-emerald-500" aria-hidden="true" />
                {t('High Comfort', 'உயர் வசதி நிலை')}
              </div>
              <div className="mt-0.5 text-xl font-bold gv-tabular-num text-emerald-700 dark:text-emerald-400">
                {stats.tierCounts.high} / 42
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {highPct}% {t('of Kundrathur Block', 'குன்றத்தூர் வட்டாரம்')}
              </div>
            </div>
          </div>

          <div className="p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 text-amber-700" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-600">
                {t('Moderate Comfort', 'மிதமான வசதி நிலை')}
              </div>
              <div className="mt-0.5 text-xl font-bold font-mono-tabular text-amber-700">
                {stats.tierCounts.moderate} / 42
              </div>
              <div className="text-[11px] text-slate-500">
                {modPct}% {t('closing gap to Front-Runner', 'முன்னணி நிலையை நெருங்கும்')}
              </div>
            </div>
          </div>

          <div className="p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-red-700" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-600">
                {t('Needs Attention', 'கவனம் தேவை')}
              </div>
              <div className="mt-0.5 text-xl font-bold font-mono-tabular text-red-700">
                {stats.tierCounts.needsAttention} / 42
              </div>
              <div className="text-[11px] text-slate-500">
                {lowPct}% {t('priority BDO intervention', 'BDO முன்னுரிமை தேவை')}
              </div>
            </div>
          </div>

          <div className="p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-blue-700" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-600">
                {isBlockOverview
                  ? t('Grant-Ready Panchayats', 'மானிய தகுதி ஊராட்சிகள்')
                  : t('Selected GP Block Rank', 'தேர்ந்தெடுத்த ஊராட்சி தரம்')}
              </div>
              <div className="mt-0.5 text-xl font-bold font-mono-tabular text-blue-700">
                {isBlockOverview
                  ? `${stats.grantUnlockedCount} / 42`
                  : `#${activeGp?.comfortRank} / 42`}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {isBlockOverview
                  ? t('PAI 2.0 Live >= 75 threshold', 'PAI 2.0 நேரடி >= 75 எல்லை')
                  : `${tierLabel(activeMetrics.tier)} · ${activeMetrics.compositeComfortIndex.toFixed(1)}/100`}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Five Wide Panchayat Comfortability Classes Grid */}
      <div key={`classes-${selectedGpName}`} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {/* Class 1: Water & Sanitation */}
        <div className="gv-liquid-card gv-glass-card-hover gv-stagger-1 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {t('Water & Sanitation Comfort', 'குடிநீர் & சுகாதார வசதி')}
            </div>
            <Droplets className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeMetrics.waterSanitationComfort.toFixed(1)}
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              {deltaText(activeMetrics.waterSanitationComfort, mean.waterSanitationComfort)}
            </span>
          </div>
          <div className="relative w-full h-2 bg-slate-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
            <div
              className="gv-bar-fill gv-bar-shimmer h-full bg-blue-700 dark:bg-sky-500 rounded-full"
              style={{ width: `${Math.min(100, activeMetrics.waterSanitationComfort)}%` }}
            />
          </div>
          <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between">
              <span>{t('Tap Reliability', 'குழாய் நீர் நிலை')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.tapSupplyReliabilityPct.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Dry-Tap Alerts (30d)', 'வறண்ட குழாய் (30நாள்)')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.dryTapIncidents30d}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Drainage & Waste', 'வடிகால் & தூய்மை')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.drainageFlowPct.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {/* Class 2: Mobility & Street */}
        <div className="gv-glass-card gv-glass-card-hover rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {t('Mobility & Street Comfort', 'சாலை & தெருவிளக்கு வசதி')}
            </div>
            <Route className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeMetrics.mobilityStreetComfort.toFixed(1)}
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              {deltaText(activeMetrics.mobilityStreetComfort, mean.mobilityStreetComfort)}
            </span>
          </div>
          <div className="relative w-full h-2 bg-slate-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
            <div
              className="gv-bar-fill gv-bar-shimmer h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
              style={{ width: `${Math.min(100, activeMetrics.mobilityStreetComfort)}%` }}
            />
          </div>
          <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between">
              <span>{t('Road Quality', 'சாலை தரம்')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.roadQualityPct.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Monsoon Resilience', 'மழைக்கால பாதுகாப்பு')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.monsoonResiliencePct.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Streetlight Uptime', 'தெருவிளக்கு செயல்பாடு')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.streetlightUptimePct.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {/* Class 3: Civic SLA & Safety */}
        <div className="gv-glass-card gv-glass-card-hover rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {t('Civic SLA & Safety Comfort', 'சேவை காலக்கெடு & பாதுகாப்பு')}
            </div>
            <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeMetrics.civicSlaSafetyComfort.toFixed(1)}
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              {deltaText(activeMetrics.civicSlaSafetyComfort, mean.civicSlaSafetyComfort)}
            </span>
          </div>
          <div className="relative w-full h-2 bg-slate-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
            <div
              className="gv-bar-fill gv-bar-shimmer h-full bg-teal-600 dark:bg-teal-400 rounded-full"
              style={{ width: `${Math.min(100, activeMetrics.civicSlaSafetyComfort)}%` }}
            />
          </div>
          <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between">
              <span>{t('Avg Closure Speed', 'சராசரி தீர்வு வேகம்')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.avgClosureDays.toFixed(1)}d
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Citizen-Verified', 'மக்கள் சரிபார்த்தவை')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.citizenVerifiedClosurePct.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Hazard Readiness', 'அவசர தயார்நிலை')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.hazardReadinessPct.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {/* Class 4: Governance & Welfare */}
        <div className="gv-glass-card gv-glass-card-hover rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {t('Governance & Welfare Comfort', 'ஆளுமை & நலத்திட்ட வசதி')}
            </div>
            <Landmark className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {activeMetrics.governanceWelfareComfort.toFixed(1)}
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              {deltaText(activeMetrics.governanceWelfareComfort, mean.governanceWelfareComfort)}
            </span>
          </div>
          <div className="relative w-full h-2 bg-slate-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
            <div
              className="gv-bar-fill gv-bar-shimmer h-full bg-emerald-600 dark:bg-emerald-400 rounded-full"
              style={{ width: `${Math.min(100, activeMetrics.governanceWelfareComfort)}%` }}
            />
          </div>
          <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between">
              <span>{t('Gram Sabha Openness', 'கிராம சபை வெளிப்படை')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.gramSabhaOpennessPct.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Welfare Delivery', 'நலத்திட்ட விநியோகம்')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.welfareDeliveryPct.toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Audit Accountability', 'நிதி தணிக்கை பொறுப்பு')}</span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                {(activeGp || stats.somangalamGp).subMetrics.auditAccountabilityPct.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {/* Class 5: Composite Comfortability Index & Tier */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 text-white border border-slate-700/80 rounded-xl p-4 space-y-3 shadow-lg transition-transform duration-200 hover:-translate-y-0.5 gv-stagger-4">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-100 leading-snug">
              {t('Composite Comfortability Index', 'ஒருங்கிணைந்த வசதி குறியீடு')}
            </div>
            <Award className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold gv-tabular-num text-white">
              {activeMetrics.compositeComfortIndex.toFixed(1)}
              <span className="text-xs font-normal text-slate-400"> /100</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                activeMetrics.tier === 'HIGH_COMFORT'
                  ? 'text-emerald-400'
                  : activeMetrics.tier === 'MODERATE_COMFORT'
                    ? 'text-amber-300'
                    : 'text-red-300'
              }`}
            >
              {activeMetrics.tier === 'HIGH_COMFORT' && (
                <span className="gv-pulse-dot text-emerald-400" aria-hidden="true" />
              )}
              {tierLabel(activeMetrics.tier)}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-700/80 rounded-full overflow-hidden">
            <div
              className={`gv-bar-fill gv-bar-shimmer h-full rounded-full ${
                activeMetrics.tier === 'HIGH_COMFORT'
                  ? 'bg-emerald-400'
                  : activeMetrics.tier === 'MODERATE_COMFORT'
                    ? 'bg-amber-400'
                    : 'bg-red-400'
              }`}
              style={{ width: `${Math.min(100, activeMetrics.compositeComfortIndex)}%` }}
            />
          </div>
          <div className="space-y-1 text-[11px] text-slate-300 pt-1 border-t border-slate-700/80">
            <div className="flex justify-between">
              <span>{t('Block Mean', 'வட்டார சராசரி')}</span>
              <span className="font-mono-tabular font-semibold text-white">
                {mean.compositeComfortIndex.toFixed(1)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('Top Benchmark', 'முதல் தரம்')}</span>
              <span className="font-mono-tabular font-semibold text-emerald-300">
                {stats.topGp.compositeComfortIndex.toFixed(1)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('PAI Live Score', 'PAI நேரடி மதிப்பெண்')}</span>
              <span className="font-mono-tabular font-semibold text-sky-300">
                {activeMetrics.livePaiScore.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Visual Charts Split: Benchmark Comparison SVG + 42-GP Distribution & Ranking */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* LEFT (5 cols): Selected GP vs 42-GP Block Average vs Top GP Benchmark SVG Chart */}
        <div className="xl:col-span-5 gv-glass-card rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1 pb-3 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {t(
                  'Benchmark Comparison: Selected GP vs. 42-GP Mean vs. Top GP',
                  'ஒப்பீட்டு வரைபடம்: தேர்ந்தெடுத்த ஊராட்சி vs 42-ஊராட்சி சராசரி vs முதல் தரம்'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              {isBlockOverview
                ? t(
                    'Comparing Somangalam (Live DB) against the 42-GP Block Mean and highest-scoring Kundrathur GP across all comfortability classes.',
                    'சோமங்கலம் (நேரடி தரவு) மதிப்பெண்ணை 42-ஊராட்சி சராசரி மற்றும் முதல் தரம் பெற்ற ஊராட்சியுடன் ஒப்பிடுகிறது.'
                  )
                : `${lang === 'ta' ? activeGp?.gpNameTa : activeGp?.gpName} ${t('compared against the 42-GP mean and top benchmark in each class.', 'மதிப்பெண்ணை 42-ஊராட்சி சராசரி மற்றும் முதல் தரத்துடன் ஒப்பிடுகிறது.')}`}
            </p>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <span className="w-3 h-2.5 rounded-xs bg-blue-700 inline-block" />
              {activeGp
                ? lang === 'ta'
                  ? activeGp.gpNameTa
                  : activeGp.gpName
                : lang === 'ta'
                  ? 'சோமங்கலம் (நேரடி)'
                  : 'Somangalam (Live)'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-xs bg-slate-400 inline-block" />
              {t('42-GP Block Mean', '42-ஊராட்சி சராசரி')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-xs bg-emerald-600 inline-block" />
              {t('Top GP Benchmark', 'முதல் தரம்')}
            </span>
          </div>

          {/* Crisp Responsive Inline SVG Benchmark Chart */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 460 288"
              role="img"
              aria-label={t(
                'Benchmark comparison across comfortability classes',
                'வசதி வகுப்புகளில் ஒப்பீட்டு வரைபடம்'
              )}
              className="w-full h-auto min-w-[340px]"
            >
              {/* Grid lines at 0, 25, 50, 75, 100 */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const x = 136 + (tick / 100) * 282;
                const isThreshold = tick === 75;
                return (
                  <g key={tick}>
                    <line
                      x1={x}
                      y1={10}
                      x2={x}
                      y2={258}
                      stroke={
                        isThreshold
                          ? isDark
                            ? '#34d399'
                            : '#047857'
                          : isDark
                            ? '#334155'
                            : '#E2E8F0'
                      }
                      strokeWidth={isThreshold ? 1.25 : 1}
                      strokeDasharray={isThreshold ? '3 3' : undefined}
                    />
                    <text
                      x={x}
                      y={274}
                      textAnchor="middle"
                      fill={
                        isThreshold
                          ? isDark
                            ? '#34d399'
                            : '#047857'
                          : isDark
                            ? '#94a3b8'
                            : '#64748B'
                      }
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fontWeight={isThreshold ? '700' : '500'}
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {benchmarkRows.map((row, idx) => {
                const yBase = 18 + idx * 40;
                const wSel = (Math.min(100, row.selected) / 100) * 282;
                const wMean = (Math.min(100, row.blockMean) / 100) * 282;
                const wTop = (Math.min(100, row.top) / 100) * 282;

                return (
                  <g key={row.key}>
                    <text
                      x={128}
                      y={yBase + 15}
                      textAnchor="end"
                      fill={isDark ? '#e2e8f0' : '#0F172A'}
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      {row.label}
                    </text>

                    {/* Track */}
                    <rect
                      x={136}
                      y={yBase}
                      width={282}
                      height={26}
                      rx={3}
                      fill={isDark ? 'rgba(30, 41, 59, 0.72)' : '#F8FAFC'}
                    />

                    {/* Top GP Bar */}
                    <rect
                      className="gv-svg-bar"
                      x={136}
                      y={yBase + 2}
                      width={wTop}
                      height={6}
                      rx={2}
                      fill="#10B981"
                      opacity={0.9}
                    />
                    {/* 42-GP Mean Bar */}
                    <rect
                      className="gv-svg-bar"
                      x={136}
                      y={yBase + 10}
                      width={wMean}
                      height={6}
                      rx={2}
                      fill={isDark ? '#64748B' : '#94A3B8'}
                    />
                    {/* Selected GP Bar */}
                    <rect
                      className="gv-svg-bar"
                      x={136}
                      y={yBase + 18}
                      width={wSel}
                      height={6.5}
                      rx={2}
                      fill={isDark ? '#38BDF8' : '#1D4ED8'}
                    />

                    {/* Tabular readout on right */}
                    <text
                      x={454}
                      y={yBase + 16}
                      textAnchor="end"
                      fill={isDark ? '#38BDF8' : '#1D4ED8'}
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {row.selected.toFixed(1)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* LSDG Theme Mini Breakdown for Selected GP */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                {t('LSDG Multi-Theme Snapshot', 'LSDG பல-கருப்பொருள் சுருக்கம்')} (
                {lang === 'ta'
                  ? (activeGp || stats.somangalamGp).gpNameTa
                  : (activeGp || stats.somangalamGp).gpName}
                )
              </span>
              <span className="text-[11px] text-slate-500 font-mono-tabular">
                {t('Themes 4–8', 'கருப்பொருள்கள் 4–8')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {(activeGp || stats.somangalamGp).lsdgThemes.map((th) => (
                <div
                  key={th.themeNo}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#F7F8FA] border border-slate-200 rounded"
                >
                  <span className="text-slate-700 truncate">
                    T{th.themeNo} · {lang === 'ta' ? th.nameTa : th.nameEn}
                  </span>
                  <span className="font-mono-tabular font-bold text-slate-900 shrink-0">
                    {th.score.toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT (7 cols): 42-Panchayat Distribution & Ranking Interactive Chart */}
        <div className="xl:col-span-7 gv-liquid-card rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-blue-700" />
                {t(
                  '42-Panchayat Distribution & Ranking Chart',
                  '42-ஊராட்சி பரவல் & தரவரிசை வரைபடம்'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {t(
                  'Click any Panchayat bar below to inspect its PAI 2.0 Theme 6 matrix, comfortability breakdown, and disclosure queue.',
                  'கீழே உள்ள எந்த ஊராட்சி பட்டையையும் கிளிக் செய்து அதன் PAI 2.0 மற்றும் வசதி விவரங்களைப் பார்க்கலாம்.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={t('Select chart metric', 'வரைபட அளவுகோலைத் தேர்ந்தெடு')}
                value={chartMetric}
                onChange={(e) => setChartMetric(e.target.value as ComfortMetricKey)}
                className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800"
              >
                <option value="compositeComfortIndex">{metricLabel('compositeComfortIndex')}</option>
                <option value="livePaiScore">{metricLabel('livePaiScore')}</option>
                <option value="waterSanitationComfort">{metricLabel('waterSanitationComfort')}</option>
                <option value="mobilityStreetComfort">{metricLabel('mobilityStreetComfort')}</option>
                <option value="civicSlaSafetyComfort">{metricLabel('civicSlaSafetyComfort')}</option>
                <option value="governanceWelfareComfort">{metricLabel('governanceWelfareComfort')}</option>
              </select>

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'ALL_42', label: t('All 42 GPs', 'அனைத்து 42') },
                    { id: 'TOP_10', label: t('Top 10', 'முதல் 10') },
                    { id: 'BOTTOM_10', label: t('Bottom 10', 'கடைசி 10') },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDistFilter(opt.id)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                      distFilter === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive SVG Vertical Column Chart (All 42) or Detailed Horizontal Bars (Top 10 / Bottom 10) */}
          {distFilter === 'ALL_42' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-700 inline-block" />
                    {t('Active GP', 'தேர்ந்தெடுத்த ஊராட்சி')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500 inline-block" />
                    {t('Somangalam (Live)', 'சோமங்கலம் (நேரடி)')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                    {t('High Comfort', 'உயர் வசதி')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    {t('Moderate', 'மிதமானது')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                    {t('Needs Attention', 'கவனம் தேவை')}
                  </span>
                </div>
                <span className="font-mono-tabular font-semibold text-slate-700">
                  {t('Mean', 'சராசரி')}: {activeChartMean.toFixed(1)}
                </span>
              </div>

              <div className="relative w-full overflow-x-auto">
                {/* Interactive Hover Highlight Tooltip for any of the 42 Panchayats */}
                {hoveredGp && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute top-1.5 left-10 z-20 gv-liquid-card rounded-lg px-3 py-2 text-[11px] shadow-lg border border-blue-300/80 dark:border-sky-400/50 gv-fade-slide-up"
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                      <span>{lang === 'ta' ? hoveredGp.gpNameTa : hoveredGp.gpName}</span>
                      <span className="gv-tabular-num text-blue-700 dark:text-sky-400">
                        #{hoveredGp.comfortRank}/42
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${tierColorClass(hoveredGp.comfortTier)}`}
                      >
                        {hoveredGp.comfortTier === 'HIGH_COMFORT' && (
                          <span className="gv-pulse-dot text-emerald-500" aria-hidden="true" />
                        )}
                        {tierLabel(hoveredGp.comfortTier)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-slate-600 dark:text-slate-300 gv-tabular-num">
                      <span>
                        {metricLabel(chartMetric)}: <strong>{hoveredGp[chartMetric].toFixed(1)}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        PAI 2.0: <strong>{hoveredGp.livePaiScore.toFixed(1)}%</strong>
                      </span>
                    </div>
                  </div>
                )}

                <svg
                  viewBox="0 0 680 230"
                  role="img"
                  aria-label={t(
                    'All 42 Gram Panchayats distribution chart',
                    'அனைத்து 42 கிராம ஊராட்சிகளின் பரவல் வரைபடம்'
                  )}
                  className="w-full h-auto min-w-[520px]"
                >
                  {/* Y-axis horizontal guide lines */}
                  {[0, 25, 50, 75, 100].map((v) => {
                    const y = 190 - (v / 100) * 170;
                    return (
                      <g key={v}>
                        <line
                          x1={34}
                          y1={y}
                          x2={672}
                          y2={y}
                          stroke={
                            v === 75
                              ? isDark
                                ? '#475569'
                                : '#CBD5E1'
                              : isDark
                                ? '#1e293b'
                                : '#F1F5F9'
                          }
                          strokeWidth={1}
                        />
                        <text
                          x={28}
                          y={y + 3}
                          textAnchor="end"
                          fill={isDark ? '#94a3b8' : '#64748B'}
                          fontSize="9.5"
                          fontFamily="var(--font-mono)"
                        >
                          {v}
                        </text>
                      </g>
                    );
                  })}

                  {/* Bars for all 42 GPs */}
                  {sortedForChart.map((gp, i) => {
                    const val = gp[chartMetric];
                    const barW = 11;
                    const gap = 4.1;
                    const x = 40 + i * (barW + gap);
                    const h = Math.max(4, (Math.min(100, val) / 100) * 170);
                    const y = 190 - h;
                    const isSelected = selectedGpName === gp.gpName;
                    const isHovered = hoveredGpName === gp.gpName;

                    let fill =
                      gp.comfortTier === 'HIGH_COMFORT'
                        ? '#059669'
                        : gp.comfortTier === 'MODERATE_COMFORT'
                          ? '#D97706'
                          : '#DC2626';
                    if (gp.isSomangalam) fill = isDark ? '#818CF8' : '#4F46E5';
                    if (isSelected) fill = isDark ? '#38BDF8' : '#1D4ED8';

                    return (
                      <g
                        key={gp.gpName}
                        onClick={() => onSelectGp(gp.gpName)}
                        onMouseEnter={() => setHoveredGpName(gp.gpName)}
                        onMouseLeave={() => setHoveredGpName(null)}
                        className="cursor-pointer"
                      >
                        {isHovered && (
                          <rect
                            x={x - 2}
                            y={20}
                            width={barW + 4}
                            height={172}
                            rx={3}
                            fill={isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(29, 78, 216, 0.08)'}
                          />
                        )}
                        <rect
                          className="gv-svg-bar"
                          x={x}
                          y={isHovered ? Math.max(16, y - 3) : y}
                          width={barW}
                          height={isHovered ? h + 3 : h}
                          rx={2}
                          fill={fill}
                          opacity={isSelected || isHovered || gp.isSomangalam ? 1 : 0.82}
                          stroke={
                            isHovered || isSelected
                              ? isDark
                                ? '#F8FAFC'
                                : '#0F172A'
                              : gp.isSomangalam
                                ? isDark
                                  ? '#C7D2FE'
                                  : '#312E81'
                                : 'none'
                          }
                          strokeWidth={isHovered || isSelected || gp.isSomangalam ? 1.5 : 0}
                        />
                        {(isSelected || isHovered || gp.isSomangalam || i === 0 || i === 41) && (
                          <text
                            x={x + barW / 2}
                            y={206}
                            textAnchor="middle"
                            fill={
                              isSelected || isHovered
                                ? isDark
                                  ? '#38BDF8'
                                  : '#1D4ED8'
                                : isDark
                                  ? '#CBD5E1'
                                  : '#334155'
                            }
                            fontSize="8.5"
                            fontWeight="700"
                            fontFamily="var(--font-mono)"
                          >
                            {gp.isSomangalam ? 'SOM' : `#${i + 1}`}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Dashed 42-GP Block Mean Line */}
                  {(() => {
                    const meanY = 190 - (activeChartMean / 100) * 170;
                    return (
                      <g>
                        <line
                          x1={34}
                          y1={meanY}
                          x2={672}
                          y2={meanY}
                          stroke={isDark ? '#F8FAFC' : '#0F172A'}
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                        />
                        <text
                          x={670}
                          y={meanY - 4}
                          textAnchor="end"
                          fill={isDark ? '#F8FAFC' : '#0F172A'}
                          fontSize="9.5"
                          fontFamily="var(--font-mono)"
                          fontWeight="700"
                        >
                          {t('42-GP Mean', 'சராசரி')}: {activeChartMean.toFixed(1)}
                        </text>
                      </g>
                    );
                  })()}
                </svg>
              </div>
            </div>
          ) : (
            /* Top 10 / Bottom 10 Ranked Horizontal Bar List */
            <div className="space-y-2">
              {sortedForChart.map((gp) => {
                const val = gp[chartMetric];
                const isSelected = selectedGpName === gp.gpName;
                const rankDisplay =
                  chartMetric === 'livePaiScore' ? gp.paiRank : gp.comfortRank;
                return (
                  <button
                    key={gp.gpName}
                    type="button"
                    onClick={() => onSelectGp(gp.gpName)}
                    onMouseEnter={() => setHoveredGpName(gp.gpName)}
                    onMouseLeave={() => setHoveredGpName(null)}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-all duration-150 flex items-center gap-3 text-xs cursor-pointer hover:-translate-y-0.5 hover:shadow-sm ${
                      isSelected
                        ? 'bg-blue-50/90 dark:bg-sky-950/55 border-blue-400 dark:border-sky-500/70'
                        : 'gv-glass-panel hover:border-blue-300 dark:hover:border-sky-500/50'
                    }`}
                  >
                    <span className="w-8 font-mono-tabular font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      #{rankDisplay}
                    </span>
                    <span className="w-36 font-semibold text-slate-900 dark:text-slate-100 truncate shrink-0">
                      {lang === 'ta' ? gp.gpNameTa : gp.gpName}
                      {gp.isSomangalam && (
                        <span className="ml-1 text-[10px] font-mono-tabular text-indigo-700 dark:text-indigo-400">
                          ({t('Live', 'நேரடி')})
                        </span>
                      )}
                    </span>
                    <div className="flex-1 h-2.5 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`gv-bar-fill gv-bar-shimmer h-full rounded-full ${
                          isSelected
                            ? 'bg-blue-700 dark:bg-sky-400'
                            : gp.comfortTier === 'HIGH_COMFORT'
                              ? 'bg-emerald-600'
                              : gp.comfortTier === 'MODERATE_COMFORT'
                                ? 'bg-amber-500'
                                : 'bg-red-600'
                        }`}
                        style={{ width: `${Math.min(100, val)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono-tabular font-bold text-slate-900 dark:text-slate-100 shrink-0">
                      {val.toFixed(1)}
                    </span>
                    <span
                      className={`w-28 text-right text-[11px] font-semibold shrink-0 hidden sm:inline ${tierColorClass(
                        gp.comfortTier
                      )}`}
                    >
                      {tierLabel(gp.comfortTier)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Hover / Active GP Inspector Footer Strip */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-700">
              <span className="font-semibold text-slate-900">
                {lang === 'ta' ? focusPreviewGp.gpNameTa : focusPreviewGp.gpName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {t('Rank', 'தரம்')} #{focusPreviewGp.comfortRank}/42
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-blue-700">
                {t('Composite', 'ஒருங்கிணைந்த')}: {focusPreviewGp.compositeComfortIndex.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                PAI 2.0: {focusPreviewGp.livePaiScore.toFixed(1)}%
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${tierColorClass(focusPreviewGp.comfortTier)}`}>
                {tierLabel(focusPreviewGp.comfortTier)}
              </span>
            </div>
            {selectedGpName !== focusPreviewGp.gpName && (
              <button
                type="button"
                onClick={() => onSelectGp(focusPreviewGp.gpName)}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                {t('Inspect GP Details', 'ஊராட்சி விவரம் பார்')} →
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
