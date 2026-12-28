import {
  AccountPayable,
  CashMovement,
  Client,
  ManualReceivable,
  PayableStatus,
  PaymentFeeRule,
  PaymentFeeRuleId,
  PaymentMethod,
  Product,
  Sale,
} from '../types';
import { daysUntilYMD, getTodayYMD } from './adminHelpers';

export const DEFAULT_PAYABLE_CATEGORIES: string[] = [
  'Aluguel',
  'Fornecedor',
  'Energia',
  'Internet',
  'Funcionário',
  'Imposto',
  'Outros',
];

export const DEFAULT_PAYMENT_FEE_RULES: PaymentFeeRule[] = [
  { id: 'debito', label: 'Cartão de Débito', feePercent: 1.99, settlementDays: 1 },
  { id: 'credito_vista', label: 'Crédito à Vista (1x)', feePercent: 3.49, settlementDays: 30 },
  { id: 'credito_parcelado', label: 'Crédito Parcelado (2x+)', feePercent: 4.99, settlementDays: 30 },
  { id: 'pix', label: 'Pix', feePercent: 0, settlementDays: 0 },
];

export const PAYMENT_METHOD_LABEL_MAP: Record<PaymentMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  cartao_debito: 'Cartão de Débito',
  cartao_credito: 'Cartão de Crédito',
  crediario: 'Crediário',
  credito_cliente: 'Crédito de Troca',
};

export function parseBRDecimal(raw: string): number {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s/g, '')
    .replace(/[R$%]/g, '');
  if (!cleaned) return 0;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function formatBRDecimal(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(decimals).replace('.', ',');
}

