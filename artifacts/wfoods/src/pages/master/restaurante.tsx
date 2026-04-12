import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { MasterLayout } from "@/components/master-layout";
import { useMasterAuth } from "@/lib/master-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  ShoppingCart, TrendingUp, Lock, Unlock,
  CreditCard, FlaskConical, DollarSign, AlertTriangle, CheckCircle, Pencil,
  KeyRound, Eye, EyeOff, Copy, CheckCheck, Mail, Bell, X, Save
} from "lucide-react";

interface PendingReset {
  id: number;
  email: string;
  tenantSlug: string;
  createdAt: string;
}

interface TenantDetail {
  id: number;
  name: string;
  slug: string;
  email: string | null;
  adminPassword: string | null;
  phone: string | null;
  cnpj: string | null;
  address: string | null;
  status: string;
  rawStatus: string;
  monthlyFee: number;
  subscriptionExpiresAt: string | null;
  trialEndsAt: string | null;
  lastPaymentAt: string | null;
  blockReason: string | null;
  createdAt: string;
  totalOrders: number;
  totalRevenue: number;
  monthlyRevenue: Record<string, number>;
  pendingResets: PendingReset[];
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  active: { label: "Ativo", color: "text-green-500", icon: CheckCircle },
  trial: { label: "Em Teste", color: "text-blue-500", icon: FlaskConical },
  expiring_soon: { label: "Vencendo em Breve", color: "text-amber-500", icon: AlertTriangle },
  overdue: { label: "Em Atraso", color: "text-orange-500", icon: AlertTriangle },
  blocked: { label: "Bloqueado", color: "text-red-500", icon: Lock },
  overdue_blocked: { label: "Bloqueado (inadimplente)", color: "text-red-500", icon: Lock },
  trial_expired: { label: "Teste Expirado", color: "text-red-500", icon: Lock },
};

