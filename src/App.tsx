import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  FilePlus2,
  GitCompareArrows,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdminReviewView } from './components/AdminReviewView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { MatchesView } from './components/MatchesView.tsx';
import { ReportItemForm } from './components/ReportItemForm.tsx';
import { buildDemoSeedData } from './data/demoData.ts';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  checkUserAdminRecord,
  ensureDemoDataSeeded,
  fetchCampusCatalog,
  fetchClaimsForUser,
  reviewClaimAsAdmin,
  submitFoundItemReport,
  submitLostItemReport,
  submitVerificationClaim,
} from './services/reclaimStore.ts';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './shared/constants.ts';
import type {
  CampusItem,
  FoundItemFormInput,
  ItemMatch,
  LostItemFormInput,
  NavView,
  VerificationClaim,
} from './types/reclaim.ts';

const NAV_ITEMS: { id: NavView; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'report-lost', label: 'Report Lost', Icon: FilePlus2 },
  { id: 'report-found', label: 'Report Found', Icon: PackageSearch },
  { id: 'matches', label: 'Matches', Icon: GitCompareArrows },
  { id: 'admin', label: 'Admin Review', Icon: ShieldCheck },
];

const VIEW_TITLES: Record<NavView, string> = {
  dashboard: 'Dashboard',
  'report-lost': 'Report Lost Item',
  'report-found': 'Report Found Item',
  matches: 'Potential Matches',
  admin: 'Admin Claim Review',
};

