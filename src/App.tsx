import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { RetailDataProvider } from './context/RetailDataContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { Breadcrumbs } from './components/layout/Breadcrumbs';
import { MobileBottomNav } from './components/layout/MobileBottomNav';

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
import { RaonAdminView } from './features/admin/RaonAdminView';
import { SupportView } from './features/support/SupportView';
import { UnderConstructionView } from './features/future-modules/UnderConstructionView';

// Real Retail Operations Modules
import { PosView } from './features/pos/PosView';
import { ProductsView } from './features/products/ProductsView';
import { StockView } from './features/stock/StockView';
import { ClientsView } from './features/clients/ClientsView';
import { BirthdaysView } from './features/clients/BirthdaysView';
import { SalesHistoryView } from './features/sales/SalesHistoryView';

import { AppNavigationRoute } from './types';

function AppContent() {
  const {
    isAuthenticated,
    isLoading,
    userTenants,
    currentTenant,
    hasPaidAccess,
    isAccessBlocked,
    isPlatformAdmin,
    toggleStoreBlock,
  } = useAuth();

  // Navigation route
  const [currentRoute, setCurrentRoute] = useState<AppNavigationRoute>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Auth sub-screens
  const isAutoStoreRegistration = typeof window !== 'undefined' && window.location.search.includes('cadastro=loja');
  const [authScreen, setAuthScreen] = useState<'login' | 'register'>(
    isAutoStoreRegistration ? 'register' : 'login'
  );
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
          src="/assets/aistudio/logovarejo_0f870eab.png" 
          alt="Varejou" 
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
            onOpenForgotPassword={() => setIsForgotPasswordOpen(true)}
            onOpenSupabaseSetup={() => setIsSupabaseSetupOpen(true)}
          />
        ) : (
          <RegisterView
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

  // Bloqueio manual pelo Gestor Máximo (impede acesso até liberação)
  if (!isPlatformAdmin && isAccessBlocked) {
    return <BlockedAccessView />;
  }

  // Acesso Bloqueado antes de confirmar pagamento (exceto Admin Geral e contas liberadas)
  if (!hasPaidAccess) {
    return <PaymentCheckoutView />;
  }

  // First access check: user has no company created yet
  if (userTenants.length === 0) {
    return <OnboardingView onComplete={() => setCurrentRoute('overview')} />;
  }

  // Render view by route
  const renderCurrentView = () => {
    switch (currentRoute) {
      case 'overview':
        return <DashboardOverview onNavigate={setCurrentRoute} />;
      case 'pos':
        return <PosView onNavigate={setCurrentRoute} />;
      case 'products':
        return <ProductsView />;
      case 'stock':
        return <StockView />;
      case 'sales':
        return <SalesHistoryView onNavigate={setCurrentRoute} />;
      case 'receivables':
        return <SalesHistoryView onNavigate={setCurrentRoute} />;
      case 'clients':
      case 'credit':
        return <ClientsView />;
      case 'birthdays':
        return <BirthdaysView onNavigate={setCurrentRoute} />;
      case 'profile':
        return <ProfileView />;
      case 'settings':
        return <CompanySettingsView />;
      case 'team':
        return <TeamManagementView />;
      case 'raon_admin':
        return <RaonAdminView onNavigate={setCurrentRoute} />;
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
      {/* Sidebar */}
      <Sidebar
        currentRoute={currentRoute}
        onRouteChange={setCurrentRoute}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Top Header */}
      <Header
        collapsed={sidebarCollapsed}
        currentRoute={currentRoute}
        onRouteChange={setCurrentRoute}
        onOpenCreateTenant={() => setIsCreateTenantOpen(true)}
        onOpenSupabaseAssistant={() => setIsSupabaseSetupOpen(true)}
      />

      {/* Main Content Area */}
      <main 
        className={`pt-32 pb-8 px-3.5 sm:px-6 md:pt-24 md:pb-12 md:px-8 transition-all duration-300 ease-in-out ${
          sidebarCollapsed ? 'md:ml-20' : 'md:ml-72'
        }`}
      >
        <div className="max-w-7xl mx-auto">
          {isPlatformAdmin && currentTenant?.isBlocked && (
            <div className="mb-4 p-3 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-bold text-red-600 dark:text-red-400">
                Modo Gestor: você está visualizando "{currentTenant.name}" (esta loja está BLOQUEADA para o lojista).
              </span>
              <button
                type="button"
                onClick={() => toggleStoreBlock(currentTenant.id, false)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] self-start sm:self-auto cursor-pointer"
              >
                Liberar Acesso da Loja
              </button>
            </div>
          )}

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
