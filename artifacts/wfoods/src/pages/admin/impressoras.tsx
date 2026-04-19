import { AdminLayout } from "@/components/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Printer, Copy, CheckCheck, ExternalLink, Info, Plus, Pencil, Trash2, X, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

type PrinterConfig = {
  id: number;
  tenantId: number;
  key: string;
  label: string;
  emoji: string;
  isDefault: boolean;
  createdAt: string;
};

const EMOJI_OPTIONS = ["🖨️", "🍳", "🍺", "🧾", "🍕", "🥗", "🍰", "🍹", "🔥", "❄️", "📦", "🎯", "⭐"];

const COLORS = [
  "text-orange-400 border-orange-500/30 bg-orange-500/5",
  "text-blue-400 border-blue-500/30 bg-blue-500/5",
  "text-green-400 border-green-500/30 bg-green-500/5",
  "text-purple-400 border-purple-500/30 bg-purple-500/5",
  "text-red-400 border-red-500/30 bg-red-500/5",
  "text-yellow-400 border-yellow-500/30 bg-yellow-500/5",
  "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
  "text-pink-400 border-pink-500/30 bg-pink-500/5",
];

function colorForKey(key: string) {
  if (key === "cozinha") return COLORS[0];
  if (key === "bar") return COLORS[1];
  if (key === "caixa") return COLORS[2];
  let hash = 0;
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) & 0xffffffff;
  return COLORS[Math.abs(hash) % COLORS.length];
}

function usePrinters(token: string | null) {
  return useQuery<PrinterConfig[]>({
    queryKey: ["printers"],
    queryFn: async () => {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/printers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch printers");
      return res.json();
    },
    enabled: !!token,
  });
}

