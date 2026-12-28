// ==============================================================================
// Varejou — Definições de Tipos TypeScript
// ==============================================================================

export type RoleCode = 'owner' | 'admin' | 'manager' | 'cashier' | 'sales' | 'stock' | 'financial' | 'client' | 'partner';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  avatarPath?: string | null;
  avatarUrl?: string | null;
  phone?: string | null;
  birthDate?: string; // YYYY-MM-DD
  cpf?: string;
  isPlatformAdmin?: boolean;
  accountRole?: 'admin' | 'client' | 'partner';
  partnerId?: string;
  paymentStatus?: 'pending' | 'confirmed';
  planId?: 'varejou';
  billingCycle?: 'monthly';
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
  ownerCpf?: string;
  city?: string;
  partnerId?: string | null;
  partnerCode?: string;
  partnerName?: string;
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
  ownerCpf?: string;
  ownerBirthDate?: string; // YYYY-MM-DD
  city?: string;
  partnerId?: string | null;
  partnerCode?: string;
  partnerName?: string;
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
  | 'cash_register'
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
  | 'admin_partners'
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
  storeCreditBalance?: number; // Crédito disponível de trocas/devoluções
  storeCreditHistory?: ClientStoreCreditTransaction[];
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

export type PaymentMethod =
  | 'dinheiro'
  | 'pix'
  | 'cartao_credito'
  | 'cartao_debito'
  | 'crediario'
  | 'credito_cliente';

export type SaleStatus = 'completed' | 'partially_returned' | 'returned' | 'canceled';

