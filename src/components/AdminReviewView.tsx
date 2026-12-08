import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { fetchPrivateOwnershipForAdmin } from '../services/reclaimStore.ts';
import { CLAIM_STATUSES, FIELD_LIMITS, type ClaimStatus } from '../shared/constants.ts';
import { scoreOwnershipAlignment } from '../shared/matching.ts';
import type {
  CampusItem,
  ItemMatch,
  PrivateOwnershipRecord,
  VerificationClaim,
} from '../types/reclaim.ts';
import { StatusLabel } from './StatusLabel.tsx';

interface AdminReviewViewProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  items: CampusItem[];
  matches: ItemMatch[];
  claims: VerificationClaim[];
  loading: boolean;
  onRequestSignIn: () => void;
  onReviewDecision: (
    claim: VerificationClaim,
    decision: 'Approved' | 'Rejected' | 'Recovered',
    adminNotes: string
  ) => Promise<void>;
}

export function AdminReviewView({
  isSignedIn,
  isAdmin,
  items,
  matches,
  claims,
  loading,
  onRequestSignIn,
  onReviewDecision,
}: AdminReviewViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ClaimStatus>('all');
  const [privateRecords, setPrivateRecords] = useState<
    Record<string, PrivateOwnershipRecord | null>
  >({});
  const [loadingPrivate, setLoadingPrivate] = useState(false);
  const [notesByClaim, setNotesByClaim] = useState<Record<string, string>>({});
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );
  const matchById = useMemo(
    () => new Map(matches.map((match) => [match.id, match])),
    [matches]
  );

  // Only verified campus admins fetch isolated private ownership records
  useEffect(() => {
    if (!isSignedIn || !isAdmin || claims.length === 0) return;

    const uniqueLostIds = Array.from(new Set(claims.map((c) => c.lostItemId)));
    let cancelled = false;
    setLoadingPrivate(true);

    Promise.all(
      uniqueLostIds.map(async (lostId) => {
        try {
          const rec = await fetchPrivateOwnershipForAdmin(lostId);
          return [lostId, rec] as const;
        } catch {
          return [lostId, null] as const;
        }
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, PrivateOwnershipRecord | null> = {};
        for (const [id, rec] of entries) {
          map[id] = rec;
        }
        setPrivateRecords(map);
      })
      .finally(() => {
        if (!cancelled) setLoadingPrivate(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, isAdmin, claims]);

  const filteredClaims = useMemo(() => {
    return claims.filter((c) =>
      statusFilter === 'all' ? true : c.status === statusFilter
    );
  }, [claims, statusFilter]);

  async function handleAction(
    claim: VerificationClaim,
    decision: 'Approved' | 'Rejected' | 'Recovered'
  ) {
    setBusyClaimId(claim.id);
    setFeedback(null);
    try {
      const notes = notesByClaim[claim.id] ?? claim.adminNotes ?? '';
      await onReviewDecision(claim, decision, notes);
      setFeedback({
        kind: 'success',
        text: `Claim updated to ${decision}. Linked items and match status have been synchronized.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to update claim status. Please try again.',
      });
    } finally {
      setBusyClaimId(null);
    }
  }

  if (!isSignedIn) {
    return (
      <div className="max-w-xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5 text-indigo-700">
          <Lock className="w-5 h-5" />
          <h1 className="text-xl font-bold text-[#0F172A]">Admin Claim Review</h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Sign in with an authorized campus administrator Google account to inspect sealed ownership answers and approve, reject, or finalize item recoveries.
        </p>
        <button
          type="button"
          onClick={onRequestSignIn}
          className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2.5 text-amber-700">
          <ShieldAlert className="w-5 h-5" />
          <h1 className="text-xl font-bold text-[#0F172A]">
            Administrator Access Required
          </h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your signed-in account does not have campus administrator privileges. Private ownership details and claim approval controls are protected by Firestore security rules.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Admin Claim Review
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Compare claimant verification responses side-by-side against each owner&apos;s sealed private record before approving handoff or marking items as recovered.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter claims by status"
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
            All ({claims.length})
          </button>
          {CLAIM_STATUSES.map((st) => (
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

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2.5 p-4 rounded-xl border text-sm font-medium ${
            feedback.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading verification queue...
        </div>
      ) : filteredClaims.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <p className="text-base font-bold text-[#0F172A]">
            No claims in this queue
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            When a student submits private ownership verification on the Matches page, it will appear here for review.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredClaims.map((claim) => {
            const lostItem = itemById.get(claim.lostItemId);
            const foundItem = itemById.get(claim.foundItemId);
            const match = matchById.get(claim.matchId);
            const privateRec = privateRecords[claim.lostItemId];
            const prompts = lostItem?.verificationPrompts ?? [];
            const alignment = privateRec
              ? scoreOwnershipAlignment(
                  privateRec.privateDetails,
                  privateRec.expectedAnswers,
                  claim.answers,
                  claim.additionalProof
                )
              : null;

            const isBusy = busyClaimId === claim.id;

            return (
              <article
                key={claim.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200"
              >
                {/* Header */}
                <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h2 className="text-base font-bold text-[#0F172A]">
                        {lostItem?.title ?? 'Lost Item'}
                      </h2>
                      <span className="text-slate-300" aria-hidden="true">
                        /
                      </span>
                      <StatusLabel status={claim.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span>Claimant: {claim.claimantName}</span>
                      <span aria-hidden="true">·</span>
                      <span>Found desk: {foundItem?.location ?? 'Campus'}</span>
                      {match && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold text-indigo-700">
                            {match.matchScore}% visual match
                          </span>
                        </>
                      )}
                      {alignment && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-700">
                            {alignment.score}% answer keyword alignment
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Side-by-side Blind Comparison */}
                <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                  {/* Left: Claimant's Submitted Answers */}
                  <div className="p-5 sm:p-6 space-y-4">
                    <p className="text-xs font-semibold text-blue-700">
                      Claimant Verification Submission
                    </p>
                    <div className="space-y-3">
                      {claim.answers.map((ans, idx) => (
                        <div key={idx} className="space-y-1">
                          <p className="text-xs font-medium text-slate-500">
                            Q{idx + 1}: {prompts[idx] || 'Verification question'}
                          </p>
                          <p className="text-sm font-medium text-[#0F172A] bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                            {ans}
                          </p>
                        </div>
                      ))}
                      {claim.additionalProof && (
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-slate-500">
                            Additional Proof
                          </p>
                          <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                            {claim.additionalProof}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Sealed Private Owner Record (Admin Only) */}
                  <div className="p-5 sm:p-6 space-y-4 bg-indigo-50/30">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Owner&apos;s Sealed Private Record (Admin Only)</span>
                    </div>

                    {loadingPrivate && privateRec === undefined ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Fetching sealed record...
                      </div>
                    ) : privateRec ? (
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-slate-500">
                            Private Ownership Notes
                          </p>
                          <p className="text-sm font-medium text-[#0F172A] bg-white border border-indigo-200/80 rounded-lg px-3 py-2 leading-relaxed">
                            {privateRec.privateDetails}
                          </p>
                        </div>
                        {privateRec.expectedAnswers.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-slate-500">
                              Owner&apos;s Expected Answers
                            </p>
                            <ul className="space-y-1.5">
                              {privateRec.expectedAnswers.map((exp, idx) => (
                                <li
                                  key={idx}
                                  className="text-xs text-slate-700 bg-white border border-indigo-200/60 rounded-lg px-3 py-2"
                                >
                                  <span className="font-mono font-semibold text-indigo-700 mr-1.5">
                                    A{idx + 1}:
                                  </span>
                                  {exp}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {alignment && alignment.matchedKeywords.length > 0 && (
                          <p className="text-xs text-slate-600">
                            Matched terms:{' '}
                            <span className="font-mono text-indigo-700">
                              {alignment.matchedKeywords.join(', ')}
                            </span>
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        No sealed private details attached to this item.
                      </p>
                    )}
                  </div>
                </div>

                {/* Admin Decision Controls */}
                <div className="p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex-1 max-w-xl">
                    <label
                      htmlFor={`admin-notes-${claim.id}`}
                      className="sr-only"
                    >
                      Admin review notes
                    </label>
                    <input
                      id={`admin-notes-${claim.id}`}
                      type="text"
                      maxLength={FIELD_LIMITS.adminNotesMax}
                      value={notesByClaim[claim.id] ?? claim.adminNotes}
                      onChange={(e) =>
                        setNotesByClaim((prev) => ({
                          ...prev,
                          [claim.id]: e.target.value,
                        }))
                      }
                      disabled={isBusy || claim.status === 'Recovered'}
                      placeholder="Add optional verification or handoff notes..."
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {claim.status === 'Verification' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(claim, 'Rejected')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject Claim
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(claim, 'Approved')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-4 h-4" />
                          )}
                          Approve Claim
                        </button>
                      </>
                    )}

                    {claim.status === 'Approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(claim, 'Recovered')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <PackageCheck className="w-4 h-4" />
                        )}
                        Mark as Recovered
                      </button>
                    )}

                    {claim.status === 'Recovered' && (
                      <span className="text-xs font-semibold text-emerald-700">
                        Recovery finalized
                      </span>
                    )}

                    {claim.status === 'Rejected' && (
                      <span className="text-xs font-medium text-slate-500">
                        Rejected · Item returned to Pending
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
