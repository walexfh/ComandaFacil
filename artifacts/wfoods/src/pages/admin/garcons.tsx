import { AdminLayout } from "@/components/admin-layout";
import { useListWaiters, useCreateWaiter, useDeleteWaiter } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, User, Percent, TrendingUp, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { getListWaitersQueryKey } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL ?? "/";

function authHeaders() {
  const token = localStorage.getItem("wfoods_token");
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

type WaiterFeeEntry = {
  waiterId: number;
  waiterName: string;
  totalSold: number;
  serviceFee: number;
};

type ServiceFeeReport = {
  waiters: WaiterFeeEntry[];
  grandTotalSold: number;
  grandServiceFee: number;
};

function useServiceFeeReport() {
  return useQuery<ServiceFeeReport>({
    queryKey: ["waiters-service-fee-report"],
    queryFn: async () => {
      const res = await fetch(`${BASE}api/waiters/service-fee-report`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    refetchInterval: 30_000,
  });
}

export default function AdminGarcons() {
  const { data: waiters, isLoading } = useListWaiters();
  const createWaiter = useCreateWaiter();
  const deleteWaiter = useDeleteWaiter();
  const queryClient = useQueryClient();
  const { data: feeReport, isLoading: feeLoading } = useServiceFeeReport();

  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const handleCreate = () => {
    if (!newName || !newPassword) {
      toast.error("Nome e senha são obrigatórios");
      return;
    }
    createWaiter.mutate(
      { data: { name: newName, password: newPassword } },
      {
        onSuccess: () => {
          toast.success("Garçom cadastrado");
          setNewName("");
          setNewPassword("");
          queryClient.invalidateQueries({ queryKey: getListWaitersQueryKey() });
        },
        onError: () => toast.error("Erro ao cadastrar garçom"),
      }
    );
  };

  const handleDelete = (id: number) => {
    if (!confirm("Tem certeza que deseja excluir este garçom?")) return;
    deleteWaiter.mutate(
      { waiterId: id },
      {
        onSuccess: () => {
          toast.success("Garçom excluído");
          queryClient.invalidateQueries({ queryKey: getListWaitersQueryKey() });
        },
        onError: () => toast.error("Erro ao excluir garçom"),
      }
    );
  };

  return (
    <AdminLayout>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Garçons</h1>
      </div>

      <Tabs defaultValue="gerenciar">
        <TabsList className="mb-6">
          <TabsTrigger value="gerenciar" className="gap-2">
            <Users className="w-4 h-4" /> Gerenciar
          </TabsTrigger>
          <TabsTrigger value="taxa" className="gap-2">
            <Percent className="w-4 h-4" /> Taxa de Serviço (10%)
          </TabsTrigger>
        </TabsList>

        {/* ── ABA GERENCIAR ─────────────────────────────────────────── */}
        <TabsContent value="gerenciar">
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>Adicionar Garçom</CardTitle>
              <CardDescription>Cadastre um novo garçom para acessar a comanda.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-4 items-end">
                <div className="space-y-2 w-full sm:w-auto flex-1">
                  <Label htmlFor="name">Nome do Garçom</Label>
                  <Input
                    id="name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ex: João Silva"
                  />
                </div>
                <div className="space-y-2 w-full sm:w-auto">
                  <Label htmlFor="password">Senha de Acesso</Label>
                  <Input
                    id="password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <Button onClick={handleCreate} disabled={createWaiter.isPending} className="w-full sm:w-auto">
                  <Plus className="w-4 h-4 mr-2" />
                  Cadastrar
                </Button>
              </div>
            </CardContent>
          </Card>

          {isLoading ? (
            <div className="text-muted-foreground">Carregando...</div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {waiters?.map((waiter) => (
                <Card key={waiter.id} className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold">{waiter.name}</div>
                      <div className="text-xs text-muted-foreground">ID: {waiter.id}</div>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive/90 hover:bg-destructive/10"
                    onClick={() => handleDelete(waiter.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </Card>
              ))}
              {(!waiters || waiters.length === 0) && (
                <div className="col-span-full text-center py-12 text-muted-foreground">
                  Nenhum garçom cadastrado.
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* ── ABA TAXA DE SERVIÇO ───────────────────────────────────── */}
        <TabsContent value="taxa">
          <p className="text-sm text-muted-foreground mb-6">
            Cálculo baseado nos itens lançados por cada garçom em pedidos de mesa finalizados
            (pedidos de retirada e delivery não entram no cálculo).
          </p>

          {/* Totalizador geral */}
          <div className="grid gap-4 sm:grid-cols-2 mb-8">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-600">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">Total vendido (mesas)</div>
                    <div className="text-2xl font-bold">
                      {feeLoading ? "..." : formatCurrency(feeReport?.grandTotalSold ?? 0)}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-primary/40 bg-primary/5">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                    <Percent className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">Receita total de 10% (mesas)</div>
                    <div className="text-2xl font-bold text-primary">
                      {feeLoading ? "..." : formatCurrency(feeReport?.grandServiceFee ?? 0)}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Relatório por garçom */}
          <Card>
            <CardHeader>
              <CardTitle>10% por Garçom</CardTitle>
              <CardDescription>
                Taxa de serviço calculada sobre os itens que cada garçom lançou individualmente.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {feeLoading ? (
                <div className="text-muted-foreground py-8 text-center">Carregando...</div>
              ) : !feeReport?.waiters.length ? (
                <div className="text-muted-foreground py-8 text-center">
                  Nenhum pedido de mesa finalizado encontrado.
                </div>
              ) : (
                <div className="space-y-0 divide-y divide-border">
                  {/* Header */}
                  <div className="grid grid-cols-4 text-xs font-semibold text-muted-foreground uppercase tracking-wide pb-2">
                    <span>Garçom</span>
                    <span className="text-right">Itens vendidos</span>
                    <span className="text-right">Valor dos itens</span>
                    <span className="text-right">Taxa 10%</span>
                  </div>

                  {feeReport.waiters.map((entry, i) => {
                    const pct = feeReport.grandTotalSold > 0
                      ? (entry.totalSold / feeReport.grandTotalSold) * 100
                      : 0;

                    return (
                      <div key={entry.waiterId} className="grid grid-cols-4 items-center py-3 gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                            {i + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{entry.waiterName}</div>
                            <div className="w-full bg-muted rounded-full h-1.5 mt-1">
                              <div
                                className="bg-primary h-1.5 rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <Badge variant="outline" className="text-xs">
                            {pct.toFixed(1)}% do total
                          </Badge>
                        </div>
                        <div className="text-right font-medium text-sm">
                          {formatCurrency(entry.totalSold)}
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-primary text-base">
                            {formatCurrency(entry.serviceFee)}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* Linha de total */}
                  <div className="grid grid-cols-4 items-center pt-3 gap-2 font-semibold">
                    <span className="text-sm">TOTAL</span>
                    <span />
                    <div className="text-right text-sm">{formatCurrency(feeReport.grandTotalSold)}</div>
                    <div className="text-right text-primary">{formatCurrency(feeReport.grandServiceFee)}</div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
