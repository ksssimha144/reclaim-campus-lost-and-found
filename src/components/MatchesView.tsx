import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { RECOVERY_STATUSES, type RecoveryStatus } from '../shared/constants.ts';
import type { CampusItem, ItemMatch, NavView } from '../types/reclaim.ts';
import { ItemPhoto } from './ItemPhoto.tsx';
import { StatusLabel } from './StatusLabel.tsx';
import { VerificationModal } from './VerificationModal.tsx';

interface MatchesViewProps {
  items: CampusItem[];
  matches: ItemMatch[];
  loading: boolean;
  isSignedIn: boolean;
  isAdmin: boolean;
  onRequestSignIn: () => void;
  onSubmitClaim: (
    match: ItemMatch,
    lostItem: CampusItem,
    foundItem: CampusItem,
    answers: string[],
    additionalProof: string
  ) => Promise<void>;
  onNavigate: (view: NavView) => void;
}

export function MatchesView({
  items,
  matches,
  loading,
  isSignedIn,
  isAdmin,
  onRequestSignIn,
  onSubmitClaim,
  onNavigate,
}: MatchesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | RecoveryStatus>('all');
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const itemById = useMemo(() => {
    const map = new Map<string, CampusItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const enrichedMatches = useMemo(() => {
    return matches
      .map((match) => ({
        match,
        lostItem: itemById.get(match.lostItemId),
        foundItem: itemById.get(match.foundItemId),
      }))
      .filter(
        (pair): pair is {
          match: ItemMatch;
          lostItem: CampusItem;
          foundItem: CampusItem;
        } => Boolean(pair.lostItem && pair.foundItem)
      )
      .filter((pair) =>
        statusFilter === 'all' ? true : pair.match.status === statusFilter
      );
  }, [matches, itemById, statusFilter]);

  const activePair = useMemo(
    () => enrichedMatches.find((p) => p.match.id === activeMatchId) ?? null,
    [enrichedMatches, activeMatchId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Potential Item Matches
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Automated pairs scored by category, color, brand, visual traits, campus zone, and timeframe. Initiate private ownership verification to claim a matched item.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter matches by status"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto shrink-0"
        >
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'all'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            All ({matches.length})
          </button>
          {RECOVERY_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {toastMsg && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-950">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0"
            >
              Open Admin Review
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-xl p-6 h-56 animate-pulse"
            />
          ))}
        </div>
      ) : enrichedMatches.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-base font-bold text-[#0F172A]">
            No matches in this status yet
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Report a lost or found item to automatically compare visual traits and campus locations.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('report-lost')}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Report Lost
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report-found')}
              className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Report Found
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {enrichedMatches.map(({ match, lostItem, foundItem }) => (
            <article
              key={match.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200"
            >
              {/* Match Header Row */}
              <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-xl font-bold font-mono tabular-nums text-indigo-600">
                      {match.matchScore}% Match
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <StatusLabel status={match.status} />
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {lostItem.category}
                    </span>
                  </div>
                  <div className="w-56 max-w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${match.matchScore}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {match.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isSignedIn) {
                          onRequestSignIn();
                          return;
                        }
                        setActiveMatchId(match.id);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Verify Ownership
                    </button>
                  )}

                  {match.status === 'Verification' && (
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-amber-800">
                        Verification awaiting admin review
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => onNavigate('admin')}
                          className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          Review Claim
                        </button>
                      )}
                    </div>
                  )}

                  {match.status === 'Approved' && (
                    <span className="text-xs font-semibold text-indigo-700">
                      Approved for pickup at {foundItem.location}
                    </span>
                  )}

                  {match.status === 'Recovered' && (
                    <span className="text-xs font-semibold text-emerald-700">
                      Returned &amp; recovered
                    </span>
                  )}
                </div>
              </div>

              {/* Side-by-Side Comparison (No nested cards — clean hairline split) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {/* Lost Item Side */}
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row gap-4">
                  <ItemPhoto
                    src={lostItem.imageUrl}
                    alt={lostItem.title}
                    category={lostItem.category}
                    className="w-full sm:w-40 aspect-[4/3] rounded-lg shrink-0"
                  />
                  <div className="min-w-0 space-y-2">
                    <p className="text-xs font-semibold text-blue-700">
                      Lost Item Report
                    </p>
                    <h3 className="text-base font-bold text-[#0F172A]">
                      {lostItem.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      {lostItem.color && <span>{lostItem.color}</span>}
                      {lostItem.brand && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{lostItem.brand}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{lostItem.date}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {lostItem.description}
                    </p>
                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {lostItem.location}
                    </p>
                  </div>
                </div>

                {/* Found Item Side */}
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row gap-4">
                  <ItemPhoto
                    src={foundItem.imageUrl}
                    alt={foundItem.title}
                    category={foundItem.category}
                    className="w-full sm:w-40 aspect-[4/3] rounded-lg shrink-0"
                  />
                  <div className="min-w-0 space-y-2">
                    <p className="text-xs font-semibold text-violet-700">
                      Found Item Intake
                    </p>
                    <h3 className="text-base font-bold text-[#0F172A]">
                      {foundItem.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      {foundItem.color && <span>{foundItem.color}</span>}
                      {foundItem.brand && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{foundItem.brand}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{foundItem.date}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {foundItem.description}
                    </p>
                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {foundItem.location}
                    </p>
                  </div>
                </div>
              </div>

              {/* Match Reasons Footer */}
              <div className="px-5 py-4 sm:px-6 bg-slate-50/70">
                <p className="text-xs font-semibold text-[#0F172A] mb-2">
                  Why RECLAIM matched these items
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5">
                  {match.reasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-700"
                    >
                      <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      )}

      {activePair && (
        <VerificationModal
          match={activePair.match}
          lostItem={activePair.lostItem}
          foundItem={activePair.foundItem}
          onClose={() => setActiveMatchId(null)}
          onSubmit={async (answers, additionalProof) => {
            await onSubmitClaim(
              activePair.match,
              activePair.lostItem,
              activePair.foundItem,
              answers,
              additionalProof
            );
            setToastMsg(
              `Verification submitted for "${activePair.lostItem.title}". Status is now Verification.`
            );
          }}
        />
      )}
    </div>
  );
}
