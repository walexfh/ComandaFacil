import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth";
import { MasterAuthProvider } from "@/lib/master-auth";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/index";
import AdminLogin from "@/pages/login/admin";
import AdminRecuperarSenha from "@/pages/login/admin/recuperar";
import AdminNovaSenha from "@/pages/login/admin/nova-senha";
import WaiterLogin from "@/pages/login/garcom";
import AdminDashboard from "@/pages/admin/index";
import AdminOrders from "@/pages/admin/orders";
import AdminCardapio from "@/pages/admin/cardapio";
import AdminMesas from "@/pages/admin/mesas";
import AdminGarcons from "@/pages/admin/garcons";
import AdminCaixa from "@/pages/admin/caixa";
import AdminRelatorios from "@/pages/admin/relatorios";
import AdminImpressoras from "@/pages/admin/impressoras";
import AdminIdentidade from "@/pages/admin/identidade";
import AdminDelivery from "@/pages/admin/delivery";
import PrintStation from "@/pages/print-station";
import GarcomMesas from "@/pages/garcom/index";
import GarcomPedido from "@/pages/garcom/pedido";
import GarcomFechar from "@/pages/garcom/fechar";
import PublicMenu from "@/pages/menu";
import Cadastro from "@/pages/cadastro";
import MasterLogin from "@/pages/master/login";
import MasterDashboard from "@/pages/master/index";
import MasterRestaurantes from "@/pages/master/restaurantes";
import MasterRestaurante from "@/pages/master/restaurante";
import MasterAcessos from "@/pages/master/acessos";


const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login/admin" component={AdminLogin} />
      <Route path="/login/admin/recuperar" component={AdminRecuperarSenha} />
      <Route path="/login/admin/nova-senha" component={AdminNovaSenha} />
      <Route path="/login/garcom" component={WaiterLogin} />
      <Route path="/cadastro" component={Cadastro} />
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/admin/orders" component={AdminOrders} />
      <Route path="/admin/cardapio" component={AdminCardapio} />
      <Route path="/admin/mesas" component={AdminMesas} />
      <Route path="/admin/garcons" component={AdminGarcons} />
      <Route path="/admin/caixa" component={AdminCaixa} />
      <Route path="/admin/relatorios" component={AdminRelatorios} />
      <Route path="/admin/impressoras" component={AdminImpressoras} />
      <Route path="/admin/identidade" component={AdminIdentidade} />
      <Route path="/admin/delivery" component={AdminDelivery} />
      <Route path="/print-station" component={PrintStation} />
      <Route path="/garcom" component={GarcomMesas} />
      <Route path="/garcom/pedido/:tableId" component={GarcomPedido} />
      <Route path="/garcom/fechar/:tableId" component={GarcomFechar} />
      <Route path="/menu/:tenantSlug" component={PublicMenu} />
      <Route path="/master/login" component={MasterLogin} />
      <Route path="/master" component={MasterDashboard} />
      <Route path="/master/restaurantes" component={MasterRestaurantes} />
      <Route path="/master/restaurantes/:id" component={MasterRestaurante} />
      <Route path="/master/acessos" component={MasterAcessos} />

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <MasterAuthProvider>
            <AuthProvider>
              <Router />
            </AuthProvider>
          </MasterAuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