export default function AdminImpressoras() {
  const { user, token } = useAuth();
  const queryClient = useQueryClient();
  const { data: printers = [], isLoading } = usePrinters(token);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newEmoji, setNewEmoji] = useState("🖨️");
  const [editLabel, setEditLabel] = useState("");
  const [editEmoji, setEditEmoji] = useState("🖨️");

  const getStationUrl = (key: string) => {
    const base = window.location.origin + import.meta.env.BASE_URL;
    return `${base}print-station?sector=${key}&slug=${user?.tenantSlug ?? ""}`;
  };

  const handleCopy = async (key: string) => {
    await navigator.clipboard.writeText(getStationUrl(key));
    setCopiedKey(key);
    toast.success("Link copiado!");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleOpen = (key: string) => window.open(getStationUrl(key), "_blank");

  const addMutation = useMutation({
    mutationFn: async () => {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/printers`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ label: newLabel, emoji: newEmoji }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Erro ao criar impressora");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["printers"] });
      toast.success("Impressora adicionada!");
      setAddOpen(false);
      setNewLabel("");
      setNewEmoji("🖨️");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const editMutation = useMutation({
    mutationFn: async (id: number) => {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/printers/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ label: editLabel, emoji: editEmoji }),
      });
      if (!res.ok) throw new Error("Erro ao atualizar");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["printers"] });
      toast.success("Impressora atualizada!");
      setEditingId(null);
    },
    onError: () => toast.error("Erro ao atualizar impressora"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/printers/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Erro ao excluir");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["printers"] });
      toast.success("Impressora removida!");
    },
    onError: () => toast.error("Erro ao remover impressora"),
  });

  const startEdit = (p: PrinterConfig) => {
    setEditingId(p.id);
    setEditLabel(p.label);
    setEditEmoji(p.emoji);
  };

  const confirmDelete = (p: PrinterConfig) => {
    if (!confirm(`Remover a impressora "${p.label}"? Produtos com esse setor não serão mais enviados para nenhuma impressora.`)) return;
    deleteMutation.mutate(p.id);
  };

  return (
    <AdminLayout>
      <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Printer className="w-7 h-7" />
            Impressoras
          </h1>
          <p className="text-muted-foreground mt-1">
            Configure impressoras de destino para cada setor do seu estabelecimento.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)} className="gap-2">
          <Plus className="w-4 h-4" />
          Nova Impressora
        </Button>
      </div>

      <Card className="mb-6 border-primary/20 bg-primary/5">
        <CardContent className="p-4 flex gap-3">
          <Info className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">Como funciona</p>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
              <li>Configure o <strong className="text-foreground">setor de impressão</strong> em cada produto (Cardápio → editar produto)</li>
              <li>Abra o <strong className="text-foreground">link da estação</strong> abaixo no computador conectado à impressora de cada setor</li>
              <li>Quando um garçom fizer um pedido, a <strong className="text-foreground">impressão acontece automaticamente</strong> naquela estação</li>
              <li>Deixe a aba sempre aberta — ela funciona em tempo real via conexão direta com o sistema</li>
            </ol>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando impressoras...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {printers.map((printer) => {
            const color = colorForKey(printer.key);
            const isEditing = editingId === printer.id;
            return (
              <Card key={printer.id} className={`border ${color} overflow-hidden`}>
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between">
                    {isEditing ? (
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <button
                          className="text-2xl cursor-pointer"
                          title="Clique para alterar"
                          onClick={() => {
                            const idx = EMOJI_OPTIONS.indexOf(editEmoji);
                            setEditEmoji(EMOJI_OPTIONS[(idx + 1) % EMOJI_OPTIONS.length]);
                          }}
                        >
                          {editEmoji}
                        </button>
                        <Input
                          value={editLabel}
                          onChange={e => setEditLabel(e.target.value)}
                          className="h-8 text-sm font-semibold"
                          autoFocus
                          onKeyDown={e => {
                            if (e.key === "Enter") editMutation.mutate(printer.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{printer.emoji}</span>
                        <CardTitle className="text-lg">{printer.label}</CardTitle>
                      </div>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      {isEditing ? (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-green-500 hover:text-green-400"
                            onClick={() => editMutation.mutate(printer.id)}
                            disabled={editMutation.isPending}
                          >
                            <Check className="w-4 h-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => setEditingId(null)}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => startEdit(printer)}
                            title="Renomear"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          {!printer.isDefault && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => confirmDelete(printer)}
                              title="Remover"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {!isEditing && (
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="text-xs font-mono">{printer.key}</Badge>
                      {printer.isDefault && <Badge variant="outline" className="text-xs">Padrão</Badge>}
                    </div>
                  )}
                  {isEditing && (
                    <div className="mt-2">
                      <p className="text-xs text-muted-foreground mb-1">Clique no emoji para trocar:</p>
                      <div className="flex flex-wrap gap-1">
                        {EMOJI_OPTIONS.map(e => (
                          <button
                            key={e}
                            onClick={() => setEditEmoji(e)}
                            className={`text-lg p-1 rounded transition-colors ${editEmoji === e ? "bg-primary/20" : "hover:bg-muted"}`}
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </CardHeader>
                {!isEditing && (
                  <CardContent className="p-5 pt-0 space-y-3">
                    <div className="rounded-md bg-muted p-2 text-xs font-mono text-muted-foreground break-all">
                      {getStationUrl(printer.key)}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-1.5"
                        onClick={() => handleCopy(printer.key)}
                      >
                        {copiedKey === printer.key ? (
                          <><CheckCheck className="w-3.5 h-3.5 text-green-500" /> Copiado!</>
                        ) : (
                          <><Copy className="w-3.5 h-3.5" /> Copiar Link</>
                        )}
                      </Button>
                      <Button size="sm" className="gap-1.5" onClick={() => handleOpen(printer.key)}>
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir
                      </Button>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card className="mt-6">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base">Dicas de configuração</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0 grid md:grid-cols-2 gap-4 text-sm text-muted-foreground">
          <div>
            <p className="font-medium text-foreground mb-1">🔌 Impressora USB direta (recomendado)</p>
            <p>Na estação de impressão, clique em <strong className="text-foreground">Conectar USB</strong> e selecione a impressora. Os pedidos são enviados diretamente via protocolo ESC/POS. Funciona no Chrome e Edge.</p>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">🖨️ Impressão via navegador (alternativa)</p>
            <p>Se não usar USB direta, a estação imprime via diálogo do navegador. Configure a impressora como padrão no sistema operacional.</p>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">💻 Dispositivo dedicado</p>
            <p>Use um tablet ou computador fixo para cada setor. Deixe o navegador em tela cheia e desative o protetor de tela para não perder nenhum pedido.</p>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">➕ Setor personalizado</p>
            <p>Clique em <strong className="text-foreground">Nova Impressora</strong> para criar setores personalizados (ex: Saladas, Doceria, Porções). Depois vincule produtos a esse setor no Cardápio.</p>
          </div>
        </CardContent>
      </Card>

      {/* Add Printer Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Nova Impressora</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome do setor</Label>
              <Input
                placeholder="Ex: Saladas, Porções, Doceria..."
                value={newLabel}
                onChange={e => setNewLabel(e.target.value)}
                onKeyDown={e => e.key === "Enter" && newLabel.trim() && addMutation.mutate()}
              />
              <p className="text-xs text-muted-foreground">A chave interna será gerada automaticamente.</p>
            </div>
            <div className="space-y-2">
              <Label>Ícone</Label>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_OPTIONS.map(e => (
                  <button
                    key={e}
                    onClick={() => setNewEmoji(e)}
                    className={`text-xl p-1.5 rounded-lg transition-colors border-2 ${newEmoji === e ? "border-primary bg-primary/10" : "border-transparent hover:bg-muted"}`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 p-3 rounded-lg bg-muted">
              <span className="text-2xl">{newEmoji}</span>
              <span className="font-semibold">{newLabel || "Nome do setor"}</span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => addMutation.mutate()}
              disabled={!newLabel.trim() || addMutation.isPending}
            >
              {addMutation.isPending ? "Criando..." : "Criar Impressora"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
