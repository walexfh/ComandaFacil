import { AdminLayout } from "@/components/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { format, startOfWeek, endOfWeek, parseISO, isSameDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useState, useMemo } from "react";
import {
  TrendingUp, Calendar, CreditCard, Banknote, Smartphone,
  ChevronDown, ChevronUp, Package, BarChart3, FileText
} from "lucide-react";

type DailyReport = {
  id: number;
  date: string;
  closedAt: string;
  periodLabel: string;
  totalRevenue: number;
  totalOrders: number;
  revenueByMethod: Record<string, number>;
  topProducts: Array<{ productId: number; productName: string; totalSold: number; totalRevenue: number }>;
  serviceFeeTotal: number;
  notes: string | null;
};

const METHOD_LABELS: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; color: string; bg: string }> = {
  cartao: { label: "Cartão", icon: CreditCard, color: "text-blue-400", bg: "bg-blue-500/10" },
  dinheiro: { label: "Dinheiro", icon: Banknote, color: "text-green-400", bg: "bg-green-500/10" },
  pix: { label: "Pix", icon: Smartphone, color: "text-purple-400", bg: "bg-purple-500/10" },
};

type View = "diario" | "semanal" | "mensal";

function useDailyReports() {
  const { token } = useAuth();
  return useQuery<DailyReport[]>({
    queryKey: ["daily-reports"],
    queryFn: async () => {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/reports/daily?days=365`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch reports");
      return res.json();
    },
    staleTime: 30_000,
  });
}

function groupByWeek(reports: DailyReport[]) {
  const weeks = new Map<string, DailyReport[]>();
  for (const r of reports) {
    const d = parseISO(r.date);
    const weekStart = format(startOfWeek(d, { weekStartsOn: 1 }), "yyyy-MM-dd");
    if (!weeks.has(weekStart)) weeks.set(weekStart, []);
    weeks.get(weekStart)!.push(r);
  }
  return Array.from(weeks.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStart, reps]) => {
      const d = parseISO(weekStart);
      const weekEnd = endOfWeek(d, { weekStartsOn: 1 });
      const totalRevenue = reps.reduce((s, r) => s + r.totalRevenue, 0);
      const totalOrders = reps.reduce((s, r) => s + r.totalOrders, 0);
      const revenueByMethod: Record<string, number> = {};
      for (const r of reps) {
        for (const [m, v] of Object.entries(r.revenueByMethod)) {
          revenueByMethod[m] = (revenueByMethod[m] ?? 0) + v;
        }
      }
      return { weekStart, weekEnd, reports: reps, totalRevenue, totalOrders, revenueByMethod };
    });
}

function groupByMonth(reports: DailyReport[]) {
  const months = new Map<string, DailyReport[]>();
  for (const r of reports) {
    const monthKey = r.date.slice(0, 7);
    if (!months.has(monthKey)) months.set(monthKey, []);
    months.get(monthKey)!.push(r);
  }
  return Array.from(months.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, reps]) => {
      const d = parseISO(`${monthKey}-01`);
      const totalRevenue = reps.reduce((s, r) => s + r.totalRevenue, 0);
      const totalOrders = reps.reduce((s, r) => s + r.totalOrders, 0);
      const revenueByMethod: Record<string, number> = {};
      for (const r of reps) {
        for (const [m, v] of Object.entries(r.revenueByMethod)) {
          revenueByMethod[m] = (revenueByMethod[m] ?? 0) + v;
        }
      }
      return { monthKey, monthDate: d, reports: reps, totalRevenue, totalOrders, revenueByMethod };
    });
}

function MethodBadges({ revenueByMethod }: { revenueByMethod: Record<string, number> }) {
  const entries = Object.entries(revenueByMethod).filter(([, v]) => v > 0);
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {entries.map(([method, val]) => {
        const m = METHOD_LABELS[method];
        if (!m) return null;
        const Icon = m.icon;
        return (
          <span key={method} className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${m.bg} ${m.color} font-medium`}>
            <Icon className="w-3 h-3" />
            {m.label}: {formatCurrency(val)}
          </span>
        );
      })}
    </div>
  );
}

