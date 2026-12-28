import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  DollarSign,
  CalendarClock,
  Cake,
  UserCircle,
  LogOut,
  RefreshCw,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Eye,
  Handshake,
} from 'lucide-react';
import { AppNavigationRoute, ManagedStoreRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { categorizeOwnerBirthdays, getClientHealth } from '../../lib/adminHelpers';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminClientsView } from './AdminClientsView';
import { AdminPartnersView } from './AdminPartnersView';
import { AdminFinanceView } from './AdminFinanceView';
import { AdminDueDatesView } from './AdminDueDatesView';
import { AdminBirthdaysView } from './AdminBirthdaysView';
import {
  BlockModal,
  ClientFormModal,
  DeleteClientModal,
  GrantDaysModal,
  RenewModal,
} from './AdminModals';
import { ProfileView } from '../profile/ProfileView';

type AdminRoute =
  | 'admin_overview'
  | 'admin_clients'
  | 'admin_partners'
  | 'admin_finance'
  | 'admin_due_dates'
  | 'admin_birthdays'
  | 'profile';

export const SuperAdminShell: React.FC = () => {
  const {
    currentUser,
    managedStores,
    partners,
    adminSettings,
    logout,
    refreshManagedStores,
    toggleStoreBlock,
    adminCreateClient,
    adminUpdateClient,
    adminDeleteClient,
    adminRenewSubscription,
    adminGrantAccessDays,
    enterClientPreview,
  } = useAuth();
  const { effectiveTheme, toggleTheme } = useTheme();

  const [route, setRoute] = useState<AdminRoute>('admin_overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Shared modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ManagedStoreRecord | null>(null);
  const [renewRecord, setRenewRecord] = useState<ManagedStoreRecord | null>(null);
  const [grantRecord, setGrantRecord] = useState<ManagedStoreRecord | null>(null);
  const [blockRecord, setBlockRecord] = useState<ManagedStoreRecord | null>(null);
  const [deleteRecord, setDeleteRecord] = useState<ManagedStoreRecord | null>(null);

  const badgeCounts = useMemo(() => {
    const attention = managedStores.filter(s => {
      const st = getClientHealth(s).status;
      return st === 'overdue' || st === 'due_today' || st === 'blocked';
    }).length;
    const bdaysMonth = categorizeOwnerBirthdays(managedStores).month.length;
    return {
      clients: managedStores.length,
      attention,
      bdaysMonth,
    };
  }, [managedStores]);

  const navItems: { id: AdminRoute; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'admin_overview', label: 'Dashboard', shortLabel: 'Início', icon: LayoutDashboard },
    { id: 'admin_clients', label: 'Clientes & Lojas', shortLabel: 'Clientes', icon: Users, badge: badgeCounts.clients || undefined },
    { id: 'admin_partners', label: 'Parceiros', shortLabel: 'Parceiros', icon: Handshake, badge: partners.length || undefined },
    { id: 'admin_finance', label: 'Financeiro', shortLabel: 'Financeiro', icon: DollarSign },
    { id: 'admin_due_dates', label: 'Vencimentos', shortLabel: 'Vencim.', icon: CalendarClock, badge: badgeCounts.attention || undefined },
    { id: 'admin_birthdays', label: 'Aniversariantes', shortLabel: 'Anivers.', icon: Cake, badge: badgeCounts.bdaysMonth || undefined },
    { id: 'profile', label: 'Meu Perfil', shortLabel: 'Perfil', icon: UserCircle },
  ];

  const handleNavigate = (next: AppNavigationRoute) => {
    if (
      next === 'admin_overview' ||
      next === 'admin_clients' ||
      next === 'admin_partners' ||
      next === 'admin_finance' ||
      next === 'admin_due_dates' ||
      next === 'admin_birthdays' ||
      next === 'profile'
    ) {
      setRoute(next);
    } else {
      setRoute('admin_overview');
    }
  };

  const openNewClient = () => {
    setEditingRecord(null);
    setIsFormOpen(true);
  };

  const openEditClient = (rec: ManagedStoreRecord) => {
    setEditingRecord(rec);
    setIsFormOpen(true);
  };

  const activeNav = navItems.find(n => n.id === route) || navItems[0];

  const renderContent = () => {
    switch (route) {
      case 'admin_overview':
        return (
          <AdminOverviewView
            onNavigate={handleNavigate}
            onOpenNewClient={openNewClient}
            onRenewClient={rec => setRenewRecord(rec)}
          />
        );
      case 'admin_clients':
        return (
          <AdminClientsView
            onOpenNewClient={openNewClient}
            onEditClient={openEditClient}
            onRenewClient={rec => setRenewRecord(rec)}
            onGrantDays={rec => setGrantRecord(rec)}
            onBlockClient={rec => setBlockRecord(rec)}
            onDeleteClient={rec => setDeleteRecord(rec)}
            onPreviewClient={rec => enterClientPreview(rec.tenant.id)}
          />
        );
      case 'admin_partners':
        return <AdminPartnersView />;
      case 'admin_finance':
        return <AdminFinanceView />;
      case 'admin_due_dates':
        return (
          <AdminDueDatesView
            onRenewClient={rec => setRenewRecord(rec)}
            onGrantDays={rec => setGrantRecord(rec)}
            onBlockClient={rec => setBlockRecord(rec)}
          />
        );
      case 'admin_birthdays':
        return <AdminBirthdaysView onEditClient={openEditClient} />;
      case 'profile':
        return <ProfileView />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex fixed top-0 left-0 bottom-0 z-40 flex-col bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Brand */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                  Varejou Admin
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  Super Administrador
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && (
                  <>
                    <span className="truncate flex-1 text-left">{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-md ${
                          active
                            ? 'bg-white/20 dark:bg-slate-950/20'
                            : item.id === 'admin_due_dates'
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {/* Admin Account & Preview Switch & Logout */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => enterClientPreview()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer shadow-xs"
            title="Abrir todo o aplicativo como o cliente vê"
          >
            <Eye className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Visão do Cliente</span>}
          </button>
          {!sidebarCollapsed && (
            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {currentUser?.fullName || 'Administrador'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {currentUser?.email}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => logout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
            title="Sair da conta"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Sair</span>}
          </button>
        </div>
      </aside>

      {/* Top Header */}
      <header
        className={`fixed top-0 right-0 left-0 z-30 h-16 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 flex items-center justify-between gap-3 transition-all duration-200 ${
          sidebarCollapsed ? 'md:left-20' : 'md:left-64'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="md:hidden w-8 h-8 rounded-lg bg-slate-900 dark:bg-amber-500 text-amber-400 dark:text-slate-950 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 hidden sm:block">
              Painel Super Admin
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeNav.label}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => enterClientPreview()}
            title="Trocar para a visão completa do aplicativo como cliente"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Ver como Cliente</span>
            <span className="sm:hidden">Cliente</span>
          </button>
          <button
            type="button"
            onClick={() => refreshManagedStores()}
            title="Atualizar dados"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title={effectiveTheme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
          >
            {effectiveTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => logout()}
            title="Sair"
            className="md:hidden p-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Top Tab Bar (fixed right below Header) */}
      <nav
        aria-label="Navegação administrativa mobile"
        className="md:hidden fixed top-16 left-0 right-0 z-20 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-2 py-1.5"
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`relative flex-1 min-w-[60px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-bold transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.shortLabel}</span>
                {item.badge !== undefined && !active && item.id === 'admin_due_dates' && (
                  <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-red-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main
        className={`pt-32 pb-10 px-3.5 sm:px-6 md:pt-22 md:pb-12 md:px-8 transition-all duration-200 ${
          sidebarCollapsed ? 'md:ml-20' : 'md:ml-64'
        }`}
      >
        <div className="max-w-7xl mx-auto">{renderContent()}</div>
      </main>

      {/* Shared In-App Admin Modals */}
      <ClientFormModal
        isOpen={isFormOpen}
        editingRecord={editingRecord}
        defaultMonthlyFee={adminSettings.defaultMonthlyFee}
        onClose={() => {
          setIsFormOpen(false);
          setEditingRecord(null);
        }}
        onCreate={adminCreateClient}
        onUpdate={adminUpdateClient}
      />

      <RenewModal
        record={renewRecord}
        defaultMonthlyFee={adminSettings.defaultMonthlyFee}
        onClose={() => setRenewRecord(null)}
        onConfirm={adminRenewSubscription}
      />

      <GrantDaysModal
        record={grantRecord}
        onClose={() => setGrantRecord(null)}
        onConfirm={adminGrantAccessDays}
      />

      <BlockModal
        record={blockRecord}
        onClose={() => setBlockRecord(null)}
        onConfirm={(tenantId, reason) => toggleStoreBlock(tenantId, true, reason)}
      />

      <DeleteClientModal
        record={deleteRecord}
        onClose={() => setDeleteRecord(null)}
        onConfirm={adminDeleteClient}
      />
    </div>
  );
};
