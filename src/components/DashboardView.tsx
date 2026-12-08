import { useMemo, useState } from 'react';
import {
  ArrowRight,
  MapPin,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { RECOVERY_STATUSES, type RecoveryStatus } from '../shared/constants.ts';
import type { CampusItem, ItemMatch, NavView } from '../types/reclaim.ts';
import { ItemPhoto } from './ItemPhoto.tsx';
import { StatusLabel } from './StatusLabel.tsx';

interface DashboardViewProps {
  items: CampusItem[];
  matches: ItemMatch[];
  loading: boolean;
  onNavigate: (view: NavView) => void;
}

export function DashboardView({
  items,
  matches,
  loading,
  onNavigate,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RecoveryStatus>('all');

  const stats = useMemo(() => {
    const lostCount = items.filter((i) => i.type === 'lost').length;
    const foundCount = items.filter((i) => i.type === 'found').length;
    const activeMatchCount = matches.filter((m) => m.status !== 'Recovered').length;
    const recoveredCount = items.filter((i) => i.status === 'Recovered').length;
    return {
      lostCount,
      foundCount,
      matchCount: matches.length,
      activeMatchCount,
      recoveredCount,
    };
  }, [items, matches]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.category} ${item.location} ${item.color} ${item.brand} ${item.description}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [items, searchQuery, typeFilter, statusFilter]);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Campus Recovery Overview
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Track reported lost items, intake desk finds, AI-assisted matches, and private ownership verifications across campus.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('report-lost')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Report Lost
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report-found')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Report Found
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary Strip (Single Elevation, Hairline Dividers) */}
      <section
        aria-label="Recovery metrics"
        className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
      >
        <div className="p-5 sm:p-6 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Total Lost Items</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
            {loading ? '—' : stats.lostCount}
          </p>
          <p className="text-xs text-slate-500">Logged by campus members</p>
        </div>

        <div className="p-5 sm:p-6 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Total Found Items</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
            {loading ? '—' : stats.foundCount}
          </p>
          <p className="text-xs text-slate-500">Held at campus intake desks</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('matches')}
          className="p-5 sm:p-6 space-y-1.5 text-left hover:bg-indigo-50/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Potential Matches</p>
            <ArrowRight className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-indigo-600">
            {loading ? '—' : stats.matchCount}
          </p>
          <p className="text-xs text-slate-500">
            {stats.activeMatchCount} awaiting verification or handoff
          </p>
        </button>

        <div className="p-5 sm:p-6 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Recovered Items</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
            {loading ? '—' : stats.recoveredCount}
          </p>
          <p className="text-xs text-slate-500">Verified &amp; returned to owners</p>
        </div>
      </section>

      {/* Recovery Journey Strip */}
      <section
        aria-label="Recovery workflow"
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            End-to-End Recovery Pipeline
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
          >
            Inspect {stats.matchCount} Potential Matches
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2 border-t border-slate-100">
          <div className="space-y-1">
            <p className="text-xs font-mono font-semibold text-indigo-600">01. Intake</p>
            <p className="text-sm font-semibold text-[#0F172A]">AI Visual Extraction</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Upload a photo when reporting lost or found items; Gemini extracts category, color, brand, and features.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-mono font-semibold text-indigo-600">02. Match</p>
            <p className="text-sm font-semibold text-[#0F172A]">Explainable Scoring</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Lost and found reports are scored across category, color, brand, traits, campus zone, and date.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-mono font-semibold text-indigo-600">03. Verify</p>
            <p className="text-sm font-semibold text-[#0F172A]">Zero-Leak Challenge</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Claimants answer owner questions without ever seeing the private ownership answers stored in Firestore.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-mono font-semibold text-indigo-600">04. Recover</p>
            <p className="text-sm font-semibold text-[#0F172A]">Admin Approval</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Campus admins verify answers side-by-side and advance items from Approved to Recovered.
            </p>
          </div>
        </div>
      </section>

      {/* Live Campus Inventory Table / List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Campus Lost &amp; Found Registry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} of {items.length} catalog records
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, brand, or building..."
                aria-label="Search campus items"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by report type"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0"
            >
              {(['all', 'lost', 'found'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors capitalize whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by recovery status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | RecoveryStatus)
              }
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              {RECOVERY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="p-5 flex items-center gap-4 animate-pulse">
                <div className="w-20 h-16 rounded-lg bg-slate-100 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-100 rounded w-1/3" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0F172A]">
              No matching campus records found
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Adjust your search filters or log a new lost or found item to begin automated matching.
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
                  setStatusFilter('all');
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={() => onNavigate('report-lost')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Report Lost Item
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <ItemPhoto
                  src={item.imageUrl}
                  alt={item.title}
                  category={item.category}
                  className="w-full sm:w-28 aspect-[4/3] rounded-lg shrink-0"
                />

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
                      {item.title}
                    </h3>
                    <StatusLabel status={item.status} />
                  </div>

                  {/* Clean unboxed inline metadata with typographic separators */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span
                      className={`font-semibold ${
                        item.type === 'lost' ? 'text-blue-700' : 'text-violet-700'
                      }`}
                    >
                      {item.type === 'lost' ? 'Lost Report' : 'Found Intake'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    {item.color && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.color}</span>
                      </>
                    )}
                    {item.brand && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.brand}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{item.date}</span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 line-clamp-2">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {item.location}
                    </span>
                    {item.analyzedByAi && (
                      <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                        <Sparkles className="w-3 h-3 shrink-0" />
                        Gemini AI analyzed
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
