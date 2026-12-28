import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  Product,
  Client,
  ClientCreditTransaction,
  ClientStoreCreditTransaction,
  Sale,
  SaleItem,
  PaymentMethod,
  CashRegister,
  CashMovement,
  SaleReturn,
  ReturnedSaleItemRecord,
  AuditLog,
  AccountPayable,
  ManualReceivable,
  ManualReceivablePayment,
  PaymentFeeRule,
} from '../types';
import { useAuth } from './AuthContext';
import {
  DEFAULT_PAYABLE_CATEGORIES,
  DEFAULT_PAYMENT_FEE_RULES,
  addMonthsToYMDStr,
  computeFeeSnapshot,
  getPayableEffectiveStatus,
} from '../lib/financeHelpers';
import { getTodayYMD } from '../lib/adminHelpers';

export function getClientFinancials(client: Client) {
  const totalPaid = Math.max(0, Number(client.totalPaid ?? 0) || 0);
  const currentDebt = Math.max(0, Number(client.currentDebt ?? 0) || 0);
  const totalDebt =
    client.totalDebt !== undefined
      ? Math.max(0, Number(client.totalDebt) || 0)
      : currentDebt + totalPaid;
  const remainingDebt = currentDebt;
  const paidPercent =
    totalDebt > 0
      ? Math.min(100, Math.round((totalPaid / totalDebt) * 100))
      : remainingDebt === 0 && totalPaid > 0
      ? 100
      : 0;
  const storeCreditBalance = Math.max(0, Number(client.storeCreditBalance ?? 0) || 0);

  return {
    totalDebt,
    totalPaid,
    remainingDebt,
    paidPercent,
    storeCreditBalance,
  };
}

export interface RegisterSummary {
  initialAmount: number;
  cashSales: number;
  suprimentos: number;
  sangrias: number;
  refundsCash: number;
  adjustmentsCash: number;
  expectedCash: number;
  totalsByPayment: {
    dinheiro: number;
    pix: number;
    cartao_credito: number;
    cartao_debito: number;
    crediario: number;
    credito_cliente: number;
  };
  salesCount: number;
}

interface RetailDataContextType {
  products: Product[];
  clients: Client[];
  sales: Sale[];
  cashRegisters: CashRegister[];
  cashMovements: CashMovement[];
  saleReturns: SaleReturn[];
  auditLogs: AuditLog[];
  payables: AccountPayable[];
  payableCategories: string[];
  manualReceivables: ManualReceivable[];
  paymentFeeRules: PaymentFeeRule[];
  payableAlerts: {
    overdueCount: number;
    overdueTotal: number;
    dueSoonCount: number;
    dueSoonTotal: number;
  };
  isLoading: boolean;