function ReclaimShell() {
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState('');

  const [items, setItems] = useState<CampusItem[]>([]);
  const [matches, setMatches] = useState<ItemMatch[]>([]);
  const [claims, setClaims] = useState<VerificationClaim[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [syncError, setSyncError] = useState('');

  // Preview demo data shown cleanly before Google sign-in (read-only)
  const previewDemo = useMemo(
    () => buildDemoSeedData('preview', 'Campus Demo'),
    []
  );

  useEffect(() => {
    testFirestoreConnection();
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const isBootstrappedAdmin =
          nextUser.emailVerified &&
          nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
        if (isBootstrappedAdmin) {
          setIsAdmin(true);
        } else {
          const hasAdminDoc = await checkUserAdminRecord(nextUser.uid);
          setIsAdmin(hasAdminDoc);
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadWorkspaceData = useCallback(
    async (activeUser: User, adminFlag: boolean) => {
      setLoadingData(true);
      setSyncError('');
      try {
        await ensureDemoDataSeeded(activeUser);
        const [catalog, userClaims] = await Promise.all([
          fetchCampusCatalog(),
          fetchClaimsForUser(activeUser.uid, adminFlag),
        ]);
        setItems(catalog.items);
        setMatches(catalog.matches);
        setClaims(userClaims);
      } catch (err) {
        console.error('Workspace load failed:', err);
        setSyncError(
          'Unable to synchronize with Firestore right now. Please refresh or check your sign-in session.'
        );
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setItems(previewDemo.items);
      setMatches(previewDemo.matches);
      setClaims([]);
      setLoadingData(false);
      return;
    }
    loadWorkspaceData(user, isAdmin);
  }, [authReady, user, isAdmin, loadWorkspaceData, previewDemo]);

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.'
      );
    }
  }

  async function handleSignOut() {
    await signOutUser();
    setActiveView('dashboard');
  }

  async function handleSubmitLost(input: LostItemFormInput) {
    if (!user) throw new Error('Please sign in first.');
    const foundItems = items.filter((i) => i.type === 'found');
    const res = await submitLostItemReport(input, user, foundItems);
    await loadWorkspaceData(user, isAdmin);
    return { newMatchCount: res.newMatchCount };
  }

  async function handleSubmitFound(input: FoundItemFormInput) {
    if (!user) throw new Error('Please sign in first.');
    const lostItems = items.filter((i) => i.type === 'lost');
    const res = await submitFoundItemReport(input, user, lostItems);
    await loadWorkspaceData(user, isAdmin);
    return { newMatchCount: res.newMatchCount };
  }

  async function handleSubmitClaim(
    match: ItemMatch,
    lostItem: CampusItem,
    foundItem: CampusItem,
    answers: string[],
    additionalProof: string
  ) {
    if (!user) throw new Error('Please sign in first.');
    await submitVerificationClaim(
      { match, lostItem, foundItem, answers, additionalProof },
      user
    );
    await loadWorkspaceData(user, isAdmin);
  }

  async function handleReviewDecision(
    claim: VerificationClaim,
    decision: 'Approved' | 'Rejected' | 'Recovered',
    adminNotes: string
  ) {
    if (!user || !isAdmin) throw new Error('Admin authorization required.');
    await reviewClaimAsAdmin(claim, decision, adminNotes, user.uid);
    await loadWorkspaceData(user, isAdmin);
  }

  const pendingMatchesCount = matches.filter((m) => m.status === 'Pending').length;
  const pendingClaimsCount = claims.filter((c) => c.status === 'Verification').length;

  function navigateTo(view: NavView) {
    setActiveView(view);
    setMobileNavOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            RECLAIM
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeView === id;
            const count =
              id === 'matches'
                ? pendingMatchesCount
                : id === 'admin' && isAdmin
                ? pendingClaimsCount
                : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {count > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-indigo-600">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {user ? (
            <div className="space-y-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F172A] truncate">
                  {user.displayName || user.email}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {isAdmin ? 'Campus Administrator' : 'Verified Campus Member'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 leading-relaxed">
                Viewing campus demo dataset. Sign in with Google to submit reports and verify claims.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-lg font-extrabold tracking-tight text-[#0F172A]">
                RECLAIM
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-500 hover:text-[#0F172A] rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigateTo(id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200">
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out ({user.displayName || user.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar (<= 64px height) */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#0F172A] rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-bold text-[#0F172A] lg:hidden whitespace-nowrap">
                RECLAIM
              </span>
              <span className="text-slate-300 lg:hidden" aria-hidden="true">
                /
              </span>
              <span className="hidden lg:inline text-slate-500 whitespace-nowrap">
                Campus Recovery
              </span>
              <span className="hidden lg:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#0F172A] truncate">
                {VIEW_TITLES[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => loadWorkspaceData(user, isAdmin)}
                disabled={loadingData}
                aria-label="Refresh records"
                className="p-2 text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`}
                />
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() =>
                  navigateTo(
                    activeView === 'report-lost' ? 'matches' : 'report-lost'
                  )
                }
                className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {activeView === 'report-lost' ? 'View Matches' : 'Report Lost'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
          {(authError || syncError) && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs font-medium text-red-800"
            >
              {authError || syncError}
            </div>
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              items={items}
              matches={matches}
              loading={loadingData}
              onNavigate={navigateTo}
            />
          )}

          {activeView === 'report-lost' && (
            <ReportItemForm
              mode="lost"
              isSignedIn={Boolean(user)}
              onRequestSignIn={handleSignIn}
              onSubmitLost={handleSubmitLost}
              onViewMatches={() => navigateTo('matches')}
            />
          )}

          {activeView === 'report-found' && (
            <ReportItemForm
              mode="found"
              isSignedIn={Boolean(user)}
              onRequestSignIn={handleSignIn}
              onSubmitFound={handleSubmitFound}
              onViewMatches={() => navigateTo('matches')}
            />
          )}

          {activeView === 'matches' && (
            <MatchesView
              items={items}
              matches={matches}
              loading={loadingData}
              isSignedIn={Boolean(user)}
              isAdmin={isAdmin}
              onRequestSignIn={handleSignIn}
              onSubmitClaim={handleSubmitClaim}
              onNavigate={navigateTo}
            />
          )}

          {activeView === 'admin' && (
            <AdminReviewView
              isSignedIn={Boolean(user)}
              isAdmin={isAdmin}
              items={items}
              matches={matches}
              claims={claims}
              loading={loadingData}
              onRequestSignIn={handleSignIn}
              onReviewDecision={handleReviewDecision}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ReclaimShell />
    </ErrorBoundary>
  );
}
