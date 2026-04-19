import { AdminLayout } from "@/components/admin-layout";
import { 
  useListCategories, 
  useListProducts, 
  useCreateCategory, 
  useUpdateCategory, 
  useDeleteCategory,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
  getListCategoriesQueryKey,
  getListProductsQueryKey
} from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Edit2, Trash2, Printer, Palette, Upload, X, Check } from "lucide-react";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useImageUpload, objectPathToUrl } from "@/hooks/use-image-upload";

type PrinterConfig = { id: number; key: string; label: string; emoji: string; isDefault: boolean };

export default function AdminCardapio() {
  const queryClient = useQueryClient();
  const { data: categories, isLoading: isCatLoading } = useListCategories();
  const { data: printers = [] } = useQuery<PrinterConfig[]>({
    queryKey: ["printers"],
    queryFn: async () => {
      const token = localStorage.getItem("wfoods_token");
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/printers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      return res.json();
    },
  });
  const { data: products, isLoading: isProdLoading } = useListProducts({});

  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();

  const { upload, isUploading } = useImageUpload();
  const coverFileRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState("produtos");
  
  // Category state
  const [catName, setCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  // Category visual editor state
  const [visualCatId, setVisualCatId] = useState<number | null>(null);
  const [visualColor, setVisualColor] = useState("#E67E22");
  const [visualCover, setVisualCover] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const PRESET_COLORS = [
    "#E74C3C", "#E67E22", "#F39C12", "#27AE60", "#16A085",
    "#2980B9", "#8E44AD", "#E91E63", "#795548", "#607D8B",
    "#D81B60", "#00897B", "#F4511E", "#039BE5", "#7CB342",
  ];

  const visualMutation = useMutation({
    mutationFn: async ({ id, color, coverImage }: { id: number; color: string; coverImage: string | null }) => {
      const token = localStorage.getItem("wfoods_token");
      const base = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
      const res = await fetch(`${base}/api/categories/${id}/visual`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ color, coverImage }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error ?? "Erro ao salvar visual");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
      toast.success("Visual da categoria salvo!");
      setVisualCatId(null);
      setCoverPreview(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openVisual = (cat: any) => {
    setVisualCatId(cat.id);
    setVisualColor(cat.color ?? "#E67E22");
    setVisualCover(cat.coverImage ?? null);
    setCoverPreview(null);
  };

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setCoverPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
    const path = await upload(file);
    if (path) { setVisualCover(path); setCoverPreview(null); }
    else setCoverPreview(null);
    e.target.value = "";
  };

  const saveVisual = () => {
    if (!visualCatId) return;
    visualMutation.mutate({ id: visualCatId, color: visualColor, coverImage: visualCover });
  };
  
  // Product state
  const [isProdDialogOpen, setIsProdDialogOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodCat, setProdCat] = useState("");
  const [prodAvail, setProdAvail] = useState(true);
  const [prodSector, setProdSector] = useState("");

  const resetProdForm = () => {
    setEditingProdId(null);
    setProdName("");
    setProdDesc("");
    setProdPrice("");
    setProdCat("");
    setProdAvail(true);
    setProdSector("");
  };

  const handleSaveCategory = () => {
    if (!catName) {
      toast.error("Nome da categoria é obrigatório");
      return;
    }

    if (editingCatId) {
      updateCategory.mutate(
        { categoryId: editingCatId, data: { name: catName } },
        {
          onSuccess: () => {
            toast.success("Categoria atualizada");
            setCatName("");
            setEditingCatId(null);
            queryClient.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
          },
          onError: () => toast.error("Erro ao atualizar categoria")
        }
      );
    } else {
      createCategory.mutate(
        { data: { name: catName } },
        {
          onSuccess: () => {
            toast.success("Categoria criada");
            setCatName("");
            queryClient.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
          },
          onError: () => toast.error("Erro ao criar categoria")
        }
      );
    }
  };

  const handleDeleteCategory = (id: number) => {
    if (!confirm("Tem certeza que deseja excluir?")) return;
    deleteCategory.mutate(
      { categoryId: id },
      {
        onSuccess: () => {
          toast.success("Categoria excluída");
          queryClient.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
        },
        onError: () => toast.error("Erro ao excluir categoria")
      }
    );
  };

  const handleSaveProduct = () => {
    if (!prodName || !prodPrice || !prodCat) {
      toast.error("Nome, Preço e Categoria são obrigatórios");
      return;
    }

    const data = {
      name: prodName,
      description: prodDesc,
      price: parseFloat(prodPrice),
      categoryId: parseInt(prodCat),
      available: prodAvail,
      printSector: prodSector || null
    };

    if (editingProdId) {
      updateProduct.mutate(
        { productId: editingProdId, data },
        {
          onSuccess: () => {
            toast.success("Produto atualizado");
            setIsProdDialogOpen(false);
            resetProdForm();
            queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          },
          onError: () => toast.error("Erro ao atualizar produto")
        }
      );
    } else {
      createProduct.mutate(
        { data },
        {
          onSuccess: () => {
            toast.success("Produto criado");
            setIsProdDialogOpen(false);
            resetProdForm();
            queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          },
          onError: () => toast.error("Erro ao criar produto")
        }
      );
    }
  };

  const handleDeleteProduct = (id: number) => {
    if (!confirm("Tem certeza que deseja excluir?")) return;
    deleteProduct.mutate(
      { productId: id },
      {
        onSuccess: () => {
          toast.success("Produto excluído");
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        },
        onError: () => toast.error("Erro ao excluir produto")
      }
    );
  };

  return (
    <AdminLayout>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Gerenciar Cardápio</h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="produtos">Produtos</TabsTrigger>
          <TabsTrigger value="categorias">Categorias</TabsTrigger>
        </TabsList>

        <TabsContent value="produtos" className="space-y-4">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold">Seus Produtos</h2>
            <Dialog open={isProdDialogOpen} onOpenChange={(open) => {
              setIsProdDialogOpen(open);
              if (!open) resetProdForm();
            }}>
              <DialogTrigger asChild>
                <Button><Plus className="w-4 h-4 mr-2" /> Novo Produto</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>{editingProdId ? "Editar Produto" : "Novo Produto"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="prodName">Nome</Label>
                    <Input id="prodName" value={prodName} onChange={e => setProdName(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="prodDesc">Descrição</Label>
                    <Input id="prodDesc" value={prodDesc} onChange={e => setProdDesc(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="prodPrice">Preço (R$)</Label>
                      <Input id="prodPrice" type="number" step="0.01" value={prodPrice} onChange={e => setProdPrice(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prodCat">Categoria</Label>
                      <Select value={prodCat} onValueChange={setProdCat}>
                        <SelectTrigger id="prodCat">
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories?.map(c => (
                            <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Printer className="w-3.5 h-3.5" />
                      Impressora de destino
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        ...printers.map(p => ({ value: p.key, label: `${p.emoji} ${p.label}` })),
                        { value: "", label: "❌ Nenhuma" },
                      ].map(opt => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setProdSector(opt.value)}
                          className={`rounded-md border-2 px-2 py-2.5 text-sm font-medium transition-all text-center ${
                            prodSector === opt.value
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-muted-foreground/20 text-muted-foreground/60 hover:border-muted-foreground/40"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id="prodAvail" checked={prodAvail} onCheckedChange={setProdAvail} />
                    <Label htmlFor="prodAvail">Disponível no cardápio</Label>
                  </div>
                  <Button className="w-full mt-4" onClick={handleSaveProduct}>Salvar Produto</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {isProdLoading ? <div>Carregando...</div> : (
            <div className="grid gap-4">
              {products?.map((prod) => (
                <Card key={prod.id}>
                  <CardContent className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-lg">{prod.name}</h3>
                        {!prod.available && <span className="bg-destructive/10 text-destructive text-xs px-2 py-0.5 rounded-full">Indisponível</span>}
                      </div>
                      {prod.description && <p className="text-sm text-muted-foreground">{prod.description}</p>}
                      <div className="flex gap-4 mt-2 text-sm">
                        <span className="font-medium text-accent">{formatCurrency(prod.price)}</span>
                        <span className="text-muted-foreground">Cat: {categories?.find(c => c.id === prod.categoryId)?.name || 'N/A'}</span>
                        {prod.printSector && (() => {
                          const p = printers.find(pr => pr.key === prod.printSector);
                          return (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              <Printer className="w-3 h-3" />
                              {p ? `${p.emoji} ${p.label}` : prod.printSector}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="icon" onClick={() => {
                        setEditingProdId(prod.id);
                        setProdName(prod.name);
                        setProdDesc(prod.description || "");
                        setProdPrice(prod.price.toString());
                        setProdCat(prod.categoryId?.toString() || "");
                        setProdAvail(prod.available);
                        setProdSector(prod.printSector || "");
                        setIsProdDialogOpen(true);
                      }}>
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive/90" onClick={() => handleDeleteProduct(prod.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {(!products || products.length === 0) && (
                <div className="text-center py-12 text-muted-foreground border rounded-lg">
                  Nenhum produto cadastrado.
                </div>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="categorias" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{editingCatId ? "Editar Categoria" : "Adicionar Categoria"}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 items-end">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="catName">Nome da Categoria</Label>
                  <Input 
                    id="catName" 
                    value={catName} 
                    onChange={(e) => setCatName(e.target.value)} 
                    placeholder="Ex: Bebidas, Pratos Principais"
                  />
                </div>
                <div className="flex gap-2">
                  {editingCatId && (
                    <Button variant="outline" onClick={() => {
                      setEditingCatId(null);
                      setCatName("");
                    }}>Cancelar</Button>
                  )}
                  <Button onClick={handleSaveCategory}>
                    {editingCatId ? "Salvar Alterações" : "Adicionar Categoria"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Hidden file input for cover image */}
          <input ref={coverFileRef} type="file" accept="image/*" className="hidden" onChange={handleCoverFile} />

          {isCatLoading ? <div>Carregando...</div> : (
            <div className="grid gap-3">
              {categories?.map((cat: any) => {
                const catColor = cat.color ?? "#E67E22";
                const coverUrl = objectPathToUrl(cat.coverImage);
                return (
                  <Card key={cat.id} className="overflow-hidden">
                    {/* Color accent strip */}
                    <div className="h-1.5 w-full" style={{ background: catColor }} />
                    <CardContent className="p-4 flex justify-between items-center gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {coverUrl ? (
                          <img src={coverUrl} alt="" className="w-10 h-10 rounded-md object-cover flex-shrink-0 border border-border" />
                        ) : (
                          <div className="w-10 h-10 rounded-md flex-shrink-0 border border-border" style={{ background: `${catColor}22` }} />
                        )}
                        <span className="font-semibold text-base truncate">{cat.name}</span>
                      </div>
                      <div className="flex gap-1 flex-shrink-0">
                        <Button variant="ghost" size="icon" title="Aparência" onClick={() => openVisual(cat)}>
                          <Palette className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => { setEditingCatId(cat.id); setCatName(cat.name); }}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive/90" onClick={() => handleDeleteCategory(cat.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {(!categories || categories.length === 0) && (
                <div className="text-center py-12 text-muted-foreground border rounded-lg">
                  Nenhuma categoria cadastrada.
                </div>
              )}
            </div>
          )}

          {/* Visual Editor Dialog */}
          <Dialog open={visualCatId !== null} onOpenChange={open => { if (!open) { setVisualCatId(null); setCoverPreview(null); } }}>
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Palette className="w-5 h-5" /> Aparência da Categoria
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-5 py-2">
                {/* Color picker */}
                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Cor da Categoria</Label>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_COLORS.map(c => (
                      <button
                        key={c}
                        className="w-8 h-8 rounded-full border-2 transition-transform hover:scale-110 active:scale-95 flex items-center justify-center"
                        style={{
                          background: c,
                          borderColor: visualColor === c ? "#fff" : "transparent",
                          boxShadow: visualColor === c ? `0 0 0 2px ${c}` : "none",
                        }}
                        onClick={() => setVisualColor(c)}
                      >
                        {visualColor === c && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                      </button>
                    ))}
                  </div>
                  {/* Preview bar */}
                  <div className="h-8 rounded-lg transition-all" style={{ background: `linear-gradient(135deg, ${visualColor}, ${visualColor}bb)` }} />
                </div>

                {/* Cover image */}
                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Foto de Capa (opcional)</Label>
                  {(coverPreview ?? objectPathToUrl(visualCover)) ? (
                    <div className="relative inline-block">
                      <img
                        src={coverPreview ?? objectPathToUrl(visualCover)!}
                        alt="cover"
                        className="h-24 w-full object-cover rounded-lg border border-border"
                      />
                      <button
                        onClick={() => { setVisualCover(null); setCoverPreview(null); }}
                        className="absolute -top-2 -right-2 bg-destructive text-white rounded-full w-6 h-6 flex items-center justify-center text-xs shadow"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div
                      className="border-2 border-dashed border-muted-foreground/30 rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors"
                      onClick={() => coverFileRef.current?.click()}
                    >
                      <Upload className="w-6 h-6 mx-auto mb-1.5 text-muted-foreground/60" />
                      <p className="text-xs text-muted-foreground">Clique para carregar foto</p>
                    </div>
                  )}
                  {!(coverPreview ?? objectPathToUrl(visualCover)) && (
                    <Button variant="outline" size="sm" className="w-full gap-2" onClick={() => coverFileRef.current?.click()} disabled={isUploading}>
                      <Upload className="w-3.5 h-3.5" />
                      {isUploading ? "Enviando..." : "Escolher Foto"}
                    </Button>
                  )}
                </div>

                <Button className="w-full gap-2" onClick={saveVisual} disabled={visualMutation.isPending || isUploading}>
                  <Check className="w-4 h-4" />
                  {visualMutation.isPending ? "Salvando..." : "Salvar Aparência"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
