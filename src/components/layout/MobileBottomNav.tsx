import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  LayoutGrid,
  Boxes,
  ShoppingBag,
  Cake,
  CreditCard,
  DollarSign,
  UserCheck,
  Settings,
  User,
  ShieldAlert,
  HelpCircle,
  X,
  Store,
  Sun,
  Moon,
  LogOut,
  Wallet,
  Receipt,
  ClipboardList,
  Globe,
  BarChart3,
} from 'lucide-react';
import { AppNavigationRoute, RoleCode } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useRetailData } from '../../context/RetailDataContext';
import { useTheme } from '../../context/ThemeContext';
import { categorizeBirthdays } from '../../lib/birthdays';

interface MobileBottomNavProps {
  currentRoute: AppNavigationRoute;
  onRouteChange: (route: AppNavigationRoute) => void;
}

interface DrawerItem {
  id: AppNavigationRoute;
  label: string;
  icon: React.ElementType;
  badge?: string;
  badgeTone?: 'primary' | 'warning' | 'soon';
  requiredRoles?: RoleCode[];
  adminOnly?: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentRoute,
  onRouteChange,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const { currentTenant, isPlatformAdmin, isAdminPreviewingClient, hasRole, logout } = useAuth();
  const { clients } = useRetailData();
  const { theme, toggleTheme } = useTheme();

  const { today: todayBirthdays, month: monthBirthdays } = categorizeBirthdays(clients);

  const birthdayBadge =
    todayBirthdays.length > 0
      ? `${todayBirthdays.length} Hoje`
      : monthBirthdays.length > 0
      ? `${monthBirthdays.length} Mês`
      : undefined;

  const primaryTabs: {
    id: AppNavigationRoute;
    label: string;
    icon: React.ElementType;
    matchRoutes: AppNavigationRoute[];
  }[] = [
    { id: 'overview', label: 'Início', icon: LayoutDashboard, matchRoutes: ['overview'] },
    { id: 'pos', label: 'PDV', icon: ShoppingCart, matchRoutes: ['pos'] },
    { id: 'products', label: 'Produtos', icon: Package, matchRoutes: ['products'] },
    { id: 'clients', label: 'Clientes', icon: Users, matchRoutes: ['clients', 'credit'] },
  ];

  const isPrimaryRoute = primaryTabs.some(t => t.matchRoutes.includes(currentRoute));

  const drawerSections: { title: string; items: DrawerItem[] }[] = [
    {
      title: 'Operações da Loja',
      items: [
        { id: 'stock', label: 'Estoque', icon: Boxes },
        { id: 'sales', label: 'Histórico de Vendas', icon: ShoppingBag },
        {
          id: 'birthdays',
          label: 'Aniversariantes',
          icon: Cake,
          badge: birthdayBadge,
          badgeTone: todayBirthdays.length > 0 ? 'warning' : 'primary',
        },
        { id: 'credit', label: 'Crediário & A Prazo', icon: CreditCard },
        { id: 'receivables', label: 'Contas a Receber', icon: DollarSign },
      ],
    },
    {
      title: 'Empresa & Conta',
      items: [
        { id: 'profile', label: 'Meu Perfil', icon: User },
        { id: 'support', label: 'Ajuda & Suporte', icon: HelpCircle },
        {
          id: 'team',
          label: 'Equipe & Permissões',
          icon: UserCheck,
          requiredRoles: ['owner', 'manager'],
        },
        {
          id: 'settings',
          label: 'Configurações',
          icon: Settings,
          requiredRoles: ['owner', 'manager'],
        },
        {
          id: 'raon_admin',
          label: 'Painel RAON Admin',
          icon: ShieldAlert,
          badge: 'Admin',
          badgeTone: 'warning',
          adminOnly: true,
        },
      ],
    },
    {
      title: 'Próximos Módulos',
      items: [
        { id: 'finance', label: 'Financeiro', icon: Wallet, badge: 'Etapa 2', badgeTone: 'soon' },
        { id: 'expenses', label: 'Despesas', icon: Receipt, badge: 'Etapa 2', badgeTone: 'soon' },
        { id: 'inventory', label: 'Inventário', icon: ClipboardList, badge: 'Etapa 2', badgeTone: 'soon' },
        { id: 'online_catalog', label: 'Catálogo Online', icon: Globe, badge: 'Etapa 2', badgeTone: 'soon' },
        { id: 'reports', label: 'Relatórios', icon: BarChart3, badge: 'Etapa 2', badgeTone: 'soon' },
      ],
    },
  ];

  const handleSelectRoute = (route: AppNavigationRoute) => {
    onRouteChange(route);
    setIsDrawerOpen(false);
  };

