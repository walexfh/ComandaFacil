import { useState, useMemo, useRef } from "react";
import { AdminLayout } from "@/components/admin-layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatCurrency } from "@/lib/utils";
import {
  Plus, Search, Phone, MapPin, User, Package, Printer,
  CheckCircle2, Bike, ChefHat, Clock, CreditCard, Banknote,
  Smartphone, Minus, ShoppingCart, Star, X, History, ChevronDown, ChevronUp
} from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/";

function authHeaders() {
  const token = localStorage.getItem("wfoods_token");
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}api/${path}`, { headers: authHeaders(), ...opts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

type OrderHistoryItem = {
  productName: string; quantity: number; unitPrice: number;
};

type OrderHistoryEntry = {
  id: number; orderId: number; total: number; deliveryFee?: number | null;
  paymentMethod?: string | null; createdAt: string; items: OrderHistoryItem[];
};

type DeliveryCustomer = {
  id: number; tenantId: number; name: string; phone: string;
  address: string; complement?: string | null; neighborhood?: string | null;
  city?: string | null; notes?: string | null; orderCount: number;
  orderHistory?: OrderHistoryEntry[];
};

type DeliveryOrderItem = {
  id: number; productId: number; productName: string;
  quantity: number; unitPrice: number; notes?: string;
};

type DeliveryOrder = {
  id: number; status: string; total: number; deliveryFee?: number | null;
  deliveryAddress: string; customerName: string; customerPhone?: string | null;
  deliveryCustomerId?: number | null; createdAt: string;
  items: DeliveryOrderItem[]; customer?: DeliveryCustomer | null;
};

type Product = {
  id: number; name: string; price: number | string; categoryId?: number | null;
  available?: boolean; categoryName?: string;
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  novo: { label: "Novo", color: "bg-blue-500/15 text-blue-600 border-blue-500/30", icon: Clock },
  preparando: { label: "Preparando", color: "bg-amber-500/15 text-amber-600 border-amber-500/30", icon: ChefHat },
  pronto: { label: "Pronto", color: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30", icon: CheckCircle2 },
  saiu_para_entrega: { label: "Saiu p/ Entrega", color: "bg-purple-500/15 text-purple-600 border-purple-500/30", icon: Bike },
  finalizado: { label: "Finalizado", color: "bg-gray-500/15 text-gray-500 border-gray-500/30", icon: CheckCircle2 },
};

const STATUS_NEXT: Record<string, string> = {
  novo: "preparando",
  preparando: "pronto",
  pronto: "saiu_para_entrega",
};

const PAYMENT_METHODS = [
  { value: "dinheiro", label: "Dinheiro", icon: Banknote },
  { value: "pix", label: "Pix", icon: Smartphone },
  { value: "cartao", label: "Cartão", icon: CreditCard },
];

// ─── Customer History Section ──────────────────────────────────────────────────

const METHOD_LABELS_SHORT: Record<string, string> = {
  dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão",
};

function CustomerOrderHistory({ history }: { history: OrderHistoryEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!history || history.length === 0) return null;

  return (
    <div className="mt-2">
      <button
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        onClick={(e) => { e.stopPropagation(); setExpanded(v => !v); }}
      >
        <History className="w-3 h-3" />
        Histórico de pedidos ({history.length})
        {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </button>

      {expanded && (
        <div className="mt-2 space-y-2">
          {history.map((entry, i) => (
            <div key={entry.id} className="bg-muted/50 rounded-lg p-2 text-xs border border-border/60">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-muted-foreground">
                  {i === 0 ? "Último pedido" : i === 1 ? "Penúltimo" : "Anterior"}
                  {" — "}{format(new Date(entry.createdAt), "dd/MM/yy 'às' HH:mm", { locale: ptBR })}
                </span>
                <span className="font-bold text-foreground">{formatCurrency(entry.total)}</span>
              </div>
              <div className="space-y-0.5 text-muted-foreground">
                {entry.items.map((item, j) => (
                  <div key={j}>{item.quantity}x {item.productName}</div>
                ))}
              </div>
              {entry.paymentMethod && (
                <div className="mt-1 text-muted-foreground/70">
                  {METHOD_LABELS_SHORT[entry.paymentMethod] ?? entry.paymentMethod}
                  {entry.deliveryFee ? ` · Taxa: ${formatCurrency(entry.deliveryFee)}` : ""}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Print Receipt ─────────────────────────────────────────────────────────────

function DeliveryReceipt({
  order, tenantName, onClose
}: {
  order: DeliveryOrder; tenantName: string; onClose: () => void;
}) {
  const now = format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  const subtotal = order.total - (order.deliveryFee ?? 0);
  const orderNum = String(order.id).padStart(4, "0");
  const orderCount = order.customer?.orderCount ?? 0;

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #delivery-receipt, #delivery-receipt * { visibility: visible !important; }
          #delivery-receipt {
            position: fixed !important; top: 0 !important; left: 0 !important;
            width: 80mm !important; font-family: monospace !important;
            font-size: 12px !important; color: #000 !important; background: #fff !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print flex justify-between items-center mb-4">
        <h3 className="font-bold text-lg">Nota de Entrega #{orderNum}</h3>
        <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
      </div>

      <div id="delivery-receipt" className="bg-white text-black font-mono text-sm border rounded-lg p-4 max-w-xs mx-auto">
        {/* Header */}
        <div className="text-center border-b border-dashed border-gray-400 pb-2 mb-2">
          <div className="font-black text-base">{tenantName}</div>
          <div className="text-xs">PEDIDO DE DELIVERY</div>
          <div className="text-xs">#{orderNum} — {now}</div>
        </div>

        {/* Customer */}
        <div className="border-b border-dashed border-gray-400 pb-2 mb-2">
          <div className="font-bold text-xs mb-1">▶ DADOS DO CLIENTE</div>
          <div className="text-xs"><span className="font-semibold">Nome:</span> {order.customerName}</div>
          <div className="text-xs"><span className="font-semibold">Tel:</span> {order.customerPhone ?? order.customer?.phone ?? "—"}</div>
          {orderCount > 0 && (
            <div className="text-xs font-bold mt-0.5">★ {orderCount + 1}° pedido do cliente</div>
          )}
        </div>

        {/* Address */}
        <div className="border-b border-dashed border-gray-400 pb-2 mb-2">
          <div className="font-bold text-xs mb-1">▶ ENDEREÇO DE ENTREGA</div>
          <div className="text-xs">{order.deliveryAddress}</div>
          {order.customer?.complement && <div className="text-xs">Compl.: {order.customer.complement}</div>}
          {order.customer?.neighborhood && <div className="text-xs">Bairro: {order.customer.neighborhood}</div>}
          {order.customer?.city && <div className="text-xs">Cidade: {order.customer.city}</div>}
        </div>

        {/* Items */}
        <div className="border-b border-dashed border-gray-400 pb-2 mb-2">
          <div className="font-bold text-xs mb-1">▶ ITENS</div>
          {order.items.map((item, i) => (
            <div key={i} className="flex justify-between text-xs">
              <span>{item.quantity}x {item.productName}</span>
              <span>{formatCurrency(item.unitPrice * item.quantity)}</span>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div className="text-xs space-y-0.5 mb-2">
          <div className="flex justify-between"><span>Subtotal:</span><span>{formatCurrency(subtotal)}</span></div>
          <div className="flex justify-between"><span>Taxa de entrega:</span><span>{formatCurrency(order.deliveryFee ?? 0)}</span></div>
          <div className="flex justify-between font-black text-sm border-t border-gray-400 pt-1 mt-1">
            <span>TOTAL:</span><span>{formatCurrency(order.total)}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-xs border-t border-dashed border-gray-400 pt-2">
          <div className="font-bold">Obrigado pela preferência!</div>
          <div>WFoods — ComandaFácil</div>
        </div>
      </div>

      <div className="no-print flex gap-2 mt-4 justify-end">
        <Button variant="outline" onClick={onClose}>Fechar</Button>
        <Button onClick={() => window.print()} className="gap-2">
          <Printer className="w-4 h-4" /> Imprimir
        </Button>
      </div>
    </>
  );
}

// ─── Order Card ────────────────────────────────────────────────────────────────

function OrderCard({
  order, tenantName, onStatusChange, onFinalize, onPrint
}: {
  order: DeliveryOrder; tenantName: string;
  onStatusChange: (id: number, status: string) => void;
  onFinalize: (order: DeliveryOrder) => void;
  onPrint: (order: DeliveryOrder) => void;
}) {
  const cfg = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.novo;
  const StatusIcon = cfg.icon;
  const nextStatus = STATUS_NEXT[order.status];
  const nextCfg = nextStatus ? STATUS_CONFIG[nextStatus] : null;
  const subtotal = order.total - (order.deliveryFee ?? 0);
  const orderCount = order.customer?.orderCount ?? 0;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-muted/30 border-b border-border">
          <div className="flex items-center gap-2">
            <span className="font-black text-sm">#{String(order.id).padStart(4, "0")}</span>
            <Badge variant="outline" className={`text-xs gap-1 ${cfg.color}`}>
              <StatusIcon className="w-3 h-3" />
              {cfg.label}
            </Badge>
            {orderCount > 0 && (
              <Badge variant="outline" className="text-xs gap-1 bg-amber-500/10 text-amber-600 border-amber-500/30">
                <Star className="w-3 h-3" />
                {orderCount + 1}° pedido
              </Badge>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {format(new Date(order.createdAt), "HH:mm", { locale: ptBR })}
          </span>
        </div>

        <div className="p-4 space-y-3">
          {/* Customer */}
          <div className="flex items-start gap-2">
            <User className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-semibold text-sm">{order.customerName}</div>
              <div className="text-xs text-muted-foreground">{order.customerPhone ?? order.customer?.phone}</div>
            </div>
          </div>

          {/* Address */}
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <div>{order.deliveryAddress}</div>
              {order.customer?.complement && <div className="text-xs text-muted-foreground">Compl: {order.customer.complement}</div>}
              {order.customer?.neighborhood && <div className="text-xs text-muted-foreground">Bairro: {order.customer.neighborhood}</div>}
            </div>
          </div>

          {/* Items */}
          <div className="flex items-start gap-2">
            <Package className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
            <div className="text-sm flex-1">
              {order.items.map((item, i) => (
                <div key={i} className="flex justify-between">
                  <span>{item.quantity}x {item.productName}</span>
                  <span className="text-muted-foreground">{formatCurrency(item.unitPrice * item.quantity)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          <div className="bg-muted/40 rounded-lg px-3 py-2 text-sm space-y-1">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span><span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Taxa de entrega</span><span>{formatCurrency(order.deliveryFee ?? 0)}</span>
            </div>
            <div className="flex justify-between font-bold border-t border-border pt-1">
              <span>Total</span><span>{formatCurrency(order.total)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onPrint(order)}>
              <Printer className="w-3.5 h-3.5" /> Imprimir
            </Button>
            {nextCfg && nextStatus && (
              <Button size="sm" className="gap-1.5 flex-1" onClick={() => onStatusChange(order.id, nextStatus)}>
                <nextCfg.icon className="w-3.5 h-3.5" />
                {nextCfg.label}
              </Button>
            )}
            {order.status === "saiu_para_entrega" && (
              <Button size="sm" className="gap-1.5 flex-1 bg-emerald-600 hover:bg-emerald-700" onClick={() => onFinalize(order)}>
                <CheckCircle2 className="w-3.5 h-3.5" /> Finalizar
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── New Order Dialog ──────────────────────────────────────────────────────────

type CartItem = { productId: number; productName: string; unitPrice: number; quantity: number; notes: string };

function NewOrderDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const [step, setStep] = useState<"customer" | "items" | "confirm">("customer");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<DeliveryCustomer | null>(null);
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "", address: "", complement: "", neighborhood: "", city: "", notes: "" });
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("dinheiro");
  const [productSearch, setProductSearch] = useState("");
  const qc = useQueryClient();

  const { data: searchResults = [] } = useQuery<DeliveryCustomer[]>({
    queryKey: ["delivery-customer-search", customerSearch],
    queryFn: () => customerSearch.length >= 2
      ? apiFetch(`delivery/customers/search?q=${encodeURIComponent(customerSearch)}`)
      : Promise.resolve([]),
    enabled: customerSearch.length >= 2,
  });

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["products-for-delivery"],
    queryFn: () => apiFetch("products"),
  });

  const filteredProducts = useMemo(() => {
    const q = productSearch.toLowerCase();
    return (products as Product[]).filter(p => {
      const avail = (p as { available?: boolean }).available !== false;
      return avail && (q === "" || p.name.toLowerCase().includes(q));
    });
  }, [products, productSearch]);

  const createCustomerMut = useMutation({
    mutationFn: (data: typeof newCustomer) => apiFetch("delivery/customers", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data: DeliveryCustomer) => { setSelectedCustomer(data); setStep("items"); },
    onError: () => toast.error("Erro ao cadastrar cliente"),
  });

  const createOrderMut = useMutation({
    mutationFn: (data: object) => apiFetch("delivery/orders", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      toast.success("Pedido de delivery criado!");
      qc.invalidateQueries({ queryKey: ["delivery-orders"] });
      onSuccess();
      handleClose();
    },
    onError: () => toast.error("Erro ao criar pedido"),
  });

  const handleClose = () => {
    setStep("customer");
    setCustomerSearch("");
    setSelectedCustomer(null);
    setNewCustomer({ name: "", phone: "", address: "", complement: "", neighborhood: "", city: "", notes: "" });
    setIsNewCustomer(false);
    setCart([]);
    setDeliveryFee("0");
    setPaymentMethod("dinheiro");
    setProductSearch("");
    onClose();
  };

  const addToCart = (product: Product) => {
    setCart(prev => {
      const idx = prev.findIndex(i => i.productId === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { productId: product.id, productName: product.name, unitPrice: parseFloat(String(product.price)), quantity: 1, notes: "" }];
    });
  };

  const removeFromCart = (productId: number) => {
    setCart(prev => {
      const idx = prev.findIndex(i => i.productId === productId);
      if (idx < 0) return prev;
      if (prev[idx].quantity === 1) return prev.filter(i => i.productId !== productId);
      const next = [...prev]; next[idx] = { ...next[idx], quantity: next[idx].quantity - 1 };
      return next;
    });
  };

  const cartQty = (productId: number) => cart.find(i => i.productId === productId)?.quantity ?? 0;
  const fee = parseFloat(deliveryFee) || 0;
  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const total = subtotal + fee;

  const handleNextFromCustomer = () => {
    if (isNewCustomer) {
      if (!newCustomer.name || !newCustomer.phone || !newCustomer.address) {
        toast.error("Nome, telefone e endereço são obrigatórios");
        return;
      }
      createCustomerMut.mutate(newCustomer);
    } else if (selectedCustomer) {
      setStep("items");
    } else {
      toast.error("Selecione ou cadastre um cliente");
    }
  };

  const handleSubmit = () => {
    if (!selectedCustomer) return;
    if (cart.length === 0) { toast.error("Adicione pelo menos um item"); return; }
    createOrderMut.mutate({
      customerId: selectedCustomer.id,
      deliveryAddress: selectedCustomer.address,
      deliveryFee: fee,
      paymentMethod,
      items: cart.map(i => ({ productId: i.productId, quantity: i.quantity, notes: i.notes })),
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 pt-5 pb-3 flex-shrink-0 border-b border-border">
          <DialogTitle className="flex items-center gap-2">
            <Bike className="w-5 h-5 text-primary" />
            Novo Pedido de Delivery
          </DialogTitle>
          <div className="flex gap-1 mt-2">
            {(["customer", "items", "confirm"] as const).map((s, i) => (
              <div key={s} className={`h-1 flex-1 rounded-full transition-colors ${step === s || (step === "confirm" && i < 2) || (step === "items" && i < 1) ? "bg-primary" : "bg-border"}`} />
            ))}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          {/* Step 1: Customer */}
          {step === "customer" && (
            <div className="px-6 py-4 space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por telefone ou nome..."
                  value={customerSearch}
                  onChange={e => { setCustomerSearch(e.target.value); setSelectedCustomer(null); setIsNewCustomer(false); }}
                  className="pl-9"
                />
              </div>

              {searchResults.length > 0 && !selectedCustomer && (
                <div className="space-y-2">
                  {searchResults.map(c => (
                    <div
                      key={c.id}
                      className="border border-border rounded-lg p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                      onClick={() => { setSelectedCustomer(c); setCustomerSearch(c.phone); setIsNewCustomer(false); }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-sm">{c.name}</div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {c.phone}
                          </div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" /> {c.address}
                          </div>
                          <CustomerOrderHistory history={c.orderHistory ?? []} />
                        </div>
                        {c.orderCount > 0 && (
                          <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-600 border-amber-500/30 flex-shrink-0">
                            <Star className="w-3 h-3 mr-1" />{c.orderCount} pedidos
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedCustomer && (
                <div className="border border-primary/40 rounded-lg p-3 bg-primary/5">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold">{selectedCustomer.name}</div>
                      <div className="text-sm text-muted-foreground"><Phone className="w-3 h-3 inline mr-1" />{selectedCustomer.phone}</div>
                      <div className="text-sm text-muted-foreground"><MapPin className="w-3 h-3 inline mr-1" />{selectedCustomer.address}</div>
                      {selectedCustomer.complement && <div className="text-xs text-muted-foreground">Compl: {selectedCustomer.complement}</div>}
                      {selectedCustomer.neighborhood && <div className="text-xs text-muted-foreground">Bairro: {selectedCustomer.neighborhood}</div>}
                      {selectedCustomer.orderCount > 0 && (
                        <div className="text-xs text-amber-600 font-semibold mt-1">
                          <Star className="w-3 h-3 inline mr-1" />Cliente fiel — {selectedCustomer.orderCount} pedido{selectedCustomer.orderCount !== 1 ? "s" : ""} anteriores
                        </div>
                      )}
                      <CustomerOrderHistory history={selectedCustomer.orderHistory ?? []} />
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => { setSelectedCustomer(null); setCustomerSearch(""); }}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              {!selectedCustomer && !isNewCustomer && customerSearch.length >= 2 && searchResults.length === 0 && (
                <Button variant="outline" className="w-full gap-2" onClick={() => { setIsNewCustomer(true); setNewCustomer(prev => ({ ...prev, phone: customerSearch })); }}>
                  <Plus className="w-4 h-4" /> Cadastrar novo cliente
                </Button>
              )}

              {isNewCustomer && !selectedCustomer && (
                <div className="space-y-3 border border-border rounded-lg p-4">
                  <div className="font-semibold text-sm flex items-center gap-2">
                    <User className="w-4 h-4 text-primary" /> Novo Cliente
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <Label className="text-xs">Nome *</Label>
                      <Input placeholder="Nome completo" value={newCustomer.name} onChange={e => setNewCustomer(p => ({ ...p, name: e.target.value }))} className="mt-1 h-9" />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Telefone *</Label>
                      <Input placeholder="(11) 99999-9999" value={newCustomer.phone} onChange={e => setNewCustomer(p => ({ ...p, phone: e.target.value }))} className="mt-1 h-9" />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Endereço *</Label>
                      <Input placeholder="Rua, número" value={newCustomer.address} onChange={e => setNewCustomer(p => ({ ...p, address: e.target.value }))} className="mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-xs">Complemento</Label>
                      <Input placeholder="Apto, casa..." value={newCustomer.complement} onChange={e => setNewCustomer(p => ({ ...p, complement: e.target.value }))} className="mt-1 h-9" />
                    </div>
                    <div>
                      <Label className="text-xs">Bairro</Label>
                      <Input placeholder="Bairro" value={newCustomer.neighborhood} onChange={e => setNewCustomer(p => ({ ...p, neighborhood: e.target.value }))} className="mt-1 h-9" />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Cidade</Label>
                      <Input placeholder="Cidade" value={newCustomer.city} onChange={e => setNewCustomer(p => ({ ...p, city: e.target.value }))} className="mt-1 h-9" />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Observações (opcional)</Label>
                      <Input placeholder="Ex: Deixar na portaria" value={newCustomer.notes} onChange={e => setNewCustomer(p => ({ ...p, notes: e.target.value }))} className="mt-1 h-9" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Items */}
          {step === "items" && (
            <div className="px-6 py-4 space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Buscar produto..." value={productSearch} onChange={e => setProductSearch(e.target.value)} className="pl-9" />
              </div>

              {/* Cart summary */}
              {cart.length > 0 && (
                <div className="bg-primary/5 border border-primary/30 rounded-lg p-3">
                  <div className="flex items-center gap-2 font-semibold text-sm text-primary mb-1.5">
                    <ShoppingCart className="w-4 h-4" /> Carrinho ({cart.reduce((s, i) => s + i.quantity, 0)} itens)
                  </div>
                  <div className="space-y-1">
                    {cart.map(item => (
                      <div key={item.productId} className="flex justify-between text-sm">
                        <span>{item.quantity}x {item.productName}</span>
                        <span className="font-medium">{formatCurrency(item.unitPrice * item.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between font-bold text-sm border-t border-primary/20 pt-1.5 mt-1.5">
                    <span>Subtotal</span><span>{formatCurrency(subtotal)}</span>
                  </div>
                </div>
              )}

              {/* Product list */}
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {filteredProducts.map(product => {
                  const qty = cartQty(product.id);
                  return (
                    <div key={product.id} className="flex items-center justify-between border border-border rounded-lg px-3 py-2">
                      <div>
                        <div className="text-sm font-medium">{product.name}</div>
                        <div className="text-xs text-muted-foreground">{formatCurrency(parseFloat(String(product.price)))}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {qty > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <Button size="icon" variant="outline" className="w-7 h-7" onClick={() => removeFromCart(product.id)}>
                              <Minus className="w-3 h-3" />
                            </Button>
                            <span className="w-5 text-center font-bold text-sm">{qty}</span>
                            <Button size="icon" variant="outline" className="w-7 h-7" onClick={() => addToCart(product)}>
                              <Plus className="w-3 h-3" />
                            </Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" className="gap-1 h-7" onClick={() => addToCart(product)}>
                            <Plus className="w-3 h-3" /> Add
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: Confirm */}
          {step === "confirm" && selectedCustomer && (
            <div className="px-6 py-4 space-y-4">
              {/* Customer summary */}
              <div className="border border-border rounded-lg p-3 space-y-1">
                <div className="font-semibold text-sm flex items-center gap-1.5"><User className="w-4 h-4 text-primary" /> Cliente</div>
                <div className="text-sm">{selectedCustomer.name}</div>
                <div className="text-xs text-muted-foreground">{selectedCustomer.phone}</div>
                <div className="text-xs text-muted-foreground">{selectedCustomer.address}</div>
                {selectedCustomer.complement && <div className="text-xs text-muted-foreground">{selectedCustomer.complement}</div>}
                {selectedCustomer.neighborhood && <div className="text-xs text-muted-foreground">Bairro: {selectedCustomer.neighborhood}</div>}
              </div>

              {/* Items */}
              <div className="border border-border rounded-lg p-3 space-y-1">
                <div className="font-semibold text-sm flex items-center gap-1.5"><Package className="w-4 h-4 text-primary" /> Itens</div>
                {cart.map(item => (
                  <div key={item.productId} className="flex justify-between text-sm">
                    <span>{item.quantity}x {item.productName}</span>
                    <span>{formatCurrency(item.unitPrice * item.quantity)}</span>
                  </div>
                ))}
                <Separator />
                <div className="space-y-1">
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Subtotal</span><span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground flex-1">Taxa de entrega (R$)</span>
                    <Input
                      type="number" min="0" step="0.50" value={deliveryFee}
                      onChange={e => setDeliveryFee(e.target.value)}
                      className="w-24 h-8 text-sm"
                    />
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Total</span><span>{formatCurrency(total)}</span>
                  </div>
                </div>
              </div>

              {/* Payment method */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Forma de Pagamento</Label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHODS.map(m => (
                    <button
                      key={m.value}
                      onClick={() => setPaymentMethod(m.value)}
                      className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-medium transition-colors ${paymentMethod === m.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
                    >
                      <m.icon className="w-5 h-5" />
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-4 flex-shrink-0 border-t border-border">
          {step === "customer" && (
            <div className="flex gap-2 w-full">
              <Button variant="outline" onClick={handleClose} className="flex-1">Cancelar</Button>
              <Button onClick={handleNextFromCustomer} className="flex-1" disabled={createCustomerMut.isPending}>
                {createCustomerMut.isPending ? "Salvando..." : "Próximo →"}
              </Button>
            </div>
          )}
          {step === "items" && (
            <div className="flex gap-2 w-full">
              <Button variant="outline" onClick={() => setStep("customer")} className="flex-1">← Voltar</Button>
              <Button onClick={() => { if (cart.length === 0) { toast.error("Adicione itens"); return; } setStep("confirm"); }} className="flex-1" disabled={cart.length === 0}>
                Confirmar →
              </Button>
            </div>
          )}
          {step === "confirm" && (
            <div className="flex gap-2 w-full">
              <Button variant="outline" onClick={() => setStep("items")} className="flex-1">← Voltar</Button>
              <Button onClick={handleSubmit} className="flex-1" disabled={createOrderMut.isPending}>
                {createOrderMut.isPending ? "Criando..." : "Criar Pedido"}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Finalize Dialog ───────────────────────────────────────────────────────────

function FinalizeDialog({ order, open, onClose }: { order: DeliveryOrder | null; open: boolean; onClose: () => void }) {
  const [method, setMethod] = useState("dinheiro");
  const qc = useQueryClient();

  const finalizeMut = useMutation({
    mutationFn: ({ orderId, method }: { orderId: number; method: string }) =>
      apiFetch(`delivery/orders/${orderId}/finalize`, { method: "POST", body: JSON.stringify({ method }) }),
    onSuccess: () => {
      toast.success("Pedido finalizado!");
      qc.invalidateQueries({ queryKey: ["delivery-orders"] });
      onClose();
    },
    onError: () => toast.error("Erro ao finalizar pedido"),
  });

  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            Finalizar Entrega #{String(order.id).padStart(4, "0")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="text-sm text-muted-foreground">
            Cliente: <span className="font-semibold text-foreground">{order.customerName}</span>
            {order.customer?.orderCount !== undefined && order.customer.orderCount > 0 && (
              <div className="text-amber-600 text-xs mt-1">
                <Star className="w-3 h-3 inline mr-1" />
                {order.customer.orderCount + 1}° pedido deste cliente
              </div>
            )}
          </div>
          <div className="text-lg font-bold">Total: {formatCurrency(order.total)}</div>
          <div className="space-y-2">
            <Label className="text-sm font-semibold">Forma de Pagamento</Label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map(m => (
                <button
                  key={m.value}
                  onClick={() => setMethod(m.value)}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-medium transition-colors ${method === m.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
                >
                  <m.icon className="w-5 h-5" />
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700"
            onClick={() => finalizeMut.mutate({ orderId: order.id, method })}
            disabled={finalizeMut.isPending}
          >
            {finalizeMut.isPending ? "Finalizando..." : "Confirmar Entrega"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function AdminDelivery() {
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [printOrder, setPrintOrder] = useState<DeliveryOrder | null>(null);
  const [finalizeOrder, setFinalizeOrder] = useState<DeliveryOrder | null>(null);
  const qc = useQueryClient();

  const { data: orders = [], isLoading } = useQuery<DeliveryOrder[]>({
    queryKey: ["delivery-orders"],
    queryFn: () => apiFetch("delivery/orders"),
    refetchInterval: 20000,
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiFetch(`delivery/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => {
      toast.success("Status atualizado!");
      qc.invalidateQueries({ queryKey: ["delivery-orders"] });
    },
    onError: () => toast.error("Erro ao atualizar status"),
  });

  const activeOrders = orders.filter(o => o.status !== "finalizado" && o.status !== "cancelado");
  const finishedOrders = orders.filter(o => o.status === "finalizado");

  const tenantName = useMemo(() => {
    const token = localStorage.getItem("wfoods_token");
    if (!token) return "Restaurante";
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      return payload.tenantName ?? "Restaurante";
    } catch {
      return "Restaurante";
    }
  }, []);

  return (
    <AdminLayout>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black flex items-center gap-2">
              <Bike className="w-6 h-6 text-primary" /> Delivery
            </h1>
            <p className="text-muted-foreground text-sm">
              {activeOrders.length} pedido{activeOrders.length !== 1 ? "s" : ""} em aberto
            </p>
          </div>
          <Button onClick={() => setNewOrderOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Novo Pedido
          </Button>
        </div>

        <Tabs defaultValue="ativos">
          <TabsList>
            <TabsTrigger value="ativos" className="gap-1.5">
              Ativos
              {activeOrders.length > 0 && (
                <Badge variant="secondary" className="text-xs h-4 px-1">{activeOrders.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="finalizados">Finalizados</TabsTrigger>
          </TabsList>

          <TabsContent value="ativos" className="mt-4">
            {isLoading ? (
              <div className="text-center py-12 text-muted-foreground">Carregando...</div>
            ) : activeOrders.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Bike className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p className="font-semibold">Nenhum pedido ativo</p>
                <p className="text-sm mt-1">Clique em "Novo Pedido" para começar</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {activeOrders.map(order => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    tenantName={tenantName}
                    onStatusChange={(id, status) => statusMut.mutate({ id, status })}
                    onFinalize={setFinalizeOrder}
                    onPrint={setPrintOrder}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="finalizados" className="mt-4">
            {finishedOrders.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p className="font-semibold">Nenhum pedido finalizado</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {finishedOrders.map(order => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    tenantName={tenantName}
                    onStatusChange={(id, status) => statusMut.mutate({ id, status })}
                    onFinalize={setFinalizeOrder}
                    onPrint={setPrintOrder}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Dialogs */}
      <NewOrderDialog
        open={newOrderOpen}
        onClose={() => setNewOrderOpen(false)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["delivery-orders"] })}
      />

      <FinalizeDialog
        order={finalizeOrder}
        open={!!finalizeOrder}
        onClose={() => setFinalizeOrder(null)}
      />

      {/* Print receipt */}
      <Dialog open={!!printOrder} onOpenChange={() => setPrintOrder(null)}>
        <DialogContent className="max-w-sm">
          {printOrder && (
            <DeliveryReceipt
              order={printOrder}
              tenantName={tenantName}
              onClose={() => setPrintOrder(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
