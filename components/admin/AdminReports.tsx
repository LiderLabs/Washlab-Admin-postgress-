'use client';
import AdminReportDetail from './AdminReportDetail';

import { useState, useMemo, useEffect, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { fetchApi } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  format, subDays, getYear,
  startOfWeek, endOfWeek, addWeeks, subWeeks, isSameWeek,
} from 'date-fns';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import {
  Download, TrendingUp, TrendingDown, Eye, BarChart2,
  ArrowLeft, Target, CheckCircle2, XCircle,
  ChevronLeft, ChevronRight, Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, Legend,
} from 'recharts';
import { useSearchParams } from 'next/navigation';


// ─────────────────────────────────────────────────────────────────────────────
// Helpers — Sunday-start week
// ─────────────────────────────────────────────────────────────────────────────

const WEEK_OPTS = { weekStartsOn: 0 } as const; // 0 = Sunday

type DailyReport = {
  id: string;
  _id: string;
  branchId: string;
  branchName: string;
  reportDate: string;
  attendantsOnShift: string[];
  totalTokensUsed: number;
  voucherBreakdown: Array<{ count: number; totalDiscountPesewas: number; discountType: string }>;
  cashGhs: number;
  mobileMoneyGhs: number;
  cardGhs: number;
  totalRevenueGhs: number;
  outstandingAmountGhs: number;
  outstandingOrderCount: number;
  freeWashCount: number;
  status: string;
};
type Branch = { id: string; _id: string; name: string };
type WeeklyBranchStat = { branchId: string; branchName: string; weeklyOrders: number; weeklyTarget: number };
type WeeklyHistoryRow = { period: string; orders: number; revenue: number; weekStart: number };

async function fetchAllDailyReports(token: string, query: URLSearchParams) {
  const reports: DailyReport[] = [];
  for (let offset = 0; ; offset += 200) {
    const params = new URLSearchParams(query);
    params.set('limit', '200');
    params.set('offset', String(offset));
    const page = await fetchApi<DailyReport[]>(`/v1/admin/reports?${params.toString()}`, { token });
    reports.push(...page);
    if (page.length < 200) return reports;
  }
}

/** Get the "W-number" for a Sunday-start week (week 1 = first week containing Jan 1) */
function getSundayWeekNumber(date: Date): number {
  const jan1 = new Date(date.getFullYear(), 0, 1);
  const startOfJan1Week = startOfWeek(jan1, WEEK_OPTS);
  const diff = startOfWeek(date, WEEK_OPTS).getTime() - startOfJan1Week.getTime();
  return Math.round(diff / (7 * 24 * 60 * 60 * 1000)) + 1;
}

// ─────────────────────────────────────────────────────────────────────────────
// Week Picker — Sunday-start
// ─────────────────────────────────────────────────────────────────────────────

