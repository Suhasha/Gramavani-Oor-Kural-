import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Circle,
  Gift,
  Lock,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import { useV3Language } from '../../context/V3LanguageContext';
import type {
  GpPai42Record,
  GpUnlockMilestone,
  GrantTrancheStatus,
} from '../../utils/v3Pai42Data';

interface LiveServerMeterPayload {
  panchayat_code: string;
  panchayat_name: string;
  current_pai_score: number;
  grant_unlock_threshold: number;
  unlocked: boolean;
  points_to_unlock: number;
  projected_grant_unlock_inr: number;
  zero_smartphone_inclusion_pct: number;
  channel_breakdown: {
    missed_call_2g_pct: number;
    button_phone_ivr_pct: number;
    shared_landline_pct: number;
    smartphone_web_pct: number;
  };
  cag_shielded_count: number;
  contested_blocked_count: number;
  awaiting_audit_count: number;
  welfare_slips_delivered: number;
  welfare_slips_total: number;
  calls_deflected: number;
  total_tickets_monitored: number;
  next_actions_to_unlock: string[];
}

export interface PaiGrantUnlockMeterCardProps {
  panchayat?: GpPai42Record | null;
  allPanchayats?: GpPai42Record[];
  selectedGpId?: string;
}

function formatInrShort(amountInr: number, lang: 'en' | 'ta'): string {
  if (amountInr >= 10000000) {
    const cr = (amountInr / 10000000).toFixed(2);
    return lang === 'ta' ? `₹${cr} கோடி` : `₹${cr} Cr`;
  }
  const lakhs = (amountInr / 100000).toFixed(2);
  return lang === 'ta' ? `₹${lakhs} லட்சம்` : `₹${lakhs} Lakh`;
}