export interface ReturnedSaleItemRecord {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface SaleReturn {
  id: string;
  tenantId: string;
  saleId: string;
  saleCode: string;
  type: 'return' | 'exchange_credit' | 'cancel';
  items: ReturnedSaleItemRecord[];
  totalAmount: number;
  reason: string;
  refundMethod: 'dinheiro' | 'credito_cliente' | 'abatimento_crediario' | 'estorno_outro';
  cashRegisterId?: string;
  adjustedOnOpenRegister?: boolean;
  clientId?: string;
  userId?: string;
  userName: string;
  createdAt: string;
}

export interface ClientStoreCreditTransaction {
  id: string;
  type: 'issue' | 'use';
  amount: number;
  description: string;
  saleId?: string;
  returnId?: string;
  userName?: string;
  createdAt: string;
}

export type CashMovementType =
  | 'opening'
  | 'sale_cash'
  | 'suprimento'
  | 'sangria'
  | 'refund_cash'
  | 'adjustment_refund'
  | 'closing'
  | 'reopen';

export interface CashMovement {
  id: string;
  tenantId: string;
  cashRegisterId: string;
  type: CashMovementType;
  amount: number;
  reason: string;
  saleId?: string;
  saleCode?: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export interface CashRegister {
  id: string;
  tenantId: string;
  code: string;
  openedByUserId: string;
  openedByName: string;
  openedAt: string;
  initialAmount: number;
  status: 'open' | 'closed';
  closedByUserId?: string;
  closedByName?: string;
  closedAt?: string;
  expectedCash?: number;
  countedAmount?: number;
  difference?: number; // countedAmount - expectedCash (+ sobra, - falta)
  closingNotes?: string;
  totalsByPayment?: {
    dinheiro: number;
    pix: number;
    cartao_credito: number;
    cartao_debito: number;
    crediario: number;
    credito_cliente: number;
  };
  reopenedByName?: string;
  reopenedAt?: string;
  reopenReason?: string;
}

export interface Sale {
  id: string;
  tenantId: string;
  code: string;
  clientId?: string;
  clientName: string;
  sellerName: string;
  sellerUserId?: string;
  cashRegisterId?: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  storeCreditUsed?: number; // Crédito de troca abatido na venda
  total: number;
  paymentMethod: PaymentMethod;
  installments?: number;
  feePercent?: number;
  feeAmount?: number;
  netAmount?: number;
  expectedSettlementDate?: string; // YYYY-MM-DD (data prevista de recebimento)
  paymentDueDate?: string; // YYYY-MM-DD (para vendas no crediário)
  amountPaid?: number;
  change?: number;
  status: SaleStatus;
  returnedTotal?: number;
  returnedQuantities?: Record<string, number>; // productId -> qty já devolvida
  cancelReason?: string;
  canceledAt?: string;
  canceledBy?: string;
  createdAt: string;
}

// ==============================================================================
// MÓDULO FINANCEIRO (CONTAS A PAGAR, RECEBÍVEIS MANUAIS, TAXAS, FLUXO, DRE)
// ==============================================================================

export type PayableStatus = 'open' | 'overdue' | 'paid';
export type PayableRecurrence = 'none' | 'monthly';

export interface AccountPayable {
  id: string;
  tenantId: string;
  description: string;
  category: string;
  supplier?: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  recurrence: PayableRecurrence;
  status: 'open' | 'paid'; // 'overdue' é calculado dinamicamente pela data de vencimento
  paidDate?: string; // YYYY-MM-DD
  paidAt?: string; // ISO
  paidMethod?: PaymentMethod;
  notes?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ManualReceivablePayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  method: PaymentMethod;
  note?: string;
  createdAt: string;
}

export interface ManualReceivable {
  id: string;
  tenantId: string;
  clientId?: string;
  clientName: string;
  description: string;
  origin: string; // ex.: "Venda fora do PDV"
  amount: number;
  receivedAmount: number;
  dueDate: string; // YYYY-MM-DD
  status: 'open' | 'paid';
  payments: ManualReceivablePayment[];
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export type PaymentFeeRuleId = 'debito' | 'credito_vista' | 'credito_parcelado' | 'pix';

export interface PaymentFeeRule {
  id: PaymentFeeRuleId;
  label: string;
  feePercent: number;
  settlementDays: number;
}

// ==============================================================================
// PROGRAMA DE PARCEIROS E COMISSÕES
// ==============================================================================

export type PartnerStatus = 'active' | 'paused' | 'terminated';
export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';

export interface PartnerRecord {
  id: string;
  userId: string;
  fullName: string;
  cpf: string;
  whatsapp: string;
  email: string;
  cityState: string; // ex.: "Salvador/BA"
  pixKeyType: PixKeyType;
  pixKeyValue: string;
  pixHolderName: string;
  referralCode: string; // ex.: "MARIA4832"
  status: PartnerStatus;
  termsAcceptedAt: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PartnerCommissionType = 'commission' | 'reversal';
export type PartnerCommissionStatus = 'available' | 'paid' | 'reversed';

export interface PartnerCommission {
  id: string;
  partnerId: string;
  partnerCode: string;
  partnerName: string;
  tenantId: string;
  storeName: string;
  paymentRefId?: string;
  referenceMonth: string; // YYYY-MM
  referenceDate: string; // YYYY-MM-DD
  type: PartnerCommissionType;
  baseAmount: number;
  percent: number;
  amount: number; // positivo para comissão, negativo para estorno
  status: PartnerCommissionStatus;
  payoutId?: string;
  notes?: string;
  createdAt: string;
}

export interface PartnerPayout {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerCpf: string;
  partnerCode: string;
  amount: number;
  pixKeyType: PixKeyType;
  pixKeyValue: string;
  pixHolderName: string;
  periodLabel: string; // ex.: "12/2026" ou "2026-10 a 2026-12"
  paidDate: string; // YYYY-MM-DD
  paidByName: string;
  commissionIds: string[];
  notes?: string;
  createdAt: string;
}

export interface PartnerProgramSettings {
  commissionPercent: number; // padrão 30
  minPayoutAmount: number; // padrão 50
  payoutDay: number; // padrão 10
  allowNewSignups: boolean; // padrão true
  termsText: string;
  updatedAt: string;
}

export type PartnerAuditAction =
  | 'partner_created'
  | 'partner_status_changed'
  | 'partner_link_updated'
  | 'commission_percent_changed'
  | 'program_settings_changed'
  | 'commission_generated'
  | 'commission_reversed'
  | 'payout_marked_paid'
  | 'partner_pix_updated';

export interface PartnerAuditEntry {
  id: string;
  action: PartnerAuditAction;
  actorName: string;
  actorEmail?: string;
  targetType: 'partner' | 'store' | 'settings' | 'commission' | 'payout';
  targetId?: string;
  targetLabel?: string;
  details: string;
  createdAt: string;
}

