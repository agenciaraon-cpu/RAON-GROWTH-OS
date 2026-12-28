import React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { AppNavigationRoute } from '../../types';

interface BreadcrumbsProps {
  currentRoute: AppNavigationRoute;
  tenantName?: string;
  onRouteChange: (route: AppNavigationRoute) => void;
}

const ROUTE_LABELS: Record<AppNavigationRoute, string> = {
  overview: 'Visão Geral',
  pos: 'Frente de Caixa / PDV',
  cash_register: 'Controle de Caixa',
  sales: 'Vendas',
  products: 'Produtos',
  stock: 'Estoque',
  clients: 'Clientes',
  birthdays: 'Aniversariantes',
  credit: 'Vendas a Prazo',
  receivables: 'Contas a Receber',
  finance: 'Financeiro',
  expenses: 'Despesas',
  inventory: 'Inventário',
  online_catalog: 'Catálogo Online',
  quotes: 'Cotações',
  deliveries: 'Entregas',
  team: 'Equipe & Permissões',
  reports: 'Relatórios',
  settings: 'Configurações da Empresa',
  profile: 'Meu Perfil',
  raon_admin: 'Painel Super Admin',
  admin_overview: 'Dashboard Admin',
  admin_clients: 'Clientes & Lojas',
  admin_partners: 'Parceiros',
  admin_finance: 'Financeiro',
  admin_due_dates: 'Vencimentos',
  admin_birthdays: 'Aniversariantes',
  support: 'Ajuda & Suporte',
};

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  currentRoute,
  tenantName,
  onRouteChange,
}) => {
  return (
    <nav className="flex items-center gap-1.5 sm:gap-2 text-xs text-slate-400 mb-3.5 md:mb-6 overflow-hidden">
      <button 
        onClick={() => onRouteChange('overview')}
        className="flex items-center gap-1.5 hover:text-app-primary transition font-medium min-w-0 cursor-pointer"
      >
        <Home className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-[150px] sm:max-w-xs">{tenantName || 'Varejou'}</span>
      </button>

      {currentRoute !== 'overview' && (
        <>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-700 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {ROUTE_LABELS[currentRoute] || currentRoute}
          </span>
        </>
      )}
    </nav>
  );
};