export default function MasterRestaurante() {
  const { id } = useParams<{ id: string }>();
  const { apiFetch } = useMasterAuth();
  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [showPayment, setShowPayment] = useState(false);
  const [showTrial, setShowTrial] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [showFee, setShowFee] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showEditEmail, setShowEditEmail] = useState(false);

  const [paymentMonths, setPaymentMonths] = useState(1);
  const [trialDays, setTrialDays] = useState(14);
  const [blockReason, setBlockReason] = useState("");
  const [newFee, setNewFee] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [editForm, setEditForm] = useState({ name: "", slug: "", phone: "", cnpj: "", address: "" });

  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = async (text: string, field: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success("Copiado!");
    setTimeout(() => setCopiedField(null), 2000);
  };

  const load = () => {
    setLoading(true);
    apiFetch<TenantDetail>(`/api/master/tenants/${id}`)
      .then(t => {
        setTenant(t);
        setNewFee(String(t.monthlyFee));
        setNewAdminEmail(t.email ?? "");
        setEditForm({
          name: t.name,
          slug: t.slug,
          phone: t.phone ?? "",
          cnpj: t.cnpj ?? "",
          address: t.address ?? "",
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [id]);

  const action = async (fn: () => Promise<any>, successMsg: string) => {
    setActionLoading(true);
    try {
      await fn();
      toast.success(successMsg);
      load();
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao executar ação");
    } finally {
      setActionLoading(false);
    }
  };

  const dismissReset = async (resetId: number) => {
    try {
      await apiFetch(`/api/master/password-requests/${resetId}/resolve`, { method: "PATCH" });
      toast.success("Solicitação dispensada.");
      load();
    } catch {
      toast.error("Erro ao dispensar solicitação.");
    }
  };

  const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  if (loading || !tenant) {
    return <MasterLayout title="Restaurante"><div className="text-muted-foreground">Carregando...</div></MasterLayout>;
  }

  const status = STATUS_CONFIG[tenant.status] ?? { label: tenant.status, color: "text-muted-foreground", icon: CheckCircle };
  const StatusIcon = status.icon;
  const isBlocked = ["blocked", "overdue_blocked", "trial_expired"].includes(tenant.status);

  const months = Object.entries(tenant.monthlyRevenue).sort().slice(-6);

  return (
    <MasterLayout title={tenant.name}>
      <div className="space-y-6 max-w-4xl">
        {/* Header card */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">{tenant.name}</h2>
                <div className="text-muted-foreground">/{tenant.slug}</div>
                {tenant.email && <div className="text-sm mt-1">{tenant.email}</div>}
                {tenant.phone && <div className="text-sm">{tenant.phone}</div>}
                {tenant.address && <div className="text-sm text-muted-foreground">{tenant.address}</div>}
                <div className="text-xs text-muted-foreground mt-2">
                  Cliente desde {new Date(tenant.createdAt).toLocaleDateString("pt-BR")}
                </div>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setShowEdit(true)}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </Button>
                <div className={`flex items-center gap-1.5 font-semibold ${status.color}`}>
                  <StatusIcon className="w-4 h-4" />
                  {status.label}
                </div>
                {tenant.blockReason && (
                  <div className="text-xs text-destructive max-w-[200px] text-right">{tenant.blockReason}</div>
                )}
                {(tenant.subscriptionExpiresAt || tenant.trialEndsAt) && (
                  <div className="text-sm text-muted-foreground">
                    {tenant.trialEndsAt
                      ? `Teste até ${new Date(tenant.trialEndsAt).toLocaleDateString("pt-BR")}`
                      : `Vence em ${new Date(tenant.subscriptionExpiresAt!).toLocaleDateString("pt-BR")}`
                    }
                  </div>
                )}
                {tenant.lastPaymentAt && (
                  <div className="text-xs text-muted-foreground">
                    Último pag.: {new Date(tenant.lastPaymentAt).toLocaleDateString("pt-BR")}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Pending password reset requests */}
        {tenant.pendingResets.length > 0 && (
          <Card className="border-orange-400/40 bg-orange-50/50">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2 text-orange-700">
                <Bell className="w-4 h-4" />
                Solicitações de Recuperação de Senha
                <Badge className="bg-orange-500 text-white text-xs">{tenant.pendingResets.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {tenant.pendingResets.map(r => (
                <div key={r.id} className="flex items-center justify-between bg-white rounded-lg border border-orange-200 px-3 py-2.5 gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-orange-800 truncate">{r.email}</div>
                    <div className="text-xs text-orange-600">
                      Solicitado em {new Date(r.createdAt).toLocaleString("pt-BR")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      className="gap-1.5 bg-orange-600 hover:bg-orange-700 text-white h-8 text-xs"
                      onClick={() => { setNewAdminPassword(""); setShowResetPassword(true); }}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Redefinir
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => dismissReset(r.id)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-4 text-center">
              <ShoppingCart className="w-5 h-5 text-muted-foreground mx-auto mb-1" />
              <div className="text-2xl font-bold">{tenant.totalOrders}</div>
              <div className="text-xs text-muted-foreground">Pedidos</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 text-center">
              <TrendingUp className="w-5 h-5 text-muted-foreground mx-auto mb-1" />
              <div className="text-xl font-bold">{fmt(tenant.totalRevenue)}</div>
              <div className="text-xs text-muted-foreground">Faturamento</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 text-center">
              <DollarSign className="w-5 h-5 text-muted-foreground mx-auto mb-1" />
              <div className="text-xl font-bold">{fmt(tenant.monthlyFee)}</div>
              <div className="text-xs text-muted-foreground">Mensalidade</div>
            </CardContent>
          </Card>
        </div>

        {/* Monthly revenue */}
        {months.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Faturamento por Mês (últimos 6)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {months.map(([month, revenue]) => {
                  const [y, m] = month.split("-");
                  const label = new Date(Number(y), Number(m) - 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
                  const maxRev = Math.max(...months.map(([, v]) => v), 1);
                  return (
                    <div key={month} className="flex items-center gap-3">
                      <div className="w-28 text-xs text-muted-foreground capitalize">{label}</div>
                      <div className="flex-1 h-6 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${(revenue / maxRev) * 100}%` }}
                        />
                      </div>
                      <div className="text-sm font-medium w-24 text-right">{fmt(revenue)}</div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Admin Credentials */}
        <Card className="border-amber-500/20 bg-amber-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-500" />
              Credenciais de Acesso do Admin
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              {/* Email */}
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">E-mail</p>
                {showEditEmail ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="email"
                      value={newAdminEmail}
                      onChange={e => setNewAdminEmail(e.target.value)}
                      className="h-8 text-sm font-mono"
                      autoFocus
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0 text-green-600"
                      disabled={actionLoading || !newAdminEmail.includes("@")}
                      onClick={() => {
                        action(
                          () => apiFetch(`/api/master/tenants/${id}/admin-email`, {
                            method: "PATCH",
                            body: JSON.stringify({ email: newAdminEmail }),
                          }),
                          "E-mail atualizado com sucesso!"
                        );
                        setShowEditEmail(false);
                      }}
                    >
                      <Save className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0"
                      onClick={() => { setShowEditEmail(false); setNewAdminEmail(tenant.email ?? ""); }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-sm bg-muted rounded px-2 py-1.5 font-mono">
                      {tenant.email ?? "—"}
                    </code>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0"
                      onClick={() => { setNewAdminEmail(tenant.email ?? ""); setShowEditEmail(true); }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    {tenant.email && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0"
                        onClick={() => copyToClipboard(tenant.email!, "email")}
                      >
                        {copiedField === "email" ? <CheckCheck className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Password */}
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Senha</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-sm bg-muted rounded px-2 py-1.5 font-mono">
                    {tenant.adminPassword
                      ? showPassword ? tenant.adminPassword : "••••••••"
                      : <span className="text-muted-foreground italic text-xs">Não disponível</span>}
                  </code>
                  {tenant.adminPassword && (
                    <>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0"
                        onClick={() => setShowPassword(v => !v)}
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0"
                        onClick={() => copyToClipboard(tenant.adminPassword!, "password")}
                      >
                        {copiedField === "password" ? <CheckCheck className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-muted-foreground">
                Slug: <code className="bg-muted rounded px-1 font-mono">{tenant.slug}</code>
              </p>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-amber-600 border-amber-500/40 hover:bg-amber-500/10"
                onClick={() => { setNewAdminPassword(""); setShowResetPassword(true); }}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Redefinir Senha
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Gerenciamento</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Button
                variant="outline"
                className="gap-2 h-auto py-3 flex-col"
                onClick={() => setShowPayment(true)}
              >
                <CreditCard className="w-5 h-5 text-green-500" />
                <span className="text-xs">Registrar Pagamento</span>
              </Button>

              <Button
                variant="outline"
                className="gap-2 h-auto py-3 flex-col"
                onClick={() => setShowTrial(true)}
              >
                <FlaskConical className="w-5 h-5 text-blue-500" />
                <span className="text-xs">Período de Teste</span>
              </Button>

              <Button
                variant="outline"
                className="gap-2 h-auto py-3 flex-col"
                onClick={() => setShowFee(true)}
              >
                <DollarSign className="w-5 h-5 text-primary" />
                <span className="text-xs">Alterar Mensalidade</span>
              </Button>

              {isBlocked ? (
                <Button
                  variant="outline"
                  className="gap-2 h-auto py-3 flex-col text-green-500 border-green-500/30 hover:bg-green-500/10"
                  disabled={actionLoading}
                  onClick={() => action(
                    () => apiFetch(`/api/master/tenants/${id}/unblock`, { method: "PATCH" }),
                    "Restaurante desbloqueado!"
                  )}
                >
                  <Unlock className="w-5 h-5" />
                  <span className="text-xs">Desbloquear</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="gap-2 h-auto py-3 flex-col text-destructive border-destructive/30 hover:bg-destructive/10"
                  onClick={() => setShowBlock(true)}
                >
                  <Lock className="w-5 h-5" />
                  <span className="text-xs">Bloquear</span>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payment dialog */}
      <Dialog open={showPayment} onOpenChange={setShowPayment}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><CreditCard className="w-4 h-4 text-green-500" /> Registrar Pagamento</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Mensalidade: <strong>{fmt(tenant.monthlyFee)}</strong><br />
              Registrar pagamento estende a assinatura por período escolhido.
            </p>
            <div className="space-y-2">
              <Label>Meses de assinatura</Label>
              <div className="flex gap-2">
                {[1, 3, 6, 12].map(m => (
                  <button
                    key={m}
                    onClick={() => setPaymentMonths(m)}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${paymentMonths === m ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/50"}`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 text-sm">
              Valor total: <strong>{fmt(tenant.monthlyFee * paymentMonths)}</strong>
            </div>
            <Button className="w-full" disabled={actionLoading} onClick={() => {
              action(
                () => apiFetch(`/api/master/tenants/${id}/payment`, { method: "POST", body: JSON.stringify({ months: paymentMonths }) }),
                `Pagamento registrado — assinatura extendida por ${paymentMonths} mês(es)!`
              );
              setShowPayment(false);
            }}>
              Confirmar Pagamento
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Trial dialog */}
      <Dialog open={showTrial} onOpenChange={setShowTrial}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><FlaskConical className="w-4 h-4 text-blue-500" /> Período de Teste</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Define um período de teste gratuito para o restaurante.</p>
            <div className="space-y-2">
              <Label>Dias de teste</Label>
              <div className="flex gap-2">
                {[7, 14, 30].map(d => (
                  <button
                    key={d}
                    onClick={() => setTrialDays(d)}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${trialDays === d ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/50"}`}
                  >
                    {d} dias
                  </button>
                ))}
              </div>
            </div>
            <Button className="w-full" disabled={actionLoading} onClick={() => {
              action(
                () => apiFetch(`/api/master/tenants/${id}/trial`, { method: "POST", body: JSON.stringify({ days: trialDays }) }),
                `Período de teste de ${trialDays} dias ativado!`
              );
              setShowTrial(false);
            }}>
              Ativar Período de Teste
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Block dialog */}
      <Dialog open={showBlock} onOpenChange={setShowBlock}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-destructive"><Lock className="w-4 h-4" /> Bloquear Restaurante</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">O restaurante perderá acesso ao sistema. Garçons e admins não conseguirão entrar.</p>
            <div className="space-y-2">
              <Label>Motivo do bloqueio</Label>
              <Input
                placeholder="Ex: Inadimplência, suspensão temporária..."
                value={blockReason}
                onChange={e => setBlockReason(e.target.value)}
              />
            </div>
            <Button variant="destructive" className="w-full" disabled={actionLoading || !blockReason} onClick={() => {
              action(
                () => apiFetch(`/api/master/tenants/${id}/block`, { method: "PATCH", body: JSON.stringify({ reason: blockReason }) }),
                "Restaurante bloqueado."
              );
              setShowBlock(false);
              setBlockReason("");
            }}>
              Confirmar Bloqueio
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Fee dialog */}
      <Dialog open={showFee} onOpenChange={setShowFee}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><DollarSign className="w-4 h-4 text-primary" /> Alterar Mensalidade</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nova mensalidade (R$)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={newFee}
                onChange={e => setNewFee(e.target.value)}
              />
            </div>
            <Button className="w-full" disabled={actionLoading} onClick={() => {
              action(
                () => apiFetch(`/api/master/tenants/${id}/fee`, { method: "PATCH", body: JSON.stringify({ monthlyFee: parseFloat(newFee) }) }),
                "Mensalidade atualizada!"
              );
              setShowFee(false);
            }}>
              Salvar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Admin Password dialog */}
      <Dialog open={showResetPassword} onOpenChange={setShowResetPassword}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-500" />
              Redefinir Senha do Admin
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Define uma nova senha para o acesso administrativo de <strong>{tenant.name}</strong>.
            </p>
            <div className="space-y-2">
              <Label>Nova senha</Label>
              <Input
                type="text"
                placeholder="Mínimo 6 caracteres"
                value={newAdminPassword}
                onChange={e => setNewAdminPassword(e.target.value)}
                minLength={6}
              />
            </div>
            <Button
              className="w-full"
              disabled={actionLoading || newAdminPassword.length < 6}
              onClick={() => {
                action(
                  () => apiFetch(`/api/master/tenants/${id}/admin-password`, {
                    method: "PATCH",
                    body: JSON.stringify({ password: newAdminPassword }),
                  }),
                  "Senha do admin redefinida com sucesso!"
                );
                setShowResetPassword(false);
              }}
            >
              Redefinir Senha
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit restaurant info dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="w-4 h-4" />
              Editar Restaurante
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome do Restaurante</Label>
              <Input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Identificador (slug)</Label>
              <div className="flex items-center gap-1">
                <span className="text-muted-foreground text-sm shrink-0">/menu/</span>
                <Input
                  value={editForm.slug}
                  onChange={e => setEditForm(f => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Telefone</Label>
              <Input value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>CNPJ</Label>
              <Input value={editForm.cnpj} onChange={e => setEditForm(f => ({ ...f, cnpj: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Endereço</Label>
              <Input value={editForm.address} onChange={e => setEditForm(f => ({ ...f, address: e.target.value }))} />
            </div>
            <Button
              className="w-full"
              disabled={actionLoading || !editForm.name || !editForm.slug}
              onClick={() => {
                action(
                  () => apiFetch(`/api/master/tenants/${id}/info`, {
                    method: "PATCH",
                    body: JSON.stringify(editForm),
                  }),
                  "Dados do restaurante atualizados!"
                );
                setShowEdit(false);
              }}
            >
              Salvar Alterações
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </MasterLayout>
  );
}
