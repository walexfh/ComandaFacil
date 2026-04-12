import { useEffect, useState } from "react";
import { MasterLayout } from "@/components/master-layout";
import { useMasterAuth } from "@/lib/master-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, CheckCircle, Clock, AlertTriangle, XCircle, TrendingUp, KeyRound, Bell, X } from "lucide-react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface DashboardStats {
  total: number;
  active: number;
  trial: number;
  blocked: number;
  expiringSoon: number;
  overdue: number;
}

interface TenantSummary {
  id: number;
  name: string;
  slug: string;
  status: string;
  monthlyFee: number;
  subscriptionExpiresAt: string | null;
  trialEndsAt: string | null;
  totalRevenue: number;
  createdAt: string;
}

interface PasswordRequest {
  id: number;
  tenantId: number;
  tenantName: string;
  tenantSlug: string;
  email: string;
  createdAt: string;
}

export default function MasterDashboard() {
  const { apiFetch } = useMasterAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [passwordRequests, setPasswordRequests] = useState<PasswordRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const [showResetDialog, setShowResetDialog] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<PasswordRequest | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      apiFetch<DashboardStats>("/api/master/dashboard"),
      apiFetch<TenantSummary[]>("/api/master/tenants"),
      apiFetch<PasswordRequest[]>("/api/master/password-requests"),
    ]).then(([s, t, pr]) => {
      setStats(s);
      setTenants(t);
      setPasswordRequests(pr);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { loadAll(); }, []);

  const dismissRequest = async (id: number) => {
    try {
      await apiFetch(`/api/master/password-requests/${id}/resolve`, { method: "PATCH" });
      setPasswordRequests(prev => prev.filter(r => r.id !== id));
      toast.success("Solicitação dispensada.");
    } catch {
      toast.error("Erro ao dispensar solicitação.");
    }
  };

  const handleResetPassword = async () => {
    if (!selectedRequest || newPassword.length < 6) return;
    setResetLoading(true);
    try {
      await apiFetch(`/api/master/tenants/${selectedRequest.tenantId}/admin-password`, {
        method: "PATCH",
        body: JSON.stringify({ password: newPassword }),
      });
      toast.success("Senha redefinida com sucesso! A solicitação foi resolvida.");
      setPasswordRequests(prev => prev.filter(r => r.id !== selectedRequest.id));
      setShowResetDialog(false);
      setSelectedRequest(null);
      setNewPassword("");
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao redefinir senha.");
    } finally {
      setResetLoading(false);
    }
  };

  const statusLabel: Record<string, { label: string; color: string }> = {
    active: { label: "Ativo", color: "text-green-500" },
    trial: { label: "Teste", color: "text-blue-500" },
    blocked: { label: "Bloqueado", color: "text-red-500" },
    overdue_blocked: { label: "Bloqueado", color: "text-red-500" },
    trial_expired: { label: "Teste expirado", color: "text-red-500" },
    overdue: { label: "Em atraso", color: "text-orange-500" },
    expiring_soon: { label: "Vencendo", color: "text-amber-500" },
  };

  const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const urgentTenants = tenants.filter(t =>
    ["blocked", "overdue_blocked", "trial_expired", "overdue", "expiring_soon"].includes(t.status)
  );

  return (
    <MasterLayout title="Dashboard">
      {loading ? (
        <div className="text-muted-foreground">Carregando...</div>
      ) : (
        <div className="space-y-6">
          {/* Stats cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                  <Building2 className="w-4 h-4" /> Total
                </div>
                <div className="text-3xl font-bold">{stats?.total ?? 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-green-500 text-sm mb-1">
                  <CheckCircle className="w-4 h-4" /> Ativos
                </div>
                <div className="text-3xl font-bold text-green-600">{stats?.active ?? 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-blue-500 text-sm mb-1">
                  <Clock className="w-4 h-4" /> Em Teste
                </div>
                <div className="text-3xl font-bold text-blue-600">{stats?.trial ?? 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-orange-500 text-sm mb-1">
                  <AlertTriangle className="w-4 h-4" /> Vencendo
                </div>
                <div className="text-3xl font-bold text-orange-600">
                  {(stats?.expiringSoon ?? 0) + (stats?.overdue ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-red-500 text-sm mb-1">
                  <XCircle className="w-4 h-4" /> Bloqueados
                </div>
                <div className="text-3xl font-bold text-red-600">{stats?.blocked ?? 0}</div>
              </CardContent>
            </Card>
          </div>

          {/* MRR summary */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Receita Mensal Recorrente (MRR)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary">
                {fmt(tenants.filter(t => t.status === "active").reduce((a, t) => a + t.monthlyFee, 0))}
              </div>
              <p className="text-muted-foreground text-sm mt-1">
                {tenants.filter(t => t.status === "active").length} restaurantes ativos
              </p>
            </CardContent>
          </Card>

          {/* Password reset requests */}
          {passwordRequests.length > 0 && (
            <div>
              <h2 className="font-bold text-lg mb-3 flex items-center gap-2">
                <Bell className="w-5 h-5 text-orange-500" />
                Solicitações de Recuperação de Senha
                <Badge className="bg-orange-500 text-white">{passwordRequests.length}</Badge>
              </h2>
              <div className="space-y-2">
                {passwordRequests.map(r => (
                  <div key={r.id} className="flex items-center justify-between bg-orange-50 border border-orange-200 rounded-lg px-4 py-3 gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-orange-900">{r.tenantName}</div>
                      <div className="text-sm text-orange-700">
                        {r.email} · <span className="font-mono text-xs">{r.tenantSlug}</span>
                      </div>
                      <div className="text-xs text-orange-500 mt-0.5">
                        {new Date(r.createdAt).toLocaleString("pt-BR")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        className="gap-1.5 bg-orange-600 hover:bg-orange-700 text-white h-8 text-xs"
                        onClick={() => {
                          setSelectedRequest(r);
                          setNewPassword("");
                          setShowResetDialog(true);
                        }}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Redefinir Senha
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => dismissRequest(r.id)}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Attention needed */}
          {urgentTenants.length > 0 && (
            <div>
              <h2 className="font-bold text-lg mb-3 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-orange-500" />
                Requer Atenção ({urgentTenants.length})
              </h2>
              <div className="space-y-2">
                {urgentTenants.map(t => {
                  const s = statusLabel[t.status] ?? { label: t.status, color: "text-muted-foreground" };
                  const expiry = t.subscriptionExpiresAt ?? t.trialEndsAt;
                  return (
                    <Link key={t.id} href={`/master/restaurantes/${t.id}`}>
                      <div className="flex items-center justify-between bg-card border border-border rounded-lg px-4 py-3 hover:border-primary/50 transition-colors cursor-pointer">
                        <div>
                          <div className="font-semibold">{t.name}</div>
                          <div className="text-sm text-muted-foreground">{t.slug}</div>
                        </div>
                        <div className="text-right">
                          <div className={`font-semibold text-sm ${s.color}`}>{s.label}</div>
                          {expiry && (
                            <div className="text-xs text-muted-foreground">
                              {new Date(expiry).toLocaleDateString("pt-BR")}
                            </div>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recent restaurants */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-lg">Todos os Restaurantes</h2>
              <Link href="/master/restaurantes">
                <span className="text-primary text-sm hover:underline cursor-pointer">Ver todos →</span>
              </Link>
            </div>
            <div className="space-y-2">
              {tenants.slice(0, 5).map(t => {
                const s = statusLabel[t.status] ?? { label: t.status, color: "text-muted-foreground" };
                return (
                  <Link key={t.id} href={`/master/restaurantes/${t.id}`}>
                    <div className="flex items-center justify-between bg-card border border-border rounded-lg px-4 py-3 hover:border-primary/50 transition-colors cursor-pointer">
                      <div>
                        <div className="font-semibold">{t.name}</div>
                        <div className="text-sm text-muted-foreground">{t.slug} · desde {new Date(t.createdAt).toLocaleDateString("pt-BR")}</div>
                      </div>
                      <div className="text-right">
                        <div className={`font-semibold text-sm ${s.color}`}>{s.label}</div>
                        <div className="text-sm text-muted-foreground">{fmt(t.monthlyFee)}/mês</div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Reset password from dashboard dialog */}
      <Dialog open={showResetDialog} onOpenChange={open => { if (!open) { setShowResetDialog(false); setSelectedRequest(null); setNewPassword(""); } }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-orange-500" />
              Redefinir Senha — {selectedRequest?.tenantName}
            </DialogTitle>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4">
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 text-sm">
                <p className="text-orange-800">Solicitação de <strong>{selectedRequest.email}</strong></p>
                <p className="text-orange-600 text-xs mt-1">
                  {new Date(selectedRequest.createdAt).toLocaleString("pt-BR")}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Nova senha para o admin</Label>
                <Input
                  type="text"
                  placeholder="Mínimo 6 caracteres"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  minLength={6}
                />
              </div>
              <Button
                className="w-full"
                disabled={resetLoading || newPassword.length < 6}
                onClick={handleResetPassword}
              >
                {resetLoading ? "Salvando..." : "Redefinir e Resolver Solicitação"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MasterLayout>
  );
}
