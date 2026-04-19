import { AdminLayout } from "@/components/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Printer, Info, Pencil, X, Check, Wifi, WifiOff, FlaskConical, Loader2
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

type PrinterConfig = {
  id: number;
  key: string;
  label: string;
  emoji: string;
  isDefault: boolean;
  ipAddress: string | null;
  port: number | null;
};

const EMOJI_OPTIONS = ["🍳", "🍺", "🧾", "🥗", "🍟", "🖨️", "🍕", "🍰", "🍹", "🔥", "❄️", "📦", "⭐", "🎯"];

const COLORS = [
  "text-orange-400 border-orange-500/30 bg-orange-500/5",
  "text-blue-400 border-blue-500/30 bg-blue-500/5",
  "text-green-400 border-green-500/30 bg-green-500/5",
  "text-purple-400 border-purple-500/30 bg-purple-500/5",
  "text-yellow-400 border-yellow-500/30 bg-yellow-500/5",
  "text-red-400 border-red-500/30 bg-red-500/5",
  "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
  "text-pink-400 border-pink-500/30 bg-pink-500/5",
];

const KEY_COLORS: Record<string, string> = {
  cozinha: COLORS[0],
  bar: COLORS[1],
  caixa: COLORS[2],
  saladas: COLORS[3],
  porcoes: COLORS[4],
};

function colorForKey(key: string) {
  if (KEY_COLORS[key]) return KEY_COLORS[key];
  let hash = 0;
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) & 0xffffffff;
  return COLORS[Math.abs(hash) % COLORS.length];
}

function getToken() {
  return localStorage.getItem("wfoods_token");
}

function getBase() {
  return import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
}