function DailyCard({ report, highlight }: { report: DailyReport; highlight?: boolean }) {
  const [open, setOpen] = useState(false);
  const d = parseISO(report.date);
  const isToday = isSameDay(d, new Date());

  return (
    <Card className={`overflow-hidden ${highlight ? "border-primary/40" : ""}`}>
      <CardHeader
        className="pb-2 cursor-pointer select-none"
        onClick={() => setOpen(v => !v)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center text-center leading-none ${highlight ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              <span className="text-[10px] font-medium uppercase">{format(d, "MMM", { locale: ptBR })}</span>
              <span className="text-base font-black">{format(d, "dd")}</span>
            </div>
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2 flex-wrap">
                {format(d, "EEEE, dd 'de' MMMM", { locale: ptBR })}
                {isToday && <Badge className="text-[10px] py-0 h-4">Hoje</Badge>}
              </CardTitle>
              <CardDescription className="text-xs">
                {report.periodLabel} • Fechado às {format(new Date(report.closedAt), "HH:mm")} • {report.totalOrders} pedido(s)
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <div className="text-lg font-black text-primary">{formatCurrency(report.totalRevenue)}</div>
            </div>
            {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </div>
        </div>
        <MethodBadges revenueByMethod={report.revenueByMethod} />
      </CardHeader>

      {open && (
        <CardContent className="pt-0">
          <div className="border-t border-border pt-3">
            {report.topProducts && report.topProducts.length > 0 ? (
              <>
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1">
                  <Package className="w-3.5 h-3.5" /> Produtos vendidos
                </div>
                <div className="space-y-2">
                  {report.topProducts.slice(0, 10).map((prod, i) => (
                    <div key={prod.productId} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</span>
                        <span className="font-medium">{prod.productName}</span>
                        <span className="text-muted-foreground text-xs">×{prod.totalSold}</span>
                      </div>
                      <span className="font-semibold text-accent shrink-0">{formatCurrency(prod.totalRevenue)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-2">Sem detalhes de produtos neste fechamento.</p>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

function WeekCard({ group }: { group: ReturnType<typeof groupByWeek>[number] }) {
  const [open, setOpen] = useState(false);
  const { weekStart, weekEnd, reports: reps, totalRevenue, totalOrders, revenueByMethod } = group;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 cursor-pointer select-none" onClick={() => setOpen(v => !v)}>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">
              Semana de {format(parseISO(weekStart), "dd/MM", { locale: ptBR })} a {format(weekEnd, "dd/MM/yyyy", { locale: ptBR })}
            </CardTitle>
            <CardDescription className="text-xs">{reps.length} fechamento(s) • {totalOrders} pedido(s)</CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-lg font-black text-primary">{formatCurrency(totalRevenue)}</div>
            {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </div>
        </div>
        <MethodBadges revenueByMethod={revenueByMethod} />
      </CardHeader>
      {open && (
        <CardContent className="pt-0">
          <div className="border-t border-border pt-3 space-y-1">
            {reps.map(r => (
              <div key={r.id} className="flex items-center justify-between text-sm py-2 border-b border-border/40 last:border-0">
                <div>
                  <div className="font-medium">{format(parseISO(r.date), "EEEE, dd/MM", { locale: ptBR })}</div>
                  <div className="text-xs text-muted-foreground">{r.totalOrders} pedido(s) • {r.periodLabel}</div>
                </div>
                <div className="font-bold">{formatCurrency(r.totalRevenue)}</div>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

function MonthCard({ group }: { group: ReturnType<typeof groupByMonth>[number] }) {
  const [open, setOpen] = useState(false);
  const { monthDate, reports: reps, totalRevenue, totalOrders, revenueByMethod } = group;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 cursor-pointer select-none" onClick={() => setOpen(v => !v)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <span className="text-primary font-black text-xl">{format(monthDate, "MM")}</span>
            </div>
            <div>
              <CardTitle className="text-base capitalize">{format(monthDate, "MMMM yyyy", { locale: ptBR })}</CardTitle>
              <CardDescription className="text-xs">{reps.length} fechamento(s) • {totalOrders} pedido(s)</CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-xl font-black text-primary">{formatCurrency(totalRevenue)}</div>
            {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </div>
        </div>
        <MethodBadges revenueByMethod={revenueByMethod} />
      </CardHeader>
      {open && (
        <CardContent className="pt-0">
          <div className="border-t border-border pt-3 space-y-1">
            {reps.map(r => (
              <div key={r.id} className="flex items-center justify-between text-sm py-2 border-b border-border/40 last:border-0">
                <div>
                  <div className="font-medium">{format(parseISO(r.date), "dd 'de' MMMM", { locale: ptBR })}</div>
                  <div className="text-xs text-muted-foreground">{r.periodLabel} • {r.totalOrders} pedido(s)</div>
                </div>
                <div className="font-bold">{formatCurrency(r.totalRevenue)}</div>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

function SummaryHeader({ reports }: { reports: DailyReport[] }) {
  const totalRevenue = reports.reduce((s, r) => s + r.totalRevenue, 0);
  const totalOrders = reports.reduce((s, r) => s + r.totalOrders, 0);
  const totalFechamentos = reports.length;
  const avgRevenue = totalFechamentos > 0 ? totalRevenue / totalFechamentos : 0;

  const allMethods: Record<string, number> = {};
  for (const r of reports) {
    for (const [m, v] of Object.entries(r.revenueByMethod)) {
      allMethods[m] = (allMethods[m] ?? 0) + v;
    }
  }

  const methodEntries = Object.entries(allMethods).filter(([, v]) => v > 0).slice(0, 2);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <TrendingUp className="w-3.5 h-3.5 text-primary" /> Receita Total
          </div>
          <div className="text-2xl font-black text-primary">{formatCurrency(totalRevenue)}</div>
          <div className="text-xs text-muted-foreground">{totalFechamentos} fechamento(s)</div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <BarChart3 className="w-3.5 h-3.5" /> Média por Fechamento
          </div>
          <div className="text-2xl font-black">{formatCurrency(avgRevenue)}</div>
          <div className="text-xs text-muted-foreground">{totalOrders} pedido(s) total</div>
        </CardContent>
      </Card>

      {methodEntries.map(([method, val]) => {
        const m = METHOD_LABELS[method];
        const Icon = m?.icon ?? Banknote;
        return (
          <Card key={method}>
            <CardContent className="p-4">
              <div className={`flex items-center gap-1.5 text-xs mb-1 ${m?.color ?? "text-muted-foreground"}`}>
                <Icon className="w-3.5 h-3.5" /> {m?.label ?? method}
              </div>
              <div className="text-2xl font-black">{formatCurrency(val)}</div>
              <div className="text-xs text-muted-foreground">
                {totalRevenue > 0 ? `${((val / totalRevenue) * 100).toFixed(1)}% do total` : "—"}
              </div>
            </CardContent>
          </Card>
        );
      })}

      {methodEntries.length < 2 && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
              <FileText className="w-3.5 h-3.5" /> Pedidos Totais
            </div>
            <div className="text-2xl font-black">{totalOrders}</div>
            <div className="text-xs text-muted-foreground">em {totalFechamentos} fechamento(s)</div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function AdminRelatorios() {
  const { data: reports = [], isLoading } = useDailyReports();
  const [view, setView] = useState<View>("diario");

  const weeklyGroups = useMemo(() => groupByWeek(reports), [reports]);
  const monthlyGroups = useMemo(() => groupByMonth(reports), [reports]);

  const hasData = reports.length > 0;

  return (
    <AdminLayout>
      <div className="flex justify-between items-center mb-6 gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold">Relatórios</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Histórico de fechamentos — últimos 12 meses</p>
        </div>
        {hasData && (
          <div className="flex gap-1.5 flex-wrap">
            {([
              { key: "diario" as const, label: "Diário", icon: Calendar },
              { key: "semanal" as const, label: "Semanal", icon: BarChart3 },
              { key: "mensal" as const, label: "Mensal", icon: FileText },
            ]).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium transition-colors border ${
                  view === key
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground">Carregando relatórios...</div>
      ) : !hasData ? (
        <Card>
          <CardContent className="text-center py-20">
            <BarChart3 className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <h3 className="text-lg font-semibold mb-1">Nenhum fechamento registrado</h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Os relatórios são gerados automaticamente ao realizar um <strong>Fechamento de Caixa</strong>. Após o primeiro fechamento, seus dados aparecerão aqui organizados por dia, semana e mês.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <SummaryHeader reports={reports} />

          {view === "diario" && (
            <div className="space-y-3">
              {reports.map((r, i) => (
                <DailyCard key={r.id} report={r} highlight={i === 0} />
              ))}
            </div>
          )}

          {view === "semanal" && (
            <div className="space-y-4">
              {weeklyGroups.map(group => (
                <WeekCard key={group.weekStart} group={group} />
              ))}
            </div>
          )}

          {view === "mensal" && (
            <div className="space-y-4">
              {monthlyGroups.map(group => (
                <MonthCard key={group.monthKey} group={group} />
              ))}
            </div>
          )}
        </>
      )}
    </AdminLayout>
  );
}
