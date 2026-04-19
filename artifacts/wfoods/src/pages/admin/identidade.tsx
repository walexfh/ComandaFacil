import { AdminLayout } from "@/components/admin-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Palette, Upload, X, Eye, Save } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useImageUpload, objectPathToUrl } from "@/hooks/use-image-upload";
import { useAuth } from "@/lib/auth";

function getBase() {
  return import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
}
function getToken() {
  return localStorage.getItem("wfoods_token");
}

type Branding = { logoUrl: string | null; menuWatermark: string };

function useBranding() {
  return useQuery<Branding>({
    queryKey: ["branding"],
    queryFn: async () => {
      const res = await fetch(`${getBase()}/api/branding`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Falha ao carregar identidade visual");
      return res.json();
    },
  });
}

export default function AdminIdentidade() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: branding, isLoading } = useBranding();
  const { upload, isUploading } = useImageUpload();

  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [watermark, setWatermark] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (branding) {
      setLogoPath(branding.logoUrl ?? null);
      setWatermark(branding.menuWatermark ?? user?.tenantSlug ?? "");
    }
  }, [branding, user]);

  const logoDisplayUrl = preview ?? objectPathToUrl(logoPath);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${getBase()}/api/branding`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ logoUrl: logoPath, menuWatermark: watermark }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error ?? "Erro ao salvar");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branding"] });
      toast.success("Identidade visual salva!");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = ev => setPreview(ev.target?.result as string);
    reader.readAsDataURL(file);

    const path = await upload(file);
    if (path) {
      setLogoPath(path);
      setPreview(null);
    } else {
      setPreview(null);
    }
    e.target.value = "";
  };

  const removeLogo = () => {
    setLogoPath(null);
    setPreview(null);
  };

  return (
    <AdminLayout>
      <div className="mb-6">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Palette className="w-7 h-7" />
          Identidade Visual
        </h1>
        <p className="text-muted-foreground mt-1">
          Personalize a aparência do seu cardápio digital
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Logo */}
        <Card>
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-base">Logo do Restaurante</CardTitle>
            <CardDescription>
              Aparece como marca d'água no fundo do cardápio digital. Recomendado: PNG com fundo transparente.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-4">
            {logoDisplayUrl ? (
              <div className="relative inline-block">
                <img
                  src={logoDisplayUrl}
                  alt="Logo"
                  className="h-32 w-auto rounded-lg border border-border object-contain bg-muted/30"
                />
                <button
                  onClick={removeLogo}
                  className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full w-6 h-6 flex items-center justify-center shadow-md hover:bg-destructive/80 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div
                className="border-2 border-dashed border-muted-foreground/30 rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Clique para carregar logo</p>
                <p className="text-xs text-muted-foreground/60 mt-1">PNG, JPG, SVG — recomendado 300×300px</p>
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoFile}
            />

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 gap-2"
                onClick={() => fileRef.current?.click()}
                disabled={isUploading}
              >
                <Upload className="w-4 h-4" />
                {isUploading ? "Enviando..." : logoDisplayUrl ? "Trocar Logo" : "Carregar Logo"}
              </Button>
              {logoDisplayUrl && (
                <Button variant="ghost" size="icon" onClick={removeLogo}>
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Watermark text */}
        <Card>
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-base">Texto da Marca d'Água</CardTitle>
            <CardDescription>
              Exibido no fundo do cardápio quando não há logo. Por padrão usa o nome do restaurante.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="watermark">Texto</Label>
              <Input
                id="watermark"
                value={watermark}
                onChange={e => setWatermark(e.target.value)}
                placeholder="Nome do restaurante..."
                className="h-11"
              />
              <p className="text-xs text-muted-foreground">
                Deixe vazio para não exibir marca d'água.
              </p>
            </div>

            {/* Preview watermark */}
            <div className="rounded-lg border border-border bg-muted/20 h-28 flex items-center justify-center overflow-hidden relative">
              {logoDisplayUrl ? (
                <img
                  src={logoDisplayUrl}
                  alt="preview"
                  className="max-h-full max-w-full object-contain opacity-10 select-none pointer-events-none"
                  style={{ filter: "grayscale(100%)" }}
                />
              ) : (
                watermark && (
                  <span className="text-4xl font-black text-muted-foreground/20 select-none pointer-events-none text-center px-4 leading-none tracking-tight">
                    {watermark}
                  </span>
                )
              )}
              <div className="absolute inset-0 flex items-center justify-center">
                <Eye className="w-5 h-5 text-muted-foreground/40 mr-2" />
                <span className="text-xs text-muted-foreground/60">Prévia da marca d'água</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Save button */}
      <div className="mt-6 flex justify-end">
        <Button
          className="gap-2 h-11 px-8"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || isUploading || isLoading}
        >
          <Save className="w-4 h-4" />
          {saveMutation.isPending ? "Salvando..." : "Salvar Identidade Visual"}
        </Button>
      </div>

      {/* Tips */}
      <Card className="mt-6 border-primary/20 bg-primary/5">
        <CardContent className="p-5 grid sm:grid-cols-2 gap-4 text-sm text-muted-foreground">
          <div>
            <p className="font-semibold text-foreground mb-1">💡 Logo como marca d'água</p>
            <p>Use um PNG com fundo transparente. A logo aparece como marca d'água sutil no fundo do cardápio, dando identidade visual ao seu estabelecimento.</p>
          </div>
          <div>
            <p className="font-semibold text-foreground mb-1">🎨 Cores das categorias</p>
            <p>Acesse <strong className="text-foreground">Cardápio → editar categoria</strong> para definir a cor de cada categoria. As cores aparecem como destaque visual no cardápio digital.</p>
          </div>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
