import React from 'react';
import { 
  LayoutDashboard, ShoppingCart, ShoppingBag, Package, 
  Boxes, Users, CreditCard, DollarSign, Wallet, 
  Receipt, ClipboardList, Globe, 
  UserCheck, BarChart3, Settings, User, ShieldAlert, 
  HelpCircle, ChevronLeft, ChevronRight, Store, Cake
} from 'lucide-react';
import { AppNavigationRoute, RoleCode } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useRetailData } from '../../context/RetailDataContext';
import { categorizeBirthdays } from '../../lib/birthdays';

interface SidebarProps {
  currentRoute: AppNavigationRoute;
  onRouteChange: (route: AppNavigationRoute) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

interface NavItem {
  id: AppNavigationRoute;
  label: string;
  icon: React.ElementType;
  badge?: string;
  badgeType?: 'primary' | 'warning' | 'soon';
  requiredRoles?: RoleCode[];
  adminOnly?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onRouteChange,
  collapsed,
  onToggleCollapse,
}) => {
  const { currentTenant, isPlatformAdmin, isAdminPreviewingClient, hasRole } = useAuth();
  const { clients } = useRetailData();
  const { today: todayBirthdays, month: monthBirthdays } = categorizeBirthdays(clients);

  const birthdayBadge =
    todayBirthdays.length > 0
      ? `${todayBirthdays.length} Hoje`
      : monthBirthdays.length > 0
      ? `${monthBirthdays.length} Mês`
      : undefined;

  const navigationGroups: NavGroup[] = [
    {
      title: 'PRINCIPAL',
      items: [
        { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
      ],
    },
    {
      title: 'OPERAÇÕES DA LOJA',
      items: [
        { id: 'pos', label: 'Frente de Caixa (PDV)', icon: ShoppingCart, badge: 'Caixa', badgeType: 'primary' },
        { id: 'products', label: 'Roupas & Produtos', icon: Package, badge: 'Catálogo', badgeType: 'primary' },
        { id: 'stock', label: 'Controle de Estoque', icon: Boxes },
        { id: 'sales', label: 'Histórico de Vendas', icon: ShoppingBag },
        { id: 'clients', label: 'Clientes & WhatsApp', icon: Users },
        { 
          id: 'birthdays', 
          label: 'Aniversariantes', 
          icon: Cake, 
          badge: birthdayBadge, 
          badgeType: todayBirthdays.length > 0 ? 'warning' : 'primary' 
        },
        { id: 'credit', label: 'Crediário & A Prazo', icon: CreditCard },
      ],
    },
    {
      title: 'GESTÃO & CONTROLE',
      items: [
        { id: 'receivables', label: 'Contas a Receber', icon: DollarSign },
        { id: 'finance', label: 'Financeiro', icon: Wallet, badge: 'Etapa 2', badgeType: 'soon' },
        { id: 'expenses', label: 'Despesas', icon: Receipt, badge: 'Etapa 2', badgeType: 'soon' },
        { id: 'inventory', label: 'Inventário Físico', icon: ClipboardList, badge: 'Etapa 2', badgeType: 'soon' },
        { id: 'online_catalog', label: 'Catálogo Online', icon: Globe, badge: 'Etapa 2', badgeType: 'soon' },
      ],
    },
    {
      title: 'EMPRESA & CONFIGURAÇÕES',
      items: [
        { 
          id: 'team', 
          label: 'Equipe & Permissões', 
          icon: UserCheck, 
          requiredRoles: ['owner', 'manager'] 
        },
        { 
          id: 'settings', 
          label: 'Configurações da Loja', 
          icon: Settings, 
          requiredRoles: ['owner', 'manager'] 
        },
        { id: 'reports', label: 'Relatórios', icon: BarChart3, badge: 'Etapa 2', badgeType: 'soon' },
      ],
    },
    {
      title: 'CONTA & SISTEMA',
      items: [
        { id: 'profile', label: 'Meu Perfil', icon: User },
        { 
          id: 'raon_admin', 
          label: 'Painel RAON Admin', 
          icon: ShieldAlert, 
          badge: 'SuperAdmin',
          badgeType: 'warning',
          adminOnly: true 
        },
        { id: 'support', label: 'Ajuda & Suporte', icon: HelpCircle },
      ],
    },
  ];

  return (
    <aside 
      className={`hidden md:flex fixed left-0 z-40 transition-all duration-300 ease-in-out border-r flex-col justify-between ${
        isAdminPreviewingClient ? 'top-11 h-[calc(100vh-2.75rem)]' : 'top-0 h-screen'
      } ${
        collapsed ? 'w-20' : 'w-72'
      } bg-[#FFFFFF] dark:bg-[#0B1225] border-slate-200 dark:border-slate-800/80 shadow-xs`}
    >
      {/* Brand Header com Imagem Normal (logovarejo.png) */}
      <div>
        <div className="flex items-center justify-between p-3 pb-2 border-0">
          {!collapsed ? (
            <div className="w-full flex flex-col items-center justify-center text-center pt-1 pb-1 relative">
              <button
                onClick={onToggleCollapse}
                className="absolute right-0 top-1 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition cursor-pointer z-10"
                title="Recolher menu lateral"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="w-full flex justify-center items-center py-1">
                <img 
                  src="/logovarejo.png" 
                  alt="Varejou" 
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
                  }}
                  className="h-16 w-auto max-w-[195px] object-contain mx-auto select-none transform hover:scale-105 transition-all duration-300 pointer-events-auto" 
                />
              </div>
              <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest mt-1">
                Sua loja • Seu controle
              </span>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center justify-center py-2 gap-2">
              <button
                onClick={onToggleCollapse}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition cursor-pointer"
                title="Expandir menu lateral"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <img 
                src="/logovarejo.png" 
                alt="Varejou" 
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
                }}
                className="w-11 h-11 object-contain mx-auto select-none" 
              />
            </div>
          )}
        </div>

        {/* Current Tenant Badge (if expanded) */}
        {!collapsed && currentTenant && (
          <div className="mx-3 my-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/60 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#17B897]/15 text-[#17B897] flex items-center justify-center shrink-0">
              <Store className="w-3.5 h-3.5" />
            </div>
            <div className="truncate flex-1">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                Empresa Ativa
              </span>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                {currentTenant.name}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Items (Scrollable) */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {navigationGroups.map((group, gIdx) => {
          // Filter items based on user role and admin status
          const visibleItems = group.items.filter(item => {
            if (item.adminOnly && !isPlatformAdmin) return false;
            if (item.requiredRoles && !hasRole(item.requiredRoles)) return false;
            return true;
          });

          if (visibleItems.length === 0) return null;

          return (
            <div key={gIdx} className="space-y-1">
              {!collapsed && (
                <div className="px-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 tracking-wider uppercase mb-1">
                  {group.title}
                </div>
              )}

              {visibleItems.map(item => {
                const Icon = item.icon;
                const isActive = currentRoute === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => onRouteChange(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all group relative ${
                      isActive
                        ? 'bg-app-primary text-white shadow-sm shadow-app-glow font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 transition ${
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                    }`} />

                    {!collapsed && (
                      <span className="truncate flex-1 text-left">
                        {item.label}
                      </span>
                    )}

                    {!collapsed && item.badge && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 uppercase tracking-wider ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : item.badgeType === 'primary'
                          ? 'bg-app-light text-app-primary'
                          : item.badgeType === 'warning'
                          ? 'bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400'
                          : 'bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800/60">
        {!collapsed ? (
          <div className="px-2 py-1 text-center">
            <span className="text-[10px] text-slate-400 dark:text-slate-400 block font-medium">
              Varejou • v1.0.0
            </span>
            <span className="text-[9px] text-[#17B897] font-semibold">
              Ambiente Seguro • PostgreSQL
            </span>
          </div>
        ) : (
          <div className="w-2 h-2 rounded-full bg-[#17B897] mx-auto" title="Varejou Ativo" />
        )}
      </div>
    </aside>
  );
};