function authHeader() {
  return { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" };
}

function usePrinters() {
  return useQuery<PrinterConfig[]>({
    queryKey: ["printers"],
    queryFn: async () => {
      const res = await fetch(`${getBase()}/api/printers`, { headers: authHeader() });
      if (!res.ok) throw new Error("Falha ao carregar impressoras");
      return res.json();
    },
  });
}

export default function AdminImpressoras() {
  const queryClient = useQueryClient();
  const { data: printers = [], isLoading } = usePrinters();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editEmoji, setEditEmoji] = useState("🖨️");
  const [editIp, setEditIp] = useState("");
  const [editPort, setEditPort] = useState("9100");
  const [testingId, setTestingId] = useState<number | null>(null);

  const editMutation = useMutation({
    mutationFn: async ({ id, label, emoji, ipAddress, port }: {
      id: number; label: string; emoji: string; ipAddress: string; port: string;
    }) => {
      const res = await fetch(`${getBase()}/api/printers/${id}`, {
        method: "PUT",
        headers: authHeader(),
        body: JSON.stringify({ label, emoji, ipAddress: ipAddress || null, port: parseInt(port) || 9100 }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Erro ao salvar");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["printers"] });
      toast.success("Impressora atualizada!");
      setEditingId(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const testMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${getBase()}/api/printers/${id}/test`, {
        method: "POST",
        headers: authHeader(),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Falha no teste");
      return body;
    },
    onSuccess: (data) => toast.success(data.message ?? "Teste enviado!"),
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => setTestingId(null),
  });

  const startEdit = (p: PrinterConfig) => {
    setEditingId(p.id);
    setEditLabel(p.label);
    setEditEmoji(p.emoji);
    setEditIp(p.ipAddress ?? "");
    setEditPort(String(p.port ?? 9100));
  };

  const cancelEdit = () => setEditingId(null);

  const confirmEdit = (id: number) => {
    if (!editLabel.trim()) { toast.error("O nome não pode ficar vazio"); return; }
    editMutation.mutate({ id, label: editLabel.trim(), emoji: editEmoji, ipAddress: editIp, port: editPort });
  };

  const handleTest = (p: PrinterConfig) => {
    if (!p.ipAddress) { toast.error("Configure o IP da impressora antes de testar"); return; }
    setTestingId(p.id);
    testMutation.mutate(p.id);
  };

  return (
    <AdminLayout>
      <div className="mb-6">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Printer className="w-7 h-7" />
          Impressoras
        </h1>
        <p className="text-muted-foreground mt-1">
          Configure o IP e porta de cada impressora térmica de rede. A impressão é automática via TCP.
        </p>
      </div>

      <Card className="mb-6 border-primary/20 bg-primary/5">
        <CardContent className="p-4 flex gap-3">
          <Info className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">Como funciona a impressão direta</p>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
              <li>Configure o <strong className="text-foreground">setor de impressão</strong> em cada produto (Cardápio → editar produto)</li>
              <li>Informe o <strong className="text-foreground">IP de rede</strong> de cada impressora térmica (ex: 192.168.0.120) e a porta (padrão: 9100)</li>
              <li>Quando um garçom fizer um pedido, o servidor envia o cupom <strong className="text-foreground">diretamente via TCP</strong> — sem navegador, sem clique manual</li>
              <li>Use o botão <strong className="text-foreground">Testar</strong> para verificar a conexão com a impressora</li>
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
            const configured = !!printer.ipAddress;

            return (
              <Card key={printer.id} className={`border overflow-hidden ${color}`}>
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    {isEditing ? (
                      <div className="flex flex-col gap-2 flex-1">
                        <div className="flex flex-wrap gap-1">
                          {EMOJI_OPTIONS.map(e => (
                            <button
                              key={e}
                              onClick={() => setEditEmoji(e)}
                              className={`text-lg p-1 rounded-md transition-colors border ${
                                editEmoji === e ? "border-primary bg-primary/20" : "border-transparent hover:bg-muted"
                              }`}
                            >
                              {e}
                            </button>
                          ))}
                        </div>
                        <Input
                          value={editLabel}
                          onChange={e => setEditLabel(e.target.value)}
                          className="h-9 text-sm font-semibold"
                          autoFocus
                          placeholder="Nome do setor..."
                          onKeyDown={e => {
                            if (e.key === "Enter") confirmEdit(printer.id);
                            if (e.key === "Escape") cancelEdit();
                          }}
                        />
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-2xl flex-shrink-0">{printer.emoji}</span>
                          <CardTitle className="text-lg truncate">{printer.label}</CardTitle>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 flex-shrink-0"
                          onClick={() => startEdit(printer)}
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="text-xs font-mono">{printer.key}</Badge>
                      {configured ? (
                        <Badge className="text-xs gap-1 bg-green-500/20 text-green-700 border-green-500/30 hover:bg-green-500/20">
                          <Wifi className="w-3 h-3" /> Configurada
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs gap-1 text-muted-foreground">
                          <WifiOff className="w-3 h-3" /> Sem IP
                        </Badge>
                      )}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="p-5 pt-0 space-y-3">
                  {isEditing ? (
                    <>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">IP da Impressora</Label>
                        <Input
                          value={editIp}
                          onChange={e => setEditIp(e.target.value)}
                          placeholder="192.168.0.120"
                          className="h-8 text-sm font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Porta TCP</Label>
                        <Input
                          value={editPort}
                          onChange={e => setEditPort(e.target.value)}
                          placeholder="9100"
                          className="h-8 text-sm font-mono"
                          type="number"
                          min={1}
                          max={65535}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1 gap-1.5 h-8 text-xs"
                          onClick={() => confirmEdit(printer.id)}
                          disabled={editMutation.isPending}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {editMutation.isPending ? "Salvando..." : "Salvar"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 h-8 text-xs"
                          onClick={cancelEdit}
                        >
                          <X className="w-3.5 h-3.5" />
                          Cancelar
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-md bg-muted/60 p-3 space-y-1 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Endereço IP</span>
                          <span className="font-mono font-semibold text-sm">
                            {printer.ipAddress ?? <span className="text-muted-foreground italic">não definido</span>}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Porta TCP</span>
                          <span className="font-mono font-semibold text-sm">{printer.port ?? 9100}</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 gap-1.5"
                          onClick={() => startEdit(printer)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Configurar IP
                        </Button>
                        <Button
                          size="sm"
                          className="gap-1.5"
                          variant={configured ? "default" : "secondary"}
                          disabled={!configured || testingId === printer.id}
                          onClick={() => handleTest(printer)}
                          title={!configured ? "Configure o IP primeiro" : "Enviar cupom de teste"}
                        >
                          {testingId === printer.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FlaskConical className="w-3.5 h-3.5" />
                          )}
                          Testar
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="mt-6">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base">Configuração de rede</CardTitle>
          <CardDescription>Como encontrar o IP da impressora e configurar a rede local</CardDescription>
        </CardHeader>
        <CardContent className="p-5 pt-0 grid md:grid-cols-2 gap-4 text-sm text-muted-foreground">
          <div>
            <p className="font-medium text-foreground mb-1">🔎 Encontrando o IP da impressora</p>
            <p>Acesse o menu da impressora e imprima uma página de configuração de rede — o IP fixo estará listado. Alternativamente, configure um IP fixo no roteador pelo MAC address da impressora.</p>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">📡 Porta padrão (9100)</p>
            <p>A maioria das impressoras térmicas de rede (Epson, Bixolon, Daruma, Elgin) usa a porta 9100 para impressão RAW. Verifique o manual se a conexão falhar.</p>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">🌐 Mesma rede local</p>
            <p>O servidor deve estar na mesma rede local (LAN/Wi-Fi) que as impressoras. Impressão remota via internet não é suportada sem VPN.</p>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">✏️ Renomeando setores</p>
            <p>Clique no <strong className="text-foreground">ícone de lápis</strong> para alterar o nome, emoji, IP e porta de cada impressora. A chave interna (em cinza) permanece a mesma para manter os pedidos vinculados.</p>
          </div>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