  return (
    <>
      {/* Fixed Top Tab Bar (Mobile Only) */}
      <nav
        aria-label="Navegação superior mobile"
        className={`fixed left-0 right-0 z-20 md:hidden bg-white/95 dark:bg-[#0B1225]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90 shadow-xs ${
          isAdminPreviewingClient ? 'top-[100px]' : 'top-14'
        }`}
      >
        <div className="grid grid-cols-5 items-center h-14 px-1">
          {primaryTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = !isDrawerOpen && tab.matchRoutes.includes(currentRoute);

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectRoute(tab.id)}
                className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-app-primary'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div
                  className={`w-8 h-6.5 rounded-lg flex items-center justify-center transition-colors ${
                    isActive ? 'bg-app-light text-app-primary' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon
                    className="w-4.5 h-4.5 shrink-0"
                    strokeWidth={isActive ? 2.4 : 2}
                  />
                </div>

                <span
                  className={`text-[10px] leading-none tracking-tight whitespace-nowrap truncate max-w-full ${
                    isActive ? 'font-extrabold' : 'font-semibold'
                  }`}
                >
                  {tab.label}
                </span>

                {isActive && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-app-primary" />
                )}
              </button>
            );
          })}

          {/* 5th Tab: Menu / Mais */}
          {(() => {
            const isMenuActive = isDrawerOpen || !isPrimaryRoute;
            return (
              <button
                type="button"
                onClick={() => setIsDrawerOpen(prev => !prev)}
                className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                  isMenuActive
                    ? 'text-app-primary'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div
                  className={`relative w-8 h-6.5 rounded-lg flex items-center justify-center transition-colors ${
                    isMenuActive ? 'bg-app-light text-app-primary' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <LayoutGrid
                    className="w-4.5 h-4.5 shrink-0"
                    strokeWidth={isMenuActive ? 2.4 : 2}
                  />
                  {todayBirthdays.length > 0 && (
                    <span
                      aria-label={`${todayBirthdays.length} aniversariantes hoje`}
                      className="absolute -top-0.5 -right-1 min-w-[15px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center shadow-xs"
                    >
                      {todayBirthdays.length}
                    </span>
                  )}
                </div>

                <span
                  className={`text-[10px] leading-none tracking-tight whitespace-nowrap ${
                    isMenuActive ? 'font-extrabold' : 'font-semibold'
                  }`}
                >
                  Menu
                </span>

                {isMenuActive && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-app-primary" />
                )}
              </button>
            );
          })()}
        </div>
      </nav>

      {/* Bottom Sheet Drawer for Remaining Modules (Mobile Only) */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex flex-col justify-end bg-black/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => setIsDrawerOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full bg-white dark:bg-[#0E172E] border-t border-slate-200 dark:border-slate-800 rounded-t-3xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
          >
            {/* Drag Handle */}
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 mb-1 shrink-0" />

            {/* Sheet Header */}
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-app-light text-app-primary flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {currentTenant?.name || 'Varejou'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Todos os módulos do aplicativo
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                aria-label="Fechar menu"
                className="min-w-[44px] min-h-[44px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Navigation Sections */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {drawerSections.map(section => {
                const visibleItems = section.items.filter(item => {
                  if (item.adminOnly && !isPlatformAdmin) return false;
                  if (item.requiredRoles && !hasRole(item.requiredRoles)) return false;
                  return true;
                });

                if (visibleItems.length === 0) return null;

                return (
                  <div key={section.title} className="space-y-2.5">
                    <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
                      {section.title}
                    </h3>

                    <div className="grid grid-cols-2 gap-2.5">
                      {visibleItems.map(item => {
                        const Icon = item.icon;
                        const isActive = currentRoute === item.id;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectRoute(item.id)}
                            className={`min-h-[54px] p-3 rounded-2xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                              isActive
                                ? 'bg-app-primary text-white border-app-primary shadow-sm'
                                : 'bg-slate-50 dark:bg-[#080B14] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-app-primary/50'
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-white dark:bg-[#0E172E] text-app-primary border border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold block truncate leading-tight">
                                {item.label}
                              </span>
                              {item.badge && (
                                <span
                                  className={`text-[9px] font-bold uppercase tracking-wider block mt-0.5 ${
                                    isActive
                                      ? 'text-white/90'
                                      : item.badgeTone === 'warning'
                                      ? 'text-rose-500'
                                      : item.badgeTone === 'primary'
                                      ? 'text-app-primary'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sheet Footer Quick Controls */}
            <div className="px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-[#080B14]/80 flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span>Tema Claro</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-slate-600" />
                    <span>Tema Escuro</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  logout();
                }}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/25 text-xs font-bold text-red-600 dark:text-red-400 flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
