import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  Profile,
  Tenant,
  TenantMember,
  RoleCode,
  TenantSettings,
  TenantInvitation,
  ManagedStoreRecord,
  AdminFinancialEntry,
  AdminFinancialMethod,
  AdminSettings,
  PartnerRecord,
  PartnerCommission,
  PartnerPayout,
  PartnerProgramSettings,
  PartnerAuditEntry,
  PartnerStatus,
  PixKeyType,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { computeNextDueDate, DEFAULT_MONTHLY_FEE, DEFAULT_PLAN_NAME, getTodayYMD } from '../lib/adminHelpers';
import {
  DEFAULT_PARTNER_TERMS_TEXT,
  generateUniquePartnerCode,
  isValidCPF,
  onlyDigits,
  roundMoney,
} from '../lib/partnerHelpers';
import {
  BillingCycle,
  getPlanDisplayName,
  getPlanPrice,
  loadSelectedPlan,
  saveSelectedPlan,
  VarejouPlanId,
} from '../lib/plans';

export interface RegisterData {
  fullName: string;
  storeName: string;
  storeWhatsApp: string;
  email: string;
  password?: string;
  birthDate?: string;
  ownerCpf?: string;
  city?: string;
  referralCode?: string;
  storeColor?: string;
  planId?: VarejouPlanId;
  billingCycle?: BillingCycle;
  planPrice?: number;
}

export interface PartnerRegisterData {
  fullName: string;
  cpf: string;
  whatsapp: string;
  email: string;
  cityState: string;
  pixKeyType: PixKeyType;
  pixKeyValue: string;
  pixHolderName: string;
  password: string;
  acceptedTerms: boolean;
  notes?: string;
}

export interface PartnerSelfUpdateData {
  whatsapp: string;
  pixKeyType: PixKeyType;
  pixKeyValue: string;
  pixHolderName: string;
  confirmPassword: string;
}

export interface AdminCreateClientData {
  ownerName: string;
  storeName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerCpf?: string;
  city?: string;
  partnerId?: string | null;
  password?: string;
  segment?: string;
  ownerBirthDate?: string;
  monthlyFee?: number;
  dueDate?: string;
  isPaymentExempt?: boolean;
  paymentStatus?: 'pending' | 'confirmed';
  notes?: string;
  recordInitialPayment?: boolean;
  initialPaymentMethod?: AdminFinancialMethod;
}

export interface AdminUpdateClientData {
  ownerName?: string;
  storeName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  city?: string;
  segment?: string;
  ownerBirthDate?: string;
  planName?: string;
  monthlyFee?: number;
  dueDate?: string;
  isPaymentExempt?: boolean;
  paymentStatus?: 'pending' | 'confirmed';
  notes?: string;
}

export interface AdminRenewOptions {
  days: number;
  customDueDate?: string;
  amount: number;
  method: AdminFinancialMethod;
  notes?: string;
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
  adminFinancialEntries: AdminFinancialEntry[];
  adminSettings: AdminSettings;
  currentMemberRole: RoleCode | null;
  tenantMembers: TenantMember[];
  tenantSettings: TenantSettings | null;
  isPlatformAdmin: boolean;
  isPartner: boolean;
  currentPartner: PartnerRecord | null;
  isAdminPreviewingClient: boolean;
  adminPreviewTenantId: string | null;
  hasPaidAccess: boolean;
  isAccessBlocked: boolean;
  blockedReason?: string;
  invitations: TenantInvitation[];

  // Partner Program State
  partners: PartnerRecord[];
  partnerCommissions: PartnerCommission[];
  partnerPayouts: PartnerPayout[];
  partnerProgramSettings: PartnerProgramSettings;
  partnerAuditLogs: PartnerAuditEntry[];

  // Actions
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  register: (
    dataOrFullName: RegisterData | string,
    email?: string,
    password?: string
  ) => Promise<{ success: boolean; error?: string }>;
  confirmPayment: (method: 'pix' | 'cartao', transactionId?: string) => Promise<void>;
  updateSelectedPlan: (planId: VarejouPlanId, billingCycle: BillingCycle) => void;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  updateProfile: (data: { fullName?: string; phone?: string; avatarUrl?: string | null; birthDate?: string }) => Promise<void>;
  createTenant: (data: { name: string; segment: string; phone?: string; documentNumber?: string }) => Promise<{ success: boolean; tenantId?: string; error?: string }>;
  switchTenant: (tenantId: string) => void;
  updateTenant: (tenantId: string, updates: Partial<Tenant>) => Promise<void>;
  updateTenantSettings: (settings: Partial<TenantSettings>) => Promise<void>;
  inviteMember: (email: string, roleCode: RoleCode) => Promise<{ success: boolean; error?: string }>;
  updateMemberRole: (memberId: string, roleCode: RoleCode) => Promise<{ success: boolean; error?: string }>;
  removeMember: (memberId: string) => Promise<{ success: boolean; error?: string }>;
  toggleStoreBlock: (tenantId: string, blocked: boolean, reason?: string) => void;
  refreshManagedStores: () => void;
  enterClientPreview: (tenantId?: string) => void;
  exitClientPreview: () => void;
  hasRole: (roles: RoleCode | RoleCode[]) => boolean;
  setSandboxMode: (enabled: boolean) => void;

  // Super Admin CRUD & Financial actions
  adminCreateClient: (data: AdminCreateClientData) => { success: boolean; tenantId?: string; error?: string };
  adminUpdateClient: (tenantId: string, updates: AdminUpdateClientData) => { success: boolean; error?: string };
  adminDeleteClient: (tenantId: string) => void;
  adminRenewSubscription: (tenantId: string, options: AdminRenewOptions) => void;
  adminGrantAccessDays: (tenantId: string, days: number, notes?: string) => void;
  adminAddFinancialEntry: (entry: Omit<AdminFinancialEntry, 'id' | 'createdAt'>) => void;
  adminMarkFinancialEntryPaid: (entryId: string) => void;
  adminCancelFinancialEntry: (entryId: string, reason?: string) => void;
  adminDeleteFinancialEntry: (entryId: string) => void;
  updateAdminSettings: (updates: Partial<AdminSettings>) => void;

  // Partner Program Actions
  findPartnerByCode: (code: string) => PartnerRecord | null;
  registerPartner: (
    data: PartnerRegisterData,
    options?: { autoLogin?: boolean }
  ) => Promise<{ success: boolean; partner?: PartnerRecord; error?: string }>;
  updatePartnerSelfData: (data: PartnerSelfUpdateData) => { success: boolean; error?: string };
  adminUpdatePartnerStatus: (partnerId: string, status: PartnerStatus, reason?: string) => void;
  adminUpdateStorePartner: (tenantId: string, partnerId: string | null, reason?: string) => { success: boolean; error?: string };
  adminMarkPartnerPayoutPaid: (
    partnerId: string,
    options: { paidDate: string; notes?: string }
  ) => { success: boolean; payout?: PartnerPayout; error?: string };
  updatePartnerProgramSettings: (updates: Partial<PartnerProgramSettings>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const GLOBAL_STORES_KEY = 'varejou_global_stores';
const ADMIN_FINANCE_KEY = 'varejou_admin_finance_ledger';
const ADMIN_SETTINGS_KEY = 'varejou_admin_settings';
const ADMIN_PREVIEW_KEY = 'varejou_admin_preview_tenant_id';
const PENDING_REGISTRATION_KEY = 'varejou_pending_registration';
const DEMOS_PURGED_KEY = 'varejou_demos_purged_v2';
const SANDRA_PLACEHOLDER_ID = 'tenant-sandra-danila-main';
const PARTNERS_KEY = 'varejou_partners';
const PARTNER_ACCOUNTS_KEY = 'varejou_partner_accounts';
const PARTNER_COMMISSIONS_KEY = 'varejou_partner_commissions';
const PARTNER_PAYOUTS_KEY = 'varejou_partner_payouts';
const PARTNER_SETTINGS_KEY = 'varejou_partner_settings';
const PARTNER_AUDIT_KEY = 'varejou_partner_audit';

const DEFAULT_PARTNER_SETTINGS: PartnerProgramSettings = {
  commissionPercent: 30,
  minPayoutAmount: 50,
  payoutDay: 10,
  allowNewSignups: true,
  termsText: DEFAULT_PARTNER_TERMS_TEXT,
  updatedAt: new Date().toISOString(),
};
const ADMIN_PREVIEW_FALLBACK_TENANT: Tenant = {
  id: 'admin-preview-store',
  name: 'Loja Modelo (Visão Admin)',
  slug: 'admin-preview-store',
  email: 'agenciaraon@gmail.com',
  ownerName: 'Thiago Pinheiro',
  ownerEmail: 'agenciaraon@gmail.com',
  phone: '(71) 98303-2979',
  segment: 'Varejo',
  status: 'active',
  paymentStatus: 'confirmed',
  isBlocked: false,
  logoUrl: null,
  createdAt: '2025-01-01T10:00:00Z',
  updatedAt: '2025-01-01T10:00:00Z',
};
const EXEMPT_FREE_EMAILS = ['sandradanila@hotmail.com', 'somosraon@gmail.com', 'agenciaraon@gmail.com'];
const DEMO_TENANT_IDS = new Set(['tenant-loja-1', 'tenant-loja-2', 'tenant-somosraon']);
const DEMO_EMAILS = new Set([
  'mateus.lima@raonsystem.com.br',
  'gabriela.alencar@raonsystem.com.br',
  'somosraon@gmail.com',
]);

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  defaultMonthlyFee: DEFAULT_MONTHLY_FEE,
  adminWhatsApp: '5571983032979',
  pixKey: '',
  birthdayTemplate:
    'Parabéns, {nome}! A equipe Varejou deseja a você um feliz aniversário, muita saúde, paz e ótimas vendas na {loja}!',
  billingTemplate:
    'Olá {nome}! Segue o resumo da sua assinatura Varejou para a loja {loja}. Qualquer dúvida estamos à disposição!',
};

const SUPER_ADMIN_PROFILE: Profile = {
  id: 'user-thiago-raon',
  email: 'agenciaraon@gmail.com',
  fullName: 'Thiago Pinheiro',
  avatarUrl: null,
  phone: '(71) 98303-2979',
  isPlatformAdmin: true,
  accountRole: 'admin',
  paymentStatus: 'confirmed',
  createdAt: '2025-01-01T10:00:00Z',
  updatedAt: '2025-01-01T10:00:00Z',
};

const ROLE_NAMES: Record<RoleCode, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  manager: 'Gerente',
  cashier: 'Operador de Caixa',
  sales: 'Vendedor',
  stock: 'Estoquista',
  financial: 'Financeiro',
  client: 'Cliente',
  partner: 'Parceiro',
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

const DEFAULT_SANDRA_RECORD: ManagedStoreRecord = {
  tenant: {
    id: SANDRA_PLACEHOLDER_ID,
    name: 'Loja Sandra Danila (aguardando cadastro)',
    slug: 'sandra-danila',
    email: 'sandradanila@hotmail.com',
    ownerName: 'Sandra Danila',
    ownerEmail: 'sandradanila@hotmail.com',
    phone: '',
    segment: 'Cliente Indicada',
    status: 'active',
    paymentStatus: 'confirmed',
    isBlocked: false,
    logoUrl: null,
    createdAt: '2025-02-20T10:00:00Z',
    updatedAt: '2025-02-20T10:00:00Z',
  },
  ownerName: 'Sandra Danila',
  ownerEmail: 'sandradanila@hotmail.com',
  ownerPhone: '',
  planName: 'Acesso Livre (Isento)',
  monthlyFee: 0,
  roleLabel: 'client',
  paymentStatus: 'confirmed',
  isBlocked: false,
  isPaymentExempt: true,
  notes: 'Conta indicada com acesso liberado sem cobrança de mensalidade.',
  registeredAt: '2025-02-20T10:00:00Z',
};

function purgeDemoDataOnce() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (localStorage.getItem(DEMOS_PURGED_KEY) === 'true') return;