function WeekPicker({
  value,
  onChange,
}: {
  value: Date;
  onChange: (weekStart: Date) => void;
}) {
  const weeks = Array.from({ length: 17 }, (_, i) => {
    const ws = startOfWeek(subWeeks(new Date(), i), WEEK_OPTS);
    const we = endOfWeek(ws, WEEK_OPTS);
    const wn = getSundayWeekNumber(ws);
    const wy = ws.getFullYear();
    return {
      ws, we, wn, wy,
      label: `W${wn} ${wy}  ·  ${format(ws, 'MMM d')} – ${format(we, 'MMM d')}`,
      isCurrent: i === 0,
    };
  });

  const selectedWs  = startOfWeek(value, WEEK_OPTS);
  const selectedKey = `${getSundayWeekNumber(selectedWs)}-${selectedWs.getFullYear()}`;

  return (
    <select
      value={selectedKey}
      onChange={e => {
        const found = weeks.find(w => `${w.wn}-${w.wy}` === e.target.value);
        if (found) onChange(found.ws);
      }}
      className="h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 w-full sm:w-auto sm:max-w-[280px] cursor-pointer"
    >
      {weeks.map(w => (
        <option key={`${w.wn}-${w.wy}`} value={`${w.wn}-${w.wy}`}>
          {w.isCurrent
            ? `This week · ${format(w.ws, 'MMM d')} – ${format(w.we, 'MMM d')}`
            : w.label}
        </option>
      ))}
    </select>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Weekly Target Reports Page
// ─────────────────────────────────────────────────────────────────────────────

function WeeklyReportsPage({ onBack }: { onBack: () => void }) {
  const [activeTab, setActiveTab]     = useState<'current' | 'history'>('current');
  const [selectedWeek, setSelectedWeek] = useState<Date>(new Date());

  const weekStart = startOfWeek(selectedWeek, WEEK_OPTS);
  const weekEnd   = endOfWeek(selectedWeek, WEEK_OPTS);
  const weekNum   = getSundayWeekNumber(weekStart);
  const weekYear  = weekStart.getFullYear();

  const isCurrentWeek = isSameWeek(selectedWeek, new Date(), WEEK_OPTS);
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [weeklyStats, setWeeklyStats] = useState<WeeklyBranchStat[] | null>(null);
  const [historyRows, setHistoryRows] = useState<WeeklyHistoryRow[]>([]);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const [weeklyLoading, setWeeklyLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);

  const weekStartUtcMs = Date.UTC(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate(),
    0, 0, 0, 0,
  );
  const weekEndUtcMs = Date.UTC(
    weekEnd.getFullYear(),
    weekEnd.getMonth(),
    weekEnd.getDate(),
    23, 59, 59, 999,
  );

  useEffect(() => {
    let active = true;
    if (!isLoaded) return;
    if (!isSignedIn) {
      setWeeklyStats([]);
      setWeeklyError("Sign in to view weekly reports.");
      setWeeklyLoading(false);
      return;
    }

    const load = async () => {
      setWeeklyLoading(true);
      try {
        const token = await getToken();
        if (!token) throw new Error("Unable to get an authentication token");
        const params = new URLSearchParams({
          weekStart: String(weekStartUtcMs),
          weekEnd: String(weekEndUtcMs),
        });
        const stats = await fetchApi<WeeklyBranchStat[]>(`/v1/admin/analytics/weekly?${params}`, { token });
        if (active) {
          setWeeklyStats(stats);
          setWeeklyError(null);
        }
      } catch (error) {
        if (active) {
          setWeeklyStats([]);
          setWeeklyError(error instanceof Error ? error.message : "Unable to load weekly report");
        }
      } finally {
        if (active) setWeeklyLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [getToken, isLoaded, isSignedIn, weekStartUtcMs, weekEndUtcMs]);

  useEffect(() => {
    let active = true;
    if (!isLoaded) return;
    if (!isSignedIn) {
      setHistoryRows([]);
      setHistoryLoading(false);
      return;
    }

    const loadHistory = async () => {
      setHistoryLoading(true);
      try {
        const token = await getToken();
        if (!token) throw new Error("Unable to get an authentication token");
        const now = new Date();
        const start = startOfWeek(subWeeks(now, 11), WEEK_OPTS);
        const end = endOfWeek(now, WEEK_OPTS);
        const startDate = format(start, "yyyy-MM-dd");
        const endDate = format(end, "yyyy-MM-dd");
        const startMs = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
        const endMs = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);
        const paymentsParams = new URLSearchParams({ startDate, endDate });
        const ordersParams = new URLSearchParams({ startDate: String(startMs), endDate: String(endMs) });
        const [payments, orders] = await Promise.all([
          fetchApi<{ byDay: Record<string, number> }>(`/v1/admin/analytics/payments?${paymentsParams}`, { token }),
          fetchApi<{ ordersByDay: Record<string, number> }>(`/v1/admin/analytics/overview?${ordersParams}`, { token }),
        ]);
        const buckets = new Map<string, WeeklyHistoryRow>();
        for (let index = 0; index < 12; index += 1) {
          const week = startOfWeek(subWeeks(now, index), WEEK_OPTS);
          const period = `W${getSundayWeekNumber(week)} ${week.getFullYear()}`;
          buckets.set(period, {
            period,
            orders: 0,
            revenue: 0,
            weekStart: Date.UTC(week.getFullYear(), week.getMonth(), week.getDate()),
          });
        }
        const weekForDate = (day: string) => {
          const date = startOfWeek(new Date(`${day}T12:00:00`), WEEK_OPTS);
          return `W${getSundayWeekNumber(date)} ${date.getFullYear()}`;
        };
        for (const [day, count] of Object.entries(orders.ordersByDay)) {
          const row = buckets.get(weekForDate(day));
          if (row) row.orders += count;
        }
        for (const [day, revenue] of Object.entries(payments.byDay)) {
          const row = buckets.get(weekForDate(day));
          if (row) row.revenue += revenue;
        }
        const rows = [...buckets.values()].sort((a, b) => b.weekStart - a.weekStart);
        if (active) setHistoryRows(rows);
      } catch (error) {
        if (active) {
          setHistoryRows([]);
          setWeeklyError(error instanceof Error ? error.message : "Unable to load weekly history");
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    };
    void loadHistory();
    return () => { active = false; };
  }, [getToken, isLoaded, isSignedIn]);

  // Sort by completion % descending; no-target branches last
  const branchRows = useMemo(() => {
    const rows = (weeklyStats ?? []).map((s) => {
      const target = s.weeklyTarget ?? 0;
      const orders = s.weeklyOrders ?? 0;
      const pct    = target > 0 ? (orders / target) * 100 : null;
      const hit    = pct !== null && pct >= 100;
      const exceeded = hit && orders > target;
      return { ...s, target, orders, pct, hit, exceeded };
    });

    return rows.sort((a, b) => {
      const pa = a.target > 0 ? (a.orders / a.target) * 100 : -1;
      const pb = b.target > 0 ? (b.orders / b.target) * 100 : -1;
      return pb - pa;
    });
  }, [weeklyStats]);

  const completedWeeks = historyRows.slice(1);
  const avgOrders     = completedWeeks.length > 0
    ? Math.round(completedWeeks.reduce((s: number, r: any) => s + r.orders, 0) / completedWeeks.length) : 0;
  const avgRevenue    = completedWeeks.length > 0
    ? completedWeeks.reduce((s: number, r: any) => s + r.revenue, 0) / completedWeeks.length : 0;

  const MEDALS = ['🥇', '🥈', '🥉'];

  const exportCurrentWeek = () => {
    const rows = [
      ['Week', 'Dates', 'Rank', 'Branch', 'Target', 'Total Orders', 'Status', 'Gap / Surplus'],
      ...branchRows.map((r, i) => {
        let status = 'In Progress', gap = '';
        if (!r.target)       { status = 'No Target'; }
        else if (r.exceeded) { status = 'Exceeded'; gap = `+${r.orders - r.target}`; }
        else if (r.hit)      { status = 'Target Hit'; gap = '0'; }
        else                 { status = 'Unachieved'; gap = `-${r.target - r.orders}`; }
        return [
          `W${weekNum} ${weekYear}`,
          `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d')}`,
          r.target > 0 ? i + 1 : '—',
          r.branchName, r.target || '—', r.orders, status, gap,
        ];
      }),
    ];
    downloadCSV(rows, `weekly-report-W${weekNum}-${weekYear}.csv`);
  };

  const exportHistory = () => {
    const rows = [
      ['Week', 'Sun – Sat', 'Total Orders', 'Revenue (GHS)', 'vs Weekly Average'],
      ...historyRows.map((r: any, i: number) => {
        const vsAvg = avgOrders > 0 && i > 0 ? ((r.orders - avgOrders) / avgOrders * 100).toFixed(1) + '%' : i === 0 ? 'In Progress' : '—';
        let weekRangeLabel = '';
        try {
          const [wPart, yPart] = (r.period as string).split(' ');
          const wn = parseInt(wPart.replace('W', '')), yr = parseInt(yPart);
          // Reconstruct Sunday-start week from stored period label
          const jan1  = new Date(yr, 0, 1);
          const ws    = startOfWeek(new Date(jan1.getTime() + (wn - 1) * 7 * 86400000), WEEK_OPTS);
          weekRangeLabel = `${format(ws, 'MMM d')} – ${format(endOfWeek(ws, WEEK_OPTS), 'MMM d')}`;
        } catch {}
        return [r.period, weekRangeLabel, r.orders, r.revenue.toFixed(2), vsAvg];
      }),
    ];
    downloadCSV(rows, `weekly-history-${format(new Date(), 'yyyy-MM-dd')}.csv`);
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          <div>
            <h1 className="text-xl font-bold text-foreground">Weekly Target Reports</h1>
            <p className="text-xs text-muted-foreground">Branch targets and weekly performance</p>
          </div>
          {weeklyError && <p className="text-sm text-destructive">{weeklyError}</p>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'current' && (
            <>
              <WeekPicker value={selectedWeek} onChange={setSelectedWeek} />
              <Button variant="outline" size="sm" className="gap-1.5 h-9" onClick={exportCurrentWeek}>
                <Download className="w-3.5 h-3.5" /> Export
              </Button>
            </>
          )}
          {activeTab === 'history' && (
            <Button variant="outline" size="sm" className="gap-1.5 h-9" onClick={exportHistory}>
              <Download className="w-3.5 h-3.5" /> Export
            </Button>
          )}
        </div>
      </div>

      <div className="flex border-b border-border gap-1">
        {(['current', 'history'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-5 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            {tab === 'current' ? 'This Week' : 'Week History'}
          </button>
        ))}
      </div>

      {activeTab === 'current' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">W{weekNum} {weekYear}</span>
            <span>·</span>
            <span>{format(weekStart, 'EEEE, MMM d')} – {format(weekEnd, 'EEEE, MMM d')}</span>
            {isCurrentWeek && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                Live
              </span>
            )}
          </div>
          {weeklyLoading ? (
            <Card><CardContent className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />Loading weekly performance...
            </CardContent></Card>
          ) : branchRows.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Target className="w-10 h-10 mb-3 opacity-20" /><p className="text-sm">No branch data available.</p>
            </CardContent></Card>
          ) : (
            <Card><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full">
              <thead><tr className="border-b border-border bg-muted/30">
                <th className="text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-3 py-3 w-10">Rank</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Branch</th>
                <th className="text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Target</th>
                <th className="text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Orders</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3 w-44">Progress</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Result</th>
              </tr></thead>
              <tbody>
                {branchRows.map((r, idx) => {
                  const pct      = r.pct !== null ? Math.min(r.pct, 100) : 0;
                  const barColor = r.exceeded ? 'bg-purple-500' : r.hit ? 'bg-green-500' : r.pct !== null && r.pct >= 75 ? 'bg-yellow-400' : 'bg-blue-500';
                  const medal    = r.target > 0 && idx < 3 ? MEDALS[idx] : null;
                  let resultNode: React.ReactNode;
                  if (!r.target) resultNode = <span className="text-xs text-muted-foreground italic">No target set</span>;
                  else if (r.exceeded) resultNode = <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600"><CheckCircle2 className="w-3.5 h-3.5" />Exceeded by {r.orders - r.target}</span>;
                  else if (r.hit)      resultNode = <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-600"><CheckCircle2 className="w-3.5 h-3.5" />Target hit</span>;
                  else { const gap = r.target - r.orders; resultNode = <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-500"><XCircle className="w-3.5 h-3.5" />{gap} order{gap !== 1 ? 's' : ''} to go</span>; }
                  return (
                    <tr key={r.branchId} className={`border-b border-border last:border-0 hover:bg-muted/20 transition-colors ${r.hit ? 'bg-green-50/30 dark:bg-green-950/10' : ''}`}>
                      <td className="px-3 py-3 text-center">
                        {medal
                          ? <span className="text-base">{medal}</span>
                          : <span className="text-xs text-muted-foreground">{r.target > 0 ? idx + 1 : '—'}</span>}
                      </td>
                      <td className="px-5 py-3"><p className="text-sm font-semibold text-foreground">{r.branchName}</p></td>
                      <td className="px-5 py-3 text-right text-sm text-muted-foreground">{r.target > 0 ? r.target : <span className="italic">—</span>}</td>
                      <td className="px-5 py-3 text-right text-sm font-bold text-foreground">{r.orders}</td>
                      <td className="px-5 py-3">{r.target > 0 ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-700 ${barColor}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-muted-foreground w-8 text-right shrink-0">{r.pct !== null ? `${r.pct.toFixed(0)}%` : '—'}</span>
                        </div>
                      ) : <span className="text-xs text-muted-foreground">—</span>}</td>
                      <td className="px-5 py-3">{resultNode}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div></CardContent></Card>
          )}
          <p className="text-xs text-muted-foreground">Ranked by completion % — highest to lowest. Week runs Sunday – Saturday.</p>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-muted/40 border border-border rounded-xl px-4 py-3 space-y-1">
            <p className="text-sm font-semibold text-foreground">Week-by-week breakdown</p>
            <p className="text-xs text-muted-foreground leading-relaxed">Each row is one week (Sunday – Saturday), newest at the top.</p>
          </div>
          {avgOrders > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-3 bg-muted/30 border border-border rounded-xl px-4 py-3">
                <TrendingUp className="w-4 h-4 text-muted-foreground shrink-0" />
                <div><p className="text-xs text-muted-foreground">Avg orders / week</p><p className="text-base font-bold text-foreground">{avgOrders.toLocaleString()}</p></div>
              </div>
              <div className="flex items-center gap-3 bg-muted/30 border border-border rounded-xl px-4 py-3">
                <BarChart2 className="w-4 h-4 text-muted-foreground shrink-0" />
                <div><p className="text-xs text-muted-foreground">Avg revenue / week</p><p className="text-base font-bold text-foreground">GHS {avgRevenue.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</p></div>
              </div>
            </div>
          )}
          {historyLoading ? (
            <Card><CardContent className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />Loading weekly history...
            </CardContent></Card>
          ) : historyRows.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <BarChart2 className="w-10 h-10 mb-3 opacity-20" /><p className="text-sm">No history available yet.</p>
            </CardContent></Card>
          ) : (
            <Card><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full">
              <thead><tr className="border-b border-border bg-muted/30">
                <th className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Week</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Sun – Sat</th>
                <th className="text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Total Orders</th>
                <th className="text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">Revenue</th>
                <th className="text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-5 py-3">vs Average</th>
              </tr></thead>
              <tbody>
                {historyRows.map((r: any, i: number) => {
                  const isCurrent = i === 0;
                  const vsAvg = avgOrders > 0 && !isCurrent ? ((r.orders - avgOrders) / avgOrders) * 100 : null;
                  const above = vsAvg !== null && vsAvg >= 0;
                  let weekRangeLabel = '';
                  try {
                    const [wPart, yPart] = (r.period as string).split(' ');
                    const wn = parseInt(wPart.replace('W', '')), yr = parseInt(yPart);
                    const jan1 = new Date(yr, 0, 1);
                    const ws   = startOfWeek(new Date(jan1.getTime() + (wn - 1) * 7 * 86400000), WEEK_OPTS);
                    weekRangeLabel = `${format(ws, 'MMM d')} – ${format(endOfWeek(ws, WEEK_OPTS), 'MMM d')}`;
                  } catch {}
                  return (
                    <tr key={r.period} className={`border-b border-border last:border-0 hover:bg-muted/20 transition-colors ${isCurrent ? 'bg-blue-50/40 dark:bg-blue-950/10' : ''}`}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-foreground">{r.period}</span>
                          {isCurrent && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">In Progress</span>}
                        </div>
                      </td>
                      <td className="px-5 py-3"><span className="text-xs text-muted-foreground">{weekRangeLabel}</span></td>
                      <td className="px-5 py-3 text-right text-sm font-bold text-foreground">{r.orders.toLocaleString()}</td>
                      <td className="px-5 py-3 text-right text-sm font-semibold text-foreground">GHS {r.revenue.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-5 py-3 text-right">
                        {vsAvg !== null ? (
                          <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${above ? 'text-green-600' : 'text-red-500'}`}>
                            {above ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                            {above ? '+' : ''}{vsAvg.toFixed(1)}%
                          </span>
                        ) : isCurrent ? <span className="text-xs text-muted-foreground italic">In progress</span> : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div></CardContent></Card>
          )}
          <p className="text-xs text-muted-foreground">Showing up to 12 weeks · all branches combined · based on {completedWeeks.length} completed weeks for averages.</p>
        </div>
      )}
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────────────
// Reports Overview
// ─────────────────────────────────────────────────────────────────────────────


function downloadCSV(rows: (string | number)[][], filename: string) {
  const csv  = rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Exported');
}

function StatCard({ title, value, change }: { title: string; value: string | number; change?: number }) {
  const isPos = (change ?? 0) >= 0;
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-1">{title}</p>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {change !== undefined && (
        <div className={`flex items-center gap-1 mt-1 text-xs font-medium ${isPos ? 'text-green-600' : 'text-red-500'}`}>
          {isPos ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
          {isPos ? '+' : ''}{change}%
        </div>
      )}
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
      <p className="text-xs text-muted-foreground mb-2">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="text-sm font-semibold" style={{ color: p.color }}>
          {p.name}: {p.dataKey === 'revenue' ? `GHS ${p.value.toFixed(2)}` : p.value}
        </p>
      ))}
    </div>
  );
};

const AdminReportsOverview = ({ onViewReport, onWeeklyReports }: {
  onViewReport?: (id: string) => void
  onWeeklyReports: () => void
}) => {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [dateFrom, setDateFrom] = useState<Date>(subDays(new Date(), 6));
  const [dateTo, setDateTo]     = useState<Date>(new Date());
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [showAllReports, setShowAllReports] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [allRecentReports, setAllRecentReports] = useState<DailyReport[] | null>(null);
  const [dailyReports, setDailyReports] = useState<DailyReport[] | null>(null);
  const [ordersByDay, setOrdersByDay] = useState<Record<string, number>>({});
  const [totalOrders, setTotalOrders] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const branchMap = useMemo(() => Object.fromEntries(branches.map((branch) => [branch.id, branch.name])), [branches]);

  const startDateStr = format(dateFrom, 'yyyy-MM-dd');
  const endDateStr   = format(dateTo,   'yyyy-MM-dd');

  const startTs = new Date(dateFrom).setHours(0, 0, 0, 0);
  const endTs   = new Date(dateTo).setHours(23, 59, 59, 999);

  useEffect(() => {
    let active = true;
    if (!isLoaded) return;
    if (!isSignedIn) {
      setBranches([]);
      setAllRecentReports([]);
      setLoadError("Sign in to view reports.");
      return;
    }

    const load = async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Unable to get an authentication token");
        const recentQuery = new URLSearchParams({
          startDate: format(subDays(new Date(), 365 * 5), "yyyy-MM-dd"),
          endDate: format(new Date(), "yyyy-MM-dd"),
        });
        if (selectedBranch !== "all") recentQuery.set("branchId", selectedBranch);
        const [branchRows, reports] = await Promise.all([
          fetchApi<Branch[]>("/v1/admin/branches?limit=200&offset=0", { token }),
          fetchAllDailyReports(token, recentQuery),
        ]);
        if (active) {
          setBranches(branchRows);
          setAllRecentReports(reports);
          setLoadError(null);
        }
      } catch (error) {
        if (active) {
          setBranches([]);
          setAllRecentReports([]);
          setLoadError(error instanceof Error ? error.message : "Unable to load reports");
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [getToken, isLoaded, isSignedIn, selectedBranch]);

  useEffect(() => {
    let active = true;
    if (!isLoaded || !isSignedIn) return;

    const load = async () => {
      setDailyReports(null);
      try {
        const token = await getToken();
        if (!token) throw new Error("Unable to get an authentication token");
        const reportQuery = new URLSearchParams({ startDate: startDateStr, endDate: endDateStr });
        const analyticsQuery = new URLSearchParams({ startDate: String(startTs), endDate: String(endTs) });
        if (selectedBranch !== "all") {
          reportQuery.set("branchId", selectedBranch);
          analyticsQuery.set("branchId", selectedBranch);
        }
        const [reports, analytics] = await Promise.all([
          fetchAllDailyReports(token, reportQuery),
          fetchApi<{ totalOrders: number; ordersByDay: Record<string, number> }>(
            `/v1/admin/analytics/overview?${analyticsQuery}`,
            { token }
          ),
        ]);
        if (active) {
          setDailyReports(reports);
          setOrdersByDay(analytics.ordersByDay);
          setTotalOrders(analytics.totalOrders);
          setLoadError(null);
        }
      } catch (error) {
        if (active) {
          setDailyReports([]);
          setOrdersByDay({});
          setTotalOrders(0);
          setLoadError(error instanceof Error ? error.message : "Unable to load report analytics");
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [getToken, isLoaded, isSignedIn, startDateStr, endDateStr, startTs, endTs, selectedBranch]);

  const stats = useMemo(() => {
    const reports = dailyReports ?? [];
    const totalRevenue = reports.reduce((sum, report) => sum + report.totalRevenueGhs, 0);
    const mobileMoney  = reports.reduce((sum, report) => sum + report.mobileMoneyGhs, 0);
    const card         = reports.reduce((sum, report) => sum + report.cardGhs, 0);
    const cash         = reports.reduce((sum, report) => sum + report.cashGhs, 0);

    const dDiff  = Math.max(1, Math.round((dateTo.getTime() - dateFrom.getTime()) / 86400000) + 1);
    const dayMap: Record<string, { date: string; revenue: number; orders: number; mobileMoney: number; cash: number; card: number }> = {};
    for (let i = dDiff - 1; i >= 0; i--) {
      const date = format(subDays(dateTo, i), 'yyyy-MM-dd');
      dayMap[date] = { date: format(subDays(dateTo, i), 'MMM d'), revenue: 0, orders: ordersByDay[date] ?? 0, mobileMoney: 0, cash: 0, card: 0 };
    }

    reports.forEach((report) => {
      const day = dayMap[report.reportDate];
      if (day) {
        day.revenue     += report.totalRevenueGhs;
        day.mobileMoney += report.mobileMoneyGhs;
        day.cash        += report.cashGhs;
        day.card        += report.cardGhs;
      }
    });

    const chartData        = Object.values(dayMap);
    const step             = dDiff <= 7 ? 1 : dDiff <= 30 ? 5 : 10;
    const chartDataLabeled = chartData.map((d, i) => ({ ...d, displayDate: i % step === 0 ? d.date : '' }));

    const totalTokens = reports
      .filter((report) => report.status === 'submitted' || report.status === 'submitted_with_outstanding')
      .reduce((sum, report) => sum + report.totalTokensUsed, 0);

    return { totalRevenue, mobileMoney, card, cash, chartData: chartDataLabeled, totalTokens, totalOrders };
  }, [dateFrom, dateTo, dailyReports, ordersByDay, totalOrders]);

  const exportCSV = () => {
    if (!dailyReports) return;
    const rows: (string | number)[][] = [
      ['Date', 'Branch', 'Attendants', 'Tokens Used', 'Cash (GHS)', 'Mobile Money (GHS)', 'Card (GHS)', 'Reported Revenue (GHS)', 'Outstanding Amount (GHS)', 'Outstanding Orders', 'Vouchers Used', 'Status'],
      ...dailyReports.map((report) => {
        const vouchersUsed = report.voucherBreakdown.reduce((sum, voucher) => sum + voucher.count, 0);
        const statusLabel = report.status === 'submitted' ? 'Closed'
          : report.status === 'submitted_with_outstanding' ? 'Outstanding'
          : 'Draft';
        return [
          report.reportDate,
          report.branchName || branchMap[report.branchId] || '',
          report.attendantsOnShift.join(' | '),
          report.totalTokensUsed,
          report.cashGhs.toFixed(2),
          report.mobileMoneyGhs.toFixed(2),
          report.cardGhs.toFixed(2),
          report.totalRevenueGhs.toFixed(2),
          report.outstandingAmountGhs.toFixed(2),
          report.outstandingOrderCount,
          vouchersUsed,
          statusLabel,
        ];
      }),
    ];
    downloadCSV(rows, `washlab-reports-${format(new Date(), 'yyyy-MM-dd')}.csv`);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Report Overview</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Monitor station performance and revenue across all branches.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" className="h-9 text-xs px-3 gap-1.5" onClick={onWeeklyReports}>
            <BarChart2 className="w-3.5 h-3.5" /> Weekly Target Reports
          </Button>
          <DateRangePicker from={dateFrom} to={dateTo} onChange={(f, t) => { setDateFrom(f); setDateTo(t); }} />
          <Select value={selectedBranch} onValueChange={setSelectedBranch}>
            <SelectTrigger className="w-36 text-sm"><SelectValue placeholder="All Branches" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Branches</SelectItem>
              {branches.map((branch) => (<SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={exportCSV} disabled={!dailyReports}>
            <Download className="w-4 h-4 mr-1.5" /> Export
          </Button>
        </div>
      </div>
      {loadError && <p className="text-sm text-destructive">{loadError}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard title="Tokens Sold"   value={stats.totalTokens} />
        <StatCard title="Total Revenue" value={`GHS ${stats.totalRevenue.toLocaleString('en', { minimumFractionDigits: 0 })}`} />
        <StatCard title="Mobile Money"  value={`GHS ${stats.mobileMoney.toLocaleString('en',  { minimumFractionDigits: 0 })}`} />
        <StatCard title="Card Total"    value={`GHS ${stats.card.toLocaleString('en',          { minimumFractionDigits: 0 })}`} />
        <StatCard title="Cash Total"    value={`GHS ${stats.cash.toLocaleString('en',          { minimumFractionDigits: 0 })}`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Revenue: {format(dateFrom, 'MMM d')} – {format(dateTo, 'MMM d, yyyy')}</CardTitle>
                <CardDescription className="text-xs">Daily received payments</CardDescription>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-green-600">GHS {stats.totalRevenue.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Total this period</p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={stats.chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
                <defs>
                  <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="displayDate" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} width={50} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#3b82f6" strokeWidth={2} fill="url(#revenueGrad)" dot={false} activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Payment Distribution</CardTitle>
                <CardDescription className="text-xs">Mobile Money vs Card vs Cash</CardDescription>
              </div>
              {stats.totalRevenue > 0 && (
                <Badge variant="secondary" className="text-xs">
                  {Math.round(((stats.mobileMoney + stats.card) / stats.totalRevenue) * 100)}% DIGITAL
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={stats.chartData.filter((_: any, i: number) => i % Math.max(1, Math.floor(stats.chartData.length / 14)) === 0)}
                margin={{ top: 5, right: 5, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} width={40} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="mobileMoney" name="Mobile Money" fill="#3b82f6" radius={[3,3,0,0]} />
                <Bar dataKey="card"        name="Card"         fill="#6366f1" radius={[3,3,0,0]} />
                <Bar dataKey="cash"        name="Cash"         fill="#10b981" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold">Recent Daily Reports</CardTitle>
            <Button variant="link" size="sm" className="text-primary text-xs p-0 h-auto" onClick={() => setShowAllReports(v => !v)} disabled={!allRecentReports}>
              {showAllReports ? 'Show Less' : `View All (${allRecentReports?.length ?? 0})`}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {['Date', 'Branch', 'Attendants on Duty', 'Tokens', 'Revenue', 'Status', 'Action'].map(h => (
                    <th key={h} className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-4 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(allRecentReports ?? []).slice(0, showAllReports ? undefined : 10).map((report) => (
                  <tr key={report.id} className="border-b border-border hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 text-sm font-medium text-foreground">{format(new Date(report.reportDate), 'MMM d, yyyy')}</td>
                    <td className="px-4 py-3 text-sm text-foreground">{report.branchName || branchMap[report.branchId] || '—'}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{report.attendantsOnShift.join(', ') || '—'}</td>
                    <td className="px-4 py-3 text-sm font-medium text-foreground">
                      {report.status === 'submitted' || report.status === 'submitted_with_outstanding'
                        ? report.totalTokensUsed
                        : <span className="text-muted-foreground italic text-xs">Draft</span>}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-foreground">
                      GHS {report.totalRevenueGhs.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary" className={`text-xs capitalize ${report.status === 'submitted_with_outstanding' ? 'bg-orange-100 text-orange-700 border-orange-200' : report.status === 'submitted' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-amber-100 text-amber-700 border-amber-200'}`}>
                        {report.status === 'submitted_with_outstanding' ? 'Outstanding' : report.status === 'submitted' ? 'Closed' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => onViewReport?.(report.id)} className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
                        <Eye className="w-3 h-3" /> View Details
                      </button>
                    </td>
                  </tr>
                ))}
                {allRecentReports?.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-muted-foreground">No reports found.</td></tr>
                )}
                {allRecentReports === null && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground"><Loader2 className="inline h-4 w-4 animate-spin mr-2" />Loading reports…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Root — reads ?view=weekly from the URL to deep-link into weekly reports
// ─────────────────────────────────────────────────────────────────────────────

type View = 'overview' | 'weekly' | 'detail';

// Inner component that can safely call useSearchParams()
function AdminReportsInner() {
  const searchParams = useSearchParams();
  const [view, setView] = useState<View>(
    searchParams.get('view') === 'weekly' ? 'weekly' : 'overview'
  );
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  if (view === 'detail' && selectedReportId) {
    return <AdminReportDetail reportId={selectedReportId} onBack={() => setView('overview')} />;
  }
  if (view === 'weekly') {
    return <WeeklyReportsPage onBack={() => setView('overview')} />;
  }
  return (
    <AdminReportsOverview
      onViewReport={id => { setSelectedReportId(id); setView('detail'); }}
      onWeeklyReports={() => setView('weekly')}
    />
  );
}

// Outer component wraps in Suspense (required by Next.js for useSearchParams)
const AdminReports = () => (
  <Suspense fallback={null}>
    <AdminReportsInner />
  </Suspense>
);

export default AdminReports;