  // Cash Register State & Helpers
  currentOpenRegister: CashRegister | null;
  canManageAllRegisters: boolean;
  getRegisterSummary: (registerId: string) => RegisterSummary;
  openCashRegister: (initialAmount: number) => Promise<{ success: boolean; register?: CashRegister; error?: string }>;
  addCashMovement: (
    registerId: string,
    type: 'sangria' | 'suprimento',
    amount: number,
    reason: string
  ) => Promise<{ success: boolean; error?: string }>;
  closeCashRegister: (
    registerId: string,
    countedAmount: number,
    closingNotes?: string
  ) => Promise<{ success: boolean; error?: string }>;
  reopenCashRegister: (
    registerId: string,
    reason: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Product Actions
  addProduct: (data: Omit<Product, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  adjustStock: (id: string, delta: number) => Promise<void>;

  // Client Actions
  addClient: (data: Omit<Client, 'id' | 'tenantId' | 'createdAt'>) => Promise<Client>;
  updateClient: (id: string, updates: Partial<Client>) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  recordClientPayment: (
    clientId: string,
    amount: number,
    options?: { description?: string; paymentMethod?: PaymentMethod }
  ) => Promise<void>;
  addClientDebt: (
    clientId: string,
    amount: number,
    description?: string,
    paymentDueDate?: string
  ) => Promise<void>;

  // PDV / Sales Actions
  createSale: (data: {
    clientId?: string;
    clientName: string;
    items: SaleItem[];
    discount: number;
    storeCreditUsed?: number;
    paymentMethod: PaymentMethod;
    installments?: number;
    paymentDueDate?: string;
    amountPaid?: number;
  }) => Promise<{ success: boolean; sale?: Sale; error?: string }>;

  // Cancel / Return / Exchange Actions
  cancelSale: (
    saleId: string,
    reason: string
  ) => Promise<{ success: boolean; error?: string }>;
  processSaleReturn: (data: {
    saleId: string;
    items: { productId: string; quantity: number }[];
    reason: string;
    resolution: 'refund' | 'exchange_credit';
  }) => Promise<{ success: boolean; saleReturn?: SaleReturn; error?: string }>;

  // Finance Actions (Contas a Pagar, Categorias, Recebíveis Manuais, Taxas)
  addPayable: (
    data: Omit<AccountPayable, 'id' | 'tenantId' | 'createdAt' | 'updatedAt' | 'status'>
  ) => Promise<AccountPayable>;
  updatePayable: (id: string, updates: Partial<AccountPayable>) => Promise<void>;
  deletePayable: (id: string) => Promise<void>;
  markPayablePaid: (
    id: string,
    options: { paidDate: string; paidMethod: PaymentMethod; generateNextIfRecurring?: boolean }
  ) => Promise<void>;
  addPayableCategory: (name: string) => void;
  removePayableCategory: (name: string) => void;
  renamePayableCategory: (oldName: string, newName: string) => void;
  addManualReceivable: (data: {
    clientId?: string;
    clientName: string;
    description: string;
    origin?: string;
    amount: number;
    dueDate: string;
  }) => Promise<ManualReceivable>;
  receiveManualReceivable: (
    id: string,
    options: { amount: number; date: string; method: PaymentMethod; note?: string }
  ) => Promise<void>;
  deleteManualReceivable: (id: string) => Promise<void>;
  updatePaymentFeeRules: (rules: PaymentFeeRule[]) => void;

  // Dashboard Aggregates
  metrics: {
    todaySalesCount: number;
    todayRevenue: number;
    monthRevenue: number;
    lowStockCount: number;
    totalReceivables: number;
    totalStockCost: number;
    totalStockRetail: number;
  };
}

const RetailDataContext = createContext<RetailDataContextType | undefined>(undefined);

function safeReadArray<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const RetailDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentTenant, currentUser, currentMemberRole, isPlatformAdmin } = useAuth();
  const tenantId = currentTenant?.id || 'default-tenant';

  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [saleReturns, setSaleReturns] = useState<SaleReturn[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [payables, setPayables] = useState<AccountPayable[]>([]);
  const [payableCategories, setPayableCategories] = useState<string[]>(DEFAULT_PAYABLE_CATEGORIES);
  const [manualReceivables, setManualReceivables] = useState<ManualReceivable[]>([]);
  const [paymentFeeRules, setPaymentFeeRules] = useState<PaymentFeeRule[]>(DEFAULT_PAYMENT_FEE_RULES);
  const [isLoading, setIsLoading] = useState(true);

  // Load tenant-isolated data from localStorage (never wipes existing records)
  useEffect(() => {
    if (!currentTenant) {
      setProducts([]);
      setClients([]);
      setSales([]);
      setCashRegisters([]);
      setCashMovements([]);
      setSaleReturns([]);
      setAuditLogs([]);
      setPayables([]);
      setPayableCategories(DEFAULT_PAYABLE_CATEGORIES);
      setManualReceivables([]);
      setPaymentFeeRules(DEFAULT_PAYMENT_FEE_RULES);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const id = currentTenant.id;
    setProducts(safeReadArray<Product>(`varejou_products_${id}`));
    setClients(safeReadArray<Client>(`varejou_clients_${id}`));
    setSales(safeReadArray<Sale>(`varejou_sales_${id}`));
    setCashRegisters(safeReadArray<CashRegister>(`varejou_cash_registers_${id}`));
    setCashMovements(safeReadArray<CashMovement>(`varejou_cash_movements_${id}`));
    setSaleReturns(safeReadArray<SaleReturn>(`varejou_sale_returns_${id}`));
    setAuditLogs(safeReadArray<AuditLog>(`varejou_audit_logs_${id}`));
    setPayables(safeReadArray<AccountPayable>(`varejou_payables_${id}`));
    const savedCats = safeReadArray<string>(`varejou_payable_categories_${id}`);
    setPayableCategories(savedCats.length > 0 ? savedCats : DEFAULT_PAYABLE_CATEGORIES);
    setManualReceivables(safeReadArray<ManualReceivable>(`varejou_manual_receivables_${id}`));
    const savedFees = safeReadArray<PaymentFeeRule>(`varejou_payment_fees_${id}`);
    setPaymentFeeRules(savedFees.length > 0 ? savedFees : DEFAULT_PAYMENT_FEE_RULES);
    setIsLoading(false);
  }, [currentTenant?.id]);

  // Persistence helpers
  const saveProducts = (next: Product[]) => {
    setProducts(next);
    if (currentTenant) localStorage.setItem(`varejou_products_${currentTenant.id}`, JSON.stringify(next));
  };
  const saveClients = (next: Client[]) => {
    setClients(next);
    if (currentTenant) localStorage.setItem(`varejou_clients_${currentTenant.id}`, JSON.stringify(next));
  };
  const saveSales = (next: Sale[]) => {
    setSales(next);
    if (currentTenant) localStorage.setItem(`varejou_sales_${currentTenant.id}`, JSON.stringify(next));
  };
  const saveRegisters = (next: CashRegister[]) => {
    setCashRegisters(next);
    if (currentTenant) localStorage.setItem(`varejou_cash_registers_${currentTenant.id}`, JSON.stringify(next));
  };
  const saveMovements = (next: CashMovement[]) => {
    setCashMovements(next);
    if (currentTenant) localStorage.setItem(`varejou_cash_movements_${currentTenant.id}`, JSON.stringify(next));
  };
  const saveReturns = (next: SaleReturn[]) => {
    setSaleReturns(next);
    if (currentTenant) localStorage.setItem(`varejou_sale_returns_${currentTenant.id}`, JSON.stringify(next));
  };
  const saveAudit = (next: AuditLog[]) => {
    setAuditLogs(next);
    if (currentTenant) localStorage.setItem(`varejou_audit_logs_${currentTenant.id}`, JSON.stringify(next));
  };
  const savePayables = (next: AccountPayable[]) => {
    setPayables(next);
    if (currentTenant) localStorage.setItem(`varejou_payables_${currentTenant.id}`, JSON.stringify(next));
  };
  const savePayableCategories = (next: string[]) => {
    setPayableCategories(next);
    if (currentTenant) {
      localStorage.setItem(`varejou_payable_categories_${currentTenant.id}`, JSON.stringify(next));
    }
  };
  const saveManualReceivables = (next: ManualReceivable[]) => {
    setManualReceivables(next);
    if (currentTenant) {
      localStorage.setItem(`varejou_manual_receivables_${currentTenant.id}`, JSON.stringify(next));
    }
  };
  const savePaymentFeeRules = (next: PaymentFeeRule[]) => {
    setPaymentFeeRules(next);
    if (currentTenant) {
      localStorage.setItem(`varejou_payment_fees_${currentTenant.id}`, JSON.stringify(next));
    }
  };

  const appendAudit = (
    action: string,
    entityType: string,
    entityId: string | undefined,
    metadata: Record<string, any>
  ) => {
    const entry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant?.id || tenantId,
      actorUserId: currentUser?.id,
      actorName: currentUser?.fullName || 'Usuário',
      action,
      entityType,
      entityId,
      metadata,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...auditLogs];
    saveAudit(next);
    return entry;
  };

  // Permissions for Cash Register
  const canManageAllRegisters = Boolean(
    isPlatformAdmin ||
      currentMemberRole === 'owner' ||
      currentMemberRole === 'admin' ||
      currentMemberRole === 'manager' ||
      !currentMemberRole
  );

  // Current user's open register (or latest open register if owner/manager/admin)
  const currentOpenRegister = useMemo(() => {
    if (!currentUser) return null;
    const ownOpen = cashRegisters.find(
      r => r.status === 'open' && r.openedByUserId === currentUser.id
    );
    if (ownOpen) return ownOpen;
    return null;
  }, [cashRegisters, currentUser]);

  // Helper: compute cash register conference summary
  const getRegisterSummary = (registerId: string): RegisterSummary => {
    const reg = cashRegisters.find(r => r.id === registerId);
    const initialAmount = reg ? Number(reg.initialAmount || 0) : 0;

    const moves = cashMovements.filter(m => m.cashRegisterId === registerId);
    const cashSales = moves
      .filter(m => m.type === 'sale_cash')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const suprimentos = moves
      .filter(m => m.type === 'suprimento')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const sangrias = moves
      .filter(m => m.type === 'sangria')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const refundsCash = moves
      .filter(m => m.type === 'refund_cash')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);
    const adjustmentsCash = moves
      .filter(m => m.type === 'adjustment_refund')
      .reduce((acc, m) => acc + Number(m.amount || 0), 0);

    const linkedSales = sales.filter(s => s.cashRegisterId === registerId);
    const totalsByPayment = {
      dinheiro: 0,
      pix: 0,
      cartao_credito: 0,
      cartao_debito: 0,
      crediario: 0,
      credito_cliente: 0,
    };

    for (const s of linkedSales) {
      if (s.status === 'canceled') continue;
      const creditUsed = Number(s.storeCreditUsed || 0);
      if (creditUsed > 0) {
        totalsByPayment.credito_cliente += creditUsed;
      }
      const netSale = Math.max(0, Number(s.total || 0) - Number(s.returnedTotal || 0));
      if (s.paymentMethod === 'dinheiro') totalsByPayment.dinheiro += netSale;
      else if (s.paymentMethod === 'pix') totalsByPayment.pix += netSale;
      else if (s.paymentMethod === 'cartao_credito') totalsByPayment.cartao_credito += netSale;
      else if (s.paymentMethod === 'cartao_debito') totalsByPayment.cartao_debito += netSale;
      else if (s.paymentMethod === 'crediario') totalsByPayment.crediario += netSale;
      else if (s.paymentMethod === 'credito_cliente') {
        if (creditUsed === 0) totalsByPayment.credito_cliente += netSale;
      }
    }

    const expectedCash = Number(
      (initialAmount + cashSales + suprimentos - sangrias - refundsCash - adjustmentsCash).toFixed(2)
    );

    return {
      initialAmount,
      cashSales: Number(cashSales.toFixed(2)),
      suprimentos: Number(suprimentos.toFixed(2)),
      sangrias: Number(sangrias.toFixed(2)),
      refundsCash: Number(refundsCash.toFixed(2)),
      adjustmentsCash: Number(adjustmentsCash.toFixed(2)),
      expectedCash,
      totalsByPayment: {
        dinheiro: Number(totalsByPayment.dinheiro.toFixed(2)),
        pix: Number(totalsByPayment.pix.toFixed(2)),
        cartao_credito: Number(totalsByPayment.cartao_credito.toFixed(2)),
        cartao_debito: Number(totalsByPayment.cartao_debito.toFixed(2)),
        crediario: Number(totalsByPayment.crediario.toFixed(2)),
        credito_cliente: Number(totalsByPayment.credito_cliente.toFixed(2)),
      },
      salesCount: linkedSales.filter(s => s.status !== 'canceled').length,
    };
  };