    // 1. Purge demo stores from global stores
    const existingGlobal = safeParseJSON<ManagedStoreRecord[]>(localStorage.getItem(GLOBAL_STORES_KEY), []);
    const cleanedGlobal = existingGlobal.filter(
      rec =>
        rec?.tenant?.id &&
        !DEMO_TENANT_IDS.has(rec.tenant.id) &&
        !DEMO_EMAILS.has((rec.ownerEmail || '').trim().toLowerCase())
    );
    localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(cleanedGlobal));

    // 2. Purge demo accounts from registered accounts
    const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
    const cleanedAccounts = accounts.filter(
      acc =>
        !DEMO_EMAILS.has((acc?.email || acc?.profile?.email || '').trim().toLowerCase()) &&
        !DEMO_TENANT_IDS.has(acc?.tenant?.id || '')
    );
    localStorage.setItem('varejou_registered_accounts', JSON.stringify(cleanedAccounts));

    // 3. Purge demo tenant members
    const members = safeParseJSON<TenantMember[]>(localStorage.getItem('raon_tenant_members'), []);
    const cleanedMembers = members.filter(
      m => !DEMO_TENANT_IDS.has(m.tenantId) && !DEMO_EMAILS.has((m.userEmail || '').trim().toLowerCase())
    );
    localStorage.setItem('raon_tenant_members', JSON.stringify(cleanedMembers));

    // 4. Purge demo retail data keys
    for (const demoId of DEMO_TENANT_IDS) {
      localStorage.removeItem(`varejou_products_${demoId}`);
      localStorage.removeItem(`varejou_clients_${demoId}`);
      localStorage.removeItem(`varejou_sales_${demoId}`);
      localStorage.removeItem(`raon_settings_${demoId}`);
    }
    localStorage.removeItem('varejou_user_tenants_somosraon@gmail.com');

    // 5. Clean raon_tenants if it contained only demo stores
    const raonTenants = safeParseJSON<Tenant[]>(localStorage.getItem('raon_tenants'), []);
    const cleanedRaonTenants = raonTenants.filter(t => t?.id && !DEMO_TENANT_IDS.has(t.id));
    localStorage.setItem('raon_tenants', JSON.stringify(cleanedRaonTenants));

    localStorage.setItem(DEMOS_PURGED_KEY, 'true');
  } catch {
    // ignore storage errors
  }
}

