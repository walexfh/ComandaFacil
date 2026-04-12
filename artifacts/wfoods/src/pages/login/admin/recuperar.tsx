import { useState } from "react";
import { Link, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, Clock } from "lucide-react";

export default function AdminRecuperarSenha() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const slugFromUrl = params.get("slug") ?? "";

  const [email, setEmail] = useState("");
  const [slug, setSlug] = useState(slugFromUrl);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !slug) return;
    setLoading(true);
    try {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), tenantSlug: slug.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? "Erro ao solicitar recuperação.");
        return;
      }
      setSent(true);
    } catch {
      toast.error("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4" style={{ background: "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)" }}>
      <Card className="w-full max-w-md shadow-xl border-0">
        <CardHeader className="space-y-1 pb-4">
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-white text-xl shadow-md" style={{ background: "linear-gradient(135deg, #14532d, #166534)" }}>W</div>
          </div>
          <Link href="/" className="text-primary font-bold text-xs text-center block hover:underline uppercase tracking-wider">
            WFoods ComandaFácil
          </Link>
          <CardTitle className="text-2xl font-bold tracking-tight text-center text-slate-800">Recuperar Senha</CardTitle>
          <CardDescription className="text-center text-slate-500">
            {sent
              ? "Solicitação enviada com sucesso"
              : "Informe seu e-mail e o identificador do restaurante"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center">
                  <Clock className="w-7 h-7 text-amber-600" />
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-left space-y-2">
                <p className="text-sm font-semibold text-amber-800">Solicitação registrada!</p>
                <p className="text-sm text-amber-700">
                  Sua solicitação de recuperação de senha foi enviada para o suporte. Nossa equipe irá redefinir sua senha e entrar em contato em breve.
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Conta afetada: <strong>{email}</strong> — Restaurante: <strong>{slug}</strong>
              </p>
              <Link href={`/login/admin${slug ? `?slug=${slug}` : ""}`}>
                <Button variant="outline" className="w-full gap-2">
                  <ArrowLeft className="w-4 h-4" />
                  Voltar para o login
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Identificador do Restaurante</Label>
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground text-sm shrink-0">/menu/</span>
                  <Input
                    placeholder="meu-restaurante"
                    value={slug}
                    onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>E-mail do administrador</Label>
                <Input
                  type="email"
                  placeholder="admin@exemplo.com"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading || !email || !slug}>
                {loading ? "Enviando..." : "Solicitar Recuperação de Senha"}
              </Button>
              <div className="text-center">
                <Link
                  href={`/login/admin${slug ? `?slug=${slug}` : ""}`}
                  className="text-sm text-muted-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Voltar para o login
                </Link>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