  // Cash Register Actions
  const openCashRegister = async (initialAmount: number) => {
    if (!currentUser || !currentTenant) {
      return { success: false, error: 'Sessão inválida para abrir caixa.' };
    }
    if (currentOpenRegister) {
      return { success: false, error: 'Você já possui um caixa aberto.' };
    }
    const cleanAmount = Math.max(0, Number(initialAmount) || 0);
    const nowIso = new Date().toISOString();
    const newReg: CashRegister = {
      id: `cx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      code: `CX-${String(cashRegisters.length + 1).padStart(4, '0')}`,
      openedByUserId: currentUser.id,
      openedByName: currentUser.fullName || 'Operador',
      openedAt: nowIso,
      initialAmount: cleanAmount,
      status: 'open',
    };

    const openingMove: CashMovement = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      cashRegisterId: newReg.id,
      type: 'opening',
      amount: cleanAmount,
      reason: 'Abertura de caixa (fundo de troco)',
      userId: currentUser.id,
      userName: currentUser.fullName || 'Operador',
      createdAt: nowIso,
    };

    saveRegisters([newReg, ...cashRegisters]);
    saveMovements([openingMove, ...cashMovements]);
    appendAudit('cash_open', 'cash_register', newReg.id, {
      code: newReg.code,
      amount: cleanAmount,
      reason: 'Abertura de caixa',
    });

    return { success: true, register: newReg };
  };

  const addCashMovement = async (
    registerId: string,
    type: 'sangria' | 'suprimento',
    amount: number,
    reason: string
  ) => {
    if (!currentUser || !currentTenant) {
      return { success: false, error: 'Sessão inválida.' };
    }
    const reg = cashRegisters.find(r => r.id === registerId);
    if (!reg) return { success: false, error: 'Caixa não encontrado.' };
    if (reg.status !== 'open') return { success: false, error: 'Não é possível movimentar um caixa fechado.' };
    if (!canManageAllRegisters && reg.openedByUserId !== currentUser.id) {
      return { success: false, error: 'Você só pode movimentar o próprio caixa.' };
    }
    const cleanAmount = Number(amount);
    if (!cleanAmount || cleanAmount <= 0) {
      return { success: false, error: 'Informe um valor maior que zero.' };
    }
    if (!reason.trim()) {
      return { success: false, error: 'Informe o motivo da movimentação.' };
    }

    const move: CashMovement = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      cashRegisterId: registerId,
      type,
      amount: Number(cleanAmount.toFixed(2)),
      reason: reason.trim(),
      userId: currentUser.id,
      userName: currentUser.fullName || 'Operador',
      createdAt: new Date().toISOString(),
    };

    saveMovements([move, ...cashMovements]);
    appendAudit(type === 'sangria' ? 'cash_sangria' : 'cash_suprimento', 'cash_register', registerId, {
      code: reg.code,
      amount: move.amount,
      reason: move.reason,
    });
    return { success: true };
  };

  const closeCashRegister = async (
    registerId: string,
    countedAmount: number,
    closingNotes?: string
  ) => {
    if (!currentUser || !currentTenant) {
      return { success: false, error: 'Sessão inválida.' };
    }
    const reg = cashRegisters.find(r => r.id === registerId);
    if (!reg) return { success: false, error: 'Caixa não encontrado.' };
    if (reg.status !== 'open') return { success: false, error: 'Este caixa já está fechado.' };
    if (!canManageAllRegisters && reg.openedByUserId !== currentUser.id) {
      return { success: false, error: 'Você só pode fechar o próprio caixa.' };
    }

    const summary = getRegisterSummary(registerId);
    const counted = Math.max(0, Number(countedAmount) || 0);
    const difference = Number((counted - summary.expectedCash).toFixed(2));
    const nowIso = new Date().toISOString();

    const updated = cashRegisters.map(r =>
      r.id === registerId
        ? {
            ...r,
            status: 'closed' as const,
            closedByUserId: currentUser.id,
            closedByName: currentUser.fullName || 'Operador',
            closedAt: nowIso,
            expectedCash: summary.expectedCash,
            countedAmount: counted,
            difference,
            closingNotes: closingNotes?.trim() || undefined,
            totalsByPayment: summary.totalsByPayment,
          }
        : r
    );

    const closingMove: CashMovement = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      cashRegisterId: registerId,
      type: 'closing',
      amount: counted,
      reason: `Fechamento de caixa • Esperado: R$ ${summary.expectedCash.toFixed(2).replace('.', ',')} • Diferença: R$ ${difference.toFixed(2).replace('.', ',')}`,
      userId: currentUser.id,
      userName: currentUser.fullName || 'Operador',
      createdAt: nowIso,
    };

    saveRegisters(updated);
    saveMovements([closingMove, ...cashMovements]);
    appendAudit('cash_close', 'cash_register', registerId, {
      code: reg.code,
      expectedCash: summary.expectedCash,
      countedAmount: counted,
      difference,
      reason: closingNotes?.trim() || 'Fechamento de caixa',
    });

    return { success: true };
  };

  const reopenCashRegister = async (registerId: string, reason: string) => {
    if (!currentUser || !currentTenant) {
      return { success: false, error: 'Sessão inválida.' };
    }
    if (!canManageAllRegisters) {
      return { success: false, error: 'Apenas Proprietário, Administrador ou Gerente podem reabrir um caixa fechado.' };
    }
    const reg = cashRegisters.find(r => r.id === registerId);
    if (!reg) return { success: false, error: 'Caixa não encontrado.' };
    if (reg.status === 'open') return { success: false, error: 'Este caixa já está aberto.' };
    if (!reason.trim()) {
      return { success: false, error: 'Informe o motivo para reabrir o caixa.' };
    }
    const userAlreadyHasOpen = cashRegisters.some(
      r => r.status === 'open' && r.openedByUserId === reg.openedByUserId && r.id !== registerId
    );
    if (userAlreadyHasOpen) {
      return { success: false, error: 'Este usuário já possui outro caixa aberto no momento.' };
    }

    const nowIso = new Date().toISOString();
    const updated = cashRegisters.map(r =>
      r.id === registerId
        ? {
            ...r,
            status: 'open' as const,
            reopenedByName: currentUser.fullName || 'Gestor',
            reopenedAt: nowIso,
            reopenReason: reason.trim(),
          }
        : r
    );

    const reopenMove: CashMovement = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      cashRegisterId: registerId,
      type: 'reopen',
      amount: 0,
      reason: `Caixa reaberto: ${reason.trim()}`,
      userId: currentUser.id,
      userName: currentUser.fullName || 'Gestor',
      createdAt: nowIso,
    };

    saveRegisters(updated);
    saveMovements([reopenMove, ...cashMovements]);
    appendAudit('cash_reopen', 'cash_register', registerId, {
      code: reg.code,
      reason: reason.trim(),
    });
    return { success: true };
  };

  // Product Actions
  const addProduct = async (data: Omit<Product, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>): Promise<Product> => {
    const cleanImages = (data.images || []).filter(Boolean).slice(0, 2);
    const primaryImage = cleanImages[0] || data.imageUrl;
    const newProduct: Product = {
      ...data,
      images: cleanImages.length > 0 ? cleanImages : primaryImage ? [primaryImage] : [],
      imageUrl: primaryImage,
      id: `prod-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      tenantId: currentTenant?.id || 'default',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveProducts([newProduct, ...products]);
    return newProduct;
  };

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    const updated = products.map(p => {
      if (p.id !== id) return p;
      const nextImages =
        updates.images !== undefined ? updates.images.filter(Boolean).slice(0, 2) : p.images;
      const nextImageUrl =
        updates.images !== undefined
          ? nextImages && nextImages[0]
            ? nextImages[0]
            : undefined
          : updates.imageUrl !== undefined
          ? updates.imageUrl
          : p.imageUrl;
      return {
        ...p,
        ...updates,
        images: nextImages,
        imageUrl: nextImageUrl,
        updatedAt: new Date().toISOString(),
      };
    });
    saveProducts(updated);
  };