function buildMergedGlobalStores(): ManagedStoreRecord[] {
  purgeDemoDataOnce();

  const existingGlobal = safeParseJSON<ManagedStoreRecord[]>(
    localStorage.getItem(GLOBAL_STORES_KEY),
    []
  );
  const storeMap = new Map<string, ManagedStoreRecord>();

  // 1. Existing persisted real global store records (exclude any residual demo IDs/emails)
  for (const rec of existingGlobal) {
    const email = (rec?.ownerEmail || '').trim().toLowerCase();
    if (!rec?.tenant?.id) continue;
    if (DEMO_TENANT_IDS.has(rec.tenant.id) || DEMO_EMAILS.has(email)) continue;
    if (email === 'agenciaraon@gmail.com') continue; // Admin is not a store client
    storeMap.set(rec.tenant.id, rec);
  }

  // 2. Merge all accounts from varejou_registered_accounts
  const accounts = safeParseJSON<any[]>(
    localStorage.getItem('varejou_registered_accounts'),
    []
  );
  for (const acc of accounts) {
    const email = (acc?.email || acc?.profile?.email || '').trim().toLowerCase();
    const tenant: Tenant | undefined = acc?.tenant;
    if (!tenant?.id) continue;
    if (DEMO_TENANT_IDS.has(tenant.id) || DEMO_EMAILS.has(email) || email === 'agenciaraon@gmail.com') continue;

    const existing = storeMap.get(tenant.id);
    const isExempt = EXEMPT_FREE_EMAILS.includes(email) || Boolean(existing?.isPaymentExempt);
    const isBlocked = existing?.isBlocked ?? Boolean(acc?.isBlocked || tenant.isBlocked || tenant.status === 'suspended');
    const paymentStatus: 'pending' | 'confirmed' =
      isExempt ||
      existing?.paymentStatus === 'confirmed' ||
      acc?.profile?.paymentStatus === 'confirmed' ||
      tenant.paymentStatus === 'confirmed'
        ? 'confirmed'
        : 'pending';

    storeMap.set(tenant.id, {
      tenant: {
        ...tenant,
        ...(existing?.tenant || {}),
        name: existing?.tenant?.name || tenant.name || 'Loja Sem Nome',
        phone: existing?.ownerPhone || tenant.phone || acc?.profile?.phone || '',
        ownerName: existing?.ownerName || acc?.profile?.fullName || tenant.ownerName || email,
        ownerEmail: email || tenant.ownerEmail || existing?.ownerEmail,
        paymentStatus,
        isBlocked,
        status: isBlocked ? 'suspended' : paymentStatus === 'confirmed' ? 'active' : 'pending_payment',
        blockedAt: existing?.blockedAt,
        blockedReason: existing?.blockedReason,
      },
      ownerName: existing?.ownerName || acc?.profile?.fullName || 'Lojista',
      ownerEmail: email || existing?.ownerEmail || '',
      ownerPhone: existing?.ownerPhone || tenant.phone || acc?.profile?.phone || '',
      ownerBirthDate: existing?.ownerBirthDate || acc?.profile?.birthDate || undefined,
      ownerCpf: existing?.ownerCpf || tenant.ownerCpf || acc?.profile?.cpf || undefined,
      city: existing?.city || tenant.city || undefined,
      partnerId: existing?.partnerId !== undefined ? existing.partnerId : (tenant.partnerId ?? null),
      partnerCode: existing?.partnerCode || tenant.partnerCode || undefined,
      partnerName: existing?.partnerName || tenant.partnerName || undefined,
      planName: existing?.planName || (isExempt ? 'Acesso Livre (Isento)' : DEFAULT_PLAN_NAME),
      monthlyFee: existing?.monthlyFee !== undefined ? existing.monthlyFee : isExempt ? 0 : DEFAULT_MONTHLY_FEE,
      dueDate: existing?.dueDate,
      lastPaymentAt: existing?.lastPaymentAt,
      accessGrantedUntil: existing?.accessGrantedUntil,
      notes: existing?.notes,
      roleLabel: existing?.roleLabel || (email === 'sandradanila@hotmail.com' ? 'client' : 'owner'),
      paymentStatus,
      isBlocked,
      isPaymentExempt: isExempt,
      blockedAt: existing?.blockedAt,
      blockedReason: existing?.blockedReason,
      registeredAt: existing?.registeredAt || tenant.createdAt || new Date().toISOString(),
    });
  }

  // 3. Scan all varejou_user_tenants_* keys (captures OnboardingView stores & multi-store owners)
  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('varejou_user_tenants_')) continue;
      const ownerEmail = key.replace('varejou_user_tenants_', '').trim().toLowerCase();
      if (DEMO_EMAILS.has(ownerEmail) || ownerEmail === 'agenciaraon@gmail.com') continue;

      const userStores = safeParseJSON<Tenant[]>(localStorage.getItem(key), []);
      const matchedAcc = accounts.find(a => (a?.email || '').toLowerCase() === ownerEmail);

      for (const t of userStores) {
        if (!t?.id || DEMO_TENANT_IDS.has(t.id)) continue;
        const existing = storeMap.get(t.id);
        const isExempt = EXEMPT_FREE_EMAILS.includes(ownerEmail) || Boolean(existing?.isPaymentExempt);
        const isBlocked = existing?.isBlocked ?? Boolean(t.isBlocked || t.status === 'suspended');
        const defaultName =
          existing?.ownerName ||
          (ownerEmail === 'sandradanila@hotmail.com'
            ? 'Sandra Danila'
            : matchedAcc?.profile?.fullName || t.ownerName || ownerEmail);
        const paymentStatus: 'pending' | 'confirmed' =
          isExempt || existing?.paymentStatus === 'confirmed' || t.paymentStatus === 'confirmed' || t.status === 'active'
            ? 'confirmed'
            : 'pending';

        storeMap.set(t.id, {
          tenant: {
            ...t,
            ...(existing?.tenant || {}),
            name: existing?.tenant?.name || t.name || 'Loja Cadastrada',
            phone: existing?.ownerPhone || t.phone || matchedAcc?.profile?.phone || '',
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
          ownerPhone: existing?.ownerPhone || t.phone || matchedAcc?.profile?.phone || '',
          ownerBirthDate: existing?.ownerBirthDate || matchedAcc?.profile?.birthDate || undefined,
          ownerCpf: existing?.ownerCpf || t.ownerCpf || matchedAcc?.profile?.cpf || undefined,
          city: existing?.city || t.city || undefined,
          partnerId: existing?.partnerId !== undefined ? existing.partnerId : (t.partnerId ?? null),
          partnerCode: existing?.partnerCode || t.partnerCode || undefined,
          partnerName: existing?.partnerName || t.partnerName || undefined,
          planName: existing?.planName || (isExempt ? 'Acesso Livre (Isento)' : DEFAULT_PLAN_NAME),
          monthlyFee: existing?.monthlyFee !== undefined ? existing.monthlyFee : isExempt ? 0 : DEFAULT_MONTHLY_FEE,
          dueDate: existing?.dueDate,
          lastPaymentAt: existing?.lastPaymentAt,
          accessGrantedUntil: existing?.accessGrantedUntil,
          notes: existing?.notes,
          roleLabel: existing?.roleLabel || (ownerEmail === 'sandradanila@hotmail.com' ? 'client' : 'owner'),
          paymentStatus,
          isBlocked,
          isPaymentExempt: isExempt,
          blockedAt: existing?.blockedAt,
          blockedReason: existing?.blockedReason,
          registeredAt: existing?.registeredAt || t.createdAt || new Date().toISOString(),
        });
      }
    }
  }

  // 4. Ensure sandradanila@hotmail.com ALWAYS appears in the Super Admin panel
  const hasRealSandraStore = Array.from(storeMap.values()).some(
    rec => rec.ownerEmail.toLowerCase() === 'sandradanila@hotmail.com' && rec.tenant.id !== SANDRA_PLACEHOLDER_ID
  );
  if (hasRealSandraStore) {
    // Drop placeholder once her real store exists
    storeMap.delete(SANDRA_PLACEHOLDER_ID);
  } else if (!storeMap.has(SANDRA_PLACEHOLDER_ID)) {
    const sandraDeletedManually = localStorage.getItem('varejou_sandra_deleted_by_admin') === 'true';
    if (!sandraDeletedManually) {
      storeMap.set(SANDRA_PLACEHOLDER_ID, DEFAULT_SANDRA_RECORD);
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

  const [adminFinancialEntries, setAdminFinancialEntries] = useState<AdminFinancialEntry[]>(() => {
    return safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
  });

  const [adminSettings, setAdminSettings] = useState<AdminSettings>(() => {
    const saved = safeParseJSON<Partial<AdminSettings> | null>(localStorage.getItem(ADMIN_SETTINGS_KEY), null);
    return { ...DEFAULT_ADMIN_SETTINGS, ...(saved || {}) };
  });

  const [partners, setPartners] = useState<PartnerRecord[]>(() =>
    safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), [])
  );
  const [partnerCommissions, setPartnerCommissions] = useState<PartnerCommission[]>(() =>
    safeParseJSON<PartnerCommission[]>(localStorage.getItem(PARTNER_COMMISSIONS_KEY), [])
  );
  const [partnerPayouts, setPartnerPayouts] = useState<PartnerPayout[]>(() =>
    safeParseJSON<PartnerPayout[]>(localStorage.getItem(PARTNER_PAYOUTS_KEY), [])
  );
  const [partnerProgramSettings, setPartnerProgramSettings] = useState<PartnerProgramSettings>(() => {
    const saved = safeParseJSON<Partial<PartnerProgramSettings> | null>(
      localStorage.getItem(PARTNER_SETTINGS_KEY),
      null
    );
    return { ...DEFAULT_PARTNER_SETTINGS, ...(saved || {}) };
  });
  const [partnerAuditLogs, setPartnerAuditLogs] = useState<PartnerAuditEntry[]>(() =>
    safeParseJSON<PartnerAuditEntry[]>(localStorage.getItem(PARTNER_AUDIT_KEY), [])
  );

  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    const saved = safeParseJSON<Profile | null>(localStorage.getItem('raon_user'), null);
    if (saved && DEMO_EMAILS.has((saved.email || '').trim().toLowerCase())) {
      localStorage.removeItem('raon_user');
      return null;
    }
    return saved;
  });

  const [userTenants, setUserTenants] = useState<Tenant[]>(() => {
    const savedUser = safeParseJSON<Profile | null>(localStorage.getItem('raon_user'), null);
    if (savedUser?.isPlatformAdmin) {
      return [];
    }
    const saved = safeParseJSON<Tenant[]>(localStorage.getItem('raon_tenants'), []);
    return saved.filter(t => t?.id && !DEMO_TENANT_IDS.has(t.id));
  });

  const [currentTenantId, setCurrentTenantId] = useState<string>(() => {
    const saved = localStorage.getItem('raon_current_tenant_id') || '';
    return DEMO_TENANT_IDS.has(saved) ? '' : saved;
  });

  const [adminPreviewTenantId, setAdminPreviewTenantId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ADMIN_PREVIEW_KEY) || null;
    } catch {
      return null;
    }
  });

  const [tenantMembers, setTenantMembers] = useState<TenantMember[]>(() => {
    const saved = safeParseJSON<TenantMember[]>(localStorage.getItem('raon_tenant_members'), []);
    return saved.filter(m => !DEMO_TENANT_IDS.has(m.tenantId) && !DEMO_EMAILS.has((m.userEmail || '').toLowerCase()));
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
        ownerBirthDate: existing?.ownerBirthDate,
        ownerCpf: tenant.ownerCpf || existing?.ownerCpf,
        city: tenant.city || existing?.city,
        partnerId: tenant.partnerId !== undefined ? tenant.partnerId : (existing?.partnerId ?? null),
        partnerCode: tenant.partnerCode || existing?.partnerCode,
        partnerName: tenant.partnerName || existing?.partnerName,
        planName: existing?.planName || (isExempt ? 'Acesso Livre (Isento)' : DEFAULT_PLAN_NAME),
        monthlyFee: existing?.monthlyFee !== undefined ? existing.monthlyFee : isExempt ? 0 : DEFAULT_MONTHLY_FEE,
        dueDate: existing?.dueDate,
        lastPaymentAt: existing?.lastPaymentAt,
        accessGrantedUntil: existing?.accessGrantedUntil,
        notes: existing?.notes,
        roleLabel: existing?.roleLabel || (email === 'sandradanila@hotmail.com' ? 'client' : 'owner'),
        paymentStatus,
        isBlocked,
        isPaymentExempt: isExempt,
        blockedAt: isBlocked ? existing?.blockedAt || new Date().toISOString() : undefined,
        blockedReason: isBlocked ? existing?.blockedReason : undefined,
        registeredAt: tenant.createdAt || existing?.registeredAt || new Date().toISOString(),
      };

      const nextList = [
        updatedRecord,
        ...currentList.filter(item => item.tenant.id !== tenant.id && (email === 'sandradanila@hotmail.com' ? item.tenant.id !== SANDRA_PLACEHOLDER_ID : true)),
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

    setPartners(safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []));
    setPartnerCommissions(safeParseJSON<PartnerCommission[]>(localStorage.getItem(PARTNER_COMMISSIONS_KEY), []));
    setPartnerPayouts(safeParseJSON<PartnerPayout[]>(localStorage.getItem(PARTNER_PAYOUTS_KEY), []));
    setPartnerAuditLogs(safeParseJSON<PartnerAuditEntry[]>(localStorage.getItem(PARTNER_AUDIT_KEY), []));

    if (currentUser?.isPlatformAdmin) {
      setAdminFinancialEntries(safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []));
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

      // Keep non-admin userTenants in sync
      if (!currentUser?.isPlatformAdmin) {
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
  const isPartner = Boolean(currentUser?.accountRole === 'partner' && !isPlatformAdmin);
  const currentPartner = isPartner
    ? partners.find(p => p.id === currentUser?.partnerId || p.userId === currentUser?.id) || null
    : null;
  const isAdminPreviewingClient = Boolean(isPlatformAdmin && adminPreviewTenantId);

  const appendPartnerAudit = useCallback(
    (entry: Omit<PartnerAuditEntry, 'id' | 'createdAt' | 'actorName' | 'actorEmail'> & { actorName?: string; actorEmail?: string }) => {
      const full: PartnerAuditEntry = {
        id: `paud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actorName: entry.actorName || currentUser?.fullName || 'Sistema',
        actorEmail: entry.actorEmail || currentUser?.email,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        targetLabel: entry.targetLabel,
        details: entry.details,
        createdAt: new Date().toISOString(),
      };
      const existing = safeParseJSON<PartnerAuditEntry[]>(localStorage.getItem(PARTNER_AUDIT_KEY), []);
      const next = [full, ...existing];
      localStorage.setItem(PARTNER_AUDIT_KEY, JSON.stringify(next));
      setPartnerAuditLogs(next);
    },
    [currentUser]
  );

  const maybeGenerateCommissionForPayment = useCallback(
    (params: {
      tenantId?: string;
      storeName: string;
      baseAmount: number;
      method: AdminFinancialMethod;
      isExempt?: boolean;
      paymentRefId?: string;
      referenceDate?: string;
      notes?: string;
    }) => {
      if (!params.tenantId) return;
      if (params.isExempt || params.method === 'isento') return;
      const amountNum = Number(params.baseAmount) || 0;
      if (amountNum <= 0) return;

      const allStores = buildMergedGlobalStores();
      const store = allStores.find(s => s.tenant.id === params.tenantId);
      if (!store || !store.partnerId || store.isPaymentExempt) return;

      const allPartners = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      const partner = allPartners.find(p => p.id === store.partnerId);
      if (!partner) return;

      const existingComms = safeParseJSON<PartnerCommission[]>(localStorage.getItem(PARTNER_COMMISSIONS_KEY), []);
      if (
        params.paymentRefId &&
        existingComms.some(c => c.type === 'commission' && c.paymentRefId === params.paymentRefId)
      ) {
        return;
      }

      const savedSettings = safeParseJSON<Partial<PartnerProgramSettings> | null>(
        localStorage.getItem(PARTNER_SETTINGS_KEY),
        null
      );
      const percent = Number(savedSettings?.commissionPercent ?? partnerProgramSettings.commissionPercent ?? 30);
      if (!Number.isFinite(percent) || percent <= 0) return;

      const commissionAmount = roundMoney((amountNum * percent) / 100);
      if (commissionAmount <= 0) return;

      const refDate = params.referenceDate || getTodayYMD();
      const refMonth = refDate.slice(0, 7);

      const newComm: PartnerCommission = {
        id: `pcom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        partnerId: partner.id,
        partnerCode: partner.referralCode,
        partnerName: partner.fullName,
        tenantId: store.tenant.id,
        storeName: params.storeName || store.tenant.name,
        paymentRefId: params.paymentRefId,
        referenceMonth: refMonth,
        referenceDate: refDate,
        type: 'commission',
        baseAmount: amountNum,
        percent,
        amount: commissionAmount,
        status: 'available',
        notes: params.notes || `Comissão (${percent}%) sobre mensalidade paga`,
        createdAt: new Date().toISOString(),
      };

      const nextComms = [newComm, ...existingComms];
      localStorage.setItem(PARTNER_COMMISSIONS_KEY, JSON.stringify(nextComms));
      setPartnerCommissions(nextComms);

      appendPartnerAudit({
        action: 'commission_generated',
        targetType: 'commission',
        targetId: newComm.id,
        targetLabel: `${partner.referralCode} • ${newComm.storeName}`,
        details: `Comissão de R$ ${commissionAmount.toFixed(2).replace('.', ',')} (${percent}% sobre R$ ${amountNum.toFixed(2).replace('.', ',')}) referente a ${refMonth}.`,
      });
    },
    [appendPartnerAudit, partnerProgramSettings.commissionPercent]
  );

  const maybeReverseCommissionForPayment = useCallback(
    (paymentRefId: string, reason?: string) => {
      if (!paymentRefId) return;
      const existingComms = safeParseJSON<PartnerCommission[]>(localStorage.getItem(PARTNER_COMMISSIONS_KEY), []);
      const orig = existingComms.find(c => c.type === 'commission' && c.paymentRefId === paymentRefId);
      if (!orig) return;
      const alreadyReversed = existingComms.some(c => c.type === 'reversal' && c.paymentRefId === paymentRefId);
      if (alreadyReversed) return;

      const wasPaid = orig.status === 'paid';
      const reversalEntry: PartnerCommission = {
        id: `prev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        partnerId: orig.partnerId,
        partnerCode: orig.partnerCode,
        partnerName: orig.partnerName,
        tenantId: orig.tenantId,
        storeName: orig.storeName,
        paymentRefId,
        referenceMonth: getTodayYMD().slice(0, 7),
        referenceDate: getTodayYMD(),
        type: 'reversal',
        baseAmount: orig.baseAmount,
        percent: orig.percent,
        amount: -Math.abs(orig.amount),
        status: wasPaid ? 'available' : 'reversed',
        notes: reason || `Estorno de comissão referente ao pagamento cancelado (${orig.referenceMonth})`,
        createdAt: new Date().toISOString(),
      };

      const nextComms = [
        reversalEntry,
        ...existingComms.map(c =>
          c.id === orig.id && !wasPaid ? { ...c, status: 'reversed' as const } : c
        ),
      ];
      localStorage.setItem(PARTNER_COMMISSIONS_KEY, JSON.stringify(nextComms));
      setPartnerCommissions(nextComms);

      appendPartnerAudit({
        action: 'commission_reversed',
        targetType: 'commission',
        targetId: reversalEntry.id,
        targetLabel: `${orig.partnerCode} • ${orig.storeName}`,
        details: `Estorno de R$ ${Math.abs(orig.amount).toFixed(2).replace('.', ',')} (${wasPaid ? 'deduzido do próximo pagamento' : 'removido do saldo disponível'}). Motivo: ${reason || 'Pagamento cancelado/estornado'}.`,
      });
    },
    [appendPartnerAudit]
  );

  const effectiveUserTenants: Tenant[] = isAdminPreviewingClient
    ? managedStores.length > 0
      ? managedStores.map(m => m.tenant)
      : [ADMIN_PREVIEW_FALLBACK_TENANT]
    : userTenants;

  const effectiveCurrentTenant: Tenant | null = isAdminPreviewingClient
    ? effectiveUserTenants.find(t => t.id === adminPreviewTenantId) || effectiveUserTenants[0] || null
    : currentTenant;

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

    const pendingReg = safeParseJSON<{
      email: string;
      password: string;
      profile: Profile;
      tenant: Tenant;
      member: TenantMember;
      birthDate?: string;
    } | null>(localStorage.getItem(PENDING_REGISTRATION_KEY), null);

    const activeUser = currentUser || pendingReg?.profile || null;
    const activeTenant = currentTenant || pendingReg?.tenant || null;
    const selectedPlanId: VarejouPlanId = activeUser?.planId || loadSelectedPlan().planId;
    const selectedCycle: BillingCycle = 'monthly';
    const cycleDays = 30;
    const paidAmount = getPlanPrice(selectedPlanId, selectedCycle);
    const planLabel = getPlanDisplayName(selectedPlanId, selectedCycle);
    const nextDueDate = computeNextDueDate(undefined, cycleDays);

    let confirmedUser: Profile | null = null;
    if (activeUser) {
      confirmedUser = {
        ...activeUser,
        paymentStatus: 'confirmed',
        planId: selectedPlanId,
        billingCycle: selectedCycle,
        planPrice: paidAmount,
        updatedAt: new Date().toISOString(),
      };
      setCurrentUser(confirmedUser);
      localStorage.setItem('raon_user', JSON.stringify(confirmedUser));
    }

    if (activeTenant && confirmedUser) {
      const confirmedTenant: Tenant = {
        ...activeTenant,
        paymentStatus: 'confirmed',
        status: activeTenant.isBlocked ? 'suspended' : 'active',
        updatedAt: new Date().toISOString(),
      };
      const emailLower = confirmedUser.email.toLowerCase();
      const matchingPending =
        pendingReg && pendingReg.email.toLowerCase() === emailLower ? pendingReg : null;

      // 1. Agora sim: registra definitivamente em varejou_registered_accounts
      const existingAccounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      const alreadyExists = existingAccounts.some(acc => (acc?.email || '').toLowerCase() === emailLower);

      const updatedAccounts = alreadyExists
        ? existingAccounts.map(acc =>
            (acc?.email || '').toLowerCase() === emailLower
              ? {
                  ...acc,
                  password: matchingPending?.password || acc.password || '',
                  profile: confirmedUser,
                  tenant: confirmedTenant,
                  isBlocked: Boolean(acc.isBlocked),
                }
              : acc
          )
        : [
            ...existingAccounts,
            {
              email: emailLower,
              password: matchingPending?.password || '',
              profile: confirmedUser,
              tenant: confirmedTenant,
              isBlocked: false,
            },
          ];
      localStorage.setItem('varejou_registered_accounts', JSON.stringify(updatedAccounts));

      // 2. Registra associação de membro somente agora
      if (matchingPending?.member) {
        setTenantMembers(prev => [
          ...prev.filter(m => !(m.tenantId === confirmedTenant.id && m.userId === confirmedUser!.id)),
          matchingPending.member,
        ]);
      }

      // 3. Registra loja no painel do Super Admin somente após pagamento confirmado
      const nextGlobal = upsertStoreInRegistry(confirmedTenant, {
        ownerName: confirmedUser.fullName || confirmedTenant.ownerName || 'Lojista',
        ownerEmail: emailLower,
        ownerPhone: confirmedTenant.phone || confirmedUser.phone || '',
        paymentStatus: 'confirmed',
      });
      const withDue = nextGlobal.map(rec =>
        rec.tenant.id === confirmedTenant.id
          ? {
              ...rec,
              ownerBirthDate: matchingPending?.birthDate || confirmedUser?.birthDate || rec.ownerBirthDate,
              planName: rec.isPaymentExempt ? rec.planName : planLabel,
              monthlyFee: rec.isPaymentExempt ? 0 : getPlanPrice(selectedPlanId, 'monthly'),
              dueDate: rec.dueDate && rec.dueDate > getTodayYMD() ? rec.dueDate : nextDueDate,
              lastPaymentAt: new Date().toISOString(),
            }
          : rec
      );
      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(withDue));
      setManagedStores(withDue);

      // 4. Registra pagamento real no Financeiro do Super Admin
      if (!EXEMPT_FREE_EMAILS.includes(emailLower)) {
        const finId = `fin-${Date.now()}`;
        const ledgerEntry: AdminFinancialEntry = {
          id: finId,
          tenantId: confirmedTenant.id,
          storeName: confirmedTenant.name,
          ownerName: confirmedUser.fullName,
          ownerEmail: emailLower,
          type: 'payment',
          amount: paidAmount,
          method: method === 'pix' ? 'pix' : 'cartao',
          status: 'paid',
          referenceDate: getTodayYMD(),
          dueDate: nextDueDate,
          notes: transactionId
            ? `${planLabel} • ID: ${transactionId}`
            : `${planLabel} confirmada no app`,
          createdAt: new Date().toISOString(),
        };
        const existingLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
        const nextLedger = [ledgerEntry, ...existingLedger];
        localStorage.setItem(ADMIN_FINANCE_KEY, JSON.stringify(nextLedger));
        setAdminFinancialEntries(nextLedger);

        // 4b. Gera comissão de parceiro automaticamente se loja estiver vinculada
        maybeGenerateCommissionForPayment({
          tenantId: confirmedTenant.id,
          storeName: confirmedTenant.name,
          baseAmount: paidAmount,
          method: method === 'pix' ? 'pix' : 'cartao',
          isExempt: false,
          paymentRefId: finId,
          referenceDate: getTodayYMD(),
          notes: `Comissão sobre assinatura (${planLabel})`,
        });
      }

      const updatedTenants = userTenants.some(t => t.id === confirmedTenant.id)
        ? userTenants.map(t => (t.id === confirmedTenant.id ? confirmedTenant : t))
        : [confirmedTenant];
      setUserTenants(updatedTenants);
      setCurrentTenantId(confirmedTenant.id);
      localStorage.setItem('raon_tenants', JSON.stringify(updatedTenants));
      localStorage.setItem(`varejou_user_tenants_${emailLower}`, JSON.stringify(updatedTenants));

      // 5. Remove rascunho pendente agora que foi efetivado
      if (matchingPending) {
        localStorage.removeItem(PENDING_REGISTRATION_KEY);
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

  // Listen for cross-tab store registry / block / finance updates
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === GLOBAL_STORES_KEY ||
        e.key === ADMIN_FINANCE_KEY ||
        e.key === PARTNERS_KEY ||
        e.key === PARTNER_COMMISSIONS_KEY ||
        e.key === PARTNER_PAYOUTS_KEY ||
        e.key === PARTNER_AUDIT_KEY ||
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
        setAdminFinancialEntries(safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []));

        const localUser = safeParseJSON<Profile | null>(localStorage.getItem('raon_user'), null);
        if (localUser) {
          if (DEMO_EMAILS.has((localUser.email || '').trim().toLowerCase())) {
            localStorage.removeItem('raon_user');
            setCurrentUser(null);
            setUserTenants([]);
            setIsLoading(false);
            return;
          }
          if (localUser.isPlatformAdmin) {
            setUserTenants([]);
            localStorage.setItem('raon_tenants', JSON.stringify([]));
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
            const syncedTenants = userSaved
              .filter(t => t?.id && !DEMO_TENANT_IDS.has(t.id))
              .map(t => {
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

      // 1. Admin Geral Verification (agenciaraon@gmail.com — Super Admin Panel exclusivo)
      if (cleanEmail === 'agenciaraon@gmail.com') {
        if (cleanPassword === 'Spinder10#' || cleanPassword === '12345678') {
          const adminProfile: Profile = {
            ...SUPER_ADMIN_PROFILE,
            isPlatformAdmin: true,
            accountRole: 'admin',
            paymentStatus: 'confirmed',
          };
          setCurrentUser(adminProfile);
          setUserTenants([]);
          setCurrentTenantId('');
          setAdminFinancialEntries(safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []));
          localStorage.setItem('raon_user', JSON.stringify(adminProfile));
          localStorage.setItem('raon_tenants', JSON.stringify([]));
          localStorage.setItem('raon_current_tenant_id', '');
          return { success: true };
        } else {
          return { success: false, error: 'Senha incorreta para o administrador geral.' };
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

      // 3.5. Check Partner accounts
      const partnerAccounts = safeParseJSON<Array<{ email: string; password: string; partnerId: string; userId: string }>>(
        localStorage.getItem(PARTNER_ACCOUNTS_KEY),
        []
      );
      const matchedPartnerAcc = partnerAccounts.find(acc => (acc?.email || '').toLowerCase() === cleanEmail);
      if (matchedPartnerAcc) {
        if (matchedPartnerAcc.password && cleanPassword !== matchedPartnerAcc.password) {
          return { success: false, error: 'Senha incorreta.' };
        }
        const allPartners = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
        const partnerRec = allPartners.find(p => p.id === matchedPartnerAcc.partnerId);
        if (!partnerRec) {
          return { success: false, error: 'Cadastro de parceiro não encontrado.' };
        }
        if (partnerRec.status === 'terminated') {
          return {
            success: false,
            error: 'Esta conta de parceiro foi encerrada pela administração. Entre em contato com o suporte.',
          };
        }
        const partnerProfile: Profile = {
          id: partnerRec.userId,
          email: partnerRec.email,
          fullName: partnerRec.fullName,
          phone: partnerRec.whatsapp,
          cpf: partnerRec.cpf,
          isPlatformAdmin: false,
          accountRole: 'partner',
          partnerId: partnerRec.id,
          paymentStatus: 'confirmed',
          createdAt: partnerRec.createdAt,
          updatedAt: partnerRec.updatedAt,
        };
        setPartners(allPartners);
        setCurrentUser(partnerProfile);
        setUserTenants([]);
        setCurrentTenantId('');
        localStorage.setItem('raon_user', JSON.stringify(partnerProfile));
        localStorage.setItem('raon_tenants', JSON.stringify([]));
        localStorage.setItem('raon_current_tenant_id', '');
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
    let birthDate: string | undefined = undefined;
    let ownerCpf: string | undefined = undefined;
    let city: string | undefined = undefined;
    let referralCode: string | undefined = undefined;
    let storeColor = '#345CF3';
    const fallbackPlan = loadSelectedPlan();
    let planId: VarejouPlanId = fallbackPlan.planId;
    let billingCycle: BillingCycle = fallbackPlan.billingCycle;

    if (typeof dataOrFullName === 'object') {
      fullName = dataOrFullName.fullName.trim();
      email = dataOrFullName.email.trim().toLowerCase();
      password = dataOrFullName.password ? dataOrFullName.password.trim() : '12345678';
      storeName = dataOrFullName.storeName.trim();
      storeWhatsApp = dataOrFullName.storeWhatsApp.trim();
      birthDate = dataOrFullName.birthDate?.trim() || undefined;
      ownerCpf = dataOrFullName.ownerCpf ? onlyDigits(dataOrFullName.ownerCpf) || undefined : undefined;
      city = dataOrFullName.city?.trim() || undefined;
      referralCode = dataOrFullName.referralCode?.trim().toUpperCase() || undefined;
      storeColor = dataOrFullName.storeColor || '#345CF3';
      if (dataOrFullName.planId) planId = dataOrFullName.planId;
      if (dataOrFullName.billingCycle) billingCycle = dataOrFullName.billingCycle;
    } else {
      fullName = dataOrFullName.trim();
      email = (emailParam || '').trim().toLowerCase();
      password = passwordParam ? passwordParam.trim() : '12345678';
      storeName = `Loja ${fullName}`;
      storeWhatsApp = '(75) 99999-9999';
    }

    const planPrice = getPlanPrice(planId, billingCycle);

    // Validation: só bloqueia e-mails já cadastrados com pagamento confirmado (ou admin/isentos)
    const existingAccounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
    const isSandraClient = email === 'sandradanila@hotmail.com';
    const hasConfirmedDuplicate = existingAccounts.some(
      acc =>
        (acc?.email || '').toLowerCase() === email &&
        (acc?.profile?.paymentStatus === 'confirmed' ||
          acc?.tenant?.paymentStatus === 'confirmed' ||
          Boolean(acc?.createdByAdmin))
    );
    if (!isSandraClient && (hasConfirmedDuplicate || email === 'agenciaraon@gmail.com')) {
      setIsLoading(false);
      return { success: false, error: 'Este e-mail já está cadastrado. Faça login ou utilize outro.' };
    }

    // Resolve & validate partner referral with anti-fraud checks
    let linkedPartner: PartnerRecord | null = null;
    if (referralCode) {
      const allPartners = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      const candidate = allPartners.find(
        p => p.referralCode.trim().toUpperCase() === referralCode && p.status === 'active'
      );
      if (candidate) {
        const sameEmail = candidate.email.trim().toLowerCase() === email;
        const candidateCpfDigits = onlyDigits(candidate.cpf);
        const sameCpf = Boolean(ownerCpf && candidateCpfDigits && ownerCpf === candidateCpfDigits);
        if (sameEmail || sameCpf) {
          setIsLoading(false);
          return {
            success: false,
            error:
              'Por política anti-fraude, não é permitido usar o código de indicação de um parceiro com o mesmo CPF ou e-mail do responsável pela loja.',
          };
        }
        linkedPartner = candidate;
      }
    }

    const isPaymentExempt = isSandraClient;
    const newUserId = isSandraClient ? 'user-sandra-danila' : `user-${Date.now()}`;
    const newTenantId = `tenant-${Date.now()}`;
    const assignedRoleCode: RoleCode = isSandraClient ? 'client' : 'owner';
    const assignedRoleName = isSandraClient ? 'Cliente' : 'Proprietário';

    const newProfile: Profile = {
      id: newUserId,
      email,
      fullName,
      phone: storeWhatsApp,
      cpf: ownerCpf,
      birthDate,
      avatarUrl: null,
      isPlatformAdmin: false,
      accountRole: isSandraClient ? 'client' : undefined,
      paymentStatus: isPaymentExempt ? 'confirmed' : 'pending',
      planId,
      billingCycle,
      planPrice: isPaymentExempt ? 0 : planPrice,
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
      ownerCpf,
      city,
      partnerId: linkedPartner?.id ?? null,
      partnerCode: linkedPartner?.referralCode,
      partnerName: linkedPartner?.fullName,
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

    if (isPaymentExempt) {
      // Conta isenta (Sandra Danila): registra imediatamente sem cobrança
      const filteredAccounts = existingAccounts.filter(acc => (acc?.email || '').toLowerCase() !== email);
      filteredAccounts.push({
        email,
        password,
        profile: newProfile,
        tenant: newTenant,
        isBlocked: false,
      });
      localStorage.setItem('varejou_registered_accounts', JSON.stringify(filteredAccounts));
      localStorage.setItem(`varejou_user_tenants_${email}`, JSON.stringify([newTenant]));

      const nextRegistry = upsertStoreInRegistry(newTenant, {
        ownerName: fullName,
        ownerEmail: email,
        ownerPhone: storeWhatsApp,
        paymentStatus: 'confirmed',
        isBlocked: false,
      });
      const updatedWithMeta = nextRegistry.map(rec =>
        rec.tenant.id === newTenant.id
          ? {
              ...rec,
              ownerBirthDate: birthDate || rec.ownerBirthDate,
              planName: 'Acesso Livre (Isento)',
              monthlyFee: 0,
            }
          : rec
      );
      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(updatedWithMeta));
      setManagedStores(updatedWithMeta);
      setTenantMembers(prev => [...prev.filter(m => m.userId !== newUserId), newMember]);
      localStorage.removeItem(PENDING_REGISTRATION_KEY);
    } else {
      // Cliente pagante: mantém apenas como pré-cadastro temporário até confirmar pagamento!
      // Não registra em varejou_registered_accounts, varejou_user_tenants_*, GLOBAL_STORES_KEY ou tenantMembers.
      localStorage.setItem(
        PENDING_REGISTRATION_KEY,
        JSON.stringify({
          email,
          password,
          profile: newProfile,
          tenant: newTenant,
          member: newMember,
          birthDate,
        })
      );
    }

    setCurrentUser(newProfile);
    setUserTenants([newTenant]);
    setCurrentTenantId(newTenantId);

    setIsLoading(false);
    return { success: true };
  };

  const logout = async () => {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {}
    }
    const wasUnpaidPending =
      currentUser &&
      !currentUser.isPlatformAdmin &&
      currentUser.paymentStatus !== 'confirmed' &&
      !EXEMPT_FREE_EMAILS.includes((currentUser.email || '').toLowerCase());

    if (wasUnpaidPending) {
      localStorage.removeItem(PENDING_REGISTRATION_KEY);
      localStorage.removeItem('raon_tenants');
      localStorage.removeItem('raon_current_tenant_id');
      setUserTenants([]);
      setCurrentTenantId('');
    }
    setAdminPreviewTenantId(null);
    try {
      sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
    } catch {}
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

  const updateProfile = async (data: { fullName?: string; phone?: string; avatarUrl?: string | null; birthDate?: string }) => {
    if (!currentUser) return;

    const updated: Profile = {
      ...currentUser,
      fullName: data.fullName !== undefined ? data.fullName : currentUser.fullName,
      phone: data.phone !== undefined ? data.phone : currentUser.phone,
      avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : currentUser.avatarUrl,
      birthDate: data.birthDate !== undefined ? data.birthDate : currentUser.birthDate,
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

  const enterClientPreview = useCallback(
    (tenantId?: string) => {
      if (!currentUser?.isPlatformAdmin) return;
      const merged = buildMergedGlobalStores();
      setManagedStores(merged);
      const targetId =
        (tenantId && merged.some(m => m.tenant.id === tenantId) ? tenantId : undefined) ||
        merged[0]?.tenant.id ||
        ADMIN_PREVIEW_FALLBACK_TENANT.id;

      setAdminPreviewTenantId(targetId);
      setCurrentTenantId(targetId);
      try {
        sessionStorage.setItem(ADMIN_PREVIEW_KEY, targetId);
      } catch {}
    },
    [currentUser]
  );

  const exitClientPreview = useCallback(() => {
    setAdminPreviewTenantId(null);
    try {
      sessionStorage.removeItem(ADMIN_PREVIEW_KEY);
    } catch {}
  }, []);

  const switchTenant = (tenantId: string) => {
    const exists =
      userTenants.some(t => t.id === tenantId) ||
      managedStores.some(m => m.tenant.id === tenantId) ||
      tenantId === ADMIN_PREVIEW_FALLBACK_TENANT.id;
    if (exists || currentUser?.isPlatformAdmin) {
      if (currentUser?.isPlatformAdmin && isAdminPreviewingClient) {
        setAdminPreviewTenantId(tenantId);
        try {
          sessionStorage.setItem(ADMIN_PREVIEW_KEY, tenantId);
        } catch {}
      } else if (currentUser?.isPlatformAdmin && !userTenants.some(t => t.id === tenantId)) {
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

  // ============================================================================
  // SUPER ADMIN — Gestão Completa de Clientes/Lojas & Financeiro SaaS
  // ============================================================================

  const persistFinancialLedger = useCallback((nextLedger: AdminFinancialEntry[]) => {
    localStorage.setItem(ADMIN_FINANCE_KEY, JSON.stringify(nextLedger));
    setAdminFinancialEntries(nextLedger);
  }, []);

  const adminCreateClient = useCallback(
    (data: AdminCreateClientData): { success: boolean; tenantId?: string; error?: string } => {
      const ownerEmail = data.ownerEmail.trim().toLowerCase();
      const ownerName = data.ownerName.trim();
      const storeName = data.storeName.trim();
      const ownerPhone = data.ownerPhone.trim();

      if (!ownerName) return { success: false, error: 'Informe o nome do responsável.' };
      if (!storeName) return { success: false, error: 'Informe o nome da loja.' };
      if (!ownerEmail || !ownerEmail.includes('@')) return { success: false, error: 'Informe um e-mail válido.' };
      if (ownerEmail === 'agenciaraon@gmail.com') {
        return { success: false, error: 'Este e-mail é reservado ao Super Admin.' };
      }

      const existingStores = buildMergedGlobalStores();
      if (ownerEmail === 'sandradanila@hotmail.com') {
        localStorage.removeItem('varejou_sandra_deleted_by_admin');
      }
      if (
        existingStores.some(
          s => s.ownerEmail.toLowerCase() === ownerEmail && s.tenant.id !== SANDRA_PLACEHOLDER_ID
        )
      ) {
        return { success: false, error: 'Já existe um cliente cadastrado com este e-mail.' };
      }

      const isExempt = Boolean(data.isPaymentExempt) || EXEMPT_FREE_EMAILS.includes(ownerEmail);
      const paymentStatus: 'pending' | 'confirmed' = isExempt
        ? 'confirmed'
        : data.paymentStatus || (data.recordInitialPayment ? 'confirmed' : 'pending');
      const monthlyFee = isExempt
        ? 0
        : data.monthlyFee !== undefined && Number.isFinite(data.monthlyFee)
        ? Math.max(0, data.monthlyFee)
        : adminSettings.defaultMonthlyFee || DEFAULT_MONTHLY_FEE;
      const dueDate = data.dueDate || (isExempt ? undefined : computeNextDueDate(undefined, 30));

      const nowIso = new Date().toISOString();
      const newTenantId = `tenant-${Date.now()}`;
      const newUserId = ownerEmail === 'sandradanila@hotmail.com' ? 'user-sandra-danila' : `user-${Date.now()}`;

      const newProfile: Profile = {
        id: newUserId,
        email: ownerEmail,
        fullName: ownerName,
        phone: ownerPhone,
        birthDate: data.ownerBirthDate || undefined,
        avatarUrl: null,
        isPlatformAdmin: false,
        accountRole: ownerEmail === 'sandradanila@hotmail.com' ? 'client' : undefined,
        paymentStatus,
        storeName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const linkedPartner = data.partnerId
        ? safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []).find(p => p.id === data.partnerId) || null
        : null;

      const newTenant: Tenant = {
        id: newTenantId,
        name: storeName,
        slug: storeName
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, ''),
        segment: data.segment?.trim() || 'Moda & Varejo Comercial',
        phone: ownerPhone,
        email: ownerEmail,
        ownerName,
        ownerEmail,
        ownerCpf: data.ownerCpf ? onlyDigits(data.ownerCpf) || undefined : undefined,
        city: data.city?.trim() || undefined,
        partnerId: linkedPartner?.id ?? null,
        partnerCode: linkedPartner?.referralCode,
        partnerName: linkedPartner?.fullName,
        status: paymentStatus === 'confirmed' ? 'active' : 'pending_payment',
        paymentStatus,
        isBlocked: false,
        logoUrl: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const newRecord: ManagedStoreRecord = {
        tenant: newTenant,
        ownerName,
        ownerEmail,
        ownerPhone,
        ownerCpf: data.ownerCpf ? onlyDigits(data.ownerCpf) || undefined : undefined,
        ownerBirthDate: data.ownerBirthDate || undefined,
        city: data.city?.trim() || undefined,
        partnerId: linkedPartner?.id ?? null,
        partnerCode: linkedPartner?.referralCode,
        partnerName: linkedPartner?.fullName,
        planName: isExempt ? 'Acesso Livre (Isento)' : DEFAULT_PLAN_NAME,
        monthlyFee,
        dueDate,
        lastPaymentAt: data.recordInitialPayment && !isExempt ? nowIso : undefined,
        notes: data.notes?.trim() || undefined,
        roleLabel: ownerEmail === 'sandradanila@hotmail.com' ? 'client' : 'owner',
        paymentStatus,
        isBlocked: false,
        isPaymentExempt: isExempt,
        registeredAt: nowIso,
      };

      // Save registered account so client can log in right away
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      const filteredAccs = accounts.filter(acc => (acc?.email || '').toLowerCase() !== ownerEmail);
      filteredAccs.push({
        email: ownerEmail,
        password: (data.password || '12345678').trim(),
        profile: newProfile,
        tenant: newTenant,
        isBlocked: false,
      });
      localStorage.setItem('varejou_registered_accounts', JSON.stringify(filteredAccs));
      localStorage.setItem(`varejou_user_tenants_${ownerEmail}`, JSON.stringify([newTenant]));

      const nextGlobal = [
        newRecord,
        ...existingStores.filter(item =>
          ownerEmail === 'sandradanila@hotmail.com' ? item.tenant.id !== SANDRA_PLACEHOLDER_ID : true
        ),
      ];
      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(nextGlobal));
      setManagedStores(nextGlobal);

      if (data.recordInitialPayment && !isExempt && monthlyFee > 0) {
        const finId = `fin-${Date.now()}`;
        const entry: AdminFinancialEntry = {
          id: finId,
          tenantId: newTenantId,
          storeName,
          ownerName,
          ownerEmail,
          type: 'payment',
          amount: monthlyFee,
          method: data.initialPaymentMethod || 'pix',
          status: 'paid',
          referenceDate: getTodayYMD(),
          dueDate,
          notes: 'Pagamento inicial no cadastro pelo gestor',
          createdAt: nowIso,
        };
        const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
        persistFinancialLedger([entry, ...currentLedger]);

        maybeGenerateCommissionForPayment({
          tenantId: newTenantId,
          storeName,
          baseAmount: monthlyFee,
          method: data.initialPaymentMethod || 'pix',
          isExempt: false,
          paymentRefId: finId,
          referenceDate: getTodayYMD(),
          notes: 'Comissão sobre pagamento inicial',
        });
      }

      return { success: true, tenantId: newTenantId };
    },
    [adminSettings.defaultMonthlyFee, maybeGenerateCommissionForPayment, persistFinancialLedger]
  );

  const adminUpdateClient = useCallback(
    (tenantId: string, updates: AdminUpdateClientData): { success: boolean; error?: string } => {
      const currentList = buildMergedGlobalStores();
      const target = currentList.find(m => m.tenant.id === tenantId);
      if (!target) return { success: false, error: 'Cliente não encontrado.' };

      const nextEmail = (updates.ownerEmail ?? target.ownerEmail).trim().toLowerCase();
      const nextOwnerName = (updates.ownerName ?? target.ownerName).trim();
      const nextStoreName = (updates.storeName ?? target.tenant.name).trim();
      const nextPhone = (updates.ownerPhone ?? target.ownerPhone).trim();
      const nextExempt = updates.isPaymentExempt ?? target.isPaymentExempt;
      const nextPaymentStatus: 'pending' | 'confirmed' = nextExempt
        ? 'confirmed'
        : updates.paymentStatus ?? target.paymentStatus;
      const nextMonthlyFee = nextExempt
        ? 0
        : updates.monthlyFee !== undefined
        ? Math.max(0, updates.monthlyFee)
        : target.monthlyFee ?? DEFAULT_MONTHLY_FEE;

      const updatedGlobal = currentList.map(rec => {
        if (rec.tenant.id !== tenantId) return rec;
        const nextStatus: Tenant['status'] = rec.isBlocked
          ? 'suspended'
          : nextPaymentStatus === 'confirmed'
          ? 'active'
          : 'pending_payment';

        return {
          ...rec,
          ownerName: nextOwnerName,
          ownerEmail: nextEmail,
          ownerPhone: nextPhone,
          ownerBirthDate: updates.ownerBirthDate !== undefined ? updates.ownerBirthDate || undefined : rec.ownerBirthDate,
          planName: updates.planName ?? (nextExempt ? 'Acesso Livre (Isento)' : rec.planName || DEFAULT_PLAN_NAME),
          monthlyFee: nextMonthlyFee,
          dueDate: updates.dueDate !== undefined ? updates.dueDate || undefined : rec.dueDate,
          notes: updates.notes !== undefined ? updates.notes.trim() || undefined : rec.notes,
          isPaymentExempt: nextExempt,
          paymentStatus: nextPaymentStatus,
          tenant: {
            ...rec.tenant,
            name: nextStoreName,
            email: nextEmail,
            phone: nextPhone,
            segment: updates.segment ?? rec.tenant.segment,
            ownerName: nextOwnerName,
            ownerEmail: nextEmail,
            paymentStatus: nextPaymentStatus,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          },
        };
      });

      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(updatedGlobal));
      setManagedStores(updatedGlobal);

      // Sync registered account record
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      if (accounts.length > 0) {
        const updatedAccs = accounts.map(acc => {
          if (acc?.tenant?.id === tenantId || (target.ownerEmail && acc?.email?.toLowerCase() === target.ownerEmail.toLowerCase())) {
            return {
              ...acc,
              email: nextEmail,
              profile: {
                ...acc.profile,
                email: nextEmail,
                fullName: nextOwnerName,
                phone: nextPhone,
                birthDate: updates.ownerBirthDate !== undefined ? updates.ownerBirthDate || undefined : acc.profile?.birthDate,
                paymentStatus: nextPaymentStatus,
                storeName: nextStoreName,
              },
              tenant: {
                ...acc.tenant,
                name: nextStoreName,
                email: nextEmail,
                phone: nextPhone,
                segment: updates.segment ?? acc.tenant?.segment,
                ownerName: nextOwnerName,
                ownerEmail: nextEmail,
                paymentStatus: nextPaymentStatus,
              },
            };
          }
          return acc;
        });
        localStorage.setItem('varejou_registered_accounts', JSON.stringify(updatedAccs));
      }

      // Sync owner's per-user tenant list
      if (target.ownerEmail) {
        const oldKey = `varejou_user_tenants_${target.ownerEmail.toLowerCase()}`;
        const ownerStores = safeParseJSON<Tenant[]>(localStorage.getItem(oldKey), []);
        if (ownerStores.length > 0) {
          const updatedOwnerStores = ownerStores.map(t =>
            t.id === tenantId
              ? {
                  ...t,
                  name: nextStoreName,
                  email: nextEmail,
                  phone: nextPhone,
                  segment: updates.segment ?? t.segment,
                  ownerName: nextOwnerName,
                  ownerEmail: nextEmail,
                  paymentStatus: nextPaymentStatus,
                  updatedAt: new Date().toISOString(),
                }
              : t
          );
          if (nextEmail !== target.ownerEmail.toLowerCase()) {
            localStorage.removeItem(oldKey);
            localStorage.setItem(`varejou_user_tenants_${nextEmail}`, JSON.stringify(updatedOwnerStores));
          } else {
            localStorage.setItem(oldKey, JSON.stringify(updatedOwnerStores));
          }
        }
      }

      return { success: true };
    },
    []
  );

  const adminDeleteClient = useCallback((tenantId: string) => {
    const currentList = buildMergedGlobalStores();
    const target = currentList.find(m => m.tenant.id === tenantId);
    if (!target) return;

    if (tenantId === SANDRA_PLACEHOLDER_ID || target.ownerEmail.toLowerCase() === 'sandradanila@hotmail.com') {
      localStorage.setItem('varejou_sandra_deleted_by_admin', 'true');
    }

    // 1. Remove from global stores registry
    const nextGlobal = currentList.filter(m => m.tenant.id !== tenantId);
    localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(nextGlobal));
    setManagedStores(nextGlobal);

    // 2. Remove from registered accounts if no other store uses that email
    const ownerEmail = target.ownerEmail.toLowerCase();
    const hasOtherStoreWithEmail = nextGlobal.some(m => m.ownerEmail.toLowerCase() === ownerEmail);

    const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
    const nextAccs = accounts.filter(acc => {
      if (acc?.tenant?.id === tenantId) return false;
      if (!hasOtherStoreWithEmail && ownerEmail && (acc?.email || '').toLowerCase() === ownerEmail) return false;
      return true;
    });
    localStorage.setItem('varejou_registered_accounts', JSON.stringify(nextAccs));

    // 3. Remove from owner's varejou_user_tenants_<email>
    if (ownerEmail) {
      const ownerKey = `varejou_user_tenants_${ownerEmail}`;
      const ownerStores = safeParseJSON<Tenant[]>(localStorage.getItem(ownerKey), []);
      const filteredOwnerStores = ownerStores.filter(t => t.id !== tenantId);
      if (filteredOwnerStores.length === 0) {
        localStorage.removeItem(ownerKey);
      } else {
        localStorage.setItem(ownerKey, JSON.stringify(filteredOwnerStores));
      }
    }

    // 4. Clean tenant-scoped retail data & members
    localStorage.removeItem(`varejou_products_${tenantId}`);
    localStorage.removeItem(`varejou_clients_${tenantId}`);
    localStorage.removeItem(`varejou_sales_${tenantId}`);
    localStorage.removeItem(`raon_settings_${tenantId}`);

    setTenantMembers(prev => prev.filter(m => m.tenantId !== tenantId));
  }, []);

  const adminRenewSubscription = useCallback(
    (tenantId: string, options: AdminRenewOptions) => {
      const currentList = buildMergedGlobalStores();
      const target = currentList.find(m => m.tenant.id === tenantId);
      if (!target) return;

      const newDueDate = options.customDueDate || computeNextDueDate(target.dueDate, options.days);
      const nowIso = new Date().toISOString();

      const updatedGlobal = currentList.map(rec => {
        if (rec.tenant.id !== tenantId) return rec;
        return {
          ...rec,
          dueDate: newDueDate,
          accessGrantedUntil: undefined,
          lastPaymentAt: nowIso,
          paymentStatus: 'confirmed' as const,
          isBlocked: false,
          blockedAt: undefined,
          blockedReason: undefined,
          tenant: {
            ...rec.tenant,
            paymentStatus: 'confirmed' as const,
            isBlocked: false,
            blockedAt: undefined,
            blockedReason: undefined,
            status: 'active' as const,
            updatedAt: nowIso,
          },
        };
      });

      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(updatedGlobal));
      setManagedStores(updatedGlobal);

      // Unblock & confirm payment in accounts and owner store keys
      const ownerEmail = target.ownerEmail.toLowerCase();
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      if (accounts.length > 0) {
        const nextAccs = accounts.map(acc => {
          if (acc?.tenant?.id === tenantId || (ownerEmail && acc?.email?.toLowerCase() === ownerEmail)) {
            return {
              ...acc,
              isBlocked: false,
              profile: { ...acc.profile, paymentStatus: 'confirmed' },
              tenant: { ...acc.tenant, paymentStatus: 'confirmed', isBlocked: false, blockedAt: undefined, blockedReason: undefined, status: 'active' },
            };
          }
          return acc;
        });
        localStorage.setItem('varejou_registered_accounts', JSON.stringify(nextAccs));
      }
      if (ownerEmail) {
        const ownerKey = `varejou_user_tenants_${ownerEmail}`;
        const ownerStores = safeParseJSON<Tenant[]>(localStorage.getItem(ownerKey), []);
        if (ownerStores.length > 0) {
          localStorage.setItem(
            ownerKey,
            JSON.stringify(
              ownerStores.map(t =>
                t.id === tenantId
                  ? { ...t, paymentStatus: 'confirmed', isBlocked: false, blockedAt: undefined, blockedReason: undefined, status: 'active' }
                  : t
              )
            )
          );
        }
      }

      // Log renewal payment into financial ledger
      const finId = `fin-${Date.now()}`;
      const paidAmount = Math.max(0, Number(options.amount) || 0);
      const entry: AdminFinancialEntry = {
        id: finId,
        tenantId,
        storeName: target.tenant.name,
        ownerName: target.ownerName,
        ownerEmail: target.ownerEmail,
        type: 'renewal',
        amount: paidAmount,
        method: options.method,
        status: 'paid',
        referenceDate: getTodayYMD(),
        dueDate: newDueDate,
        notes: options.notes?.trim() || `Renovação por ${options.days} dias (novo vencimento: ${newDueDate})`,
        createdAt: nowIso,
      };
      const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
      persistFinancialLedger([entry, ...currentLedger]);

      // Auto-generate partner commission if store is linked and payment > 0
      maybeGenerateCommissionForPayment({
        tenantId,
        storeName: target.tenant.name,
        baseAmount: paidAmount,
        method: options.method,
        isExempt: target.isPaymentExempt,
        paymentRefId: finId,
        referenceDate: getTodayYMD(),
        notes: `Comissão sobre renovação (${options.days} dias)`,
      });
    },
    [maybeGenerateCommissionForPayment, persistFinancialLedger]
  );

  const adminGrantAccessDays = useCallback(
    (tenantId: string, days: number, notes?: string) => {
      const currentList = buildMergedGlobalStores();
      const target = currentList.find(m => m.tenant.id === tenantId);
      if (!target || days <= 0) return;

      const baseDate = target.accessGrantedUntil && target.accessGrantedUntil > (target.dueDate || '')
        ? target.accessGrantedUntil
        : target.dueDate;
      const grantedUntil = computeNextDueDate(baseDate, days);
      const nowIso = new Date().toISOString();

      const updatedGlobal = currentList.map(rec => {
        if (rec.tenant.id !== tenantId) return rec;
        return {
          ...rec,
          accessGrantedUntil: grantedUntil,
          dueDate: grantedUntil,
          paymentStatus: 'confirmed' as const,
          isBlocked: false,
          blockedAt: undefined,
          blockedReason: undefined,
          tenant: {
            ...rec.tenant,
            paymentStatus: 'confirmed' as const,
            isBlocked: false,
            blockedAt: undefined,
            blockedReason: undefined,
            status: 'active' as const,
            updatedAt: nowIso,
          },
        };
      });

      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(updatedGlobal));
      setManagedStores(updatedGlobal);

      // Sync unblock to client login keys
      const ownerEmail = target.ownerEmail.toLowerCase();
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      if (accounts.length > 0) {
        localStorage.setItem(
          'varejou_registered_accounts',
          JSON.stringify(
            accounts.map(acc =>
              acc?.tenant?.id === tenantId || (ownerEmail && acc?.email?.toLowerCase() === ownerEmail)
                ? {
                    ...acc,
                    isBlocked: false,
                    profile: { ...acc.profile, paymentStatus: 'confirmed' },
                    tenant: { ...acc.tenant, paymentStatus: 'confirmed', isBlocked: false, blockedAt: undefined, blockedReason: undefined, status: 'active' },
                  }
                : acc
            )
          )
        );
      }
      if (ownerEmail) {
        const ownerKey = `varejou_user_tenants_${ownerEmail}`;
        const ownerStores = safeParseJSON<Tenant[]>(localStorage.getItem(ownerKey), []);
        if (ownerStores.length > 0) {
          localStorage.setItem(
            ownerKey,
            JSON.stringify(
              ownerStores.map(t =>
                t.id === tenantId
                  ? { ...t, paymentStatus: 'confirmed', isBlocked: false, blockedAt: undefined, blockedReason: undefined, status: 'active' }
                  : t
              )
            )
          );
        }
      }

      const entry: AdminFinancialEntry = {
        id: `fin-${Date.now()}`,
        tenantId,
        storeName: target.tenant.name,
        ownerName: target.ownerName,
        ownerEmail: target.ownerEmail,
        type: 'courtesy',
        amount: 0,
        method: 'isento',
        status: 'paid',
        referenceDate: getTodayYMD(),
        dueDate: grantedUntil,
        notes: notes?.trim() || `+${days} ${days === 1 ? 'dia liberado' : 'dias liberados'} de acesso cortesia`,
        createdAt: nowIso,
      };
      const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
      persistFinancialLedger([entry, ...currentLedger]);
    },
    [persistFinancialLedger]
  );

  const adminAddFinancialEntry = useCallback(
    (entry: Omit<AdminFinancialEntry, 'id' | 'createdAt'>) => {
      const full: AdminFinancialEntry = {
        ...entry,
        id: `fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
      persistFinancialLedger([full, ...currentLedger]);

      if (full.status === 'paid' && full.tenantId && full.amount > 0 && full.method !== 'isento') {
        maybeGenerateCommissionForPayment({
          tenantId: full.tenantId,
          storeName: full.storeName,
          baseAmount: full.amount,
          method: full.method,
          paymentRefId: full.id,
          referenceDate: full.referenceDate,
          notes: full.notes ? `Comissão sobre lançamento: ${full.notes}` : undefined,
        });
      }
    },
    [maybeGenerateCommissionForPayment, persistFinancialLedger]
  );

  const adminMarkFinancialEntryPaid = useCallback(
    (entryId: string) => {
      const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
      const target = currentLedger.find(e => e.id === entryId);
      const today = getTodayYMD();
      const nextLedger = currentLedger.map(e =>
        e.id === entryId ? { ...e, status: 'paid' as const, referenceDate: today } : e
      );
      persistFinancialLedger(nextLedger);

      if (target && target.status !== 'paid' && target.tenantId && target.amount > 0 && target.method !== 'isento') {
        maybeGenerateCommissionForPayment({
          tenantId: target.tenantId,
          storeName: target.storeName,
          baseAmount: target.amount,
          method: target.method,
          paymentRefId: target.id,
          referenceDate: today,
          notes: target.notes ? `Comissão sobre recebimento: ${target.notes}` : undefined,
        });
      }
    },
    [maybeGenerateCommissionForPayment, persistFinancialLedger]
  );

  const adminCancelFinancialEntry = useCallback(
    (entryId: string, reason?: string) => {
      const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
      const target = currentLedger.find(e => e.id === entryId);
      if (!target) return;
      const nextLedger = currentLedger.map(e =>
        e.id === entryId
          ? {
              ...e,
              status: 'canceled' as const,
              notes: reason ? `${e.notes ? e.notes + ' • ' : ''}Estornado: ${reason}` : e.notes,
            }
          : e
      );
      persistFinancialLedger(nextLedger);

      if (target.status === 'paid') {
        maybeReverseCommissionForPayment(entryId, reason);
      }
    },
    [maybeReverseCommissionForPayment, persistFinancialLedger]
  );

  const adminDeleteFinancialEntry = useCallback(
    (entryId: string) => {
      const currentLedger = safeParseJSON<AdminFinancialEntry[]>(localStorage.getItem(ADMIN_FINANCE_KEY), []);
      const target = currentLedger.find(e => e.id === entryId);
      if (target && target.status === 'paid') {
        maybeReverseCommissionForPayment(entryId, 'Lançamento financeiro excluído');
      }
      persistFinancialLedger(currentLedger.filter(e => e.id !== entryId));
    },
    [maybeReverseCommissionForPayment, persistFinancialLedger]
  );

  const updateAdminSettings = useCallback((updates: Partial<AdminSettings>) => {
    setAdminSettings(prev => {
      const next = { ...prev, ...updates };
      localStorage.setItem(ADMIN_SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  // ============================================================================
  // PROGRAMA DE PARCEIROS E COMISSÕES
  // ============================================================================

  const findPartnerByCode = useCallback((code: string): PartnerRecord | null => {
    const clean = (code || '').trim().toUpperCase();
    if (!clean) return null;
    const all = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), partners);
    return all.find(p => p.referralCode.trim().toUpperCase() === clean) || null;
  }, [partners]);

  const registerPartner = useCallback(
    async (
      data: PartnerRegisterData,
      options?: { autoLogin?: boolean }
    ): Promise<{ success: boolean; partner?: PartnerRecord; error?: string }> => {
      const autoLogin = options?.autoLogin !== false;
      const savedSettings = safeParseJSON<Partial<PartnerProgramSettings> | null>(
        localStorage.getItem(PARTNER_SETTINGS_KEY),
        null
      );
      const allowSignups = savedSettings?.allowNewSignups ?? partnerProgramSettings.allowNewSignups;
      if (autoLogin && !allowSignups) {
        return {
          success: false,
          error: 'Novos cadastros de parceiros estão temporariamente pausados pela administração.',
        };
      }

      const fullName = data.fullName.trim();
      const email = data.email.trim().toLowerCase();
      const cpfDigits = onlyDigits(data.cpf);
      const whatsapp = data.whatsapp.trim();
      const cityState = data.cityState.trim();
      const pixKeyValue = data.pixKeyValue.trim();
      const pixHolderName = data.pixHolderName.trim();
      const password = data.password.trim();

      if (!fullName) return { success: false, error: 'Informe seu nome completo.' };
      if (!isValidCPF(cpfDigits)) return { success: false, error: 'Informe um CPF válido.' };
      if (onlyDigits(whatsapp).length < 10) return { success: false, error: 'Informe um WhatsApp válido com DDD.' };
      if (!email || !email.includes('@')) return { success: false, error: 'Informe um e-mail válido.' };
      if (!cityState) return { success: false, error: 'Informe sua cidade e UF.' };
      if (!pixKeyValue) return { success: false, error: 'Informe sua chave Pix.' };
      if (!pixHolderName) return { success: false, error: 'Informe o nome do titular da conta Pix.' };
      if (password.length < 6) return { success: false, error: 'A senha precisa ter pelo menos 6 caracteres.' };
      if (!data.acceptedTerms) return { success: false, error: 'Aceite os termos do Programa de Parceiros para continuar.' };
      if (email === 'agenciaraon@gmail.com') return { success: false, error: 'Este e-mail é reservado à administração.' };

      const existingPartners = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      if (existingPartners.some(p => p.email.toLowerCase() === email)) {
        return { success: false, error: 'Já existe um parceiro cadastrado com este e-mail.' };
      }
      if (existingPartners.some(p => onlyDigits(p.cpf) === cpfDigits)) {
        return { success: false, error: 'Já existe um parceiro cadastrado com este CPF.' };
      }

      const storeAccounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      if (storeAccounts.some(a => (a?.email || '').toLowerCase() === email)) {
        return {
          success: false,
          error: 'Este e-mail já está vinculado a uma loja. Use outro e-mail para o cadastro de parceiro.',
        };
      }

      const nowIso = new Date().toISOString();
      const referralCode = generateUniquePartnerCode(
        fullName,
        existingPartners.map(p => p.referralCode)
      );
      const partnerId = `ptr-${Date.now()}`;
      const userId = `uptr-${Date.now()}`;

      const newPartner: PartnerRecord = {
        id: partnerId,
        userId,
        fullName,
        cpf: cpfDigits,
        whatsapp,
        email,
        cityState,
        pixKeyType: data.pixKeyType,
        pixKeyValue,
        pixHolderName,
        referralCode,
        status: 'active',
        termsAcceptedAt: nowIso,
        notes: data.notes?.trim() || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextPartners = [newPartner, ...existingPartners];
      localStorage.setItem(PARTNERS_KEY, JSON.stringify(nextPartners));
      setPartners(nextPartners);

      const partnerAccounts = safeParseJSON<Array<{ email: string; password: string; partnerId: string; userId: string }>>(
        localStorage.getItem(PARTNER_ACCOUNTS_KEY),
        []
      );
      const nextPartnerAccounts = [
        ...partnerAccounts.filter(a => (a?.email || '').toLowerCase() !== email),
        { email, password, partnerId, userId },
      ];
      localStorage.setItem(PARTNER_ACCOUNTS_KEY, JSON.stringify(nextPartnerAccounts));

      appendPartnerAudit({
        action: 'partner_created',
        actorName: autoLogin ? fullName : currentUser?.fullName || 'Super Admin',
        actorEmail: autoLogin ? email : currentUser?.email,
        targetType: 'partner',
        targetId: partnerId,
        targetLabel: `${fullName} (${referralCode})`,
        details: autoLogin
          ? `Autocadastro de parceiro concluído. Código gerado: ${referralCode}.`
          : `Parceiro cadastrado pelo Super Admin. Código gerado: ${referralCode}.`,
      });

      if (autoLogin) {
        const partnerProfile: Profile = {
          id: userId,
          email,
          fullName,
          phone: whatsapp,
          cpf: cpfDigits,
          isPlatformAdmin: false,
          accountRole: 'partner',
          partnerId,
          paymentStatus: 'confirmed',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCurrentUser(partnerProfile);
        setUserTenants([]);
        setCurrentTenantId('');
        localStorage.setItem('raon_user', JSON.stringify(partnerProfile));
        localStorage.setItem('raon_tenants', JSON.stringify([]));
        localStorage.setItem('raon_current_tenant_id', '');
      }

      return { success: true, partner: newPartner };
    },
    [appendPartnerAudit, currentUser, partnerProgramSettings.allowNewSignups]
  );

  const updatePartnerSelfData = useCallback(
    (data: PartnerSelfUpdateData): { success: boolean; error?: string } => {
      if (!currentUser || currentUser.accountRole !== 'partner' || !currentUser.partnerId) {
        return { success: false, error: 'Sessão de parceiro inválida.' };
      }
      const partnerAccounts = safeParseJSON<Array<{ email: string; password: string; partnerId: string; userId: string }>>(
        localStorage.getItem(PARTNER_ACCOUNTS_KEY),
        []
      );
      const acc = partnerAccounts.find(a => a.partnerId === currentUser.partnerId);
      if (!acc || acc.password !== data.confirmPassword.trim()) {
        return { success: false, error: 'Senha atual incorreta. Confirme sua senha para salvar as alterações.' };
      }
      if (onlyDigits(data.whatsapp).length < 10) {
        return { success: false, error: 'Informe um WhatsApp válido com DDD.' };
      }
      if (!data.pixKeyValue.trim()) {
        return { success: false, error: 'Informe a chave Pix.' };
      }
      if (!data.pixHolderName.trim()) {
        return { success: false, error: 'Informe o nome do titular da conta Pix.' };
      }

      const existing = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      const target = existing.find(p => p.id === currentUser.partnerId);
      if (!target) return { success: false, error: 'Parceiro não encontrado.' };

      const nowIso = new Date().toISOString();
      const nextPartners = existing.map(p =>
        p.id === target.id
          ? {
              ...p,
              whatsapp: data.whatsapp.trim(),
              pixKeyType: data.pixKeyType,
              pixKeyValue: data.pixKeyValue.trim(),
              pixHolderName: data.pixHolderName.trim(),
              updatedAt: nowIso,
            }
          : p
      );
      localStorage.setItem(PARTNERS_KEY, JSON.stringify(nextPartners));
      setPartners(nextPartners);

      setCurrentUser(prev =>
        prev ? { ...prev, phone: data.whatsapp.trim(), updatedAt: nowIso } : prev
      );

      appendPartnerAudit({
        action: 'partner_pix_updated',
        targetType: 'partner',
        targetId: target.id,
        targetLabel: `${target.fullName} (${target.referralCode})`,
        details: `Parceiro atualizou WhatsApp e/ou chave Pix (${data.pixKeyType.toUpperCase()}).`,
      });

      return { success: true };
    },
    [appendPartnerAudit, currentUser]
  );

  const adminUpdatePartnerStatus = useCallback(
    (partnerId: string, status: PartnerStatus, reason?: string) => {
      const existing = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      const target = existing.find(p => p.id === partnerId);
      if (!target) return;
      const oldStatus = target.status;
      const nowIso = new Date().toISOString();

      const nextPartners = existing.map(p =>
        p.id === partnerId
          ? { ...p, status, notes: reason ? `${p.notes ? p.notes + '\n' : ''}${reason}` : p.notes, updatedAt: nowIso }
          : p
      );
      localStorage.setItem(PARTNERS_KEY, JSON.stringify(nextPartners));
      setPartners(nextPartners);

      appendPartnerAudit({
        action: 'partner_status_changed',
        targetType: 'partner',
        targetId: partnerId,
        targetLabel: `${target.fullName} (${target.referralCode})`,
        details: `Status alterado de "${oldStatus}" para "${status}".${reason ? ` Motivo: ${reason}` : ''}`,
      });
    },
    [appendPartnerAudit]
  );

  const adminUpdateStorePartner = useCallback(
    (tenantId: string, partnerId: string | null, reason?: string): { success: boolean; error?: string } => {
      const currentList = buildMergedGlobalStores();
      const target = currentList.find(m => m.tenant.id === tenantId);
      if (!target) return { success: false, error: 'Loja não encontrada.' };

      const allPartners = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      const newPartner = partnerId ? allPartners.find(p => p.id === partnerId) || null : null;
      if (partnerId && !newPartner) {
        return { success: false, error: 'Parceiro selecionado não encontrado.' };
      }

      if (newPartner) {
        const sameEmail = newPartner.email.toLowerCase() === target.ownerEmail.toLowerCase();
        const sameCpf = Boolean(target.ownerCpf && onlyDigits(newPartner.cpf) === onlyDigits(target.ownerCpf));
        if (sameEmail || sameCpf) {
          return {
            success: false,
            error: 'Anti-fraude: não é possível vincular um parceiro com o mesmo CPF ou e-mail do responsável pela loja.',
          };
        }
      }

      const oldLabel = target.partnerCode ? `${target.partnerName} (${target.partnerCode})` : 'Nenhum';
      const newLabel = newPartner ? `${newPartner.fullName} (${newPartner.referralCode})` : 'Nenhum';

      const updatedGlobal = currentList.map(rec =>
        rec.tenant.id === tenantId
          ? {
              ...rec,
              partnerId: newPartner?.id ?? null,
              partnerCode: newPartner?.referralCode,
              partnerName: newPartner?.fullName,
              tenant: {
                ...rec.tenant,
                partnerId: newPartner?.id ?? null,
                partnerCode: newPartner?.referralCode,
                partnerName: newPartner?.fullName,
                updatedAt: new Date().toISOString(),
              },
            }
          : rec
      );
      localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(updatedGlobal));
      setManagedStores(updatedGlobal);

      // Sync owner account & tenant list
      const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
      if (accounts.length > 0) {
        localStorage.setItem(
          'varejou_registered_accounts',
          JSON.stringify(
            accounts.map(acc =>
              acc?.tenant?.id === tenantId
                ? {
                    ...acc,
                    tenant: {
                      ...acc.tenant,
                      partnerId: newPartner?.id ?? null,
                      partnerCode: newPartner?.referralCode,
                      partnerName: newPartner?.fullName,
                    },
                  }
                : acc
            )
          )
        );
      }

      if (target.ownerEmail) {
        const ownerKey = `varejou_user_tenants_${target.ownerEmail.toLowerCase()}`;
        const ownerStores = safeParseJSON<Tenant[]>(localStorage.getItem(ownerKey), []);
        if (ownerStores.length > 0) {
          localStorage.setItem(
            ownerKey,
            JSON.stringify(
              ownerStores.map(t =>
                t.id === tenantId
                  ? {
                      ...t,
                      partnerId: newPartner?.id ?? null,
                      partnerCode: newPartner?.referralCode,
                      partnerName: newPartner?.fullName,
                    }
                  : t
              )
            )
          );
        }
      }

      appendPartnerAudit({
        action: 'partner_link_updated',
        targetType: 'store',
        targetId: tenantId,
        targetLabel: target.tenant.name,
        details: `Vínculo alterado de "${oldLabel}" para "${newLabel}".${reason ? ` Motivo: ${reason}` : ''}`,
      });

      return { success: true };
    },
    [appendPartnerAudit]
  );

  const adminMarkPartnerPayoutPaid = useCallback(
    (
      partnerId: string,
      options: { paidDate: string; notes?: string }
    ): { success: boolean; payout?: PartnerPayout; error?: string } => {
      const allPartners = safeParseJSON<PartnerRecord[]>(localStorage.getItem(PARTNERS_KEY), []);
      const partner = allPartners.find(p => p.id === partnerId);
      if (!partner) return { success: false, error: 'Parceiro não encontrado.' };

      const existingComms = safeParseJSON<PartnerCommission[]>(localStorage.getItem(PARTNER_COMMISSIONS_KEY), []);
      const avail = existingComms.filter(c => c.partnerId === partnerId && c.status === 'available');
      const total = roundMoney(avail.reduce((s, c) => s + c.amount, 0));

      if (total <= 0) {
        return { success: false, error: 'Este parceiro não possui saldo disponível para pagamento.' };
      }

      const months = Array.from(new Set(avail.map(c => c.referenceMonth).filter(Boolean))).sort();
      const fmtYM = (ym: string) => {
        const [y, m] = ym.split('-');
        return m && y ? `${m}/${y}` : ym;
      };
      const periodLabel =
        months.length === 1
          ? fmtYM(months[0])
          : months.length > 1
          ? `${fmtYM(months[0])} a ${fmtYM(months[months.length - 1])}`
          : getTodayYMD().slice(0, 7);

      const payoutId = `ppay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const paidByName = currentUser?.fullName || 'Super Admin';
      const nowIso = new Date().toISOString();

      const payout: PartnerPayout = {
        id: payoutId,
        partnerId: partner.id,
        partnerName: partner.fullName,
        partnerCpf: partner.cpf,
        partnerCode: partner.referralCode,
        amount: total,
        pixKeyType: partner.pixKeyType,
        pixKeyValue: partner.pixKeyValue,
        pixHolderName: partner.pixHolderName,
        periodLabel,
        paidDate: options.paidDate || getTodayYMD(),
        paidByName,
        commissionIds: avail.map(c => c.id),
        notes: options.notes?.trim() || undefined,
        createdAt: nowIso,
      };

      const existingPayouts = safeParseJSON<PartnerPayout[]>(localStorage.getItem(PARTNER_PAYOUTS_KEY), []);
      const nextPayouts = [payout, ...existingPayouts];
      localStorage.setItem(PARTNER_PAYOUTS_KEY, JSON.stringify(nextPayouts));
      setPartnerPayouts(nextPayouts);

      const paidIdsSet = new Set(avail.map(c => c.id));
      const nextComms = existingComms.map(c =>
        paidIdsSet.has(c.id) ? { ...c, status: 'paid' as const, payoutId } : c
      );
      localStorage.setItem(PARTNER_COMMISSIONS_KEY, JSON.stringify(nextComms));
      setPartnerCommissions(nextComms);

      appendPartnerAudit({
        action: 'payout_marked_paid',
        targetType: 'payout',
        targetId: payoutId,
        targetLabel: `${partner.fullName} (${partner.referralCode})`,
        details: `Pagamento de R$ ${total.toFixed(2).replace('.', ',')} marcado como pago em ${options.paidDate} por ${paidByName} (período: ${periodLabel}, Pix: ${partner.pixKeyValue}).`,
      });

      return { success: true, payout };
    },
    [appendPartnerAudit, currentUser]
  );

  const updatePartnerProgramSettings = useCallback(
    (updates: Partial<PartnerProgramSettings>) => {
      setPartnerProgramSettings(prev => {
        const next: PartnerProgramSettings = {
          ...prev,
          ...updates,
          updatedAt: new Date().toISOString(),
        };
        localStorage.setItem(PARTNER_SETTINGS_KEY, JSON.stringify(next));

        if (updates.commissionPercent !== undefined && updates.commissionPercent !== prev.commissionPercent) {
          appendPartnerAudit({
            action: 'commission_percent_changed',
            targetType: 'settings',
            targetLabel: 'Percentual de Comissão',
            details: `Percentual alterado de ${prev.commissionPercent}% para ${next.commissionPercent}% (válido somente para lançamentos futuros).`,
          });
        } else {
          appendPartnerAudit({
            action: 'program_settings_changed',
            targetType: 'settings',
            targetLabel: 'Configurações do Programa',
            details: `Parâmetros atualizados: mínimo R$ ${next.minPayoutAmount.toFixed(2).replace('.', ',')}, dia de pagamento ${next.payoutDay}, novos cadastros ${next.allowNewSignups ? 'ativados' : 'pausados'}.`,
          });
        }

        return next;
      });
    },
    [appendPartnerAudit]
  );

  const updateSelectedPlan = useCallback(
    (planId: VarejouPlanId, billingCycle: BillingCycle) => {
      saveSelectedPlan({ planId, billingCycle });
      const planPrice = getPlanPrice(planId, billingCycle);
      const planLabel = getPlanDisplayName(planId, billingCycle);

      if (currentUser) {
        const updatedUser: Profile = {
          ...currentUser,
          planId,
          billingCycle,
          planPrice,
        };
        setCurrentUser(updatedUser);
        localStorage.setItem('raon_user', JSON.stringify(updatedUser));

        const pendingReg = safeParseJSON<any | null>(localStorage.getItem(PENDING_REGISTRATION_KEY), null);
        if (pendingReg && (pendingReg.email || '').toLowerCase() === updatedUser.email.toLowerCase()) {
          localStorage.setItem(
            PENDING_REGISTRATION_KEY,
            JSON.stringify({ ...pendingReg, profile: updatedUser })
          );
          return;
        }

        const accounts = safeParseJSON<any[]>(localStorage.getItem('varejou_registered_accounts'), []);
        if (accounts.length > 0) {
          localStorage.setItem(
            'varejou_registered_accounts',
            JSON.stringify(
              accounts.map(acc =>
                (acc?.email || '').toLowerCase() === updatedUser.email.toLowerCase()
                  ? { ...acc, profile: updatedUser }
                  : acc
              )
            )
          );
        }
      }

      if (currentTenant && currentUser?.paymentStatus === 'confirmed') {
        const currentList = buildMergedGlobalStores();
        const nextList = currentList.map(rec =>
          rec.tenant.id === currentTenant.id && !rec.isPaymentExempt
            ? { ...rec, planName: planLabel, monthlyFee: getPlanPrice(planId, 'monthly') }
            : rec
        );
        localStorage.setItem(GLOBAL_STORES_KEY, JSON.stringify(nextList));
        setManagedStores(nextList);
      }
    },
    [currentUser, currentTenant]
  );

  const currentTenantMembers = tenantMembers.filter(m => m.tenantId === effectiveCurrentTenant?.id);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(currentUser),
        isLoading,
        isSandboxMode,
        currentUser,
        currentTenant: effectiveCurrentTenant,
        userTenants: effectiveUserTenants,
        managedStores,
        adminFinancialEntries,
        adminSettings,
        currentMemberRole,
        tenantMembers: currentTenantMembers,
        tenantSettings,
        isPlatformAdmin,
        isPartner,
        currentPartner,
        isAdminPreviewingClient,
        adminPreviewTenantId,
        hasPaidAccess,
        isAccessBlocked,
        blockedReason,
        partners,
        partnerCommissions,
        partnerPayouts,
        partnerProgramSettings,
        partnerAuditLogs,
        confirmPayment,
        updateSelectedPlan,
        invitations: invitations.filter(i => i.tenantId === effectiveCurrentTenant?.id),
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
        enterClientPreview,
        exitClientPreview,
        hasRole,
        setSandboxMode,
        adminCreateClient,
        adminUpdateClient,
        adminDeleteClient,
        adminRenewSubscription,
        adminGrantAccessDays,
        adminAddFinancialEntry,
        adminMarkFinancialEntryPaid,
        adminCancelFinancialEntry,
        adminDeleteFinancialEntry,
        updateAdminSettings,
        findPartnerByCode,
        registerPartner,
        updatePartnerSelfData,
        adminUpdatePartnerStatus,
        adminUpdateStorePartner,
        adminMarkPartnerPayoutPaid,
        updatePartnerProgramSettings,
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