export function addDaysToYMDStr(ymd: string, days: number): string {
  const clean = ymd.includes('T') ? ymd.split('T')[0] : ymd;
  const parts = clean.split('-').map(p => parseInt(p, 10));
  const base =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsToYMDStr(ymd: string, months: number): string {
  const clean = ymd.includes('T') ? ymd.split('T')[0] : ymd;
  const parts = clean.split('-').map(p => parseInt(p, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return getTodayYMD();
  const [y, m, d] = parts;
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, lastDay);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function getPreviousYearMonth(ym: string): string {
  const parts = ym.split('-').map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) {
    const now = new Date();
    now.setMonth(now.getMonth() - 1);
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const d = new Date(parts[0], parts[1] - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftYearMonth(ym: string, delta: number): string {
  const parts = ym.split('-').map(Number);
  const d =
    parts.length === 2 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1 + delta, 1)
      : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatYearMonthBR(ym: string): string {
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  const parts = ym.split('-').map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) return ym;
  return `${months[parts[1] - 1] || ''} / ${parts[0]}`;
}

export function getRuleIdForSale(
  paymentMethod: PaymentMethod,
  installments?: number
): PaymentFeeRuleId | null {
  if (paymentMethod === 'cartao_debito') return 'debito';
  if (paymentMethod === 'cartao_credito') {
    return (installments || 1) >= 2 ? 'credito_parcelado' : 'credito_vista';
  }
  if (paymentMethod === 'pix') return 'pix';
  return null;
}

export function computeFeeSnapshot(
  paymentMethod: PaymentMethod,
  grossAmount: number,
  saleDateYMD: string,
  rules: PaymentFeeRule[],
  installments = 1
): {
  feePercent: number;
  feeAmount: number;
  netAmount: number;
  expectedSettlementDate: string;
  ruleLabel: string;
} {
  const safeGross = Math.max(0, Number(grossAmount || 0));
  const ruleId = getRuleIdForSale(paymentMethod, installments);
  if (!ruleId) {
    return {
      feePercent: 0,
      feeAmount: 0,
      netAmount: Number(safeGross.toFixed(2)),
      expectedSettlementDate: saleDateYMD,
      ruleLabel: PAYMENT_METHOD_LABEL_MAP[paymentMethod] || paymentMethod,
    };
  }
  const found =
    rules.find(r => r.id === ruleId) || DEFAULT_PAYMENT_FEE_RULES.find(r => r.id === ruleId)!;
  const feePercent = Math.max(0, Number(found.feePercent || 0));
  const settlementDays = Math.max(0, Math.round(Number(found.settlementDays || 0)));
  const feeAmount = Number(((safeGross * feePercent) / 100).toFixed(2));
  const netAmount = Math.max(0, Number((safeGross - feeAmount).toFixed(2)));
  const expectedSettlementDate = addDaysToYMDStr(saleDateYMD, settlementDays);
  return {
    feePercent,
    feeAmount,
    netAmount,
    expectedSettlementDate,
    ruleLabel: found.label,
  };
}

export function computeSaleFeeInfo(sale: Sale, rules: PaymentFeeRule[]) {
  const saleDateYMD = (sale.createdAt || '').split('T')[0] || getTodayYMD();
  const netReturned = Math.max(0, Number(sale.total || 0) - Number(sale.returnedTotal || 0));
  const effectiveGross = sale.status === 'canceled' ? 0 : netReturned;

  if (
    sale.feePercent !== undefined &&
    sale.expectedSettlementDate &&
    sale.total > 0 &&
    sale.returnedTotal === 0
  ) {
    const feePercent = Number(sale.feePercent || 0);
    const feeAmount =
      sale.feeAmount !== undefined
        ? Number(sale.feeAmount)
        : Number(((effectiveGross * feePercent) / 100).toFixed(2));
    const netAmount = Math.max(0, Number((effectiveGross - feeAmount).toFixed(2)));
    const ruleId = getRuleIdForSale(sale.paymentMethod, sale.installments);
    const ruleLabel = ruleId
      ? rules.find(r => r.id === ruleId)?.label || PAYMENT_METHOD_LABEL_MAP[sale.paymentMethod]
      : PAYMENT_METHOD_LABEL_MAP[sale.paymentMethod];
    return {
      grossAmount: effectiveGross,
      feePercent,
      feeAmount,
      netAmount,
      expectedSettlementDate: sale.expectedSettlementDate,
      ruleLabel,
    };
  }

  const snap = computeFeeSnapshot(
    sale.paymentMethod,
    effectiveGross,
    saleDateYMD,
    rules,
    sale.installments || 1
  );
  return {
    grossAmount: effectiveGross,
    feePercent: snap.feePercent,
    feeAmount: snap.feeAmount,
    netAmount: snap.netAmount,
    expectedSettlementDate: snap.expectedSettlementDate,
    ruleLabel: snap.ruleLabel,
  };
}

export function getPayableEffectiveStatus(
  payable: AccountPayable,
  todayYMD: string = getTodayYMD()
): { status: PayableStatus; daysUntil: number | null; isDueSoon: boolean } {
  if (payable.status === 'paid') {
    return { status: 'paid', daysUntil: null, isDueSoon: false };
  }
  const days = daysUntilYMD(payable.dueDate, new Date(`${todayYMD}T12:00:00`));
  if (days !== null && days < 0) {
    return { status: 'overdue', daysUntil: days, isDueSoon: false };
  }
  const isDueSoon = days !== null && days >= 0 && days <= 7;
  return { status: 'open', daysUntil: days, isDueSoon };
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvLines = [headers.map(escapeCell).join(';'), ...rows.map(r => r.map(escapeCell).join(';'))];
  const blob = new Blob([`\uFEFF${csvLines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ==============================================================================
// FLUXO DE CAIXA
// ==============================================================================

export interface CashFlowEntry {
  id: string;
  date: string; // YYYY-MM-DD
  direction: 'in' | 'out';
  status: 'realized' | 'projected';
  origin: string;
  description: string;
  amount: number;
}

export interface CashFlowBucket {
  key: string;
  label: string;
  inRealized: number;
  inProjected: number;
  outRealized: number;
  outProjected: number;
  net: number;
  cumulativeBalance: number;
}

export function getStartOfWeekYMD(ymd: string): string {
  const parts = ymd.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildCashFlowData(params: {
  granularity: 'day' | 'week' | 'month';
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  sales: Sale[];
  clients: Client[];
  manualReceivables: ManualReceivable[];
  payables: AccountPayable[];
  cashMovements: CashMovement[];
  feeRules: PaymentFeeRule[];
}) {
  const {
    granularity,
    startDate,
    endDate,
    sales,
    clients,
    manualReceivables,
    payables,
    cashMovements,
    feeRules,
  } = params;
  const todayYMD = getTodayYMD();
  const entries: CashFlowEntry[] = [];

  // 1. Vendas (exceto canceladas, crediário e crédito de troca — crediário entra via baixas/previsto)
  for (const sale of sales) {
    if (sale.status === 'canceled') continue;
    if (sale.paymentMethod === 'crediario' || sale.paymentMethod === 'credito_cliente') continue;
    const feeInfo = computeSaleFeeInfo(sale, feeRules);
    if (feeInfo.netAmount <= 0) continue;

    const settlementDate = feeInfo.expectedSettlementDate;
    const isCardOrPixDeferred = settlementDate > todayYMD;
    const saleDate = (sale.createdAt || '').split('T')[0] || todayYMD;
    const entryDate =
      sale.paymentMethod === 'dinheiro' ? saleDate : settlementDate;
    const status: 'realized' | 'projected' =
      entryDate > todayYMD || isCardOrPixDeferred ? 'projected' : 'realized';

    if (entryDate >= startDate && entryDate <= endDate) {
      entries.push({
        id: `cf-sale-${sale.id}`,
        date: entryDate,
        direction: 'in',
        status,
        origin: 'Venda PDV',
        description: `${sale.code} • ${PAYMENT_METHOD_LABEL_MAP[sale.paymentMethod]}${feeInfo.feeAmount > 0 ? ` (líq. após taxa)` : ''}`,
        amount: feeInfo.netAmount,
      });
    }
  }

  // 2. Baixas de crediário (realizadas) e saldo em aberto com vencimento (previstas)
  for (const client of clients) {
    for (const tx of client.creditHistory || []) {
      if (tx.type !== 'payment') continue;
      const d = (tx.createdAt || '').split('T')[0] || todayYMD;
      if (d >= startDate && d <= endDate) {
        entries.push({
          id: `cf-cli-tx-${tx.id}`,
          date: d,
          direction: 'in',
          status: 'realized',
          origin: 'Baixa Crediário',
          description: `${client.name} — ${tx.description}`,
          amount: Number(tx.amount || 0),
        });
      }
    }
    const remaining = Math.max(0, Number(client.currentDebt || 0));
    if (remaining > 0 && client.paymentDueDate) {
      if (client.paymentDueDate >= startDate && client.paymentDueDate <= endDate) {
        entries.push({
          id: `cf-cli-due-${client.id}`,
          date: client.paymentDueDate,
          direction: 'in',
          status: 'projected',
          origin: 'Crediário Previsto',
          description: `${client.name} — Saldo a vencer`,
          amount: remaining,
        });
      }
    }
  }

  // 3. Recebíveis manuais (baixas realizadas + saldo aberto previsto)
  for (const rec of manualReceivables) {
    for (const pay of rec.payments || []) {
      const d = pay.date || (pay.createdAt || '').split('T')[0] || todayYMD;
      if (d >= startDate && d <= endDate) {
        entries.push({
          id: `cf-mrec-pay-${pay.id}`,
          date: d,
          direction: 'in',
          status: 'realized',
          origin: 'Recebível Manual',
          description: `${rec.clientName} — ${rec.description}`,
          amount: Number(pay.amount || 0),
        });
      }
    }
    const remaining = Math.max(0, Number(rec.amount || 0) - Number(rec.receivedAmount || 0));
    if (rec.status !== 'paid' && remaining > 0 && rec.dueDate >= startDate && rec.dueDate <= endDate) {
      entries.push({
        id: `cf-mrec-due-${rec.id}`,
        date: rec.dueDate,
        direction: 'in',
        status: 'projected',
        origin: 'Recebível Previsto',
        description: `${rec.clientName} — ${rec.description}`,
        amount: remaining,
      });
    }
  }

  // 4. Contas a pagar (pagas = realizadas; abertas/vencidas = previstas)
  for (const pay of payables) {
    if (pay.status === 'paid') {
      const d = pay.paidDate || (pay.paidAt || '').split('T')[0] || pay.dueDate;
      if (d >= startDate && d <= endDate) {
        entries.push({
          id: `cf-pay-paid-${pay.id}`,
          date: d,
          direction: 'out',
          status: 'realized',
          origin: `Conta Paga (${pay.category})`,
          description: pay.description,
          amount: Number(pay.amount || 0),
        });
      }
    } else if (pay.dueDate >= startDate && pay.dueDate <= endDate) {
      entries.push({
        id: `cf-pay-due-${pay.id}`,
        date: pay.dueDate,
        direction: 'out',
        status: 'projected',
        origin: `Conta a Pagar (${pay.category})`,
        description: pay.description,
        amount: Number(pay.amount || 0),
      });
    }
  }

  // 5. Sangrias de caixa (saídas realizadas)
  for (const mov of cashMovements) {
    if (mov.type !== 'sangria') continue;
    const d = (mov.createdAt || '').split('T')[0] || todayYMD;
    if (d >= startDate && d <= endDate) {
      entries.push({
        id: `cf-sangria-${mov.id}`,
        date: d,
        direction: 'out',
        status: 'realized',
        origin: 'Sangria de Caixa',
        description: `${mov.reason || 'Retirada'} (${mov.userName})`,
        amount: Number(mov.amount || 0),
      });
    }
  }

  // Sort entries chronologically
  entries.sort((a, b) => a.date.localeCompare(b.date));

  // Bucketize
  const bucketMap = new Map<string, CashFlowBucket>();
  const getKey = (ymd: string) => {
    if (granularity === 'month') return ymd.slice(0, 7);
    if (granularity === 'week') return getStartOfWeekYMD(ymd);
    return ymd;
  };
  const getLabel = (key: string) => {
    if (granularity === 'month') {
      const [y, m] = key.split('-');
      return `${m}/${y.slice(2)}`;
    }
    const [, m, d] = key.split('-');
    return granularity === 'week' ? `Sem ${d}/${m}` : `${d}/${m}`;
  };

  for (const e of entries) {
    const key = getKey(e.date);
    if (!bucketMap.has(key)) {
      bucketMap.set(key, {
        key,
        label: getLabel(key),
        inRealized: 0,
        inProjected: 0,
        outRealized: 0,
        outProjected: 0,
        net: 0,
        cumulativeBalance: 0,
      });
    }
    const b = bucketMap.get(key)!;
    if (e.direction === 'in') {
      if (e.status === 'realized') b.inRealized += e.amount;
      else b.inProjected += e.amount;
    } else {
      if (e.status === 'realized') b.outRealized += e.amount;
      else b.outProjected += e.amount;
    }
  }

  const buckets = Array.from(bucketMap.values()).sort((a, b) => a.key.localeCompare(b.key));
  let running = 0;
  for (const b of buckets) {
    b.net = b.inRealized + b.inProjected - (b.outRealized + b.outProjected);
    running += b.net;
    b.cumulativeBalance = running;
  }

  const totals = entries.reduce(
    (acc, e) => {
      if (e.direction === 'in') {
        if (e.status === 'realized') acc.inRealized += e.amount;
        else acc.inProjected += e.amount;
      } else {
        if (e.status === 'realized') acc.outRealized += e.amount;
        else acc.outProjected += e.amount;
      }
      return acc;
    },
    { inRealized: 0, inProjected: 0, outRealized: 0, outProjected: 0 }
  );

  const realizedBalance = totals.inRealized - totals.outRealized;
  const projectedBalance =
    totals.inRealized + totals.inProjected - (totals.outRealized + totals.outProjected);

  return { entries, buckets, totals, realizedBalance, projectedBalance };
}

// ==============================================================================
// DRE SIMPLIFICADO MENSAL
// ==============================================================================

export interface MonthlyDREResult {
  yearMonth: string;
  grossRevenue: number;
  returnsAndCancels: number;
  netRevenue: number;
  cogs: number; // Custo das mercadorias vendidas
  grossProfit: number;
  paymentFees: number;
  expensesByCategory: { category: string; amount: number }[];
  totalExpenses: number;
  netResult: number;
  marginPercent: number;
  salesCount: number;
}

export function computeMonthlyDRE(
  yearMonth: string,
  sales: Sale[],
  products: Product[],
  payables: AccountPayable[],
  feeRules: PaymentFeeRule[]
): MonthlyDREResult {
  const productCostById = new Map<string, number>();
  for (const p of products) {
    productCostById.set(p.id, Number(p.costPrice || 0));
  }

  const monthSales = sales.filter(s => (s.createdAt || '').startsWith(yearMonth));
  let grossRevenue = 0;
  let returnsAndCancels = 0;
  let cogs = 0;
  let paymentFees = 0;
  let validCount = 0;

  for (const s of monthSales) {
    const saleGross = Number(s.total || 0);
    grossRevenue += saleGross;

    if (s.status === 'canceled') {
      returnsAndCancels += saleGross;
      continue;
    }

    validCount += 1;
    const returnedAmt = Math.min(saleGross, Number(s.returnedTotal || 0));
    returnsAndCancels += returnedAmt;

    // CMV considers sold qty minus returned qty
    for (const item of s.items || []) {
      const unitCost = productCostById.get(item.productId) ?? 0;
      const returnedQty = Number(s.returnedQuantities?.[item.productId] || 0);
      const effectiveQty = Math.max(0, Number(item.quantity || 0) - returnedQty);
      cogs += unitCost * effectiveQty;
    }

    const feeInfo = computeSaleFeeInfo(s, feeRules);
    paymentFees += feeInfo.feeAmount;
  }

  const netRevenue = Math.max(0, grossRevenue - returnsAndCancels);
  const grossProfit = netRevenue - cogs;

  // Expenses: use dueDate or paidDate falling in yearMonth
  const expenseMap = new Map<string, number>();
  let totalExpenses = 0;
  for (const p of payables) {
    const refDate = p.status === 'paid' && p.paidDate ? p.paidDate : p.dueDate;
    if (!refDate || !refDate.startsWith(yearMonth)) continue;
    const amt = Number(p.amount || 0);
    const cat = p.category || 'Outros';
    expenseMap.set(cat, (expenseMap.get(cat) || 0) + amt);
    totalExpenses += amt;
  }

  const expensesByCategory = Array.from(expenseMap.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const netResult = grossProfit - paymentFees - totalExpenses;
  const marginPercent = netRevenue > 0 ? (netResult / netRevenue) * 100 : 0;

  return {
    yearMonth,
    grossRevenue: Number(grossRevenue.toFixed(2)),
    returnsAndCancels: Number(returnsAndCancels.toFixed(2)),
    netRevenue: Number(netRevenue.toFixed(2)),
    cogs: Number(cogs.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    paymentFees: Number(paymentFees.toFixed(2)),
    expensesByCategory,
    totalExpenses: Number(totalExpenses.toFixed(2)),
    netResult: Number(netResult.toFixed(2)),
    marginPercent: Number(marginPercent.toFixed(1)),
    salesCount: validCount,
  };
}
