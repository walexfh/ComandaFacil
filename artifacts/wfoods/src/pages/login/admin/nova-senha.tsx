import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle, Eye, EyeOff } from "lucide-react";

export default function AdminNovaSenha() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const token = params.get("token") ?? "";
  const slug = params.get("slug") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const isValid = password.length >= 6 && password === confirm;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || !token) return;
    setLoading(true);
    try {
      const base = import.meta.env.BASE_URL ?? "/";
      const res = await fetch(`${base}api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Erro ao redefinir senha.");
        return;
      }
      setDone(true);
    } catch {
      toast.error("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4" style={{ background: "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)" }}>
        <Card className="w-full max-w-md shadow-xl border-0">
          <CardContent className="pt-8 text-center space-y-4">
            <p className="text-destructive font-medium">Link inválido ou expirado.</p>
            <Link href="/login/admin">
              <Button variant="outline" className="gap-2">
                <ArrowLeft className="w-4 h-4" />
                Voltar para o login
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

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
          <CardTitle className="text-2xl font-bold tracking-tight text-center text-slate-800">Nova Senha</CardTitle>
          <CardDescription className="text-center text-slate-500">
            {done ? "Senha redefinida com sucesso!" : "Escolha uma nova senha para sua conta"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {done ? (
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
                  <CheckCircle className="w-7 h-7 text-green-600" />
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Sua senha foi redefinida. Agora você pode entrar com a nova senha.
              </p>
              <Button
                className="w-full"
                onClick={() => setLocation(`/login/admin${slug ? `?slug=${slug}` : ""}`)}
              >
                Ir para o Login
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Nova senha</Label>
                <div className="relative">
                  <Input
                    type={showPw ? "text" : "password"}
                    placeholder="Mínimo 6 caracteres"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    minLength={6}
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPw(v => !v)}
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Confirmar nova senha</Label>
                <Input
                  type={showPw ? "text" : "password"}
                  placeholder="Repita a senha"
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  required
                />
                {confirm && password !== confirm && (
                  <p className="text-xs text-destructive">As senhas não coincidem.</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={loading || !isValid}>
                {loading ? "Salvando..." : "Salvar Nova Senha"}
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
