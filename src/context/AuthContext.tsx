import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { 
  Profile, Tenant, TenantMember, RoleCode, 
  TenantSettings, TenantInvitation, ManagedStoreRecord 
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface RegisterData {
  fullName: string;
  storeName: string;
  storeWhatsApp: string;
  email: string;
  password?: string;
  storeColor?: string;
}

interface AuthContextType {
  // State
  isAuthenticated: boolean;
  isLoading: boolean;
  isSandboxMode: boolean;
  currentUser: Profile | null;
  currentTenant: Tenant | null;
  userTenants: Tenant[];
  managedStores: ManagedStoreRecord[];
  currentMemberRole: RoleCode | null;
  tenantMembers: TenantMember[];
  tenantSettings: TenantSettings | null;
  isPlatformAdmin: boolean;
  hasPaidAccess: boolean;
  isAccessBlocked: boolean;
  blockedReason?: string;
  invitations: TenantInvitation[];

  // Actions
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  register: (
    dataOrFullName: RegisterData | string, 
    email?: string, 
    password?: string
  ) => Promise<{ success: boolean; error?: string }>;
  confirmPayment: (method: 'pix' | 'cartao', transactionId?: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  updateProfile: (data: { fullName?: string; phone?: string; avatarUrl?: string | null }) => Promise<void>;
  createTenant: (data: { name: string; segment: string; phone?: string; documentNumber?: string }) => Promise<{ success: boolean; tenantId?: string; error?: string }>;
  switchTenant: (tenantId: string) => void;
  updateTenant: (tenantId: string, updates: Partial<Tenant>) => Promise<void>;
  updateTenantSettings: (settings: Partial<TenantSettings>) => Promise<void>;
  inviteMember: (email: string, roleCode: RoleCode) => Promise<{ success: boolean; error?: string }>;
  updateMemberRole: (memberId: string, roleCode: RoleCode) => Promise<{ success: boolean; error?: string }>;
  removeMember: (memberId: string) => Promise<{ success: boolean; error?: string }>;
  toggleStoreBlock: (tenantId: string, blocked: boolean, reason?: string) => void;
  refreshManagedStores: () => void;
  hasRole: (roles: RoleCode | RoleCode[]) => boolean;
  setSandboxMode: (enabled: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const GLOBAL_STORES_KEY = 'varejou_global_stores';
const EXEMPT_FREE_EMAILS = ['sandradanila@hotmail.com', 'somosraon@gmail.com', 'agenciaraon@gmail.com'];

// Initial Sandbox Mock Data (Separado, isolado e identificado)
const SANDBOX_PROFILES: Profile[] = [
  {
    id: 'user-thiago-raon',
    email: 'agenciaraon@gmail.com',
    fullName: 'Thiago Pinheiro',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
    phone: '(71) 98303-2979',
    isPlatformAdmin: true,
    createdAt: '2025-01-01T10:00:00Z',
    updatedAt: '2025-01-01T10:00:00Z',
  },
  {
    id: 'user-mateus-lima',
    email: 'mateus.lima@raonsystem.com.br',
    fullName: 'Mateus Lima',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
    phone: '(71) 98303-2979',
    isPlatformAdmin: false,
    createdAt: '2025-01-15T10:00:00Z',
    updatedAt: '2025-01-15T10:00:00Z',
  },
  {
    id: 'user-gabriela-alencar',
    email: 'gabriela.alencar@raonsystem.com.br',
    fullName: 'Gabriela Alencar',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80',
    phone: '(71) 98303-2979',
    isPlatformAdmin: false,
    createdAt: '2025-02-01T10:00:00Z',
    updatedAt: '2025-02-01T10:00:00Z',
  },
];

const SANDBOX_TENANTS: Tenant[] = [
  {
    id: 'tenant-loja-1',
    name: 'Moda Elegance Varejo',
    slug: 'moda-elegance',
    legalName: 'Elegance Vestuário e Calçados LTDA',
    documentNumber: '12.345.678/0001-90',
    email: 'contato@modaelegance.com.br',
    phone: '(71) 98303-2979',
    segment: 'Moda & Vestuário',
    status: 'active',
    logoUrl: null,
    createdAt: '2025-01-01T10:00:00Z',
    updatedAt: '2025-01-01T10:00:00Z',
  },
  {
    id: 'tenant-loja-2',
    name: 'Bella Cosméticos & Perfumaria',
    slug: 'bella-cosmeticos',
    legalName: 'Bella Beleza & Bem-Estar EIRELI',
    documentNumber: '28.901.234/0001-55',
    email: 'gerencia@bellacosmeticos.com.br',
    phone: '(75) 99105-5716',
    segment: 'Cosméticos & Beleza',
    status: 'active',
    logoUrl: null,
    createdAt: '2025-02-10T10:00:00Z',
    updatedAt: '2025-02-10T10:00:00Z',
  },
];

const ROLE_NAMES: Record<RoleCode, string> = {
  owner: 'Proprietário',
  manager: 'Gerente',
  cashier: 'Operador de Caixa',
  sales: 'Vendedor',
  stock: 'Estoquista',
  financial: 'Financeiro',
  client: 'Cliente',
};

function safeParseJSON<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_SOMOSRAON_TENANT: Tenant = {
  id: 'tenant-somosraon',
  name: 'Loja Varejou RAON',
  slug: 'loja-varejou-raon',
  legalName: 'RAON Moda & Comércio LTDA',
  documentNumber: '34.567.890/0001-12',
  email: 'somosraon@gmail.com',
  ownerName: 'Usuário Varejou (RAON)',
  ownerEmail: 'somosraon@gmail.com',
  phone: '(75) 98864-4742',
  segment: 'Moda, Calçados & Variedades',
  status: 'active',
  paymentStatus: 'confirmed',
  logoUrl: null,
  createdAt: '2025-02-15T10:00:00Z',
  updatedAt: '2025-02-15T10:00:00Z',
};

function buildMergedGlobalStores(): ManagedStoreRecord[] {
  const existingGlobal = safeParseJSON<ManagedStoreRecord[]>(
    localStorage.getItem(GLOBAL_STORES_KEY),
    []
  );
  const storeMap = new Map<string, ManagedStoreRecord>();

  // 1. Existing persisted global store records (preserve manual blocks & status)
  for (const rec of existingGlobal) {
    if (rec?.tenant?.id) {
      storeMap.set(rec.tenant.id, rec);
    }
  }

  // 2. Ensure built-in sandbox tenants exist in registry
  for (const t of SANDBOX_TENANTS) {
    if (!storeMap.has(t.id)) {
      storeMap.set(t.id, {
        tenant: {
          ...t,
          ownerName: 'Thiago Pinheiro',
          ownerEmail: 'agenciaraon@gmail.com',
        },
        ownerName: 'Thiago Pinheiro',
        ownerEmail: 'agenciaraon@gmail.com',
        ownerPhone: t.phone || '(71) 98303-2979',
        paymentStatus: 'confirmed',
        isBlocked: false,
        isPaymentExempt: true,
        registeredAt: t.createdAt,
      });
    }
  }

  // 3. Ensure somosraon@gmail.com default store exists in registry
  if (!storeMap.has(DEFAULT_SOMOSRAON_TENANT.id)) {
    storeMap.set(DEFAULT_SOMOSRAON_TENANT.id, {
      tenant: DEFAULT_SOMOSRAON_TENANT,
      ownerName: 'Usuário Varejou (RAON)',
      ownerEmail: 'somosraon@gmail.com',
      ownerPhone: DEFAULT_SOMOSRAON_TENANT.phone || '(75) 98864-4742',
      paymentStatus: 'confirmed',
      isBlocked: false,
      isPaymentExempt: true,
      registeredAt: DEFAULT_SOMOSRAON_TENANT.createdAt,
    });
  }

  // 4. Merge all accounts from varejou_registered_accounts
  const accounts = safeParseJSON<any[]>(
    localStorage.getItem('varejou_registered_accounts'),
    []
  );
  for (const acc of accounts) {
    const email = (acc?.email || acc?.profile?.email || '').trim().toLowerCase();
    const tenant: Tenant | undefined = acc?.tenant;
    if (!tenant?.id) continue;

    const existing = storeMap.get(tenant.id);
    const isExempt = EXEMPT_FREE_EMAILS.includes(email);
    const isBlocked = existing?.isBlocked ?? Boolean(acc?.isBlocked || tenant.isBlocked || tenant.status === 'suspended');
    const paymentStatus: 'pending' | 'confirmed' =
      isExempt || existing?.paymentStatus === 'confirmed' || acc?.profile?.paymentStatus === 'confirmed' || tenant.paymentStatus === 'confirmed'
        ? 'confirmed'
        : 'pending';

    storeMap.set(tenant.id, {
      tenant: {
        ...tenant,
        ...(existing?.tenant || {}),
        name: tenant.name || existing?.tenant?.name || 'Loja Sem Nome',
        phone: tenant.phone || acc?.profile?.phone || existing?.ownerPhone || '',
        ownerName: acc?.profile?.fullName || tenant.ownerName || existing?.ownerName || email,
        ownerEmail: email || tenant.ownerEmail || existing?.ownerEmail,
        paymentStatus,
        isBlocked,
        status: isBlocked ? 'suspended' : paymentStatus === 'confirmed' ? 'active' : 'pending_payment',
        blockedAt: existing?.blockedAt,
        blockedReason: existing?.blockedReason,
      },
      ownerName: acc?.profile?.fullName || existing?.ownerName || 'Lojista',
      ownerEmail: email || existing?.ownerEmail || '',
      ownerPhone: tenant.phone || acc?.profile?.phone || existing?.ownerPhone || '',
      paymentStatus,
      isBlocked,
      isPaymentExempt: isExempt || Boolean(existing?.isPaymentExempt),
      blockedAt: existing?.blockedAt,
      blockedReason: existing?.blockedReason,
      registeredAt: tenant.createdAt || existing?.registeredAt || new Date().toISOString(),
    });
  }

  // 5. Scan all varejou_user_tenants_* keys (captures sandradanila@hotmail.com OnboardingView stores and multi-store owners)
  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('varejou_user_tenants_')) continue;
      const ownerEmail = key.replace('varejou_user_tenants_', '').trim().toLowerCase();
      const userStores = safeParseJSON<Tenant[]>(localStorage.getItem(key), []);
      const matchedAcc = accounts.find(a => (a?.email || '').toLowerCase() === ownerEmail);

      for (const t of userStores) {
        if (!t?.id) continue;
        const existing = storeMap.get(t.id);
        const isExempt = EXEMPT_FREE_EMAILS.includes(ownerEmail);
        const isBlocked = existing?.isBlocked ?? Boolean(t.isBlocked || t.status === 'suspended');
        const defaultName =
          ownerEmail === 'sandradanila@hotmail.com'
            ? 'Sandra Danila'
            : matchedAcc?.profile?.fullName || t.ownerName || existing?.ownerName || ownerEmail;
        const paymentStatus: 'pending' | 'confirmed' =
          isExempt || existing?.paymentStatus === 'confirmed' || t.paymentStatus === 'confirmed' || t.status === 'active'
            ? 'confirmed'
            : 'pending';

        storeMap.set(t.id, {
          tenant: {
            ...t,
            ...(existing?.tenant || {}),
            name: t.name || existing?.tenant?.name || 'Loja Cadastrada',
            phone: t.phone || existing?.ownerPhone || matchedAcc?.profile?.phone || '',
            ownerName: defaultName,
            ownerEmail,
            paymentStatus,
            isBlocked,
            status: isBlocked ? 'suspended' : paymentStatus === 'confirmed' ? 'active' : 'pending_payment',
            blockedAt: existing?.blockedAt,
            blockedReason: existing?.blockedReason,
          },
          ownerName: defaultName,
          ownerEmail,
          ownerPhone: t.phone || existing?.ownerPhone || matchedAcc?.profile?.phone || '',
          paymentStatus,
          isBlocked,
          isPaymentExempt: isExempt || Boolean(existing?.isPaymentExempt),
          blockedAt: existing?.blockedAt,
          blockedReason: existing?.blockedReason,
          registeredAt: t.createdAt || existing?.registeredAt || new Date().toISOString(),
        });
      }
    }
  }

  const merged = Array.from(storeMap.values()).sort(
    (a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime()
  );

  try {
    localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }

  return merged;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSandboxMode, setIsSandboxModeState] = useState<boolean>(() => {
    return !isSupabaseConfigured;
  });

  const [managedStores, setManagedStores] = useState<ManagedStoreRecord[]>(() => buildMergedGlobalStores());

  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    return safeParseJSON<Profile | null>(localStorage.getItem('raon_user'), null);
  });

  const [userTenants, setUserTenants] = useState<Tenant[]>(() => {
    const savedUser = safeParseJSON<Profile | null>(localStorage.getItem('raon_user'), null);
    if (savedUser?.isPlatformAdmin) {
      return buildMergedGlobalStores().map(ms => ms.tenant);
    }
    return safeParseJSON<Tenant[]>(localStorage.getItem('raon_tenants'), SANDBOX_TENANTS);
  });

  const [currentTenantId, setCurrentTenantId] = useState<string>(() => {
    return localStorage.getItem('raon_current_tenant_id') || 'tenant-loja-1';
  });

  const [tenantMembers, setTenantMembers] = useState<TenantMember[]>(() => {
    const saved = safeParseJSON<TenantMember[] | null>(localStorage.getItem('raon_tenant_members'), null);
    if (saved && saved.length > 0) return saved;

    return [
      {
        id: 'tm-1',
        tenantId: 'tenant-loja-1',
        userId: 'user-thiago-raon',
        roleId: 'role-owner',
        roleCode: 'owner',
        roleName: 'Proprietário',
        status: 'active',
        userName: 'Thiago Pinheiro',
        userEmail: 'agenciaraon@gmail.com',
        userPhone: '(71) 98303-2979',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
        createdAt: '2025-01-01T10:00:00Z',
      },
      {
        id: 'tm-2',
        tenantId: 'tenant-loja-1',
        userId: 'user-mateus-lima',
        roleId: 'role-manager',
        roleCode: 'manager',
        roleName: 'Gerente',
        status: 'active',
        userName: 'Mateus Lima',
        userEmail: 'mateus.lima@raonsystem.com.br',
        userPhone: '(71) 98303-2979',
        avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
        createdAt: '2025-01-15T10:00:00Z',
      },
      {
        id: 'tm-3',
        tenantId: 'tenant-loja-1',
        userId: 'user-gabriela-alencar',
        roleId: 'role-financial',
        roleCode: 'financial',
        roleName: 'Financeiro',
        status: 'active',
        userName: 'Gabriela Alencar',
        userEmail: 'gabriela.alencar@raonsystem.com.br',
        userPhone: '(71) 98303-2979',
        avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80',
        createdAt: '2025-02-01T10:00:00Z',
      },
    ];
  });

  const [invitations, setInvitations] = useState<TenantInvitation[]>(() => {
    return safeParseJSON<TenantInvitation[]>(localStorage.getItem('raon_invitations'), []);
  });

  const [tenantSettings, setTenantSettings] = useState<TenantSettings | null>(() => {
    const saved = safeParseJSON<TenantSettings | null>(localStorage.getItem(`raon_settings_${currentTenantId}`), null);
    if (saved) return saved;

    return {
      tenantId: currentTenantId,
      theme: 'system',
      accentColor: '#345CF3',
      timezone: 'America/Bahia',
      currency: 'BRL',
      address: {
        city: 'Salvador',
        state: 'BA',
        neighborhood: 'Pituba',
      },
      updatedAt: new Date().toISOString(),
    };
  });

  // Helper to sync a store up to the global registry
  const upsertStoreInRegistry = useCallback(
    (
      tenant: Tenant,
      ownerInfo: { ownerName: string; ownerEmail: string; ownerPhone?: string; paymentStatus?: 'pending' | 'confirmed'; isBlocked?: boolean }
    ) => {
      const email = ownerInfo.ownerEmail.trim().toLowerCase();
      const isExempt = EXEMPT_FREE_EMAILS.includes(email);
      const currentList = buildMergedGlobalStores();
      const existing = currentList.find(item => item.tenant.id === tenant.id);

      const isBlocked = ownerInfo.isBlocked ?? existing?.isBlocked ?? Boolean(tenant.isBlocked || tenant.status === 'suspended');
      const paymentStatus: 'pending' | 'confirmed' =
        isExempt || ownerInfo.paymentStatus === 'confirmed' || tenant.paymentStatus === 'confirmed' || existing?.paymentStatus === 'confirmed'
          ? 'confirmed'
          : 'pending';

      const updatedRecord: ManagedStoreRecord = {
        tenant: {
          ...tenant,
          ownerName: ownerInfo.ownerName || tenant.ownerName || existing?.ownerName || email,
          ownerEmail: email,
          phone: ownerInfo.ownerPhone || tenant.phone || existing?.ownerPhone || '',
          paymentStatus,
          isBlocked,
          status: isBlocked ? 'suspended' : paymentStatus === 'confirmed' ? 'active' : 'pending_payment',
        },
        ownerName: ownerInfo.ownerName || existing?.ownerName || email,
        ownerEmail: email,
        ownerPhone: ownerInfo.ownerPhone || tenant.phone || existing?.ownerPhone || '',
        paymentStatus,
        isBlocked,
        isPaymentExempt: isExempt,
        blockedAt: isBlocked ? existing?.blockedAt || new Date().toISOString() : undefined,
        blockedReason: isBlocked ? existing?.blockedReason : undefined,
        registeredAt: tenant.createdAt || existing?.registeredAt || new Date().toISOString(),
      };

      const nextList = [
        updatedRecord,
        ...currentList.filter(item => item.tenant.id !== tenant.id),
      ];
      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(nextList));
      setManagedStores(nextList);
      return nextList;
    },
    []
  );

  const refreshManagedStores = useCallback(() => {
    const merged = buildMergedGlobalStores();
    setManagedStores(merged);

    if (currentUser?.isPlatformAdmin) {
      setUserTenants(merged.map(m => m.tenant));
    } else if (currentUser) {
      // Sync block/payment status into active userTenants
      setUserTenants(prev =>
        prev.map(t => {
          const globalRec = merged.find(m => m.tenant.id === t.id);
          if (!globalRec) return t;
          return {
            ...t,
            status: globalRec.tenant.status,
            isBlocked: globalRec.isBlocked,
            blockedAt: globalRec.blockedAt,
            blockedReason: globalRec.blockedReason,
            paymentStatus: globalRec.paymentStatus,
          };
        })
      );
    }
  }, [currentUser]);

  const toggleStoreBlock = useCallback(
    (tenantId: string, blocked: boolean, reason?: string) => {
      const currentList = buildMergedGlobalStores();
      const target = currentList.find(m => m.tenant.id === tenantId);
      if (!target) return;

      const blockedAt = blocked ? new Date().toISOString() : undefined;
      const blockedReason = blocked
        ? reason || 'Acesso suspenso pelo gestor da plataforma por pendência de pagamento.'
        : undefined;

      const updatedGlobal = currentList.map(rec => {
        if (rec.tenant.id !== tenantId) return rec;
        const restoredStatus =
          rec.paymentStatus === 'confirmed' || rec.isPaymentExempt ? 'active' : 'pending_payment';
        return {
          ...rec,
          isBlocked: blocked,
          blockedAt,
          blockedReason,
          tenant: {
            ...rec.tenant,
            isBlocked: blocked,
            blockedAt,
            blockedReason,
            status: (blocked ? 'suspended' : restoredStatus) as Tenant['status'],
          },
        };
      });

      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(updatedGlobal));
      setManagedStores(updatedGlobal);

      // Update varejou_registered_accounts if present
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      if (accounts.length > 0) {
        const updatedAccounts = accounts.map(acc => {
          if (acc?.tenant?.id === tenantId || (target.ownerEmail && acc?.email?.toLowerCase() === target.ownerEmail.toLowerCase())) {
            const restoredStatus =
              acc?.profile?.paymentStatus === 'confirmed' || target.isPaymentExempt ? 'active' : 'pending_payment';
            return {
              ...acc,
              isBlocked: blocked,
              tenant: {
                ...acc.tenant,
                isBlocked: blocked,
                blockedAt,
                blockedReason,
                status: blocked ? 'suspended' : restoredStatus,
              },
            };
          }
          return acc;
        });
        localStorage.setItem('varejou_registered_accounts', JSON.stringify(updatedAccounts));
      }

      // Update owner's per-user tenant list
      if (target.ownerEmail) {
        const ownerKey = `varejou_user_tenants_${target.ownerEmail.toLowerCase()}`;
        const ownerTenants = safeParseJSON<Tenant[]>(localStorage.getItem(ownerKey), []);
        if (ownerTenants.length > 0) {
          const updatedOwnerTenants = ownerTenants.map(t => {
            if (t.id !== tenantId) return t;
            const restoredStatus =
              t.paymentStatus === 'confirmed' || target.isPaymentExempt ? 'active' : 'pending_payment';
            return {
              ...t,
              isBlocked: blocked,
              blockedAt,
              blockedReason,
              status: (blocked ? 'suspended' : restoredStatus) as Tenant['status'],
            };
          });
          localStorage.setItem(ownerKey, JSON.stringify(updatedOwnerTenants));
        }
      }

      // Keep SuperAdmin's userTenants in sync
      if (currentUser?.isPlatformAdmin) {
        setUserTenants(updatedGlobal.map(m => m.tenant));
      } else {
        setUserTenants(prev =>
          prev.map(t => {
            if (t.id !== tenantId) return t;
            const updatedRec = updatedGlobal.find(m => m.tenant.id === tenantId);
            return updatedRec ? updatedRec.tenant : t;
          })
        );
      }
    },
    [currentUser]
  );

  // Current active tenant (merged with global status for real-time enforcement)
  const rawCurrentTenant = userTenants.find(t => t.id === currentTenantId) || userTenants[0] || null;
  const globalMatchForCurrent = rawCurrentTenant
    ? managedStores.find(ms => ms.tenant.id === rawCurrentTenant.id)
    : undefined;
  const currentTenant: Tenant | null = rawCurrentTenant
    ? {
        ...rawCurrentTenant,
        isBlocked: globalMatchForCurrent?.isBlocked ?? rawCurrentTenant.isBlocked,
        status: globalMatchForCurrent?.tenant.status ?? rawCurrentTenant.status,
        blockedAt: globalMatchForCurrent?.blockedAt ?? rawCurrentTenant.blockedAt,
        blockedReason: globalMatchForCurrent?.blockedReason ?? rawCurrentTenant.blockedReason,
      }
    : null;

  // Current user's role in this tenant
  const currentMembership = tenantMembers.find(
    m => m.tenantId === currentTenant?.id && m.userId === currentUser?.id && m.status === 'active'
  );
  const currentMemberRole: RoleCode | null = currentMembership
    ? currentMembership.roleCode
    : currentUser?.isPlatformAdmin
    ? 'owner'
    : currentUser?.accountRole === 'client'
    ? 'client'
    : null;

  const isPlatformAdmin = Boolean(currentUser?.isPlatformAdmin);
  const hasPaidAccess = Boolean(
    currentUser &&
      (currentUser.isPlatformAdmin ||
        currentUser.paymentStatus === 'confirmed' ||
        currentUser.email?.toLowerCase() === 'sandradanila@hotmail.com' ||
        currentUser.email?.toLowerCase() === 'somosraon@gmail.com')
  );

  // Block enforcement (never blocks Platform SuperAdmin)
  const isAccessBlocked = Boolean(
    currentUser &&
      !currentUser.isPlatformAdmin &&
      (currentTenant?.isBlocked ||
        currentTenant?.status === 'suspended' ||
        globalMatchForCurrent?.isBlocked)
  );
  const blockedReason = globalMatchForCurrent?.blockedReason || currentTenant?.blockedReason;

  const confirmPayment = async (method: 'pix' | 'cartao', transactionId?: string): Promise<void> => {
    setIsLoading(true);
    await new Promise(r => setTimeout(r, 600));

    if (currentUser) {
      const updatedUser: Profile = {
        ...currentUser,
        paymentStatus: 'confirmed',
      };
      setCurrentUser(updatedUser);
      localStorage.setItem('raon_user', JSON.stringify(updatedUser));

      // Update in registered accounts database as well
      const accountsJson = localStorage.getItem('varejou_registered_accounts');
      if (accountsJson) {
        try {
          const accounts: any[] = JSON.parse(accountsJson);
          const updatedAccounts = accounts.map(acc => {
            if (acc.email.toLowerCase() === updatedUser.email.toLowerCase()) {
              return {
                ...acc,
                profile: updatedUser,
                tenant: {
                  ...acc.tenant,
                  paymentStatus: 'confirmed',
                  status: acc.isBlocked ? 'suspended' : 'active',
                },
              };
            }
            return acc;
          });
          localStorage.setItem('varejou_registered_accounts', JSON.stringify(updatedAccounts));
        } catch (e) {}
      }
    }

    if (currentTenant) {
      const updatedTenants = userTenants.map(t => {
        if (t.id === currentTenant.id) {
          const nextTenant: Tenant = {
            ...t,
            paymentStatus: 'confirmed' as const,
            status: (t.isBlocked ? 'suspended' : 'active') as Tenant['status'],
          };
          upsertStoreInRegistry(nextTenant, {
            ownerName: currentUser?.fullName || nextTenant.ownerName || 'Lojista',
            ownerEmail: currentUser?.email || nextTenant.ownerEmail || '',
            ownerPhone: nextTenant.phone || currentUser?.phone || '',
            paymentStatus: 'confirmed',
          });
          return nextTenant;
        }
        return t;
      });
      setUserTenants(updatedTenants);
      localStorage.setItem('raon_tenants', JSON.stringify(updatedTenants));
      if (currentUser?.email) {
        localStorage.setItem(`varejou_user_tenants_${currentUser.email.toLowerCase()}`, JSON.stringify(updatedTenants));
      }
    }

    setIsLoading(false);
  };

  // Sync state to local storage for Sandbox/Offline persistence
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('raon_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('raon_user');
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('raon_tenants', JSON.stringify(userTenants));
  }, [userTenants]);

  useEffect(() => {
    localStorage.setItem('raon_current_tenant_id', currentTenantId);
  }, [currentTenantId]);

  useEffect(() => {
    localStorage.setItem('raon_tenant_members', JSON.stringify(tenantMembers));
  }, [tenantMembers]);

  useEffect(() => {
    localStorage.setItem('raon_invitations', JSON.stringify(invitations));
  }, [invitations]);

  // Listen for cross-tab store registry / block updates
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === GLOBAL_STORES_KEY ||
        e.key === 'varejou_registered_accounts' ||
        (e.key && e.key.startsWith('varejou_user_tenants_'))
      ) {
        refreshManagedStores();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [refreshManagedStores]);

  // Initial Auth Check (non-blocking with timeout fallback)
  useEffect(() => {
    const initAuth = async () => {
      try {
        const merged = buildMergedGlobalStores();
        setManagedStores(merged);

        const localUser = safeParseJSON<Profile | null>(localStorage.getItem('raon_user'), null);
        if (localUser) {
          if (localUser.isPlatformAdmin) {
            const allTenants = merged.map(m => m.tenant);
            setUserTenants(allTenants);
            localStorage.setItem('raon_tenants', JSON.stringify(allTenants));
          } else {
            if (localUser.email?.toLowerCase() === 'sandradanila@hotmail.com') {
              setCurrentUser({
                ...localUser,
                isPlatformAdmin: false,
                accountRole: 'client',
                paymentStatus: 'confirmed',
              });
            }
            const emailKey = `varejou_user_tenants_${(localUser.email || '').toLowerCase()}`;
            const userSaved = safeParseJSON<Tenant[]>(
              localStorage.getItem(emailKey),
              safeParseJSON<Tenant[]>(localStorage.getItem('raon_tenants'), [])
            );
            const syncedTenants = userSaved.map(t => {
              const globalRec = merged.find(m => m.tenant.id === t.id);
              return globalRec ? globalRec.tenant : t;
            });
            setUserTenants(syncedTenants);
          }
          setIsLoading(false);
          return;
        }

        if (isSupabaseConfigured && supabase) {
          const sessionResult = await Promise.race([
            supabase.auth.getSession(),
            new Promise<null>(resolve => setTimeout(() => resolve(null), 1500)),
          ]);

          const session = sessionResult && 'data' in sessionResult ? sessionResult.data.session : null;

          if (session?.user) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single();

            if (profile) {
              setCurrentUser({
                id: profile.id,
                email: session.user.email || '',
                fullName: profile.full_name,
                avatarUrl: profile.avatar_path,
                phone: profile.phone,
                isPlatformAdmin: profile.is_platform_admin,
                paymentStatus: profile.payment_status || 'confirmed',
                createdAt: profile.created_at,
                updatedAt: profile.updated_at,
              });
            }
          }
        }
      } catch (err) {
        console.warn('Auth init check skipped:', err);
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPassword = password ? password.trim() : '';
      const mergedStores = buildMergedGlobalStores();
      setManagedStores(mergedStores);

      // 1. Admin Geral Verification (agenciaraon@gmail.com with Spinder10#)
      if (cleanEmail === 'agenciaraon@gmail.com') {
        if (cleanPassword === 'Spinder10#' || cleanPassword === '12345678') {
          const adminProfile: Profile = {
            ...SANDBOX_PROFILES[0],
            isPlatformAdmin: true,
            accountRole: 'admin',
            paymentStatus: 'confirmed',
          };
          const allTenants = mergedStores.map(m => m.tenant);
          const initialTenantId = allTenants[0]?.id || SANDBOX_TENANTS[0].id;
          setCurrentUser(adminProfile);
          setUserTenants(allTenants);
          setCurrentTenantId(initialTenantId);
          localStorage.setItem('raon_user', JSON.stringify(adminProfile));
          localStorage.setItem('raon_tenants', JSON.stringify(allTenants));
          localStorage.setItem('raon_current_tenant_id', initialTenantId);
          return { success: true };
        } else {
          return { success: false, error: 'Senha incorreta para o administrador geral.' };
        }
      }

      // 2. Usuário Comum com Acesso Totalmente Liberado (somosraon@gmail.com com 12345678)
      if (cleanEmail === 'somosraon@gmail.com') {
        if (cleanPassword === '12345678') {
          const globalSomos = mergedStores.find(m => m.tenant.id === DEFAULT_SOMOSRAON_TENANT.id);
          const commonUserStore: Tenant = globalSomos?.tenant || DEFAULT_SOMOSRAON_TENANT;

          const commonUserProfile: Profile = {
            id: 'user-somosraon',
            email: 'somosraon@gmail.com',
            fullName: 'Usuário Varejou (RAON)',
            phone: commonUserStore.phone || '(75) 98864-4742',
            isPlatformAdmin: false,
            paymentStatus: 'confirmed',
            storeName: commonUserStore.name,
            createdAt: commonUserStore.createdAt,
            updatedAt: new Date().toISOString(),
          };

          const commonUserMember: TenantMember = {
            id: 'tm-somosraon',
            tenantId: commonUserStore.id,
            userId: commonUserProfile.id,
            roleId: 'role-owner',
            roleCode: 'owner',
            roleName: 'Proprietário',
            status: 'active',
            userName: commonUserProfile.fullName,
            userEmail: commonUserProfile.email,
            userPhone: commonUserStore.phone || '(75) 98864-4742',
            createdAt: new Date().toISOString(),
          };

          upsertStoreInRegistry(commonUserStore, {
            ownerName: commonUserProfile.fullName,
            ownerEmail: 'somosraon@gmail.com',
            ownerPhone: commonUserStore.phone,
            paymentStatus: 'confirmed',
          });

          setCurrentUser(commonUserProfile);
          setUserTenants([commonUserStore]);
          setCurrentTenantId(commonUserStore.id);
          setTenantMembers(prev => [commonUserMember, ...prev.filter(m => m.tenantId !== commonUserStore.id)]);
          localStorage.setItem('raon_user', JSON.stringify(commonUserProfile));
          localStorage.setItem('raon_tenants', JSON.stringify([commonUserStore]));
          localStorage.setItem('raon_current_tenant_id', commonUserStore.id);
          return { success: true };
        } else {
          return { success: false, error: 'Senha incorreta para o usuário somosraon@gmail.com.' };
        }
      }

      // 2.5. Cliente Liberada para Cadastrar Loja sem Pagamento (sandradanila@hotmail.com com 12345678)
      if (cleanEmail === 'sandradanila@hotmail.com') {
        if (cleanPassword === '12345678') {
          const userStoresKey = `varejou_user_tenants_${cleanEmail}`;
          const savedTenantsRaw = safeParseJSON<Tenant[]>(localStorage.getItem(userStoresKey), []);
          const savedTenants = savedTenantsRaw.map(t => {
            const globalRec = mergedStores.find(m => m.tenant.id === t.id);
            return globalRec ? globalRec.tenant : t;
          });

          const clientProfile: Profile = {
            id: 'user-sandra-danila',
            email: 'sandradanila@hotmail.com',
            fullName: 'Sandra Danila',
            phone: savedTenants[0]?.phone || '',
            isPlatformAdmin: false, // Não é administrador
            accountRole: 'client',  // Apenas Cliente (não proprietário/admin)
            paymentStatus: 'confirmed', // Sem necessidade de pagamento
            storeName: savedTenants[0]?.name,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          if (savedTenants.length > 0) {
            const clientMemberships: TenantMember[] = savedTenants.map(t => ({
              id: `tm-sandra-${t.id}`,
              tenantId: t.id,
              userId: clientProfile.id,
              roleId: 'role-client',
              roleCode: 'client',
              roleName: 'Cliente',
              status: 'active',
              userName: clientProfile.fullName,
              userEmail: clientProfile.email,
              userPhone: t.phone || undefined,
              createdAt: new Date().toISOString(),
            }));
            setTenantMembers(prev => [
              ...clientMemberships,
              ...prev.filter(m => m.userId !== clientProfile.id),
            ]);
          }

          setCurrentUser(clientProfile);
          setUserTenants(savedTenants);
          setCurrentTenantId(savedTenants[0]?.id || '');
          localStorage.setItem('raon_user', JSON.stringify(clientProfile));
          localStorage.setItem('raon_tenants', JSON.stringify(savedTenants));
          localStorage.setItem('raon_current_tenant_id', savedTenants[0]?.id || '');
          return { success: true };
        } else {
          return { success: false, error: 'Senha incorreta para sandradanila@hotmail.com.' };
        }
      }

      // 3. Check registered accounts in localStorage
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      const matched = accounts.find(acc => acc?.email?.toLowerCase() === cleanEmail);
      if (matched) {
        if (matched.password && cleanPassword && matched.password !== cleanPassword) {
          return { success: false, error: 'Senha incorreta.' };
        }
        const loadedTenantsRaw = safeParseJSON<Tenant[]>(
          localStorage.getItem(`varejou_user_tenants_${cleanEmail}`),
          matched.tenant ? [matched.tenant] : []
        );
        const loadedTenants = loadedTenantsRaw.map(t => {
          const globalRec = mergedStores.find(m => m.tenant.id === t.id);
          return globalRec ? globalRec.tenant : t;
        });
        setCurrentUser(matched.profile);
        setUserTenants(loadedTenants);
        setCurrentTenantId(loadedTenants[0]?.id || matched.tenant?.id || '');
        return { success: true };
      }

      // 4. Supabase Live Auth (if active)
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password: cleanPassword || '12345678',
          });

          if (error) {
            return { success: false, error: error.message };
          }

          if (data.user) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', data.user.id)
              .single();

            if (profile) {
              setCurrentUser({
                id: profile.id,
                email: data.user.email || '',
                fullName: profile.full_name,
                avatarUrl: profile.avatar_path,
                phone: profile.phone,
                isPlatformAdmin: profile.is_platform_admin,
                paymentStatus: profile.payment_status || 'confirmed',
                createdAt: profile.created_at,
                updatedAt: profile.updated_at,
              });
            }
          }

          return { success: true };
        } catch (err: any) {
          return { success: false, error: err.message || 'Falha ao autenticar no sistema.' };
        }
      }

      // 5. Other sandbox profiles (Mateus, Gabriela)
      const sandboxMatched = SANDBOX_PROFILES.find(p => p.email.toLowerCase() === cleanEmail);
      if (sandboxMatched) {
        setCurrentUser({
          ...sandboxMatched,
          paymentStatus: 'confirmed',
        });
        return { success: true };
      }

      return { success: false, error: 'E-mail não cadastrado. Cadastre a sua empresa agora mesmo.' };
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (
    dataOrFullName: RegisterData | string, 
    emailParam?: string, 
    passwordParam?: string
  ): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);

    let fullName = '';
    let email = '';
    let password = '';
    let storeName = '';
    let storeWhatsApp = '';
    let storeColor = '#345CF3';

    if (typeof dataOrFullName === 'object') {
      fullName = dataOrFullName.fullName.trim();
      email = dataOrFullName.email.trim().toLowerCase();
      password = dataOrFullName.password ? dataOrFullName.password.trim() : '12345678';
      storeName = dataOrFullName.storeName.trim();
      storeWhatsApp = dataOrFullName.storeWhatsApp.trim();
      storeColor = dataOrFullName.storeColor || '#345CF3';
    } else {
      fullName = dataOrFullName.trim();
      email = (emailParam || '').trim().toLowerCase();
      password = passwordParam ? passwordParam.trim() : '12345678';
      storeName = `Loja ${fullName}`;
      storeWhatsApp = '(75) 98864-4742';
    }

    // Validation
    const existingAccounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
    const isSandraClient = email === 'sandradanila@hotmail.com';
    if (!isSandraClient && (existingAccounts.some(acc => acc.email === email) || email === 'agenciaraon@gmail.com')) {
      setIsLoading(false);
      return { success: false, error: 'Este e-mail já está cadastrado. Faça login ou utilize outro.' };
    }

    const isPaymentExempt = isSandraClient || email === 'somosraon@gmail.com';
    const newUserId = isSandraClient ? 'user-sandra-danila' : `user-${Date.now()}`;
    const newTenantId = `tenant-${Date.now()}`;
    const assignedRoleCode: RoleCode = isSandraClient ? 'client' : 'owner';
    const assignedRoleName = isSandraClient ? 'Cliente' : 'Proprietário';

    const newProfile: Profile = {
      id: newUserId,
      email,
      fullName,
      phone: storeWhatsApp,
      avatarUrl: null,
      isPlatformAdmin: false,
      accountRole: isSandraClient ? 'client' : undefined,
      paymentStatus: isPaymentExempt ? 'confirmed' : 'pending',
      storeName,
      storeColor,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const newTenant: Tenant = {
      id: newTenantId,
      name: storeName,
      slug: storeName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      segment: 'Moda & Varejo Comercial',
      phone: storeWhatsApp,
      email,
      ownerName: fullName,
      ownerEmail: email,
      status: isPaymentExempt ? 'active' : 'pending_payment',
      paymentStatus: isPaymentExempt ? 'confirmed' : 'pending',
      accentColor: storeColor,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Associate member
    const newMember: TenantMember = {
      id: `member-${Date.now()}`,
      tenantId: newTenantId,
      userId: newUserId,
      roleId: `role-${assignedRoleCode}`,
      roleCode: assignedRoleCode,
      roleName: assignedRoleName,
      status: 'active',
      userName: fullName,
      userEmail: email,
      userPhone: storeWhatsApp,
      createdAt: new Date().toISOString(),
    };

    // Save in registered accounts database
    const filteredAccounts = existingAccounts.filter(acc => acc.email !== email);
    filteredAccounts.push({
      email,
      password,
      profile: newProfile,
      tenant: newTenant,
      isBlocked: false,
    });
    localStorage.setItem('varejou_registered_accounts', JSON.stringify(filteredAccounts));
    localStorage.setItem(`varejou_user_tenants_${email}`, JSON.stringify([newTenant]));

    upsertStoreInRegistry(newTenant, {
      ownerName: fullName,
      ownerEmail: email,
      ownerPhone: storeWhatsApp,
      paymentStatus: isPaymentExempt ? 'confirmed' : 'pending',
      isBlocked: false,
    });

    setCurrentUser(newProfile);
    setUserTenants([newTenant]);
    setCurrentTenantId(newTenantId);
    setTenantMembers(prev => [...prev.filter(m => m.userId !== newUserId), newMember]);

    setIsLoading(false);
    return { success: true };
  };

  const logout = async () => {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {}
    }
    setCurrentUser(null);
  };

  const resetPassword = async (email: string) => {
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) return { success: false, error: error.message };
        return { success: true, message: 'Link de recuperação enviado com sucesso!' };
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }

    return { 
      success: true, 
      message: `Link simulado de recuperação de senha enviado para ${email}. Verifique sua caixa de entrada.` 
    };
  };

  const updateProfile = async (data: { fullName?: string; phone?: string; avatarUrl?: string | null }) => {
    if (!currentUser) return;

    const updated: Profile = {
      ...currentUser,
      fullName: data.fullName !== undefined ? data.fullName : currentUser.fullName,
      phone: data.phone !== undefined ? data.phone : currentUser.phone,
      avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : currentUser.avatarUrl,
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase
          .from('profiles')
          .update({
            full_name: updated.fullName,
            phone: updated.phone,
            avatar_path: updated.avatarUrl,
            updated_at: updated.updatedAt,
          })
          .eq('id', currentUser.id);
      } catch (e) {}
    }

    setCurrentUser(updated);

    // Also update in tenantMembers list if present
    setTenantMembers(prev => prev.map(m => {
      if (m.userId === currentUser.id) {
        return {
          ...m,
          userName: updated.fullName,
          userPhone: updated.phone || undefined,
          avatarUrl: updated.avatarUrl || undefined,
        };
      }
      return m;
    }));
  };

  const createTenant = async (data: { name: string; segment: string; phone?: string; documentNumber?: string }) => {
    if (!currentUser) return { success: false, error: 'Usuário não autenticado' };

    const newSlug = data.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    const newTenantId = `tenant-${Date.now()}`;
    const ownerEmail = currentUser.email.toLowerCase();
    const isExempt = EXEMPT_FREE_EMAILS.includes(ownerEmail) || currentUser.paymentStatus === 'confirmed';

    const newTenant: Tenant = {
      id: newTenantId,
      name: data.name,
      slug: newSlug,
      legalName: data.name,
      documentNumber: data.documentNumber || '',
      phone: data.phone || currentUser.phone || '',
      email: currentUser.email,
      ownerName: currentUser.fullName,
      ownerEmail,
      segment: data.segment || 'Varejo Geral',
      status: 'active',
      paymentStatus: isExempt ? 'confirmed' : 'pending',
      logoUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const isClientOnly =
      currentUser.accountRole === 'client' ||
      ownerEmail === 'sandradanila@hotmail.com';
    const assignedRoleCode: RoleCode = isClientOnly ? 'client' : 'owner';

    const newMembership: TenantMember = {
      id: `tm-${Date.now()}`,
      tenantId: newTenantId,
      userId: currentUser.id,
      roleId: `role-${assignedRoleCode}`,
      roleCode: assignedRoleCode,
      roleName: isClientOnly ? 'Cliente' : 'Proprietário',
      status: 'active',
      userName: currentUser.fullName,
      userEmail: currentUser.email,
      userPhone: newTenant.phone || undefined,
      avatarUrl: currentUser.avatarUrl || undefined,
      createdAt: new Date().toISOString(),
    };

    upsertStoreInRegistry(newTenant, {
      ownerName: currentUser.fullName,
      ownerEmail,
      ownerPhone: newTenant.phone,
      paymentStatus: isExempt ? 'confirmed' : 'pending',
      isBlocked: false,
    });

    const userStoresKey = `varejou_user_tenants_${ownerEmail}`;
    const existingOwnerStores = safeParseJSON<Tenant[]>(localStorage.getItem(userStoresKey), []);
    const updatedOwnerStores = [...existingOwnerStores, newTenant];
    localStorage.setItem(userStoresKey, JSON.stringify(updatedOwnerStores));

    const updatedTenantsList = currentUser.isPlatformAdmin
      ? buildMergedGlobalStores().map(m => m.tenant)
      : [...userTenants, newTenant];
    setUserTenants(updatedTenantsList);
    setTenantMembers(prev => [...prev, newMembership]);
    setCurrentTenantId(newTenantId);
    localStorage.setItem('raon_tenants', JSON.stringify(updatedTenantsList));
    localStorage.setItem('raon_current_tenant_id', newTenantId);

    return { success: true, tenantId: newTenantId };
  };

  const switchTenant = (tenantId: string) => {
    const exists = userTenants.some(t => t.id === tenantId) || managedStores.some(m => m.tenant.id === tenantId);
    if (exists || currentUser?.isPlatformAdmin) {
      if (currentUser?.isPlatformAdmin && !userTenants.some(t => t.id === tenantId)) {
        const merged = buildMergedGlobalStores();
        setUserTenants(merged.map(m => m.tenant));
      }
      setCurrentTenantId(tenantId);
    }
  };

  const updateTenant = async (tenantId: string, updates: Partial<Tenant>) => {
    setUserTenants(prev => {
      const updated = prev.map(t => {
        if (t.id === tenantId) {
          const next = { ...t, ...updates, updatedAt: new Date().toISOString() };
          upsertStoreInRegistry(next, {
            ownerName: next.ownerName || currentUser?.fullName || 'Lojista',
            ownerEmail: next.ownerEmail || currentUser?.email || '',
            ownerPhone: next.phone,
            paymentStatus: next.paymentStatus,
            isBlocked: next.isBlocked,
          });
          return next;
        }
        return t;
      });
      if (currentUser?.email && !currentUser.isPlatformAdmin) {
        localStorage.setItem(`varejou_user_tenants_${currentUser.email.toLowerCase()}`, JSON.stringify(updated));
      }
      return updated;
    });
  };

  const updateTenantSettings = async (settings: Partial<TenantSettings>) => {
    if (!currentTenant) return;
    setTenantSettings(prev => {
      const updated = {
        tenantId: currentTenant.id,
        theme: settings.theme || prev?.theme || 'system',
        accentColor: settings.accentColor || prev?.accentColor || '#345CF3',
        timezone: settings.timezone || prev?.timezone || 'America/Bahia',
        currency: settings.currency || prev?.currency || 'BRL',
        address: { ...prev?.address, ...settings.address },
        businessSettings: { ...prev?.businessSettings, ...settings.businessSettings },
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(`raon_settings_${currentTenant.id}`, JSON.stringify(updated));
      return updated;
    });
  };

  const inviteMember = async (email: string, roleCode: RoleCode) => {
    if (!currentTenant) return { success: false, error: 'Nenhuma empresa selecionada' };
    
    // Check if already in tenant
    const alreadyMember = tenantMembers.some(
      m => m.tenantId === currentTenant.id && m.userEmail.toLowerCase() === email.toLowerCase() && m.status === 'active'
    );
    if (alreadyMember) {
      return { success: false, error: 'Este e-mail já é membro desta empresa.' };
    }

    const newInvitation: TenantInvitation = {
      id: `inv-${Date.now()}`,
      tenantId: currentTenant.id,
      email,
      roleId: `role-${roleCode}`,
      roleCode,
      roleName: ROLE_NAMES[roleCode],
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    };

    setInvitations(prev => [...prev, newInvitation]);

    // Also add to tenant members as 'invited' for clear management visibility
    const newMemberRecord: TenantMember = {
      id: `tm-${Date.now()}`,
      tenantId: currentTenant.id,
      userId: `user-invited-${Date.now()}`,
      roleId: `role-${roleCode}`,
      roleCode,
      roleName: ROLE_NAMES[roleCode],
      status: 'invited',
      userName: email.split('@')[0],
      userEmail: email,
      createdAt: new Date().toISOString(),
    };

    setTenantMembers(prev => [...prev, newMemberRecord]);

    return { success: true };
  };

  const updateMemberRole = async (memberId: string, roleCode: RoleCode) => {
    const member = tenantMembers.find(m => m.id === memberId);
    if (!member) return { success: false, error: 'Membro não encontrado' };

    // Prevent changing self to non-owner if sole owner
    if (member.userId === currentUser?.id && member.roleCode === 'owner' && roleCode !== 'owner') {
      const activeOwners = tenantMembers.filter(
        m => m.tenantId === member.tenantId && m.roleCode === 'owner' && m.status === 'active'
      );
      if (activeOwners.length <= 1) {
        return { 
          success: false, 
          error: 'A empresa precisa ter pelo menos um Proprietário ativo. Transfira a propriedade antes de alterar seu papel.' 
        };
      }
    }

    setTenantMembers(prev => prev.map(m => {
      if (m.id === memberId) {
        return {
          ...m,
          roleCode,
          roleName: ROLE_NAMES[roleCode],
        };
      }
      return m;
    }));

    return { success: true };
  };

  const removeMember = async (memberId: string) => {
    const member = tenantMembers.find(m => m.id === memberId);
    if (!member) return { success: false, error: 'Membro não encontrado' };

    // Prevent removing the sole owner
    if (member.roleCode === 'owner') {
      const activeOwners = tenantMembers.filter(
        m => m.tenantId === member.tenantId && m.roleCode === 'owner' && m.status === 'active'
      );
      if (activeOwners.length <= 1) {
        return { 
          success: false, 
          error: 'Não é possível remover o único Proprietário da empresa. Transfira a titularidade primeiro.' 
        };
      }
    }

    setTenantMembers(prev => prev.filter(m => m.id !== memberId));
    return { success: true };
  };

  const hasRole = (roles: RoleCode | RoleCode[]) => {
    if (currentUser?.isPlatformAdmin) return true;
    if (!currentMemberRole) return false;
    if (Array.isArray(roles)) {
      return roles.includes(currentMemberRole);
    }
    return currentMemberRole === roles;
  };

  const setSandboxMode = (enabled: boolean) => {
    setIsSandboxModeState(enabled);
  };

  const currentTenantMembers = tenantMembers.filter(m => m.tenantId === currentTenant?.id);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(currentUser),
        isLoading,
        isSandboxMode,
        currentUser,
        currentTenant,
        userTenants,
        managedStores,
        currentMemberRole,
        tenantMembers: currentTenantMembers,
        tenantSettings,
        isPlatformAdmin,
        hasPaidAccess,
        isAccessBlocked,
        blockedReason,
        confirmPayment,
        invitations: invitations.filter(i => i.tenantId === currentTenant?.id),
        login,
        register,
        logout,
        resetPassword,
        updateProfile,
        createTenant,
        switchTenant,
        updateTenant,
        updateTenantSettings,
        inviteMember,
        updateMemberRole,
        removeMember,
        toggleStoreBlock,
        refreshManagedStores,
        hasRole,
        setSandboxMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
