import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { RetailDataProvider } from './context/RetailDataContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { Breadcrumbs } from './components/layout/Breadcrumbs';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { AdminPreviewBar } from './components/layout/AdminPreviewBar';

// Features
import { LoginView } from './features/auth/LoginView';
import { RegisterView } from './features/auth/RegisterView';
import { ForgotPasswordModal } from './features/auth/ForgotPasswordModal';
import { OnboardingView } from './features/auth/OnboardingView';
import { SupabaseSetupModal } from './features/auth/SupabaseSetupModal';
import { PaymentCheckoutView } from './features/payment/PaymentCheckoutView';
import { BlockedAccessView } from './features/auth/BlockedAccessView';

import { DashboardOverview } from './features/dashboard/DashboardOverview';
import { ProfileView } from './features/profile/ProfileView';
import { CompanySettingsView } from './features/tenants/CompanySettingsView';
import { CreateTenantModal } from './features/tenants/CreateTenantModal';
import { TeamManagementView } from './features/team/TeamManagementView';
import { SuperAdminShell } from './features/admin/SuperAdminShell';
import { PartnerRegisterView } from './features/partner/PartnerRegisterView';
import { PartnerDashboardView } from './features/partner/PartnerDashboardView';
import { SupportView } from './features/support/SupportView';
import { UnderConstructionView } from './features/future-modules/UnderConstructionView';

// Real Retail Operations Modules
import { PosView } from './features/pos/PosView';
import { ProductsView } from './features/products/ProductsView';
import { StockView } from './features/stock/StockView';
import { ClientsView } from './features/clients/ClientsView';
import { BirthdaysView } from './features/clients/BirthdaysView';
import { SalesHistoryView } from './features/sales/SalesHistoryView';
import { ReceivablesView } from './features/receivables/ReceivablesView';
import { CrediarioView } from './features/crediario/CrediarioView';
import { CashRegisterView } from './features/cash/CashRegisterView';
import { FinanceView } from './features/finance/FinanceView';

import { AppNavigationRoute } from './types';
import {
  BillingCycle,
  loadSelectedPlan,
  saveSelectedPlan,
  SelectedPlanState,
  VarejouPlanId,
} from './lib/plans';