  const deleteProduct = async (id: string) => {
    saveProducts(products.filter(p => p.id !== id));
  };

  const adjustStock = async (id: string, delta: number) => {
    saveProducts(
      products.map(p =>
        p.id === id
          ? { ...p, currentStock: Math.max(0, p.currentStock + delta), updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  // Client Actions
  const addClient = async (data: Omit<Client, 'id' | 'tenantId' | 'createdAt'>): Promise<Client> => {
    const nowIso = new Date().toISOString();
    const initialPaid = Math.max(0, Number(data.totalPaid ?? 0) || 0);
    const initialTotalDebt =
      data.totalDebt !== undefined
        ? Math.max(0, Number(data.totalDebt) || 0)
        : Math.max(0, Number(data.currentDebt ?? 0) || 0) + initialPaid;
    const remainingDebt =
      data.totalDebt !== undefined
        ? Math.max(0, initialTotalDebt - initialPaid)
        : Math.max(0, Number(data.currentDebt ?? 0) || 0);

    const autoHistory: ClientCreditTransaction[] = data.creditHistory ? [...data.creditHistory] : [];
    if (!data.creditHistory) {
      if (initialPaid > 0) {
        autoHistory.push({
          id: `tx-${Date.now()}-pay`,
          type: 'payment',
          amount: initialPaid,
          description: 'Baixa / Pagamento registrado no cadastro',
          createdAt: nowIso,
        });
      }
      if (initialTotalDebt > 0) {
        autoHistory.push({
          id: `tx-${Date.now()}-debt`,
          type: 'charge',
          amount: initialTotalDebt,
          description: 'Valor total cadastrado no crediário',
          createdAt: nowIso,
        });
      }
    }

    const newClient: Client = {
      ...data,
      totalDebt: initialTotalDebt,
      totalPaid: initialPaid,
      currentDebt: remainingDebt,
      storeCreditBalance: Math.max(0, Number(data.storeCreditBalance ?? 0) || 0),
      storeCreditHistory: data.storeCreditHistory || [],
      creditHistory: autoHistory,
      id: `cli-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      tenantId: currentTenant?.id || 'default',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveClients([newClient, ...clients]);
    return newClient;
  };

  const updateClient = async (id: string, updates: Partial<Client>) => {
    const updated = clients.map(c => {
      if (c.id !== id) return c;
      const merged: Client = {
        ...c,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      if (updates.totalDebt !== undefined || updates.totalPaid !== undefined) {
        const nextTotalDebt = Math.max(0, Number(merged.totalDebt ?? merged.currentDebt) || 0);
        const nextTotalPaid = Math.max(0, Number(merged.totalPaid ?? 0) || 0);
        merged.totalDebt = nextTotalDebt;
        merged.totalPaid = nextTotalPaid;
        merged.currentDebt =
          updates.currentDebt !== undefined &&
          updates.totalDebt === undefined &&
          updates.totalPaid === undefined
            ? Math.max(0, Number(updates.currentDebt) || 0)
            : Math.max(0, nextTotalDebt - nextTotalPaid);
      }
      return merged;
    });
    saveClients(updated);
  };

  const deleteClient = async (id: string) => {
    saveClients(clients.filter(c => c.id !== id));
  };

  const recordClientPayment = async (
    clientId: string,
    amount: number,
    options?: { description?: string; paymentMethod?: PaymentMethod }
  ) => {
    const validAmount = Number(amount);
    if (!validAmount || validAmount <= 0) return;

    const updated = clients.map(c => {
      if (c.id !== clientId) return c;
      const fin = getClientFinancials(c);
      const effectivePaid = fin.remainingDebt > 0 ? Math.min(validAmount, fin.remainingDebt) : validAmount;
      const newTotalPaid = Number((fin.totalPaid + effectivePaid).toFixed(2));
      const newRemainingDebt = Math.max(0, Number((fin.totalDebt - newTotalPaid).toFixed(2)));
      const newTx: ClientCreditTransaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        type: 'payment',
        amount: effectivePaid,
        description: options?.description?.trim() || 'Baixa de pagamento recebida',
        paymentMethod: options?.paymentMethod,
        createdAt: new Date().toISOString(),
      };

      return {
        ...c,
        totalDebt: fin.totalDebt,
        totalPaid: newTotalPaid,
        currentDebt: newRemainingDebt,
        creditHistory: [newTx, ...(c.creditHistory || [])],
        updatedAt: new Date().toISOString(),
      };
    });
    saveClients(updated);
  };

  const addClientDebt = async (
    clientId: string,
    amount: number,
    description?: string,
    paymentDueDate?: string
  ) => {
    const validAmount = Number(amount);
    if (!validAmount || validAmount <= 0) return;

    const updated = clients.map(c => {
      if (c.id !== clientId) return c;
      const fin = getClientFinancials(c);
      const newTotalDebt = Number((fin.totalDebt + validAmount).toFixed(2));
      const newRemainingDebt = Math.max(0, Number((newTotalDebt - fin.totalPaid).toFixed(2)));
      const newTx: ClientCreditTransaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        type: 'charge',
        amount: validAmount,
        description: description?.trim() || 'Novo débito lançado no crediário',
        createdAt: new Date().toISOString(),
      };

      return {
        ...c,
        totalDebt: newTotalDebt,
        totalPaid: fin.totalPaid,
        currentDebt: newRemainingDebt,
        paymentDueDate: paymentDueDate !== undefined ? paymentDueDate || undefined : c.paymentDueDate,
        creditHistory: [newTx, ...(c.creditHistory || [])],
        updatedAt: new Date().toISOString(),
      };
    });
    saveClients(updated);
  };

  // PDV / Sales Actions
  const createSale = async (data: {
    clientId?: string;
    clientName: string;
    items: SaleItem[];
    discount: number;
    storeCreditUsed?: number;
    paymentMethod: PaymentMethod;
    installments?: number;
    paymentDueDate?: string;
    amountPaid?: number;
  }): Promise<{ success: boolean; sale?: Sale; error?: string }> => {
    if (!data.items || data.items.length === 0) {
      return { success: false, error: 'O carrinho de vendas está vazio.' };
    }

    if (!currentOpenRegister) {
      return {
        success: false,
        error: 'Caixa fechado! Abra o caixa antes de registrar novas vendas.',
      };
    }

    const subtotal = data.items.reduce((acc, item) => acc + item.subtotal, 0);
    const grossTotal = Math.max(0, subtotal - (data.discount || 0));

    let appliedCredit = 0;
    if (data.clientId) {
      const cli = clients.find(c => c.id === data.clientId);
      const availableCredit = Math.max(0, Number(cli?.storeCreditBalance || 0));
      if (data.paymentMethod === 'credito_cliente') {
        appliedCredit = Math.min(availableCredit, grossTotal);
        if (appliedCredit < grossTotal) {
          return {
            success: false,
            error: `Crédito insuficiente (${availableCredit.toFixed(2).replace('.', ',')}). Selecione outra forma para o restante ou ative o abatimento parcial.`,
          };
        }
      } else if (data.storeCreditUsed && data.storeCreditUsed > 0) {
        appliedCredit = Math.min(availableCredit, data.storeCreditUsed, grossTotal);
      }
    } else if (data.paymentMethod === 'credito_cliente') {
      return {
        success: false,
        error: 'Selecione um cliente cadastrado para usar Crédito de Troca.',
      };
    }

    const netTotalToPay = Number(Math.max(0, grossTotal - appliedCredit).toFixed(2));

    const change =
      data.paymentMethod === 'dinheiro' && data.amountPaid && data.amountPaid > netTotalToPay
        ? Number((data.amountPaid - netTotalToPay).toFixed(2))
        : 0;

    const nowIso = new Date().toISOString();
    const saleDateYMD = nowIso.split('T')[0];
    const effectiveInstallments =
      data.paymentMethod === 'cartao_credito' ? Math.max(1, Number(data.installments || 1)) : 1;
    const feeSnap = computeFeeSnapshot(
      data.paymentMethod,
      netTotalToPay,
      saleDateYMD,
      paymentFeeRules,
      effectiveInstallments
    );
    const newSale: Sale = {
      id: `sale-${Date.now()}`,
      tenantId: currentTenant?.id || 'default',
      code: `VEN-${String(sales.length + 101).padStart(4, '0')}`,
      clientId: data.clientId,
      clientName: data.clientName || 'Consumidor Final',
      sellerName: currentUser?.fullName || 'Vendedor',
      sellerUserId: currentUser?.id,
      cashRegisterId: currentOpenRegister.id,
      items: data.items,
      subtotal,
      discount: data.discount || 0,
      storeCreditUsed: appliedCredit,
      total: netTotalToPay,
      paymentMethod: data.paymentMethod,
      installments: data.paymentMethod === 'cartao_credito' ? effectiveInstallments : undefined,
      feePercent: feeSnap.feePercent,
      feeAmount: feeSnap.feeAmount,
      netAmount: feeSnap.netAmount,
      expectedSettlementDate: feeSnap.expectedSettlementDate,
      paymentDueDate: data.paymentMethod === 'crediario' ? data.paymentDueDate || undefined : undefined,
      amountPaid: data.amountPaid,
      change,
      status: 'completed',
      returnedTotal: 0,
      returnedQuantities: {},
      createdAt: nowIso,
    };

    // 1. Lower product stock automatically
    const updatedProducts = products.map(product => {
      const soldItem = data.items.find(i => i.productId === product.id);
      if (soldItem) {
        return {
          ...product,
          currentStock: Math.max(0, product.currentStock - soldItem.quantity),
          updatedAt: nowIso,
        };
      }
      return product;
    });
    saveProducts(updatedProducts);

    // 2. Update client (storeCredit balance + crediario debt)
    if (data.clientId && (appliedCredit > 0 || (data.paymentMethod === 'crediario' && netTotalToPay > 0))) {
      const updatedClients = clients.map(client => {
        if (client.id !== data.clientId) return client;
        let next = { ...client, updatedAt: nowIso };

        if (appliedCredit > 0) {
          const prevBal = Math.max(0, Number(next.storeCreditBalance || 0));
          const creditTx: ClientStoreCreditTransaction = {
            id: `scr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'use',
            amount: appliedCredit,
            description: `Crédito usado na venda ${newSale.code}`,
            saleId: newSale.id,
            userName: currentUser?.fullName || 'Operador',
            createdAt: nowIso,
          };
          next = {
            ...next,
            storeCreditBalance: Math.max(0, Number((prevBal - appliedCredit).toFixed(2))),
            storeCreditHistory: [creditTx, ...(next.storeCreditHistory || [])],
          };
        }

        if (data.paymentMethod === 'crediario' && netTotalToPay > 0) {
          const fin = getClientFinancials(next);
          const newTotalDebt = Number((fin.totalDebt + netTotalToPay).toFixed(2));
          const newRemaining = Math.max(0, Number((newTotalDebt - fin.totalPaid).toFixed(2)));
          const newTx: ClientCreditTransaction = {
            id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
            type: 'charge',
            amount: netTotalToPay,
            description: `Compra no Crediário (${newSale.code})`,
            saleId: newSale.id,
            createdAt: nowIso,
          };
          next = {
            ...next,
            totalDebt: newTotalDebt,
            totalPaid: fin.totalPaid,
            currentDebt: newRemaining,
            paymentDueDate: data.paymentDueDate || next.paymentDueDate,
            creditHistory: [newTx, ...(next.creditHistory || [])],
          };
        }
        return next;
      });
      saveClients(updatedClients);

      if (appliedCredit > 0) {
        appendAudit('credit_use', 'client', data.clientId, {
          saleCode: newSale.code,
          amount: appliedCredit,
          reason: `Abatimento de crédito de troca na venda ${newSale.code}`,
        });
      }
    }

    // 3. If cash payment (> 0), record physical cash inflow in the open register
    if (data.paymentMethod === 'dinheiro' && netTotalToPay > 0 && currentUser) {
      const cashMove: CashMovement = {
        id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: currentTenant?.id || 'default',
        cashRegisterId: currentOpenRegister.id,
        type: 'sale_cash',
        amount: netTotalToPay,
        reason: `Venda em dinheiro (${newSale.code})`,
        saleId: newSale.id,
        saleCode: newSale.code,
        userId: currentUser.id,
        userName: currentUser.fullName || 'Operador',
        createdAt: nowIso,
      };
      saveMovements([cashMove, ...cashMovements]);
    }

    // 4. Save sale
    saveSales([newSale, ...sales]);
    return { success: true, sale: newSale };
  };

