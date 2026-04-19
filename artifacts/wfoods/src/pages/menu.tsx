import { useParams } from "wouter";
import { useGetPublicMenu, useCreateOrder } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShoppingCart, Plus, Minus, Eye, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { objectPathToUrl } from "@/hooks/use-image-upload";

interface CartItem {
  productId: number;
  productName: string;
  price: number;
  quantity: number;
}

function hexToRgb(hex: string) {
  const m = hex.replace("#", "").match(/.{2}/g);
  if (!m) return "255,255,255";
  return m.map(h => parseInt(h, 16)).join(",");
}

function darken(hex: string, amount = 0.2): string {
  const m = hex.replace("#", "").match(/.{2}/g);
  if (!m) return hex;
  const [r, g, b] = m.map(h => Math.max(0, Math.floor(parseInt(h, 16) * (1 - amount))));
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, "0")).join("")}`;
}

type Category = {
  id: number;
  name: string;
  color: string | null;
  coverImage: string | null;
};

type Product = {
  id: number;
  name: string;
  description?: string | null;
  price: number;
  categoryId: number | null;
  available: boolean;
};

type Tenant = {
  name: string;
  logoUrl?: string | null;
  menuWatermark?: string | null;
};

type Menu = {
  tenant: Tenant;
  categories: Category[];
  products: Product[];
};

function CategorySection({
  category,
  products,
  onAdd,
  viewOnly,
  defaultOpen = true,
}: {
  category: Category;
  products: Product[];
  onAdd: (p: Product) => void;
  viewOnly: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  const color = category.color ?? "#E67E22";
  const rgb = hexToRgb(color);
  const dark = darken(color, 0.15);
  const coverUrl = objectPathToUrl(category.coverImage);

  return (
    <section className="rounded-2xl overflow-hidden shadow-md border border-black/5">
      {/* Category header — clickable to expand/collapse */}
      <button
        className="w-full text-left focus:outline-none group"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
      >
        {/* Cover image strip */}
        {coverUrl && (
          <div className="h-32 w-full overflow-hidden relative">
            <img
              src={coverUrl}
              alt={category.name}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div
              className="absolute inset-0"
              style={{ background: `linear-gradient(to top, rgba(${rgb},0.9) 0%, rgba(${rgb},0.3) 60%, transparent 100%)` }}
            />
          </div>
        )}

        {/* Title bar */}
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ background: coverUrl ? dark : `linear-gradient(135deg, ${color} 0%, ${dark} 100%)` }}
        >
          <h2 className="text-xl font-extrabold text-white tracking-tight drop-shadow-sm">
            {category.name}
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-white/70 text-xs font-medium">
              {products.length} {products.length === 1 ? "item" : "itens"}
            </span>
            {open ? (
              <ChevronUp className="w-5 h-5 text-white/80" />
            ) : (
              <ChevronDown className="w-5 h-5 text-white/80" />
            )}
          </div>
        </div>
      </button>

      {/* Products list */}
      {open && (
        <div
          className="divide-y divide-black/5"
          style={{ background: `rgba(${rgb}, 0.04)` }}
        >
          {products.map(product => (
            <div
              key={product.id}
              className="flex items-center gap-4 px-5 py-4 bg-white/80 hover:bg-white transition-colors"
            >
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base text-[#1A1A1A] leading-tight">{product.name}</h3>
                {product.description && (
                  <p className="text-[#7A7A7A] text-sm mt-1 leading-snug line-clamp-2">{product.description}</p>
                )}
                <div
                  className="text-base font-extrabold mt-2"
                  style={{ color }}
                >
                  {formatCurrency(product.price)}
                </div>
              </div>
              {!viewOnly && (
                <Button
                  onClick={() => onAdd(product)}
                  className="rounded-full h-10 w-10 p-0 flex-shrink-0 shadow-md transition-transform active:scale-90"
                  style={{ background: color, color: "#fff" }}
                >
                  <Plus className="h-5 w-5" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function PublicMenu() {
  const { tenantSlug } = useParams();
  const searchParams = new URLSearchParams(window.location.search);
  const tableParam = searchParams.get("table") ?? searchParams.get("mesa");
  const viewOnly = searchParams.get("view") === "1";

  const { data: menu, isLoading } = useGetPublicMenu(tenantSlug!) as { data: Menu | undefined; isLoading: boolean };
  const createOrder = useCreateOrder();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [isCartOpen, setIsCartOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#FDFDF9]">
        <div className="w-12 h-12 rounded-full border-4 border-[#E67E22]/30 border-t-[#E67E22] animate-spin" />
        <p className="text-[#8B8378] text-sm">Carregando cardápio...</p>
      </div>
    );
  }

  if (!menu) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FDFDF9] text-[#1A1A1A]">
        Cardápio não encontrado.
      </div>
    );
  }

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id);
      if (existing) {
        return prev.map(i => i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { productId: product.id, productName: product.name, price: product.price, quantity: 1 }];
    });
    toast.success(`${product.name} adicionado!`);
  };

  const updateQuantity = (productId: number, delta: number) => {
    setCart(prev =>
      prev
        .map(item => item.productId === productId ? { ...item, quantity: item.quantity + delta } : item)
        .filter(item => item.quantity > 0)
    );
  };

  const cartTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const handleCheckout = () => {
    if (!customerName.trim()) { toast.error("Por favor, informe seu nome."); return; }
    createOrder.mutate(
      {
        data: {
          tenantSlug: tenantSlug!,
          tableId: tableParam ? parseInt(tableParam) : undefined,
          customerName,
          items: cart.map(i => ({ productId: i.productId, quantity: i.quantity })),
        },
      },
      {
        onSuccess: () => {
          toast.success("Pedido realizado com sucesso!");
          setCart([]);
          setIsCartOpen(false);
        },
        onError: () => toast.error("Erro ao realizar pedido."),
      }
    );
  };

  const logoUrl = objectPathToUrl(menu.tenant.logoUrl);
  const watermarkText = menu.tenant.menuWatermark ?? menu.tenant.name;

  return (
    <div className="min-h-screen bg-[#FDFDF9] text-[#1A1A1A] font-sans pb-28 relative overflow-x-hidden">
      {/* Watermark background */}
      <div
        className="fixed inset-0 flex items-center justify-center pointer-events-none select-none z-0"
        aria-hidden
      >
        {logoUrl ? (
          <img
            src={logoUrl}
            alt=""
            className="w-[70vw] max-w-sm object-contain opacity-[0.04]"
            style={{ filter: "grayscale(100%)" }}
          />
        ) : watermarkText ? (
          <span
            className="text-[12vw] font-black text-[#1A1A1A]/[0.04] text-center leading-none tracking-tight break-words px-4 max-w-full"
          >
            {watermarkText}
          </span>
        ) : null}
      </div>

      {/* Header */}
      <header className="relative z-10 bg-white/80 backdrop-blur-md border-b border-[#EAE8E1] sticky top-0 px-4 py-4 flex flex-col items-center shadow-sm">
        {logoUrl && (
          <img src={logoUrl} alt={menu.tenant.name} className="h-10 object-contain mb-2" />
        )}
        <h1 className="text-2xl font-extrabold text-[#1A1A1A] tracking-tight">{menu.tenant.name}</h1>
        {tableParam && (
          <div className="text-sm text-[#8B8378] mt-0.5 font-medium">Mesa {tableParam}</div>
        )}
        {viewOnly && (
          <div className="flex items-center gap-1.5 mt-2 text-xs font-semibold text-[#8B8378] bg-[#F5F3EE] px-3 py-1 rounded-full border border-[#EAE8E1]">
            <Eye className="w-3.5 h-3.5" />
            Cardápio — apenas consulta
          </div>
        )}

        {/* Category quick-nav dots */}
        {menu.categories.length > 1 && (
          <nav className="flex gap-1.5 mt-3 flex-wrap justify-center">
            {[...menu.categories]
              .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
              .map(cat => {
              const prods = menu.products.filter(p => p.categoryId === cat.id && p.available);
              if (!prods.length) return null;
              return (
                <a
                  key={cat.id}
                  href={`#cat-${cat.id}`}
                  className="px-3 py-1 rounded-full text-xs font-bold text-white shadow-sm transition-transform active:scale-95"
                  style={{ background: cat.color ?? "#E67E22" }}
                >
                  {cat.name}
                </a>
              );
            })}
          </nav>
        )}
      </header>

      {/* Menu body */}
      <main className="relative z-10 max-w-2xl mx-auto p-4 space-y-4 mt-4">
        {[...menu.categories]
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
          .map((category) => {
            const categoryProducts = [...menu.products.filter(p => p.categoryId === category.id && p.available)]
              .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
            if (!categoryProducts.length) return null;

            return (
              <div key={category.id} id={`cat-${category.id}`} className="scroll-mt-40">
                <CategorySection
                  category={category}
                  products={categoryProducts}
                  onAdd={addToCart}
                  viewOnly={viewOnly}
                  defaultOpen={false}
                />
              </div>
            );
          })}

        {/* Uncategorized */}
        {(() => {
          const uncatProducts = [...menu.products.filter(
            p => p.available && (!p.categoryId || !menu.categories.find(c => c.id === p.categoryId))
          )].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
          if (!uncatProducts.length) return null;
          return (
            <div id="cat-outros" className="scroll-mt-40">
              <CategorySection
                category={{ id: 0, name: "Outros", color: "#607D8B", coverImage: null }}
                products={uncatProducts}
                onAdd={addToCart}
                viewOnly={viewOnly}
                defaultOpen={false}
              />
            </div>
          );
        })()}

        {viewOnly && (
          <div className="text-center py-6 text-[#8B8378] text-sm">
            <Eye className="w-8 h-8 mx-auto mb-2 opacity-40" />
            Este cardápio é apenas para consulta.<br />
            Chame um garçom para fazer seu pedido.
          </div>
        )}
      </main>

      {/* Floating cart button */}
      {!viewOnly && cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#FDFDF9] via-[#FDFDF9]/90 to-transparent z-20">
          <Dialog open={isCartOpen} onOpenChange={setIsCartOpen}>
            <DialogTrigger asChild>
              <Button className="w-full max-w-md mx-auto flex justify-between items-center h-14 rounded-2xl bg-[#E67E22] hover:bg-[#D35400] text-white shadow-2xl text-lg px-6 transition-transform active:scale-95">
                <div className="flex items-center gap-2">
                  <div className="bg-white/20 rounded-full h-8 w-8 flex items-center justify-center text-sm font-bold">
                    {cart.reduce((a, b) => a + b.quantity, 0)}
                  </div>
                  <span>Ver Pedido</span>
                </div>
                <span className="font-bold">{formatCurrency(cartTotal)}</span>
              </Button>
            </DialogTrigger>

            <DialogContent className="sm:max-w-md bg-white border-[#EAE8E1]">
              <DialogHeader>
                <DialogTitle className="text-[#E67E22] text-xl font-extrabold">Seu Pedido</DialogTitle>
              </DialogHeader>
              <div className="max-h-[55vh] overflow-y-auto space-y-3 py-2">
                {cart.map(item => (
                  <div key={item.productId} className="flex justify-between items-center border-b border-[#EAE8E1] pb-3 last:border-0">
                    <div className="flex-1 pr-3 min-w-0">
                      <div className="font-bold text-sm leading-tight">{item.productName}</div>
                      <div className="text-[#E67E22] font-bold text-sm mt-0.5">{formatCurrency(item.price)}</div>
                    </div>
                    <div className="flex items-center gap-2 bg-[#FDFDF9] border border-[#EAE8E1] rounded-full px-2 py-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-[#8B8378]" onClick={() => updateQuantity(item.productId, -1)}>
                        <Minus className="h-4 w-4" />
                      </Button>
                      <span className="font-bold w-4 text-center text-sm">{item.quantity}</span>
                      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-[#E67E22]" onClick={() => updateQuantity(item.productId, 1)}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-[#EAE8E1] pt-4 space-y-4">
                <div className="flex justify-between items-center font-extrabold text-xl">
                  <span>Total</span>
                  <span className="text-[#E67E22]">{formatCurrency(cartTotal)}</span>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-[#8B8378]">Seu Nome</label>
                  <Input
                    placeholder="Como devemos te chamar?"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    className="border-[#EAE8E1] bg-[#FDFDF9] h-12 text-base"
                  />
                </div>
              </div>
              <DialogFooter className="sm:justify-start pt-2">
                <Button
                  className="w-full h-14 text-lg font-bold rounded-xl"
                  style={{ background: "#E67E22", color: "#fff" }}
                  onClick={handleCheckout}
                  disabled={createOrder.isPending}
                >
                  {createOrder.isPending ? "Enviando..." : "Confirmar Pedido"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}
