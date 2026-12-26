// ==============================================================================
// RAON System — Definições de Tipos TypeScript (Etapa 1)
// ==============================================================================

export type RoleCode = 'owner' | 'manager' | 'cashier' | 'sales' | 'stock' | 'financial' | 'client';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  avatarPath?: string | null;
  avatarUrl?: string | null;
  phone?: string | null;
  birthDate?: string; // YYYY-MM-DD
  isPlatformAdmin?: boolean;
  accountRole?: 'admin' | 'client';
  paymentStatus?: 'pending' | 'confirmed';
  planId?: 'starter' | 'essential';
  billingCycle?: 'monthly' | 'yearly';
  planPrice?: number;
  storeName?: string;
  storeColor?: string;
  createdAt: string;
  updatedAt: string;
}

export type TenantStatus = 'active' | 'inactive' | 'suspended' | 'trial' | 'pending_payment';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  legalName?: string;
  documentNumber?: string; // CPF ou CNPJ
  email?: string;
  phone?: string;
  segment: string;
  logoPath?: string | null;
  logoUrl?: string | null;
  status: TenantStatus;
  paymentStatus?: 'pending' | 'confirmed';
  accentColor?: string;
  ownerName?: string;
  ownerEmail?: string;
  isBlocked?: boolean;
  blockedAt?: string;
  blockedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedStoreRecord {
  tenant: Tenant;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerBirthDate?: string; // YYYY-MM-DD
  planName?: string;
  monthlyFee?: number;
  dueDate?: string; // YYYY-MM-DD (data de vencimento da assinatura)
  lastPaymentAt?: string;
  accessGrantedUntil?: string; // YYYY-MM-DD (dias de acesso cortesia/liberados)
  notes?: string;
  roleLabel?: 'client' | 'owner';
  paymentStatus: 'pending' | 'confirmed';
  isBlocked: boolean;
  isPaymentExempt: boolean;
  blockedAt?: string;
  blockedReason?: string;
  registeredAt: string;
}

export type AdminFinancialType = 'renewal' | 'payment' | 'courtesy' | 'charge' | 'adjustment';
export type AdminFinancialMethod = 'pix' | 'cartao' | 'dinheiro' | 'transferencia' | 'isento';
export type AdminFinancialStatus = 'paid' | 'pending' | 'canceled';

export interface AdminFinancialEntry {
  id: string;
  tenantId?: string;
  storeName: string;
  ownerName: string;
  ownerEmail: string;
  type: AdminFinancialType;
  amount: number;
  method: AdminFinancialMethod;
  status: AdminFinancialStatus;
  referenceDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

export interface AdminSettings {
  defaultMonthlyFee: number;
  adminWhatsApp: string;
  pixKey?: string;
  birthdayTemplate: string;
  billingTemplate: string;
}

export interface Role {
  id: string;
  code: RoleCode;
  name: string;
  description: string;
}

export interface Permission {
  id: string;
  code: string;
  description: string;
  module: string;
}

export type MemberStatus = 'active' | 'invited' | 'inactive';

export interface TenantMember {
  id: string;
  tenantId: string;
  userId: string;
  roleId: string;
  roleCode: RoleCode;
  roleName: string;
  status: MemberStatus;
  userName: string;
  userEmail: string;
  userPhone?: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface TenantSettings {
  tenantId: string;
  theme: 'light' | 'dark' | 'system';
  accentColor: string;
  timezone: string;
  currency: string;
  address?: {
    street?: string;
    number?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
  businessSettings?: Record<string, any>;
  updatedAt: string;
}

export interface TenantInvitation {
  id: string;
  tenantId: string;
  email: string;
  roleId: string;
  roleCode: RoleCode;
  roleName: string;
  expiresAt: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface Plan {
  id: string;
  slug: string;
  name: string;
  price: number;
  billingInterval: 'monthly' | 'yearly';
  limits: {
    maxUsers: number;
    maxProducts: number;
  };
  features: string[];
  active: boolean;
}

export interface Subscription {
  id: string;
  tenantId: string;
  planId: string;
  planName?: string;
  status: 'trial' | 'active' | 'past_due' | 'canceled' | 'paused';
  trialEndsAt?: string;
  currentPeriodEnd?: string;
  externalCustomerId?: string;
  externalSubscriptionId?: string;
}

export interface AuditLog {
  id: string;
  tenantId?: string;
  actorUserId?: string;
  actorName?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export type AppNavigationRoute = 
  | 'overview'
  | 'pos'
  | 'sales'
  | 'products'
  | 'stock'
  | 'clients'
  | 'birthdays'
  | 'credit'
  | 'receivables'
  | 'finance'
  | 'expenses'
  | 'inventory'
  | 'online_catalog'
  | 'quotes'
  | 'deliveries'
  | 'team'
  | 'reports'
  | 'settings'
  | 'profile'
  | 'raon_admin'
  | 'admin_overview'
  | 'admin_clients'
  | 'admin_finance'
  | 'admin_due_dates'
  | 'admin_birthdays'
  | 'support';

// ==============================================================================
// MÓDULOS DE VAREJO OPERACIONAL (VAREJOU)
// ==============================================================================

export interface Product {
  id: string;
  tenantId: string;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  size?: string;
  color?: string;
  costPrice: number;
  salePrice: number;
  currentStock: number;
  minStock: number;
  imageUrl?: string;
  images?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ClientCreditTransaction {
  id: string;
  type: 'charge' | 'payment';
  amount: number;
  description: string;
  paymentMethod?: PaymentMethod;
  saleId?: string;
  createdAt: string;
}

export interface Client {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  cpf?: string;
  birthDate?: string; // YYYY-MM-DD
  address?: string;
  photoUrl?: string;
  creditLimit: number;
  totalDebt?: number; // Total acumulado devido pelo cliente
  totalPaid?: number; // Total já pago / baixado
  currentDebt: number; // Saldo restante a pagar
  paymentDueDate?: string; // YYYY-MM-DD (Data de vencimento do pagamento)
  creditHistory?: ClientCreditTransaction[];
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  size?: string;
  color?: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export type PaymentMethod = 'dinheiro' | 'pix' | 'cartao_credito' | 'cartao_debito' | 'crediario';

export interface Sale {
  id: string;
  tenantId: string;
  code: string;
  clientId?: string;
  clientName: string;
  sellerName: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentDueDate?: string; // YYYY-MM-DD (para vendas no crediário)
  amountPaid?: number;
  change?: number;
  status: 'completed' | 'canceled';
  createdAt: string;
}