export function PaiGrantUnlockMeterCard({
  panchayat,
  allPanchayats,
  selectedGpId,
}: PaiGrantUnlockMeterCardProps) {
  const { lang, t } = useV3Language();
  const [liveSomangalam, setLiveSomangalam] = useState<LiveServerMeterPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Exclusive Scorecard placement guard:
  // Only render when explicitly wired with Scorecard 42-GP props from ModuleDScorecard.tsx.
  // Calling <PaiGrantUnlockMeterCard /> with no props (e.g. from protected ModuleCActionPortal) returns null.
  const isScorecardBound =
    selectedGpId !== undefined || (Array.isArray(allPanchayats) && allPanchayats.length > 0);

  const loadLiveSomangalamTelemetry = useCallback(async () => {
    if (!isScorecardBound) return;
    setRefreshing(true);
    try {
      const res = await fetch('/api/v3/governance/pai-grant-meter');
      if (res.ok) {
        setLiveSomangalam((await res.json()) as LiveServerMeterPayload);
      }
    } catch {
      // Fall back silently to deterministic 42-GP dataset if offline
    } finally {
      setRefreshing(false);
    }
  }, [isScorecardBound]);

  useEffect(() => {
    if (!isScorecardBound) return;
    void loadLiveSomangalamTelemetry();
    const onRefresh = () => {
      void loadLiveSomangalamTelemetry();
    };
    window.addEventListener('gv:governance-updated', onRefresh);
    window.addEventListener('gv:workforce-updated', onRefresh);
    window.addEventListener('gv:treasury-updated', onRefresh);
    return () => {
      window.removeEventListener('gv:governance-updated', onRefresh);
      window.removeEventListener('gv:workforce-updated', onRefresh);
      window.removeEventListener('gv:treasury-updated', onRefresh);
    };
  }, [isScorecardBound, loadLiveSomangalamTelemetry]);

  const resolvedGp = useMemo<GpPai42Record | null>(() => {
    if (panchayat) return panchayat;
    if (selectedGpId && selectedGpId !== 'ALL_42' && allPanchayats) {
      return (
        allPanchayats.find(
          (g) => g.gpName === selectedGpId || g.lgdCode === selectedGpId || g.gpCode === selectedGpId
        ) || null
      );
    }
    return null;
  }, [panchayat, selectedGpId, allPanchayats]);

  const viewModel = useMemo(() => {
    const list = allPanchayats || [];
    const totalCount = Math.max(list.length, 1);

    // Individual Gram Panchayat mode (any of the 42 GPs selected)
    if (resolvedGp) {
      const useLive = resolvedGp.isSomangalam && liveSomangalam !== null;
      const paiScore = useLive
        ? Math.round(((resolvedGp.livePaiScore + liveSomangalam.current_pai_score) / 2) * 10) / 10
        : resolvedGp.livePaiScore;
      const unlocked = paiScore >= 75;
      const pointsToUnlock = Math.round(Math.max(0, 75 - paiScore) * 10) / 10;
      const eligibleCapInr = useLive
        ? Math.max(resolvedGp.eligibleGrantCapInr, liveSomangalam.projected_grant_unlock_inr)
        : resolvedGp.eligibleGrantCapInr;
      const trancheStatus: GrantTrancheStatus = unlocked
        ? 'UNLOCKED_FRONT_RUNNER'
        : paiScore >= 64
          ? 'PARTIAL_TRANCHE_1'
          : 'LOCKED_BELOW_THRESHOLD';
      const grantUnlockPercent = resolvedGp.grantUnlockPercent;
      const unlockedAmountInr =
        trancheStatus === 'UNLOCKED_FRONT_RUNNER'
          ? Math.round((eligibleCapInr * grantUnlockPercent) / 100)
          : trancheStatus === 'PARTIAL_TRANCHE_1'
            ? Math.round(eligibleCapInr * (grantUnlockPercent / 100) * 0.55)
            : Math.round(eligibleCapInr * 0.15);

      const channels = useLive
        ? {
            missedCall2gPct: liveSomangalam.channel_breakdown.missed_call_2g_pct,
            buttonPhoneIvrPct: liveSomangalam.channel_breakdown.button_phone_ivr_pct,
            sharedLandlinePct: liveSomangalam.channel_breakdown.shared_landline_pct,
            smartphoneWebPct: liveSomangalam.channel_breakdown.smartphone_web_pct,
          }
        : resolvedGp.inclusionChannels;

      const inclusionPct = useLive
        ? liveSomangalam.zero_smartphone_inclusion_pct
        : resolvedGp.zeroSmartphoneInclusionIndex;

      return {
        isBlockOverview: false,
        scopeTitle: lang === 'ta' ? resolvedGp.gpNameTa : resolvedGp.gpName,
        scopeSubtitle: `LGD ${resolvedGp.lgdCode} · ${resolvedGp.wardCount} ${t('Wards', 'வார்டுகள்')} · ${resolvedGp.households.toLocaleString('en-IN')} ${t('Households', 'குடும்பங்கள்')}`,
        paiScore,
        threshold: 75,
        unlocked,
        trancheStatus,
        pointsToUnlock,
        grantUnlockPercent,
        unlockedAmountInr,
        eligibleCapInr,
        paiRank: resolvedGp.paiRank,
        inclusionRank: resolvedGp.inclusionRank,
        unlockedGpsCount: unlocked ? 1 : 0,
        totalGpsCount: list.length || 42,
        milestones: resolvedGp.unlockMilestones,
        inclusionPct,
        channels,
        cagShieldedCount: useLive
          ? liveSomangalam.cag_shielded_count
          : resolvedGp.cagShieldedCount,
        contestedBlockedCount: useLive
          ? liveSomangalam.contested_blocked_count
          : resolvedGp.contestedBlockedCount,
        callsDeflected: useLive
          ? liveSomangalam.calls_deflected
          : resolvedGp.callsDeflectedCount,
        welfareSlipsDelivered: useLive
          ? liveSomangalam.welfare_slips_delivered
          : resolvedGp.welfareSlipsDelivered,
        welfareSlipsTotal: useLive
          ? liveSomangalam.welfare_slips_total
          : resolvedGp.welfareSlipsTotal,
        nextActions: lang === 'ta' ? resolvedGp.nextActionsTa : resolvedGp.nextActionsEn,
      };
    }

    // All-42 Kundrathur Block Overview mode
    const meanPaiScore =
      Math.round((list.reduce((a, g) => a + g.livePaiScore, 0) / totalCount) * 10) / 10;
    const unlockedGpsCount = list.filter((g) => g.grantUnlocked).length;
    const totalEligibleCapInr = list.reduce((a, g) => a + g.eligibleGrantCapInr, 0);
    const totalUnlockedInr = list.reduce((a, g) => a + g.unlockedAmountInr, 0);
    const meanUnlockPct =
      Math.round((list.reduce((a, g) => a + g.grantUnlockPercent, 0) / totalCount) * 10) / 10;
    const meanInclusionPct =
      Math.round((list.reduce((a, g) => a + g.zeroSmartphoneInclusionIndex, 0) / totalCount) * 10) /
      10;
    const meanMissed2g =
      Math.round((list.reduce((a, g) => a + g.inclusionChannels.missedCall2gPct, 0) / totalCount) * 10) /
      10;
    const meanIvr =
      Math.round((list.reduce((a, g) => a + g.inclusionChannels.buttonPhoneIvrPct, 0) / totalCount) * 10) /
      10;
    const meanLandline =
      Math.round((list.reduce((a, g) => a + g.inclusionChannels.sharedLandlinePct, 0) / totalCount) * 10) /
      10;
    const meanWeb = Math.round(Math.max(0, 100 - (meanMissed2g + meanIvr + meanLandline)) * 10) / 10;

    const shgReadyCount = list.filter((g) => g.subMetrics.auditAccountabilityPct >= 76).length;
    const dlpReadyCount = list.filter((g) => g.subMetrics.citizenVerifiedClosurePct >= 74).length;
    const inclusionReadyCount = list.filter((g) => g.zeroSmartphoneInclusionIndex >= 85).length;

    const blockMilestones: GpUnlockMilestone[] = [
      {
        id: 'BLK_PAI',
        labelEn: `Front-Runner GPs (>= 75 PAI): ${unlockedGpsCount} / ${list.length || 42} Panchayats`,
        labelTa: `முன்னணி ஊராட்சிகள் (>= 75 PAI): ${unlockedGpsCount} / ${list.length || 42} ஊராட்சிகள்`,
        completed: unlockedGpsCount >= Math.ceil((list.length || 42) * 0.5),
        weightPct: 40,
      },
      {
        id: 'BLK_SHG',
        labelEn: `PLF SHG CAG Audit Shield Compliant: ${shgReadyCount} / ${list.length || 42} GPs`,
        labelTa: `மகளிர் குழு CAG தணிக்கை இணக்கம்: ${shgReadyCount} / ${list.length || 42} ஊராட்சிகள்`,
        completed: shgReadyCount >= Math.ceil((list.length || 42) * 0.5),
        weightPct: 25,
      },
      {
        id: 'BLK_DLP',
        labelEn: `180-Day DLP Retention & Citizen Verify >= 74%: ${dlpReadyCount} / ${list.length || 42} GPs`,
        labelTa: `180-நாள் DLP & மக்கள் சரிபார்ப்பு >= 74%: ${dlpReadyCount} / ${list.length || 42} ஊராட்சிகள்`,
        completed: dlpReadyCount >= Math.ceil((list.length || 42) * 0.5),
        weightPct: 20,
      },
      {
        id: 'BLK_INC',
        labelEn: `Zero-Smartphone Rural Equity >= 85%: ${inclusionReadyCount} / ${list.length || 42} GPs`,
        labelTa: `ஸ்மார்ட்போன் இல்லா கிராமப்புற சமத்துவம் >= 85%: ${inclusionReadyCount} / ${list.length || 42} ஊராட்சிகள்`,
        completed: inclusionReadyCount >= Math.ceil((list.length || 42) * 0.7),
        weightPct: 15,
      },
    ];

    const lockedGpsCount = Math.max(0, (list.length || 42) - unlockedGpsCount);
    const blockActionsEn = [
      `Select any of the 42 Kundrathur Gram Panchayats in the dropdown above to inspect individual grant milestones & inclusion channels.`,
      `Prioritize BDO intervention across ${lockedGpsCount} Gram Panchayats below the 75-pt Front-Runner threshold to unlock the remaining ${formatInrShort(Math.max(0, totalEligibleCapInr - totalUnlockedInr), 'en')} block grant pool.`,
      `Block-wide Zero-Smartphone Equity averages ${meanInclusionPct.toFixed(1)}% across 2G missed calls, button-phone Tamil IVR & shared Panchayat landlines.`,
    ];
    const blockActionsTa = [
      `தனிப்பட்ட மானிய மைல்கற்கள் & உள்ளடக்க விவரங்களைப் பார்க்க மேலே உள்ள பட்டியலில் 42 ஊராட்சிகளில் ஒன்றைத் தேர்ந்தெடுக்கவும்.`,
      `மீதமுள்ள ${formatInrShort(Math.max(0, totalEligibleCapInr - totalUnlockedInr), 'ta')} வட்டார மானியத்தைத் திறக்க 75-புள்ளிக்குக் கீழ் உள்ள ${lockedGpsCount} ஊராட்சிகளில் BDO முன்னுரிமை நடவடிக்கை எடுக்கவும்.`,
      `2G மிஸ்டு கால், பட்டன் போன் தமிழ் IVR & பகிரப்பட்ட தரைவழி மூலம் வட்டார ஸ்மார்ட்போன் இல்லா சமத்துவம் சராசரியாக ${meanInclusionPct.toFixed(1)}% உள்ளது.`,
    ];

    return {
      isBlockOverview: true,
      scopeTitle: t(
        'All 42 Kundrathur Block Gram Panchayats',
        'குன்றத்தூர் வட்டாரம் அனைத்து 42 கிராம ஊராட்சிகள்'
      ),
      scopeSubtitle: t(
        'Block-wide 15th FC Performance Grant Pool & Last-Mile Voice Equity Roll-Up',
        'வட்டார அளவிலான 15வது நிதிக்குழு செயல்திறன் மானியத் தொகுப்பு & கடைசி-மைல் குரல் சமத்துவம்'
      ),
      paiScore: meanPaiScore,
      threshold: 75,
      unlocked: meanPaiScore >= 75,
      trancheStatus: (meanPaiScore >= 75
        ? 'UNLOCKED_FRONT_RUNNER'
        : meanPaiScore >= 64
          ? 'PARTIAL_TRANCHE_1'
          : 'LOCKED_BELOW_THRESHOLD') as GrantTrancheStatus,
      pointsToUnlock: Math.round(Math.max(0, 75 - meanPaiScore) * 10) / 10,
      grantUnlockPercent: meanUnlockPct,
      unlockedAmountInr: totalUnlockedInr,
      eligibleCapInr: totalEligibleCapInr,
      paiRank: null as number | null,
      inclusionRank: null as number | null,
      unlockedGpsCount,
      totalGpsCount: list.length || 42,
      milestones: blockMilestones,
      inclusionPct: meanInclusionPct,
      channels: {
        missedCall2gPct: meanMissed2g,
        buttonPhoneIvrPct: meanIvr,
        sharedLandlinePct: meanLandline,
        smartphoneWebPct: meanWeb,
      },
      cagShieldedCount: list.reduce((a, g) => a + g.cagShieldedCount, 0),
      contestedBlockedCount: list.reduce((a, g) => a + g.contestedBlockedCount, 0),
      callsDeflected: list.reduce((a, g) => a + g.callsDeflectedCount, 0),
      welfareSlipsDelivered: list.reduce((a, g) => a + g.welfareSlipsDelivered, 0),
      welfareSlipsTotal: list.reduce((a, g) => a + g.welfareSlipsTotal, 0),
      nextActions: lang === 'ta' ? blockActionsTa : blockActionsEn,
    };
  }, [allPanchayats, resolvedGp, liveSomangalam, lang, t]);

  if (!isScorecardBound) {
    return null;
  }

  const scorePct = Math.min(100, Math.max(0, viewModel.paiScore));
  const thresholdPct = viewModel.threshold;

  const trancheBadge = (() => {
    switch (viewModel.trancheStatus) {
      case 'UNLOCKED_FRONT_RUNNER':
        return {
          text: viewModel.isBlockOverview
            ? t(
                `BLOCK FRONT-RUNNER ✓ (${viewModel.unlockedGpsCount}/${viewModel.totalGpsCount} GPs Unlocked)`,
                `வட்டார முன்னணி ✓ (${viewModel.unlockedGpsCount}/${viewModel.totalGpsCount} ஊராட்சிகள் திறந்தன)`
              )
            : t('UNLOCKED — FRONT-RUNNER TIER ✓', 'திறக்கப்பட்டது — முன்னணி தகுதி ✓'),
          cls: 'bg-emerald-50 text-emerald-900 border-emerald-300',
          icon: <Unlock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />,
        };
      case 'PARTIAL_TRANCHE_1':
        return {
          text: viewModel.isBlockOverview
            ? t(
                `PARTIAL POOL UNLOCKED (${viewModel.unlockedGpsCount}/${viewModel.totalGpsCount} GPs >= 75)`,
                `பகுதி தொகுப்பு திறந்தது (${viewModel.unlockedGpsCount}/${viewModel.totalGpsCount} ஊராட்சிகள் >= 75)`
              )
            : t(
                `PARTIAL TRANCHE 1 · +${viewModel.pointsToUnlock.toFixed(1)} pts to Full Unlock`,
                `பகுதி தவணை 1 · முழு திறப்பிற்கு +${viewModel.pointsToUnlock.toFixed(1)} புள்ளிகள் தேவை`
              ),
          cls: 'bg-amber-50 text-amber-950 border-amber-300',
          icon: <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />,
        };
      case 'LOCKED_BELOW_THRESHOLD':
        return {
          text: t(
            `LOCKED BELOW 75 TIER · +${viewModel.pointsToUnlock.toFixed(1)} pts Needed`,
            `75 எல்லைக்குக் கீழ் பூட்டப்பட்டது · +${viewModel.pointsToUnlock.toFixed(1)} புள்ளிகள் தேவை`
          ),
          cls: 'bg-red-50 text-red-900 border-red-300',
          icon: <Lock className="w-3.5 h-3.5 text-red-700 shrink-0" />,
        };
    }
  })();

  return (
    <section
      aria-label={t(
        'PAI 2.0 Performance Grant-Unlock Meter and Zero-Smartphone Inclusion Index',
        'PAI 2.0 செயல்திறன் மானிய-திறப்பு அளவி & ஸ்மார்ட்போன் இல்லா உள்ளடக்க குறியீடு'
      )}
      className="gv-glass-hero gv-fade-slide-up rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-slate-50/60 dark:bg-slate-900/40">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Award className="w-4 h-4 text-blue-700 shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              {t(
                'PAI 2.0 Performance Grant-Unlock Meter & Zero-Smartphone Inclusion Index (v3.0C)',
                'PAI 2.0 செயல்திறன் மானிய-திறப்பு அளவி & ஸ்மார்ட்போன் இல்லா உள்ளடக்க குறியீடு (v3.0C)'
              )}
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            <strong className="text-slate-900">{viewModel.scopeTitle}</strong> · {viewModel.scopeSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!viewModel.isBlockOverview && viewModel.paiRank !== null && (
            <span className="px-2.5 py-1 text-xs font-mono-tabular font-semibold bg-blue-50 text-blue-800 border border-blue-200 rounded-md whitespace-nowrap">
              {t('PAI Rank', 'PAI தரம்')} #{viewModel.paiRank}/{viewModel.totalGpsCount}
            </span>
          )}
          {!viewModel.isBlockOverview && viewModel.inclusionRank !== null && (
            <span className="px-2.5 py-1 text-xs font-mono-tabular font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md whitespace-nowrap">
              {t('Inclusion Rank', 'உள்ளடக்க தரம்')} #{viewModel.inclusionRank}/{viewModel.totalGpsCount}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadLiveSomangalamTelemetry()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {t('Recalculate Live', 'நேரடியாக மறுகணக்கிடு')}
          </button>
        </div>
      </div>

      {/* Main 2-Column Visual Meters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        {/* 1. PAI 2.0 Grant-Unlock Progress Meter */}
        <div className="lg:col-span-7 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500">
                {viewModel.scopeTitle} ·{' '}
                {t('Composite PAI 2.0 Live Readiness Score', 'ஒருங்கிணைந்த PAI 2.0 நேரடி தயார்நிலை மதிப்பெண்')}
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold gv-tabular-num text-slate-900 dark:text-slate-100">
                    {viewModel.paiScore.toFixed(1)}
                  </span>
                  <span className="text-sm gv-tabular-num text-slate-500 dark:text-slate-400">/ 100</span>
                </div>
                <span className="text-xs gv-tabular-num font-semibold text-blue-700 dark:text-sky-300 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                  {t('Grant Unlock', 'மானிய திறப்பு')}: {viewModel.grantUnlockPercent.toFixed(1)}%
                </span>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-md border whitespace-nowrap ${trancheBadge.cls}`}
            >
              {viewModel.trancheStatus === 'UNLOCKED_FRONT_RUNNER' && (
                <span className="gv-pulse-dot text-emerald-500" aria-hidden="true" />
              )}
              {viewModel.trancheStatus === 'PARTIAL_TRANCHE_1' && (
                <span className="gv-pulse-dot text-amber-500" aria-hidden="true" />
              )}
              {trancheBadge.icon}
              <span>{trancheBadge.text}</span>
            </div>
          </div>

          {/* Unlocked vs Eligible Grant Cap Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#F7F8FA] border border-slate-200 rounded-md p-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">
                {t('Unlocked Grant Amount', 'திறக்கப்பட்ட மானியத் தொகை')}
              </div>
              <div className="mt-0.5 text-sm font-bold gv-tabular-num text-emerald-700">
                {formatInrShort(viewModel.unlockedAmountInr, lang)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">
                {t('Eligible Grant Cap', 'தகுதியான மானிய உச்சவரம்பு')}
              </div>
              <div className="mt-0.5 text-sm font-bold gv-tabular-num text-slate-900">
                {formatInrShort(viewModel.eligibleCapInr, lang)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500">
                {t('Tranche Status', 'தவணை நிலை')}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-800">
                {viewModel.trancheStatus === 'UNLOCKED_FRONT_RUNNER'
                  ? t('Tranche 1 & 2 Eligible', 'தவணை 1 & 2 தகுதி')
                  : viewModel.trancheStatus === 'PARTIAL_TRANCHE_1'
                    ? t('Tranche 1 Partial Release', 'தவணை 1 பகுதி விடுவிப்பு')
                    : t('Base Tied Grant Only', 'அடிப்படை மானியம் மட்டும்')}
              </div>
            </div>
          </div>

          {/* Progress Bar with Vertical 75-pt Front-Runner Marker */}
          <div className="space-y-2">
            <div className="relative pt-5 pb-1">
              <div
                className="absolute top-0 -translate-x-1/2 text-[11px] font-mono-tabular font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                style={{ left: `${thresholdPct}%` }}
              >
                {thresholdPct} — {t('Front-Runner Tier', 'முன்னணி தகுதி')}
              </div>

              <div className="relative w-full h-4 bg-slate-200/85 dark:bg-slate-800 rounded-full overflow-hidden shadow-inner">
                <div
                  className={`gv-bar-fill gv-bar-shimmer h-full rounded-full ${
                    viewModel.unlocked
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-500'
                      : viewModel.trancheStatus === 'PARTIAL_TRANCHE_1'
                        ? 'bg-gradient-to-r from-blue-700 to-sky-500'
                        : 'bg-gradient-to-r from-amber-600 to-amber-400'
                  }`}
                  style={{ width: `${scorePct}%` }}
                />
              </div>

              <div
                className="absolute top-4 bottom-0 w-0.5 bg-slate-900 dark:bg-slate-100 pointer-events-none"
                style={{ left: `${thresholdPct}%` }}
                aria-hidden="true"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500">
              <span>{t('0 (Aspirant)', '0 (முயற்சியாளர்)')}</span>
              <span>{t('50 (Performer)', '50 (செயல்பாட்டாளர்)')}</span>
              <span className="font-semibold text-slate-800">
                {t(
                  '75 — Front-Runner / 20% 15th FC Performance Grant Unlock Tier',
                  '75 — முன்னணி நிலை / 20% 15வது நிதிக்குழு செயல்திறன் மானிய எல்லை'
                )}
              </span>
              <span>100</span>
            </div>
          </div>

          {/* Unlock Milestones Grid */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              {t('Unlock Milestones (4 Weighted Gates)', 'மானிய திறப்பு மைல்கற்கள் (4 எடை அளவுகள்)')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {viewModel.milestones.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-start justify-between gap-2 px-3 py-2 rounded-md border text-[11px] ${
                    m.completed
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-1.5 min-w-0">
                    {m.completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">{lang === 'ta' ? m.labelTa : m.labelEn}</span>
                  </div>
                  <span className="font-mono-tabular font-semibold shrink-0 text-slate-600">
                    {m.weightPct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Next Actions Checklist */}
          <div className="bg-[#F7F8FA] border border-slate-200 rounded-md p-3.5 space-y-2">
            <div className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-blue-700" />
              {viewModel.unlocked
                ? t('Front-Runner Grant Protection Checklist', 'முன்னணி மானிய பாதுகாப்பு சரிபார்ப்புப் பட்டியல்')
                : t(
                    `Fastest Actions to Unlock ${formatInrShort(viewModel.eligibleCapInr, 'en')} Grant`,
                    `${formatInrShort(viewModel.eligibleCapInr, 'ta')} மானியத்தைத் திறக்க விரைவு நடவடிக்கைகள்`
                  )}
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {viewModel.nextActions.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      viewModel.unlocked ? 'text-emerald-700' : 'text-blue-700'
                    }`}
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2. Zero-Smartphone Inclusion Index Gauge (%) */}
        <div className="lg:col-span-5 p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {t('Zero-Smartphone Inclusion Index', 'ஸ்மார்ட்போன் இல்லா உள்ளடக்க குறியீடு')}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono-tabular text-emerald-700">
                    {viewModel.inclusionPct.toFixed(1)}%
                  </span>
                  {!viewModel.isBlockOverview && viewModel.inclusionRank !== null && (
                    <span className="text-xs font-mono-tabular font-semibold text-slate-600">
                      (#{viewModel.inclusionRank}/42)
                    </span>
                  )}
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-600 text-right">
                {t('Last-Mile Rural Equity Proof', 'கடைசி-மைல் கிராமப்புற சமத்துவ சான்று')}
                <br />
                {t('(No App · No 4G Needed)', '(செயலி இல்லை · 4G தேவையில்லை)')}
              </span>
            </div>

            {/* Stacked Channel Bar */}
            <div className="w-full h-4 rounded-full overflow-hidden flex bg-slate-200/85 dark:bg-slate-800 shadow-inner">
              <div
                className="gv-bar-fill gv-bar-shimmer h-full bg-emerald-600"
                style={{ width: `${viewModel.channels.missedCall2gPct}%` }}
                title={`${t('2G Missed Calls', '2G மிஸ்டு அழைப்புகள்')}: ${viewModel.channels.missedCall2gPct.toFixed(1)}%`}
              />
              <div
                className="gv-bar-fill gv-bar-shimmer h-full bg-blue-700 dark:bg-sky-500"
                style={{ width: `${viewModel.channels.buttonPhoneIvrPct}%` }}
                title={`${t('Button-Phone IVR', 'பட்டன் போன் IVR')}: ${viewModel.channels.buttonPhoneIvrPct.toFixed(1)}%`}
              />
              <div
                className="gv-bar-fill gv-bar-shimmer h-full bg-teal-600 dark:bg-teal-400"
                style={{ width: `${viewModel.channels.sharedLandlinePct}%` }}
                title={`${t('Shared Landline', 'பகிரப்பட்ட தரைவழி தொலைபேசி')}: ${viewModel.channels.sharedLandlinePct.toFixed(1)}%`}
              />
              <div
                className="gv-bar-fill h-full bg-slate-400 dark:bg-slate-500"
                style={{ width: `${viewModel.channels.smartphoneWebPct}%` }}
                title={`${t('Smartphone / Web', 'ஸ்மார்ட்போன் / இணையம்')}: ${viewModel.channels.smartphoneWebPct.toFixed(1)}%`}
              />
            </div>

            {/* Breakdown Grid */}
            <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
              <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 shrink-0" />
                  {t('2G Missed Calls', '2G மிஸ்டு அழைப்புகள்')}
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {viewModel.channels.missedCall2gPct.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-700 shrink-0" />
                  {t('Button-Phone IVR', 'பட்டன் போன் IVR')}
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {viewModel.channels.buttonPhoneIvrPct.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 shrink-0" />
                  {t('Shared Landline', 'பகிரப்பட்ட தரைவழி')}
                </span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {viewModel.channels.sharedLandlinePct.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 shrink-0" />
                  {t('Smartphone / Web', 'ஸ்மார்ட்போன் / இணையம்')}
                </span>
                <span className="font-mono-tabular font-semibold text-slate-600">
                  {viewModel.channels.smartphoneWebPct.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* Feature-Phone + Landline Combined Share Highlight */}
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-md p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-950">
                  {t('Feature-Phone + Voice IVR Share', 'பட்டன் போன் + குரல் IVR பங்கு')}
                </span>
                <span className="font-mono-tabular font-bold text-emerald-800">
                  {(viewModel.channels.missedCall2gPct + viewModel.channels.buttonPhoneIvrPct).toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-emerald-900">
                <span>{t('Shared Panchayat Landline & e-Sevai', 'பகிரப்பட்ட ஊராட்சி தரைவழி & இ-சேவை')}</span>
                <span className="font-mono-tabular font-semibold">
                  {viewModel.channels.sharedLandlinePct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {lang === 'ta'
              ? `${viewModel.scopeTitle} ஊராட்சியில் ${viewModel.inclusionPct.toFixed(1)}% சரிபார்க்கப்பட்ட குடிமைத் தொடர்புகள் ₹0 மிஸ்டு கால், 2G பட்டன் போன் தமிழ் IVR அல்லது பகிரப்பட்ட ஊராட்சி தரைவழி / இ-சேவை வழியாக நடைபெறுகின்றன.`
              : `${viewModel.inclusionPct.toFixed(1)}% of verified civic interactions in ${viewModel.scopeTitle} originate on ₹0 missed calls, 2G button-phone Tamil IVR, or shared Panchayat landline / e-Sevai printouts.`}
          </p>
        </div>
      </div>

      {/* 3 Mini Governance Impact Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/50">
        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-slate-600 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              {t('CAG Audit-Shielded Closures ✓', 'CAG தணிக்கை-பாதுகாப்பு மூடல்கள் ✓')}
            </div>
            <div className="text-[11px] text-slate-500">
              {viewModel.contestedBlockedCount}{' '}
              {t('contested closure(s) blocked', 'மறுக்கப்பட்ட மூடல்(கள்) தடுக்கப்பட்டன')}
            </div>
          </div>
          <span className="text-xl font-bold font-mono-tabular text-emerald-700">
            {viewModel.cagShieldedCount}
          </span>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-slate-600 inline-flex items-center gap-1.5">
              <PhoneCall className="w-3.5 h-3.5 text-blue-700" />
              {t('Routine Calls Deflected', 'தவிர்க்கப்பட்ட வழக்கமான அழைப்புகள்')}
            </div>
            <div className="text-[11px] text-slate-500">
              {t('Leadership-credited Oor-Arivippu broadcasts', 'தலைமைப் பெயருடன் ஊர்-அறிவிப்பு ஒலிபரப்புகள்')}
            </div>
          </div>
          <span className="text-xl font-bold font-mono-tabular text-blue-700">
            {viewModel.callsDeflected}
          </span>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-slate-600 inline-flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-teal-700" />
              {t('Doorstep Welfare Slips Delivered', 'வீட்டு வாசலில் வழங்கப்பட்ட நலத்திட்ட சீட்டுகள்')}
            </div>
            <div className="text-[11px] text-slate-500">
              {t('Out of', 'மொத்தம்')} {viewModel.welfareSlipsTotal}{' '}
              {t('matched citizens', 'பொருந்திய குடிமக்களில்')}
            </div>
          </div>
          <span className="text-xl font-bold font-mono-tabular text-teal-700">
            {viewModel.welfareSlipsDelivered}
          </span>
        </div>
      </div>
    </section>
  );
}