function AppContent() {
  const {
    isAuthenticated,
    isLoading,
    userTenants,
    currentTenant,
    hasPaidAccess,
    isAccessBlocked,
    isPlatformAdmin,
    isPartner,
    isAdminPreviewingClient,
    exitClientPreview,
  } = useAuth();

  // Navigation route
  const [currentRoute, setCurrentRoute] = useState<AppNavigationRoute>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Auth sub-screens
  const searchParams = typeof window !== 'undefined' ? window.location.search : '';
  const isAutoStoreRegistration =
    searchParams.includes('cadastro=loja') || searchParams.includes('ref=');
  const isAutoPartnerRegistration = searchParams.includes('cadastro=parceiro');
  const [authScreen, setAuthScreen] = useState<'login' | 'register' | 'partner_register'>(
    isAutoPartnerRegistration
      ? 'partner_register'
      : isAutoStoreRegistration
      ? 'register'
      : 'login'
  );
  const [selectedPlan, setSelectedPlan] = useState<SelectedPlanState>(() => loadSelectedPlan());
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [isSupabaseSetupOpen, setIsSupabaseSetupOpen] = useState(false);
  const [isCreateTenantOpen, setIsCreateTenantOpen] = useState(false);

  // Check auto-registration link when already authenticated
  useEffect(() => {
    if (isAuthenticated && isAutoStoreRegistration) {
      setIsCreateTenantOpen(true);
    }
  }, [isAuthenticated, isAutoStoreRegistration]);

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
        <img 
          src="/logovarejo.png" 
          alt="Varejou" 
          onError={e => {
            (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
          }}
          className="w-16 h-16 object-contain animate-pulse mb-4 filter drop-shadow-xl" 
        />
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Carregando ambiente Varejou...
        </p>
      </div>
    );
  }

  // Not authenticated
  if (!isAuthenticated) {
    return (
      <>
        {authScreen === 'login' ? (
          <LoginView
            onSwitchToRegister={() => setAuthScreen('register')}
            onSwitchToPartnerRegister={() => setAuthScreen('partner_register')}
            onSelectPlan={(planId: VarejouPlanId, billingCycle: BillingCycle) => {
              const next = { planId, billingCycle };
              saveSelectedPlan(next);
              setSelectedPlan(next);
              setAuthScreen('register');
            }}
            onOpenForgotPassword={() => setIsForgotPasswordOpen(true)}
            onOpenSupabaseSetup={() => setIsSupabaseSetupOpen(true)}
          />
        ) : authScreen === 'partner_register' ? (
          <PartnerRegisterView
            onSwitchToLogin={() => setAuthScreen('login')}
            onSuccessEnterDashboard={() => {}}
          />
        ) : (
          <RegisterView
            selectedPlan={selectedPlan}
            onChangePlan={(planId: VarejouPlanId, billingCycle: BillingCycle) => {
              const next = { planId, billingCycle };
              saveSelectedPlan(next);
              setSelectedPlan(next);
            }}
            onSwitchToLogin={() => setAuthScreen('login')}
            onSuccessRegister={() => {
              // Successfully registered: now automatically goes to payment area
            }}
          />
        )}

        <ForgotPasswordModal
          isOpen={isForgotPasswordOpen}
          onClose={() => setIsForgotPasswordOpen(false)}
        />

        <SupabaseSetupModal
          isOpen={isSupabaseSetupOpen}
          onClose={() => setIsSupabaseSetupOpen(false)}
        />
      </>
    );
  }

  // Painel Exclusivo do Super Admin (agenciaraon@gmail.com) — sem PDV, roupas ou loja
  // Quando em "Visão do Cliente", exibe todo o aplicativo completo com a barra superior de retorno.
  if (isPlatformAdmin && !isAdminPreviewingClient) {
    return <SuperAdminShell />;
  }

  // Painel Exclusivo do Parceiro — sem acesso a dados internos das lojas
  if (isPartner) {
    return <PartnerDashboardView />;
  }

  // Bloqueio manual pelo Gestor Máximo (impede acesso até liberação; nunca bloqueia Super Admin em preview)
  if (isAccessBlocked && !isAdminPreviewingClient) {
    return <BlockedAccessView />;
  }

  // Acesso Bloqueado antes de confirmar pagamento (exceto contas liberadas ou Super Admin em preview)
  if (!hasPaidAccess && !isAdminPreviewingClient) {
    return <PaymentCheckoutView />;
  }

  // First access check: user has no company created yet
  if (userTenants.length === 0 && !isAdminPreviewingClient) {
    return <OnboardingView onComplete={() => setCurrentRoute('overview')} />;
  }

  // Render view by route
  const renderCurrentView = () => {
    switch (currentRoute) {
      case 'overview':
        return <DashboardOverview onNavigate={setCurrentRoute} />;
      case 'pos':
        return <PosView onNavigate={setCurrentRoute} />;
      case 'cash_register':
        return <CashRegisterView />;
      case 'products':
        return <ProductsView />;
      case 'stock':
        return <StockView />;
      case 'sales':
        return <SalesHistoryView onNavigate={setCurrentRoute} />;
      case 'finance':
        return <FinanceView onNavigate={setCurrentRoute} />;
      case 'receivables':
        return <ReceivablesView />;
      case 'clients':
        return <ClientsView />;
      case 'credit':
        return <CrediarioView />;
      case 'birthdays':
        return <BirthdaysView onNavigate={setCurrentRoute} />;
      case 'profile':
        return <ProfileView />;
      case 'settings':
        return <CompanySettingsView />;
      case 'team':
        return <TeamManagementView />;
      case 'raon_admin':
        if (isPlatformAdmin && isAdminPreviewingClient) {
          exitClientPreview();
          return null;
        }
        return <DashboardOverview onNavigate={setCurrentRoute} />;
      case 'support':
        return <SupportView />;
      default:
        return (
          <UnderConstructionView
            route={currentRoute}
            onNavigateOverview={() => setCurrentRoute('overview')}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* Barra persistente de retorno ao Super Admin (quando em Visão do Cliente) */}
      <AdminPreviewBar />

      {/* Sidebar */}
      <Sidebar
        currentRoute={currentRoute}
        onRouteChange={route => {
          if (route === 'raon_admin' && isPlatformAdmin && isAdminPreviewingClient) {
            exitClientPreview();
            return;
          }
          setCurrentRoute(route);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Top Header */}
      <Header
        collapsed={sidebarCollapsed}
        currentRoute={currentRoute}
        onRouteChange={route => {
          if (route === 'raon_admin' && isPlatformAdmin && isAdminPreviewingClient) {
            exitClientPreview();
            return;
          }
          setCurrentRoute(route);
        }}
        onOpenCreateTenant={() => setIsCreateTenantOpen(true)}
        onOpenSupabaseAssistant={() => setIsSupabaseSetupOpen(true)}
      />

      {/* Main Content Area */}
      <main 
        className={`pb-8 px-3.5 sm:px-6 md:pb-12 md:px-8 transition-all duration-300 ease-in-out ${
          isAdminPreviewingClient ? 'pt-[172px] md:pt-[140px]' : 'pt-32 md:pt-24'
        } ${
          sidebarCollapsed ? 'md:ml-20' : 'md:ml-72'
        }`}
      >
        <div className="max-w-7xl mx-auto">
          <Breadcrumbs
            currentRoute={currentRoute}
            tenantName={currentTenant?.name}
            onRouteChange={setCurrentRoute}
          />

          {renderCurrentView()}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar & Drawer */}
      <MobileBottomNav
        currentRoute={currentRoute}
        onRouteChange={setCurrentRoute}
      />

      {/* Global Modals */}
      <CreateTenantModal
        isOpen={isCreateTenantOpen}
        onClose={() => setIsCreateTenantOpen(false)}
      />

      <SupabaseSetupModal
        isOpen={isSupabaseSetupOpen}
        onClose={() => setIsSupabaseSetupOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RetailDataProvider>
          <AppContent />
        </RetailDataProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