  // Cancel sale (full reversal without deleting the record)
  const cancelSale = async (saleId: string, reason: string) => {
    if (!currentUser || !currentTenant) return { success: false, error: 'Sessão inválida.' };
    if (!reason.trim()) return { success: false, error: 'Informe o motivo obrigatório do cancelamento.' };

    const sale = sales.find(s => s.id === saleId);
    if (!sale) return { success: false, error: 'Venda não encontrada.' };
    if (sale.status === 'canceled') return { success: false, error: 'Esta venda já está cancelada.' };

    const nowIso = new Date().toISOString();
    const returnedMap = sale.returnedQuantities || {};

    // Remaining items to return to stock
    const itemsToReturn: ReturnedSaleItemRecord[] = [];
    for (const item of sale.items) {
      const already = Number(returnedMap[item.productId] || 0);
      const remaining = Math.max(0, item.quantity - already);
      if (remaining > 0) {
        itemsToReturn.push({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          quantity: remaining,
          unitPrice: item.unitPrice,
          subtotal: Number((remaining * item.unitPrice).toFixed(2)),
        });
      }
    }

    // 1. Restore stock
    if (itemsToReturn.length > 0) {
      saveProducts(
        products.map(p => {
          const found = itemsToReturn.find(i => i.productId === p.id);
          if (!found) return p;
          return {
            ...p,
            currentStock: p.currentStock + found.quantity,
            updatedAt: nowIso,
          };
        })
      );
    }

    const remainingRefundValue = Math.max(0, Number((sale.total - Number(sale.returnedTotal || 0)).toFixed(2)));
    let targetRegisterId: string | undefined;
    let adjustedOnOpenRegister = false;

    // 2. Reverse cash if paid in dinheiro
    if (sale.paymentMethod === 'dinheiro' && remainingRefundValue > 0) {
      const origReg = sale.cashRegisterId
        ? cashRegisters.find(r => r.id === sale.cashRegisterId)
        : undefined;
      if (origReg && origReg.status === 'open') {
        targetRegisterId = origReg.id;
        saveMovements([
          {
            id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenantId: currentTenant.id,
            cashRegisterId: origReg.id,
            type: 'refund_cash',
            amount: remainingRefundValue,
            reason: `Estorno cancelamento ${sale.code}: ${reason.trim()}`,
            saleId: sale.id,
            saleCode: sale.code,
            userId: currentUser.id,
            userName: currentUser.fullName || 'Operador',
            createdAt: nowIso,
          },
          ...cashMovements,
        ]);
      } else if (currentOpenRegister) {
        targetRegisterId = currentOpenRegister.id;
        adjustedOnOpenRegister = true;
        saveMovements([
          {
            id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenantId: currentTenant.id,
            cashRegisterId: currentOpenRegister.id,
            type: 'adjustment_refund',
            amount: remainingRefundValue,
            reason: `Ajuste estorno (caixa original fechado) ${sale.code}: ${reason.trim()}`,
            saleId: sale.id,
            saleCode: sale.code,
            userId: currentUser.id,
            userName: currentUser.fullName || 'Operador',
            createdAt: nowIso,
          },
          ...cashMovements,
        ]);
      }
    }

    // 3. Reverse crediario debt OR refund store credit used
    if (sale.clientId && (remainingRefundValue > 0 || Number(sale.storeCreditUsed || 0) > 0)) {
      const creditUsed = Number(sale.storeCreditUsed || 0);
      saveClients(
        clients.map(c => {
          if (c.id !== sale.clientId) return c;
          let next = { ...c, updatedAt: nowIso };
          if (sale.paymentMethod === 'crediario' && remainingRefundValue > 0) {
            const fin = getClientFinancials(next);
            const newTotalDebt = Math.max(0, Number((fin.totalDebt - remainingRefundValue).toFixed(2)));
            const newRemaining = Math.max(0, Number((newTotalDebt - fin.totalPaid).toFixed(2)));
            next = {
              ...next,
              totalDebt: newTotalDebt,
              currentDebt: newRemaining,
              creditHistory: [
                {
                  id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  type: 'payment',
                  amount: remainingRefundValue,
                  description: `Estorno cancelamento venda ${sale.code}: ${reason.trim()}`,
                  saleId: sale.id,
                  createdAt: nowIso,
                },
                ...(next.creditHistory || []),
              ],
            };
          }
          if (creditUsed > 0) {
            const prevBal = Math.max(0, Number(next.storeCreditBalance || 0));
            next = {
              ...next,
              storeCreditBalance: Number((prevBal + creditUsed).toFixed(2)),
              storeCreditHistory: [
                {
                  id: `scr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  type: 'issue',
                  amount: creditUsed,
                  description: `Devolução de crédito (cancelamento ${sale.code})`,
                  saleId: sale.id,
                  userName: currentUser.fullName || 'Operador',
                  createdAt: nowIso,
                },
                ...(next.storeCreditHistory || []),
              ],
            };
          }
          return next;
        })
      );
    }

    // 4. Record SaleReturn ledger
    const ret: SaleReturn = {
      id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      saleId: sale.id,
      saleCode: sale.code,
      type: 'cancel',
      items: itemsToReturn,
      totalAmount: remainingRefundValue,
      reason: reason.trim(),
      refundMethod:
        sale.paymentMethod === 'dinheiro'
          ? 'dinheiro'
          : sale.paymentMethod === 'crediario'
          ? 'abatimento_crediario'
          : sale.paymentMethod === 'credito_cliente'
          ? 'credito_cliente'
          : 'estorno_outro',
      cashRegisterId: targetRegisterId,
      adjustedOnOpenRegister,
      clientId: sale.clientId,
      userId: currentUser.id,
      userName: currentUser.fullName || 'Operador',
      createdAt: nowIso,
    };
    saveReturns([ret, ...saleReturns]);

    // 5. Mark sale as canceled (keep record!)
    const nextReturnedQty: Record<string, number> = { ...returnedMap };
    for (const item of sale.items) {
      nextReturnedQty[item.productId] = item.quantity;
    }
    saveSales(
      sales.map(s =>
        s.id === sale.id
          ? {
              ...s,
              status: 'canceled',
              returnedTotal: s.total,
              returnedQuantities: nextReturnedQty,
              cancelReason: reason.trim(),
              canceledAt: nowIso,
              canceledBy: currentUser.fullName || 'Operador',
            }
          : s
      )
    );

    appendAudit('sale_cancel', 'sale', sale.id, {
      code: sale.code,
      amount: remainingRefundValue,
      reason: reason.trim(),
      paymentMethod: sale.paymentMethod,
      adjustedOnOpenRegister,
    });

    return { success: true };
  };

  // Partial or full return / exchange with store credit
  const processSaleReturn = async (data: {
    saleId: string;
    items: { productId: string; quantity: number }[];
    reason: string;
    resolution: 'refund' | 'exchange_credit';
  }) => {
    if (!currentUser || !currentTenant) return { success: false, error: 'Sessão inválida.' };
    if (!data.reason.trim()) return { success: false, error: 'Informe o motivo da devolução ou troca.' };
    const sale = sales.find(s => s.id === data.saleId);
    if (!sale) return { success: false, error: 'Venda não encontrada.' };
    if (sale.status === 'canceled') return { success: false, error: 'Venda já cancelada.' };

    if (data.resolution === 'exchange_credit' && !sale.clientId) {
      return {
        success: false,
        error: 'Para gerar crédito de troca, a venda precisa estar vinculada a um cliente cadastrado.',
      };
    }

    const prevReturnedMap = sale.returnedQuantities || {};
    const validReturned: ReturnedSaleItemRecord[] = [];
    for (const reqItem of data.items) {
      const qty = Math.max(0, Math.floor(Number(reqItem.quantity) || 0));
      if (qty <= 0) continue;
      const saleItem = sale.items.find(i => i.productId === reqItem.productId);
      if (!saleItem) continue;
      const already = Number(prevReturnedMap[reqItem.productId] || 0);
      const maxAllowed = Math.max(0, saleItem.quantity - already);
      const finalQty = Math.min(qty, maxAllowed);
      if (finalQty > 0) {
        validReturned.push({
          productId: saleItem.productId,
          productName: saleItem.productName,
          sku: saleItem.sku,
          quantity: finalQty,
          unitPrice: saleItem.unitPrice,
          subtotal: Number((finalQty * saleItem.unitPrice).toFixed(2)),
        });
      }
    }

    if (validReturned.length === 0) {
      return { success: false, error: 'Selecione pelo menos 1 item e quantidade válida para devolver.' };
    }

    const grossReturned = validReturned.reduce((acc, i) => acc + i.subtotal, 0);
    // Cap returned amount proportionally so it never exceeds remaining net sale value
    const remainingCap = Math.max(0, Number((sale.total + Number(sale.storeCreditUsed || 0) - Number(sale.returnedTotal || 0)).toFixed(2)));
    const returnTotal = Number(Math.min(grossReturned, remainingCap).toFixed(2));
    const nowIso = new Date().toISOString();

    // 1. Restore returned quantities to stock
    saveProducts(
      products.map(p => {
        const ret = validReturned.find(i => i.productId === p.id);
        if (!ret) return p;
        return {
          ...p,
          currentStock: p.currentStock + ret.quantity,
          updatedAt: nowIso,
        };
      })
    );

    // 2. Financial effect
    let refundMethod: SaleReturn['refundMethod'] = 'estorno_outro';
    let targetRegisterId: string | undefined;
    let adjustedOnOpenRegister = false;

    if (data.resolution === 'exchange_credit' && sale.clientId) {
      refundMethod = 'credito_cliente';
      const retId = `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      saveClients(
        clients.map(c => {
          if (c.id !== sale.clientId) return c;
          const prevBal = Math.max(0, Number(c.storeCreditBalance || 0));
          return {
            ...c,
            storeCreditBalance: Number((prevBal + returnTotal).toFixed(2)),
            storeCreditHistory: [
              {
                id: `scr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'issue',
                amount: returnTotal,
                description: `Crédito de troca (${sale.code}): ${data.reason.trim()}`,
                saleId: sale.id,
                returnId: retId,
                userName: currentUser.fullName || 'Operador',
                createdAt: nowIso,
              },
              ...(c.storeCreditHistory || []),
            ],
            updatedAt: nowIso,
          };
        })
      );

      appendAudit('credit_issue', 'client', sale.clientId, {
        saleCode: sale.code,
        amount: returnTotal,
        reason: data.reason.trim(),
      });
    } else if (sale.paymentMethod === 'dinheiro') {
      refundMethod = 'dinheiro';
      const origReg = sale.cashRegisterId
        ? cashRegisters.find(r => r.id === sale.cashRegisterId)
        : undefined;
      if (origReg && origReg.status === 'open') {
        targetRegisterId = origReg.id;
        saveMovements([
          {
            id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenantId: currentTenant.id,
            cashRegisterId: origReg.id,
            type: 'refund_cash',
            amount: returnTotal,
            reason: `Devolução venda ${sale.code}: ${data.reason.trim()}`,
            saleId: sale.id,
            saleCode: sale.code,
            userId: currentUser.id,
            userName: currentUser.fullName || 'Operador',
            createdAt: nowIso,
          },
          ...cashMovements,
        ]);
      } else if (currentOpenRegister) {
        targetRegisterId = currentOpenRegister.id;
        adjustedOnOpenRegister = true;
        saveMovements([
          {
            id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenantId: currentTenant.id,
            cashRegisterId: currentOpenRegister.id,
            type: 'adjustment_refund',
            amount: returnTotal,
            reason: `Ajuste devolução (caixa fechado) ${sale.code}: ${data.reason.trim()}`,
            saleId: sale.id,
            saleCode: sale.code,
            userId: currentUser.id,
            userName: currentUser.fullName || 'Operador',
            createdAt: nowIso,
          },
          ...cashMovements,
        ]);
      }
    } else if (sale.paymentMethod === 'crediario' && sale.clientId) {
      refundMethod = 'abatimento_crediario';
      saveClients(
        clients.map(c => {
          if (c.id !== sale.clientId) return c;
          const fin = getClientFinancials(c);
          const newTotalDebt = Math.max(0, Number((fin.totalDebt - returnTotal).toFixed(2)));
          const newRemaining = Math.max(0, Number((newTotalDebt - fin.totalPaid).toFixed(2)));
          return {
            ...c,
            totalDebt: newTotalDebt,
            currentDebt: newRemaining,
            creditHistory: [
              {
                id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'payment',
                amount: returnTotal,
                description: `Abatimento por devolução (${sale.code}): ${data.reason.trim()}`,
                saleId: sale.id,
                createdAt: nowIso,
              },
              ...(c.creditHistory || []),
            ],
            updatedAt: nowIso,
          };
        })
      );
    }

    const saleReturn: SaleReturn = {
      id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant.id,
      saleId: sale.id,
      saleCode: sale.code,
      type: data.resolution === 'exchange_credit' ? 'exchange_credit' : 'return',
      items: validReturned,
      totalAmount: returnTotal,
      reason: data.reason.trim(),
      refundMethod,
      cashRegisterId: targetRegisterId,
      adjustedOnOpenRegister,
      clientId: sale.clientId,
      userId: currentUser.id,
      userName: currentUser.fullName || 'Operador',
      createdAt: nowIso,
    };
    saveReturns([saleReturn, ...saleReturns]);

    // Update sale returned quantities & status
    const nextReturnedQty: Record<string, number> = { ...prevReturnedMap };
    for (const r of validReturned) {
      nextReturnedQty[r.productId] = Number(nextReturnedQty[r.productId] || 0) + r.quantity;
    }
    const allReturned = sale.items.every(i => Number(nextReturnedQty[i.productId] || 0) >= i.quantity);
    const nextReturnedTotal = Number(
      Math.min(sale.total, Number(sale.returnedTotal || 0) + returnTotal).toFixed(2)
    );

    saveSales(
      sales.map(s =>
        s.id === sale.id
          ? {
              ...s,
              status: allReturned ? 'returned' : 'partially_returned',
              returnedQuantities: nextReturnedQty,
              returnedTotal: nextReturnedTotal,
            }
          : s
      )
    );

    appendAudit('sale_return', 'sale', sale.id, {
      code: sale.code,
      amount: returnTotal,
      resolution: data.resolution,
      items: validReturned.map(i => `${i.quantity}x ${i.productName}`).join(', '),
      reason: data.reason.trim(),
      adjustedOnOpenRegister,
    });

    return { success: true, saleReturn };
  };

  // ==============================================================================
  // FINANCE ACTIONS (Contas a Pagar, Categorias, Recebíveis Manuais, Taxas)
  // ==============================================================================

  const addPayable = async (
    data: Omit<AccountPayable, 'id' | 'tenantId' | 'createdAt' | 'updatedAt' | 'status'>
  ): Promise<AccountPayable> => {
    const nowIso = new Date().toISOString();
    const item: AccountPayable = {
      ...data,
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant?.id || tenantId,
      status: 'open',
      createdByName: currentUser?.fullName || 'Usuário',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    savePayables([item, ...payables]);
    appendAudit('payable_created', 'account_payable', item.id, {
      description: item.description,
      category: item.category,
      amount: item.amount,
      dueDate: item.dueDate,
    });
    return item;
  };

  const updatePayable = async (id: string, updates: Partial<AccountPayable>) => {
    const nowIso = new Date().toISOString();
    const next = payables.map(p => (p.id === id ? { ...p, ...updates, updatedAt: nowIso } : p));
    savePayables(next);
  };

  const deletePayable = async (id: string) => {
    const target = payables.find(p => p.id === id);
    savePayables(payables.filter(p => p.id !== id));
    if (target) {
      appendAudit('payable_deleted', 'account_payable', id, {
        description: target.description,
        amount: target.amount,
      });
    }
  };

  const markPayablePaid = async (
    id: string,
    options: { paidDate: string; paidMethod: PaymentMethod; generateNextIfRecurring?: boolean }
  ) => {
    const target = payables.find(p => p.id === id);
    if (!target) return;
    const nowIso = new Date().toISOString();
    let nextList = payables.map(p =>
      p.id === id
        ? {
            ...p,
            status: 'paid' as const,
            paidDate: options.paidDate || getTodayYMD(),
            paidAt: nowIso,
            paidMethod: options.paidMethod,
            updatedAt: nowIso,
          }
        : p
    );

    if (target.recurrence === 'monthly' && options.generateNextIfRecurring !== false) {
      const nextDueDate = addMonthsToYMDStr(target.dueDate, 1);
      const alreadyExists = nextList.some(
        p =>
          p.description === target.description &&
          p.category === target.category &&
          p.dueDate === nextDueDate
      );
      if (!alreadyExists) {
        const nextEntry: AccountPayable = {
          id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId: currentTenant?.id || tenantId,
          description: target.description,
          category: target.category,
          supplier: target.supplier,
          amount: target.amount,
          dueDate: nextDueDate,
          recurrence: 'monthly',
          status: 'open',
          notes: target.notes,
          createdByName: currentUser?.fullName || 'Recorrência automática',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        nextList = [nextEntry, ...nextList];
      }
    }

    savePayables(nextList);
    appendAudit('payable_paid', 'account_payable', id, {
      description: target.description,
      amount: target.amount,
      paidDate: options.paidDate,
      paidMethod: options.paidMethod,
    });
  };

  const addPayableCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (payableCategories.some(c => c.toLowerCase() === clean.toLowerCase())) return;
    savePayableCategories([...payableCategories, clean]);
  };

  const removePayableCategory = (name: string) => {
    if (payableCategories.length <= 1) return;
    savePayableCategories(payableCategories.filter(c => c !== name));
  };

  const renamePayableCategory = (oldName: string, newName: string) => {
    const clean = newName.trim();
    if (!clean || clean === oldName) return;
    const nextCats = payableCategories.map(c => (c === oldName ? clean : c));
    savePayableCategories(nextCats);
    // Keep existing payables consistent with renamed category
    const updatedPayables = payables.map(p => (p.category === oldName ? { ...p, category: clean } : p));
    savePayables(updatedPayables);
  };

  const addManualReceivable = async (data: {
    clientId?: string;
    clientName: string;
    description: string;
    origin?: string;
    amount: number;
    dueDate: string;
  }): Promise<ManualReceivable> => {
    const nowIso = new Date().toISOString();
    const item: ManualReceivable = {
      id: `mrec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenant?.id || tenantId,
      clientId: data.clientId,
      clientName: data.clientName.trim(),
      description: data.description.trim(),
      origin: (data.origin || 'Venda fora do PDV').trim(),
      amount: Math.max(0, Number(data.amount || 0)),
      receivedAmount: 0,
      dueDate: data.dueDate,
      status: 'open',
      payments: [],
      createdByName: currentUser?.fullName || 'Usuário',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveManualReceivables([item, ...manualReceivables]);
    appendAudit('manual_receivable_created', 'manual_receivable', item.id, {
      clientName: item.clientName,
      description: item.description,
      amount: item.amount,
      dueDate: item.dueDate,
    });
    return item;
  };

  const receiveManualReceivable = async (
    id: string,
    options: { amount: number; date: string; method: PaymentMethod; note?: string }
  ) => {
    const valid = Number(options.amount || 0);
    if (valid <= 0) return;
    const nowIso = new Date().toISOString();
    const next = manualReceivables.map(rec => {
      if (rec.id !== id) return rec;
      const remaining = Math.max(0, Number((rec.amount - rec.receivedAmount).toFixed(2)));
      const applied = Math.min(valid, remaining > 0 ? remaining : valid);
      const newReceived = Number((rec.receivedAmount + applied).toFixed(2));
      const newPay: ManualReceivablePayment = {
        id: `mrecp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        amount: applied,
        date: options.date || getTodayYMD(),
        method: options.method,
        note: options.note?.trim() || undefined,
        createdAt: nowIso,
      };
      return {
        ...rec,
        receivedAmount: newReceived,
        status: newReceived >= rec.amount ? ('paid' as const) : ('open' as const),
        payments: [newPay, ...(rec.payments || [])],
        updatedAt: nowIso,
      };
    });
    saveManualReceivables(next);
  };

  const deleteManualReceivable = async (id: string) => {
    saveManualReceivables(manualReceivables.filter(r => r.id !== id));
  };

  const updatePaymentFeeRules = (rules: PaymentFeeRule[]) => {
    savePaymentFeeRules(rules);
    appendAudit('payment_fees_updated', 'payment_fee_settings', currentTenant?.id, {
      rules: rules.map(r => ({ id: r.id, feePercent: r.feePercent, settlementDays: r.settlementDays })),
    });
  };

  // Payable alerts for Dashboard / Finance
  const todayStr = getTodayYMD();
  const payableAlerts = useMemo(() => {
    return payables.reduce(
      (acc, p) => {
        const st = getPayableEffectiveStatus(p, todayStr);
        if (st.status === 'overdue') {
          acc.overdueCount += 1;
          acc.overdueTotal += Number(p.amount || 0);
        } else if (st.status === 'open' && st.isDueSoon) {
          acc.dueSoonCount += 1;
          acc.dueSoonTotal += Number(p.amount || 0);
        }
        return acc;
      },
      { overdueCount: 0, overdueTotal: 0, dueSoonCount: 0, dueSoonTotal: 0 }
    );
  }, [payables, todayStr]);

  // Metrics (net of canceled and returned amounts)
  const validSales = sales.filter(s => s.status !== 'canceled');
  const todaySales = validSales.filter(s => s.createdAt.startsWith(todayStr));
  const todayRevenue = todaySales.reduce(
    (acc, s) => acc + Math.max(0, s.total - Number(s.returnedTotal || 0)),
    0
  );
  const todaySalesCount = todaySales.length;

  const currentMonthStr = todayStr.substring(0, 7);
  const monthSales = validSales.filter(s => s.createdAt.startsWith(currentMonthStr));
  const monthRevenue = monthSales.reduce(
    (acc, s) => acc + Math.max(0, s.total - Number(s.returnedTotal || 0)),
    0
  );

  const lowStockCount = products.filter(p => p.currentStock <= p.minStock).length;
  const totalManualOpen = manualReceivables.reduce(
    (acc, r) => acc + Math.max(0, r.amount - r.receivedAmount),
    0
  );
  const totalReceivables =
    clients.reduce((acc, c) => acc + c.currentDebt, 0) + totalManualOpen;

  const totalStockCost = products.reduce((acc, p) => acc + p.costPrice * p.currentStock, 0);
  const totalStockRetail = products.reduce((acc, p) => acc + p.salePrice * p.currentStock, 0);

  return (
    <RetailDataContext.Provider
      value={{
        products,
        clients,
        sales,
        cashRegisters,
        cashMovements,
        saleReturns,
        auditLogs,
        payables,
        payableCategories,
        manualReceivables,
        paymentFeeRules,
        payableAlerts,
        isLoading,
        currentOpenRegister,
        canManageAllRegisters,
        getRegisterSummary,
        openCashRegister,
        addCashMovement,
        closeCashRegister,
        reopenCashRegister,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        addClient,
        updateClient,
        deleteClient,
        recordClientPayment,
        addClientDebt,
        createSale,
        cancelSale,
        processSaleReturn,
        addPayable,
        updatePayable,
        deletePayable,
        markPayablePaid,
        addPayableCategory,
        removePayableCategory,
        renamePayableCategory,
        addManualReceivable,
        receiveManualReceivable,
        deleteManualReceivable,
        updatePaymentFeeRules,
        metrics: {
          todaySalesCount,
          todayRevenue,
          monthRevenue,
          lowStockCount,
          totalReceivables,
          totalStockCost,
          totalStockRetail,
        },
      }}
    >
      {children}
    </RetailDataContext.Provider>
  );
};

export const useRetailData = () => {
  const context = useContext(RetailDataContext);
  if (!context) {
    throw new Error('useRetailData must be used within a RetailDataProvider');
  }
  return context;
};
