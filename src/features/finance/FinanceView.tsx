import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Plus,
  Search,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Trash2,
  Edit,
  X,
  Tag,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Lock,
  Repeat,
  ArrowUpRight,
  ArrowDownRight,
  Settings,
  BarChart3,
  FileSpreadsheet,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getClientFinancials, useRetailData } from '../../context/RetailDataContext';
import {
  AccountPayable,
  AppNavigationRoute,
  ManualReceivable,
  PayableRecurrence,
  PaymentMethod,
} from '../../types';
import { daysUntilYMD, formatCurrencyBRL, formatDateBR, getTodayYMD } from '../../lib/adminHelpers';
import {
  PAYMENT_METHOD_LABEL_MAP,
  addDaysToYMDStr,
  buildCashFlowData,
  computeMonthlyDRE,
  computeSaleFeeInfo,
  exportToCsv,
  formatBRDecimal,
  formatYearMonthBR,
  getPayableEffectiveStatus,
  getPreviousYearMonth,
  parseBRDecimal,
  shiftYearMonth,
} from '../../lib/financeHelpers';

type FinanceTab = 'payables' | 'receivables' | 'cashflow' | 'dre' | 'fees';

interface FinanceViewProps {
  onNavigate?: (route: AppNavigationRoute) => void;
}

export const FinanceView: React.FC<FinanceViewProps> = ({ onNavigate }) => {
  const { currentTenant, hasRole, isPlatformAdmin } = useAuth();
  const {
    products,
    clients,
    sales,
    cashMovements,
    payables,
    payableCategories,
    manualReceivables,
    paymentFeeRules,
    payableAlerts,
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
    recordClientPayment,
  } = useRetailData();

  const canAccessFinance = Boolean(isPlatformAdmin || hasRole(['owner', 'manager', 'financial']));

  const todayYMD = getTodayYMD();
  const currentYM = todayYMD.slice(0, 7);

  const [activeTab, setActiveTab] = useState<FinanceTab>('payables');

  // ---------- CONTAS A PAGAR STATE ----------
  const [paySearch, setPaySearch] = useState('');
  const [payCategoryFilter, setPayCategoryFilter] = useState<string>('all');
  const [payStatusFilter, setPayStatusFilter] = useState<'all' | 'open' | 'overdue' | 'paid'>('all');
  const [payStartDate, setPayStartDate] = useState('');
  const [payEndDate, setPayEndDate] = useState('');

  const [isPayableModalOpen, setIsPayableModalOpen] = useState(false);
  const [editingPayable, setEditingPayable] = useState<AccountPayable | null>(null);
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState(payableCategories[0] || 'Outros');
  const [formSupplier, setFormSupplier] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDueDate, setFormDueDate] = useState(todayYMD);
  const [formRecurrence, setFormRecurrence] = useState<PayableRecurrence>('none');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [payingTarget, setPayingTarget] = useState<AccountPayable | null>(null);
  const [paidDateInput, setPaidDateInput] = useState(todayYMD);
  const [paidMethodInput, setPaidMethodInput] = useState<PaymentMethod>('pix');
  const [generateNextRecurring, setGenerateNextRecurring] = useState(true);

  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryName, setEditingCategoryName] = useState<{ old: string; draft: string } | null>(
    null
  );

  // ---------- CONTAS A RECEBER INTEGRADA STATE ----------
  const [recFilter, setRecFilter] = useState<'all' | 'open' | 'overdue' | 'paid'>('open');
  const [recSearch, setRecSearch] = useState('');
  const [isManualRecModalOpen, setIsManualRecModalOpen] = useState(false);
  const [mRecClientId, setMRecClientId] = useState('');
  const [mRecClientName, setMRecClientName] = useState('');
  const [mRecDesc, setMRecDesc] = useState('');
  const [mRecOrigin, setMRecOrigin] = useState('Venda fora do PDV');
  const [mRecAmount, setMRecAmount] = useState('');
  const [mRecDueDate, setMRecDueDate] = useState(addDaysToYMDStr(todayYMD, 30));
  const [mRecError, setMRecError] = useState<string | null>(null);

  const [receivingManual, setReceivingManual] = useState<ManualReceivable | null>(null);
  const [receivingClientId, setReceivingClientId] = useState<string | null>(null);
  const [receivingClientLabel, setReceivingClientLabel] = useState('');
  const [receivingMax, setReceivingMax] = useState(0);
  const [receiveAmountInput, setReceiveAmountInput] = useState('');
  const [receiveDateInput, setReceiveDateInput] = useState(todayYMD);
  const [receiveMethodInput, setReceiveMethodInput] = useState<PaymentMethod>('pix');
  const [receiveNoteInput, setReceiveNoteInput] = useState('');

  // ---------- FLUXO DE CAIXA STATE ----------
  const [cfGranularity, setCfGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [cfStart, setCfStart] = useState(`${currentYM}-01`);
  const [cfEnd, setCfEnd] = useState(addDaysToYMDStr(`${currentYM}-01`, 45));

  // ---------- DRE STATE ----------
  const [dreMonth, setDreMonth] = useState(currentYM);

  // ---------- TAXAS POR VENDA STATE ----------
  const [feeMethodFilter, setFeeMethodFilter] = useState<string>('all');
  const [feeSearch, setFeeSearch] = useState('');

  // ================= MEMOS: CONTAS A PAGAR =================
  const enrichedPayables = useMemo(() => {
    return payables.map(p => {
      const eff = getPayableEffectiveStatus(p, todayYMD);
      return { payable: p, ...eff };
    });
  }, [payables, todayYMD]);

  const filteredPayables = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return enrichedPayables
      .filter(item => {
        if (payCategoryFilter !== 'all' && item.payable.category !== payCategoryFilter) return false;
        if (payStatusFilter !== 'all' && item.status !== payStatusFilter) return false;
        if (payStartDate && item.payable.dueDate < payStartDate) return false;
        if (payEndDate && item.payable.dueDate > payEndDate) return false;
        if (q) {
          const hay = `${item.payable.description} ${item.payable.supplier || ''} ${item.payable.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'paid' && b.status !== 'paid') return 1;
        if (a.status !== 'paid' && b.status === 'paid') return -1;
        return a.payable.dueDate.localeCompare(b.payable.dueDate);
      });
  }, [enrichedPayables, paySearch, payCategoryFilter, payStatusFilter, payStartDate, payEndDate]);

  const payablesKpis = useMemo(() => {
    let openTotal = 0;
    let overdueTotal = 0;
    let paidMonthTotal = 0;
    let dueSoonTotal = 0;
    for (const item of enrichedPayables) {
      const amt = Number(item.payable.amount || 0);
      if (item.status === 'overdue') {
        overdueTotal += amt;
        openTotal += amt;
      } else if (item.status === 'open') {
        openTotal += amt;
        if (item.isDueSoon) dueSoonTotal += amt;
      } else if (item.status === 'paid') {
        const ref = item.payable.paidDate || (item.payable.paidAt || '').split('T')[0] || '';
        if (ref.startsWith(currentYM)) paidMonthTotal += amt;
      }
    }
    return { openTotal, overdueTotal, paidMonthTotal, dueSoonTotal };
  }, [enrichedPayables, currentYM]);

  // ================= MEMOS: CONTAS A RECEBER INTEGRADA =================
  const unifiedReceivables = useMemo(() => {
    const items: {
      id: string;
      kind: 'crediario' | 'manual';
      clientName: string;
      description: string;
      origin: string;
      dueDate: string;
      totalAmount: number;
      receivedAmount: number;
      remaining: number;
      status: 'open' | 'overdue' | 'paid';
      rawClientId?: string;
      rawManual?: ManualReceivable;
    }[] = [];

    for (const cli of clients) {
      const fin = getClientFinancials(cli);
      if (fin.remainingDebt <= 0 && fin.totalPaid <= 0 && fin.totalDebt <= 0) continue;
      const isOpen = fin.remainingDebt > 0;
      const days = cli.paymentDueDate ? daysUntilYMD(cli.paymentDueDate) : null;
      const status: 'open' | 'overdue' | 'paid' = !isOpen
        ? 'paid'
        : days !== null && days < 0
        ? 'overdue'
        : 'open';
      items.push({
        id: `cli-${cli.id}`,
        kind: 'crediario',
        clientName: cli.name,
        description: cli.phone ? `Crediário • ${cli.phone}` : 'Saldo no Crediário',
        origin: 'Crediário / PDV',
        dueDate: cli.paymentDueDate || '',
        totalAmount: fin.totalDebt,
        receivedAmount: fin.totalPaid,
        remaining: fin.remainingDebt,
        status,
        rawClientId: cli.id,
      });
    }

    for (const m of manualReceivables) {
      const remaining = Math.max(0, Number((m.amount - m.receivedAmount).toFixed(2)));
      const isOpen = m.status !== 'paid' && remaining > 0;
      const days = m.dueDate ? daysUntilYMD(m.dueDate) : null;
      const status: 'open' | 'overdue' | 'paid' = !isOpen
        ? 'paid'
        : days !== null && days < 0
        ? 'overdue'
        : 'open';
      items.push({
        id: `man-${m.id}`,
        kind: 'manual',
        clientName: m.clientName,
        description: m.description,
        origin: m.origin || 'Manual',
        dueDate: m.dueDate,
        totalAmount: m.amount,
        receivedAmount: m.receivedAmount,
        remaining,
        status,
        rawManual: m,
      });
    }

    return items;
  }, [clients, manualReceivables]);

  const filteredReceivables = useMemo(() => {
    const q = recSearch.trim().toLowerCase();
    return unifiedReceivables
      .filter(r => {
        if (recFilter === 'open' && r.status === 'paid') return false;
        if (recFilter === 'overdue' && r.status !== 'overdue') return false;
        if (recFilter === 'paid' && r.status !== 'paid') return false;
        if (q) {
          const hay = `${r.clientName} ${r.description} ${r.origin}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'overdue' && b.status !== 'overdue') return -1;
        if (a.status !== 'overdue' && b.status === 'overdue') return 1;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        return b.remaining - a.remaining;
      });
  }, [unifiedReceivables, recFilter, recSearch]);

  // ================= MEMOS: FLUXO DE CAIXA =================
  const cashFlow = useMemo(
    () =>
      buildCashFlowData({
        granularity: cfGranularity,
        startDate: cfStart,
        endDate: cfEnd,
        sales,
        clients,
        manualReceivables,
        payables,
        cashMovements,
        feeRules: paymentFeeRules,
      }),
    [cfGranularity, cfStart, cfEnd, sales, clients, manualReceivables, payables, cashMovements, paymentFeeRules]
  );

  // ================= MEMOS: DRE =================
  const dreCurrent = useMemo(
    () => computeMonthlyDRE(dreMonth, sales, products, payables, paymentFeeRules),
    [dreMonth, sales, products, payables, paymentFeeRules]
  );
  const prevYM = getPreviousYearMonth(dreMonth);
  const drePrevious = useMemo(
    () => computeMonthlyDRE(prevYM, sales, products, payables, paymentFeeRules),
    [prevYM, sales, products, payables, paymentFeeRules]
  );

  // ================= MEMOS: TAXAS POR VENDA =================
  const salesFeeRows = useMemo(() => {
    const q = feeSearch.trim().toLowerCase();
    return sales
      .filter(s => s.status !== 'canceled')
      .map(sale => {
        const fee = computeSaleFeeInfo(sale, paymentFeeRules);
        return { sale, fee };
      })
      .filter(({ sale }) => {
        if (feeMethodFilter !== 'all' && sale.paymentMethod !== feeMethodFilter) return false;
        if (q) {
          const hay = `${sale.code} ${sale.clientName} ${sale.paymentMethod}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [sales, paymentFeeRules, feeMethodFilter, feeSearch]);

  const feeTotals = useMemo(() => {
    return salesFeeRows.reduce(
      (acc, r) => {
        acc.gross += r.fee.grossAmount;
        acc.fees += r.fee.feeAmount;
        acc.net += r.fee.netAmount;
        return acc;
      },
      { gross: 0, fees: 0, net: 0 }
    );
  }, [salesFeeRows]);

  // ================= PERMISSIONS GUARD =================
  if (!canAccessFinance) {
    return (
      <div className="max-w-xl mx-auto p-8 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
          Acesso restrito ao Financeiro
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          O módulo Financeiro está disponível apenas para os perfis <strong>Proprietário</strong>, <strong>Gerente</strong> e <strong>Financeiro</strong>.
        </p>
      </div>
    );
  }

  // ================= HANDLERS: PAYABLES =================
  const openNewPayableModal = () => {
    setEditingPayable(null);
    setFormDesc('');
    setFormCategory(payableCategories[0] || 'Outros');
    setFormSupplier('');
    setFormAmount('');
    setFormDueDate(todayYMD);
    setFormRecurrence('none');
    setFormNotes('');
    setFormError(null);
    setIsPayableModalOpen(true);
  };

  const openEditPayableModal = (p: AccountPayable) => {
    setEditingPayable(p);
    setFormDesc(p.description);
    setFormCategory(p.category);
    setFormSupplier(p.supplier || '');
    setFormAmount(formatBRDecimal(p.amount));
    setFormDueDate(p.dueDate);
    setFormRecurrence(p.recurrence);
    setFormNotes(p.notes || '');
    setFormError(null);
    setIsPayableModalOpen(true);
  };

  const handleSavePayable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amount = parseBRDecimal(formAmount);
    if (!formDesc.trim()) {
      setFormError('Informe a descrição da despesa.');
      return;
    }
    if (amount <= 0) {
      setFormError('Informe um valor maior que zero.');
      return;
    }
    if (!formDueDate) {
      setFormError('Informe a data de vencimento.');
      return;
    }

    if (editingPayable) {
      await updatePayable(editingPayable.id, {
        description: formDesc.trim(),
        category: formCategory,
        supplier: formSupplier.trim() || undefined,
        amount,
        dueDate: formDueDate,
        recurrence: formRecurrence,
        notes: formNotes.trim() || undefined,
      });
    } else {
      await addPayable({
        description: formDesc.trim(),
        category: formCategory,
        supplier: formSupplier.trim() || undefined,
        amount,
        dueDate: formDueDate,
        recurrence: formRecurrence,
        notes: formNotes.trim() || undefined,
      });
    }
    setIsPayableModalOpen(false);
  };

  const handleConfirmPayPayable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingTarget) return;
    await markPayablePaid(payingTarget.id, {
      paidDate: paidDateInput || todayYMD,
      paidMethod: paidMethodInput,
      generateNextIfRecurring: generateNextRecurring,
    });
    setPayingTarget(null);
  };

  // ================= HANDLERS: RECEIVABLES =================
  const handleSaveManualReceivable = async (e: React.FormEvent) => {
    e.preventDefault();
    setMRecError(null);
    const amount = parseBRDecimal(mRecAmount);
    const selectedClient = clients.find(c => c.id === mRecClientId);
    const finalName = selectedClient?.name || mRecClientName.trim();
    if (!finalName) {
      setMRecError('Informe ou selecione o cliente.');
      return;
    }
    if (!mRecDesc.trim()) {
      setMRecError('Informe a descrição do recebível.');
      return;
    }
    if (amount <= 0) {
      setMRecError('Informe um valor maior que zero.');
      return;
    }
    await addManualReceivable({
      clientId: selectedClient?.id,
      clientName: finalName,
      description: mRecDesc.trim(),
      origin: mRecOrigin.trim() || 'Venda fora do PDV',
      amount,
      dueDate: mRecDueDate || todayYMD,
    });
    setIsManualRecModalOpen(false);
    setMRecClientId('');
    setMRecClientName('');
    setMRecDesc('');
    setMRecOrigin('Venda fora do PDV');
    setMRecAmount('');
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseBRDecimal(receiveAmountInput);
    if (amt <= 0) return;
    if (receivingManual) {
      await receiveManualReceivable(receivingManual.id, {
        amount: amt,
        date: receiveDateInput || todayYMD,
        method: receiveMethodInput,
        note: receiveNoteInput,
      });
    } else if (receivingClientId) {
      await recordClientPayment(receivingClientId, amt, {
        paymentMethod: receiveMethodInput,
        description: receiveNoteInput.trim() || `Recebimento via ${PAYMENT_METHOD_LABEL_MAP[receiveMethodInput]}`,
      });
    }
    setReceivingManual(null);
    setReceivingClientId(null);
  };

  // ================= EXPORT HELPERS =================
  const exportPayablesCsv = () => {
    exportToCsv(
      `contas-a-pagar-${todayYMD}.csv`,
      ['Descrição', 'Categoria', 'Fornecedor/Credor', 'Vencimento', 'Valor (R$)', 'Recorrência', 'Situação', 'Data Pagto', 'Forma Pagto'],
      filteredPayables.map(({ payable, status }) => [
        payable.description,
        payable.category,
        payable.supplier || '',
        formatDateBR(payable.dueDate),
        formatBRDecimal(payable.amount),
        payable.recurrence === 'monthly' ? 'Mensal' : 'Única',
        status === 'paid' ? 'Pago' : status === 'overdue' ? 'Vencido' : 'Em aberto',
        payable.paidDate ? formatDateBR(payable.paidDate) : '',
        payable.paidMethod ? PAYMENT_METHOD_LABEL_MAP[payable.paidMethod] : '',
      ])
    );
  };

  const exportReceivablesCsv = () => {
    exportToCsv(
      `contas-a-receber-${todayYMD}.csv`,
      ['Cliente', 'Origem', 'Descrição', 'Vencimento', 'Valor (R$)', 'Recebido (R$)', 'Saldo (R$)', 'Situação'],
      filteredReceivables.map(r => [
        r.clientName,
        r.origin,
        r.description,
        r.dueDate ? formatDateBR(r.dueDate) : '',
        formatBRDecimal(r.totalAmount),
        formatBRDecimal(r.receivedAmount),
        formatBRDecimal(r.remaining),
        r.status === 'paid' ? 'Quitado' : r.status === 'overdue' ? 'Vencido' : 'Em aberto',
      ])
    );
  };

  const exportCashFlowCsv = () => {
    let running = 0;
    exportToCsv(
      `fluxo-de-caixa-${cfStart}-a-${cfEnd}.csv`,
      ['Data', 'Tipo', 'Status', 'Origem', 'Descrição', 'Valor (R$)', 'Saldo Acumulado (R$)'],
      cashFlow.entries.map(e => {
        running += e.direction === 'in' ? e.amount : -e.amount;
        return [
          formatDateBR(e.date),
          e.direction === 'in' ? 'Entrada' : 'Saída',
          e.status === 'realized' ? 'Realizado' : 'Previsto',
          e.origin,
          e.description,
          formatBRDecimal(e.direction === 'in' ? e.amount : -e.amount),
          formatBRDecimal(running),
        ];
      })
    );
  };

  const exportDreCsv = () => {
    const rows: (string | number)[][] = [
      ['Receita Bruta de Vendas', formatBRDecimal(dreCurrent.grossRevenue), formatBRDecimal(drePrevious.grossRevenue)],
      ['(-) Devoluções e Cancelamentos', formatBRDecimal(-dreCurrent.returnsAndCancels), formatBRDecimal(-drePrevious.returnsAndCancels)],
      ['(=) Receita Líquida', formatBRDecimal(dreCurrent.netRevenue), formatBRDecimal(drePrevious.netRevenue)],
      ['(-) Custo dos Produtos Vendidos (CMV)', formatBRDecimal(-dreCurrent.cogs), formatBRDecimal(-drePrevious.cogs)],
      ['(=) Lucro Bruto', formatBRDecimal(dreCurrent.grossProfit), formatBRDecimal(drePrevious.grossProfit)],
      ['(-) Taxas de Cartão / Pix', formatBRDecimal(-dreCurrent.paymentFees), formatBRDecimal(-drePrevious.paymentFees)],
      ...dreCurrent.expensesByCategory.map(c => {
        const prev = drePrevious.expensesByCategory.find(p => p.category === c.category)?.amount || 0;
        return [`(-) Despesa: ${c.category}`, formatBRDecimal(-c.amount), formatBRDecimal(-prev)];
      }),
      ['(=) Total de Despesas', formatBRDecimal(-dreCurrent.totalExpenses), formatBRDecimal(-drePrevious.totalExpenses)],
      ['(=) Resultado do Mês', formatBRDecimal(dreCurrent.netResult), formatBRDecimal(drePrevious.netResult)],
      ['Margem Líquida (%)', `${formatBRDecimal(dreCurrent.marginPercent, 1)}%`, `${formatBRDecimal(drePrevious.marginPercent, 1)}%`],
    ];
    exportToCsv(`dre-${dreMonth}.csv`, ['Linha', formatYearMonthBR(dreMonth), formatYearMonthBR(prevYM)], rows);
  };

  const exportFeesCsv = () => {
    exportToCsv(
      `taxas-vendas-${todayYMD}.csv`,
      ['Venda', 'Data', 'Cliente', 'Forma', 'Parcelas', 'Bruto (R$)', 'Taxa (%)', 'Taxa (R$)', 'Líquido Previsto (R$)', 'Previsão Recebimento'],
      salesFeeRows.map(({ sale, fee }) => [
        sale.code,
        formatDateBR(sale.createdAt),
        sale.clientName,
        PAYMENT_METHOD_LABEL_MAP[sale.paymentMethod] || sale.paymentMethod,
        sale.installments ? `${sale.installments}x` : '1x',
        formatBRDecimal(fee.grossAmount),
        formatBRDecimal(fee.feePercent),
        formatBRDecimal(fee.feeAmount),
        formatBRDecimal(fee.netAmount),
        formatDateBR(fee.expectedSettlementDate),
      ])
    );
  };

  // ================= SIMPLE SVG CHART (Fluxo de Caixa) =================
  const renderCashFlowChart = () => {
    const data = cashFlow.buckets;
    if (data.length === 0) {
      return (
        <div className="py-12 text-center text-xs text-slate-400">
          Nenhuma movimentação encontrada no período selecionado para montar o gráfico.
        </div>
      );
    }

    const maxVal = Math.max(
      1,
      ...data.flatMap(b => [b.inRealized + b.inProjected, b.outRealized + b.outProjected])
    );
    const chartHeight = 170;
    const minBarWidth = Math.max(46, Math.min(72, Math.floor(680 / data.length)));
    const svgWidth = Math.max(420, data.length * minBarWidth + 40);

    return (
      <div className="overflow-x-auto pb-2">
        <svg viewBox={`0 0 ${svgWidth} ${chartHeight + 48}`} className="w-full min-w-[420px] h-56">
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
            const y = 16 + chartHeight * (1 - t);
            return (
              <line
                key={i}
                x1={16}
                x2={svgWidth - 16}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeDasharray="3 3"
              />
            );
          })}

          {data.map((b, idx) => {
            const cx = 20 + idx * minBarWidth + minBarWidth / 2;
            const totalIn = b.inRealized + b.inProjected;
            const totalOut = b.outRealized + b.outProjected;
            const inH = Math.max(totalIn > 0 ? 4 : 0, (totalIn / maxVal) * chartHeight);
            const outH = Math.max(totalOut > 0 ? 4 : 0, (totalOut / maxVal) * chartHeight);
            const barW = Math.max(8, Math.min(18, minBarWidth * 0.28));

            return (
              <g key={b.key}>
                {/* Entradas */}
                <rect
                  x={cx - barW - 2}
                  y={16 + chartHeight - inH}
                  width={barW}
                  height={inH}
                  rx={4}
                  className="fill-emerald-500"
                >
                  <title>{`${b.label} — Entradas: ${formatCurrencyBRL(totalIn)} (Realizado: ${formatCurrencyBRL(b.inRealized)})`}</title>
                </rect>
                {/* Saídas */}
                <rect
                  x={cx + 2}
                  y={16 + chartHeight - outH}
                  width={barW}
                  height={outH}
                  rx={4}
                  className="fill-rose-500"
                >
                  <title>{`${b.label} — Saídas: ${formatCurrencyBRL(totalOut)} (Realizado: ${formatCurrencyBRL(b.outRealized)})`}</title>
                </rect>
                {/* Label */}
                <text
                  x={cx}
                  y={chartHeight + 34}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
                >
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="flex items-center justify-center gap-5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Entradas (Realizadas + Previstas)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Saídas (Pagas + A Pagar + Sangrias)
          </span>
        </div>
      </div>
    );
  };

  const tabs: { id: FinanceTab; label: string; icon: React.ElementType; badge?: string }[] = [
    {
      id: 'payables',
      label: 'Contas a Pagar',
      icon: TrendingDown,
      badge: payableAlerts.overdueCount > 0 ? `${payableAlerts.overdueCount}` : undefined,
    },
    { id: 'receivables', label: 'Contas a Receber', icon: DollarSign },
    { id: 'cashflow', label: 'Fluxo de Caixa', icon: TrendingUp },
    { id: 'dre', label: 'DRE Simplificado', icon: BarChart3 },
    { id: 'fees', label: 'Taxas & Líquido', icon: CreditCard },
  ];

  const renderDelta = (curr: number, prev: number, invertColor = false) => {
    const diff = curr - prev;
    if (Math.abs(diff) < 0.01) {
      return <span className="text-[10px] text-slate-400 font-mono">0,00</span>;
    }
    const isPositive = diff > 0;
    const good = invertColor ? !isPositive : isPositive;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-bold ${
          good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        {isPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
        {formatCurrencyBRL(Math.abs(diff))}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner (hidden on print) */}
      <div className="print:hidden p-5 sm:p-7 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#15234A] to-[#0B1225] text-white border border-app-primary/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-400/30">
            Módulo Financeiro
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-2">
            Financeiro da Loja • {currentTenant?.name}
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl mt-1">
            Controle completo de Contas a Pagar, Contas a Receber integrada, Fluxo de Caixa realizado/previsto, DRE simplificado mensal e taxas de cartão/Pix.
          </p>
        </div>

        {(payableAlerts.overdueCount > 0 || payableAlerts.dueSoonCount > 0) && (
          <div className="flex flex-col gap-1.5 shrink-0">
            {payableAlerts.overdueCount > 0 && (
              <div className="px-3.5 py-2 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
                <span>
                  {payableAlerts.overdueCount} vencida(s): {formatCurrencyBRL(payableAlerts.overdueTotal)}
                </span>
              </div>
            )}
            {payableAlerts.dueSoonCount > 0 && (
              <div className="px-3.5 py-2 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0 text-amber-300" />
                <span>
                  {payableAlerts.dueSoonCount} vence(m) em 7d: {formatCurrencyBRL(payableAlerts.dueSoonTotal)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Navigation Tabs (hidden on print) */}
      <div className="print:hidden flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2 transition cursor-pointer ${
                active
                  ? 'bg-app-primary text-white shadow-md shadow-app-glow'
                  : 'bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-app-primary/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: CONTAS A PAGAR ==================== */}
      {activeTab === 'payables' && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Em Aberto</span>
              <p className="text-xl sm:text-2xl font-black font-mono text-amber-500 mt-1">
                {formatCurrencyBRL(payablesKpis.openTotal)}
              </p>
            </div>
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Vencidas</span>
              <p className="text-xl sm:text-2xl font-black font-mono text-rose-500 mt-1">
                {formatCurrencyBRL(payablesKpis.overdueTotal)}
              </p>
            </div>
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Próx. 7 dias</span>
              <p className="text-xl sm:text-2xl font-black font-mono text-sky-500 mt-1">
                {formatCurrencyBRL(payablesKpis.dueSoonTotal)}
              </p>
            </div>
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pago no Mês</span>
              <p className="text-xl sm:text-2xl font-black font-mono text-emerald-500 mt-1">
                {formatCurrencyBRL(payablesKpis.paidMonthTotal)}
              </p>
            </div>
          </div>

          {/* Toolbar & Filters */}
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={paySearch}
                  onChange={e => setPaySearch(e.target.value)}
                  placeholder="Buscar despesa ou fornecedor..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden focus:border-app-primary"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCategoriesModalOpen(true)}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>Categorias</span>
                </button>
                <button
                  type="button"
                  onClick={exportPayablesCsv}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Exportar Excel/CSV</span>
                </button>
                <button
                  type="button"
                  onClick={openNewPayableModal}
                  className="px-4 py-2 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nova Despesa</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <select
                value={payCategoryFilter}
                onChange={e => setPayCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
              >
                <option value="all">Todas as categorias</option>
                {payableCategories.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={payStatusFilter}
                onChange={e => setPayStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
              >
                <option value="all">Todas as situações</option>
                <option value="open">Em aberto</option>
                <option value="overdue">Vencidas</option>
                <option value="paid">Pagas</option>
              </select>

              <input
                type="date"
                value={payStartDate}
                onChange={e => setPayStartDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono outline-hidden"
                title="Data inicial"
              />
              <input
                type="date"
                value={payEndDate}
                onChange={e => setPayEndDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono outline-hidden"
                title="Data final"
              />
            </div>
          </div>

          {/* Table */}
          <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Descrição / Fornecedor</th>
                    <th className="py-3 px-3">Categoria</th>
                    <th className="py-3 px-3">Vencimento</th>
                    <th className="py-3 px-3 text-right">Valor</th>
                    <th className="py-3 px-3">Situação</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPayables.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-6 text-center text-slate-400">
                        <TrendingDown className="w-8 h-8 mx-auto opacity-40 mb-2" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                          Nenhuma despesa cadastrada neste filtro
                        </p>
                        <p className="text-xs mt-1">
                          Clique em <strong>Nova Despesa</strong> para lançar aluguel, fornecedores, energia, funcionários ou impostos.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredPayables.map(({ payable, status, daysUntil, isDueSoon }) => (
                      <tr key={payable.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                            <span>{payable.description}</span>
                            {payable.recurrence === 'monthly' && (
                              <span
                                title="Despesa mensal recorrente"
                                className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                              >
                                <Repeat className="w-2.5 h-2.5" /> Mensal
                              </span>
                            )}
                          </div>
                          {payable.supplier && (
                            <span className="text-[11px] text-slate-400 block">{payable.supplier}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                            {payable.category}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono whitespace-nowrap">
                          {formatDateBR(payable.dueDate)}
                          {payable.status === 'paid' && payable.paidDate && (
                            <span className="block text-[10px] text-emerald-500">
                              Pago: {formatDateBR(payable.paidDate)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                          {formatCurrencyBRL(payable.amount)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {status === 'paid' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> Pago
                              {payable.paidMethod ? ` (${PAYMENT_METHOD_LABEL_MAP[payable.paidMethod]})` : ''}
                            </span>
                          ) : status === 'overdue' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" /> Vencida ({Math.abs(daysUntil || 0)}d)
                            </span>
                          ) : isDueSoon ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              <Clock className="w-3 h-3" /> {daysUntil === 0 ? 'Vence hoje' : `Vence em ${daysUntil}d`}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                              <Clock className="w-3 h-3" /> Em aberto
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            {status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingTarget(payable);
                                  setPaidDateInput(todayYMD);
                                  setPaidMethodInput('pix');
                                  setGenerateNextRecurring(payable.recurrence === 'monthly');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Dar Baixa
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditPayableModal(payable)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              title="Editar"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePayable(payable.id)}
                              className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                              title="Excluir"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CONTAS A RECEBER INTEGRADA ==================== */}
      {activeTab === 'receivables' && (
        <div className="space-y-5">
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
              <div className="relative flex-1 min-w-[180px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={recSearch}
                  onChange={e => setRecSearch(e.target.value)}
                  placeholder="Buscar cliente, origem ou descrição..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden focus:border-app-primary"
                />
              </div>

              <select
                value={recFilter}
                onChange={e => setRecFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden"
              >
                <option value="open">Em aberto / Vencidos</option>
                <option value="overdue">Somente vencidos</option>
                <option value="paid">Quitados</option>
                <option value="all">Todos</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportReceivablesCsv}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Exportar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMRecError(null);
                  setIsManualRecModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Recebível Manual</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-3">Origem / Descrição</th>
                    <th className="py-3 px-3">Vencimento</th>
                    <th className="py-3 px-3 text-right">Valor</th>
                    <th className="py-3 px-3 text-right">Recebido</th>
                    <th className="py-3 px-3 text-right">Saldo</th>
                    <th className="py-3 px-3">Situação</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredReceivables.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 px-6 text-center text-slate-400">
                        <DollarSign className="w-8 h-8 mx-auto opacity-40 mb-2" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                          Nenhum recebível neste filtro
                        </p>
                        <p className="text-xs mt-1">
                          Vendas no crediário e lançamentos manuais (ex.: venda fora do PDV) aparecerão juntos aqui.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredReceivables.map(item => (
                      <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {item.clientName}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase mr-1.5 ${
                              item.kind === 'manual'
                                ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            }`}
                          >
                            {item.origin}
                          </span>
                          <span className="text-slate-500 dark:text-slate-300">{item.description}</span>
                        </td>
                        <td className="py-3 px-3 font-mono whitespace-nowrap">
                          {item.dueDate ? formatDateBR(item.dueDate) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">{formatCurrencyBRL(item.totalAmount)}</td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyBRL(item.receivedAmount)}
                        </td>
                        <td className={`py-3 px-3 text-right font-mono font-black ${item.remaining > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
                          {formatCurrencyBRL(item.remaining)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {item.status === 'paid' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              Quitado
                            </span>
                          ) : item.status === 'overdue' ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                              Vencido
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                              Em aberto
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {item.remaining > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.kind === 'manual' && item.rawManual) {
                                    setReceivingManual(item.rawManual);
                                    setReceivingClientId(null);
                                  } else if (item.rawClientId) {
                                    setReceivingClientId(item.rawClientId);
                                    setReceivingManual(null);
                                  }
                                  setReceivingClientLabel(item.clientName);
                                  setReceivingMax(item.remaining);
                                  setReceiveAmountInput(formatBRDecimal(item.remaining));
                                  setReceiveDateInput(todayYMD);
                                  setReceiveMethodInput('pix');
                                  setReceiveNoteInput('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Registrar recebimento
                              </button>
                            )}
                            {item.kind === 'manual' && item.rawManual && (
                              <button
                                type="button"
                                onClick={() => deleteManualReceivable(item.rawManual!.id)}
                                className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                                title="Excluir recebível manual"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: FLUXO DE CAIXA ==================== */}
      {activeTab === 'cashflow' && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {(['day', 'week', 'month'] as const).map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setCfGranularity(g)}
                  className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                    cfGranularity === g
                      ? 'bg-app-primary text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {g === 'day' ? 'Por Dia' : g === 'week' ? 'Por Semana' : 'Por Mês'}
                </button>
              ))}
              <input
                type="date"
                value={cfStart}
                onChange={e => setCfStart(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono"
              />
              <span className="text-slate-400">até</span>
              <input
                type="date"
                value={cfEnd}
                onChange={e => setCfEnd(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono"
              />
            </div>

            <button
              type="button"
              onClick={exportCashFlowCsv}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Entradas (Real. / Prev.)</span>
              <p className="text-lg font-black font-mono text-emerald-500 mt-1">
                {formatCurrencyBRL(cashFlow.totals.inRealized)}
              </p>
              <span className="text-[11px] font-mono text-slate-400">
                + {formatCurrencyBRL(cashFlow.totals.inProjected)} prev.
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Saídas (Real. / Prev.)</span>
              <p className="text-lg font-black font-mono text-rose-500 mt-1">
                {formatCurrencyBRL(cashFlow.totals.outRealized)}
              </p>
              <span className="text-[11px] font-mono text-slate-400">
                + {formatCurrencyBRL(cashFlow.totals.outProjected)} prev.
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Saldo Realizado</span>
              <p className={`text-lg font-black font-mono mt-1 ${cashFlow.realizedBalance >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                {formatCurrencyBRL(cashFlow.realizedBalance)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Saldo Acumulado Projetado</span>
              <p className={`text-lg font-black font-mono mt-1 ${cashFlow.projectedBalance >= 0 ? 'text-app-primary' : 'text-rose-500'}`}>
                {formatCurrencyBRL(cashFlow.projectedBalance)}
              </p>
            </div>
          </div>

          {/* Chart */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Entradas × Saídas no Período
            </h3>
            <p className="text-[11px] text-slate-400">
              Cartões usam automaticamente a data prevista de recebimento configurada nas taxas da loja.
            </p>
            {renderCashFlowChart()}
          </div>

          {/* Detailed Entries */}
          <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-3">Origem</th>
                    <th className="py-3 px-3">Descrição</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Valor</th>
                    <th className="py-3 px-4 text-right">Saldo Acum.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {cashFlow.entries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Nenhuma entrada ou saída no período selecionado.
                      </td>
                    </tr>
                  ) : (
                    (() => {
                      let running = 0;
                      return cashFlow.entries.map(e => {
                        running += e.direction === 'in' ? e.amount : -e.amount;
                        return (
                          <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                            <td className="py-2.5 px-4 font-mono whitespace-nowrap">{formatDateBR(e.date)}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {e.origin}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{e.description}</td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  e.status === 'realized'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                }`}
                              >
                                {e.status === 'realized' ? 'Realizado' : 'Previsto'}
                              </span>
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap ${
                                e.direction === 'in' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                              }`}
                            >
                              {e.direction === 'in' ? '+' : '-'} {formatCurrencyBRL(e.amount)}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-mono font-black whitespace-nowrap ${
                                running >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-500'
                              }`}
                            >
                              {formatCurrencyBRL(running)}
                            </td>
                          </tr>
                        );
                      });
                    })()
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: DRE SIMPLIFICADO ==================== */}
      {activeTab === 'dre' && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="print:hidden p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDreMonth(m => shiftYearMonth(m, -1))}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
                title="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white min-w-[150px] text-center">
                {formatYearMonthBR(dreMonth)}
              </span>
              <button
                type="button"
                onClick={() => setDreMonth(m => shiftYearMonth(m, 1))}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
                title="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportDreCsv}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir DRE</span>
              </button>
            </div>
          </div>

          {/* Printable DRE Card */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  DRE Simplificado — {formatYearMonthBR(dreMonth)}
                </h2>
                <p className="text-xs text-slate-400">
                  {currentTenant?.name} • Comparativo automático com {formatYearMonthBR(prevYM)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Margem Líquida</span>
                <span
                  className={`text-xl font-black font-mono ${
                    dreCurrent.netResult >= 0 ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  {formatBRDecimal(dreCurrent.marginPercent, 1)}%
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Descrição</th>
                    <th className="py-3 px-3 text-right">{formatYearMonthBR(dreMonth)}</th>
                    <th className="py-3 px-3 text-right">{formatYearMonthBR(prevYM)}</th>
                    <th className="py-3 px-4 text-right">Variação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <tr>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">Receita Bruta de Vendas ({dreCurrent.salesCount} vendas)</td>
                    <td className="py-3 px-3 text-right font-mono font-bold">{formatCurrencyBRL(dreCurrent.grossRevenue)}</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-500">{formatCurrencyBRL(drePrevious.grossRevenue)}</td>
                    <td className="py-3 px-4 text-right">{renderDelta(dreCurrent.grossRevenue, drePrevious.grossRevenue)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">(−) Devoluções e Cancelamentos</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-500">− {formatCurrencyBRL(dreCurrent.returnsAndCancels)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500">− {formatCurrencyBRL(drePrevious.returnsAndCancels)}</td>
                    <td className="py-2.5 px-4 text-right">{renderDelta(dreCurrent.returnsAndCancels, drePrevious.returnsAndCancels, true)}</td>
                  </tr>
                  <tr className="bg-slate-50/70 dark:bg-slate-900/40 font-extrabold">
                    <td className="py-3 px-4 text-slate-900 dark:text-white">(=) Receita Líquida</td>
                    <td className="py-3 px-3 text-right font-mono">{formatCurrencyBRL(dreCurrent.netRevenue)}</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-500">{formatCurrencyBRL(drePrevious.netRevenue)}</td>
                    <td className="py-3 px-4 text-right">{renderDelta(dreCurrent.netRevenue, drePrevious.netRevenue)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">(−) Custo dos Produtos Vendidos (CMV)</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-500">− {formatCurrencyBRL(dreCurrent.cogs)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500">− {formatCurrencyBRL(drePrevious.cogs)}</td>
                    <td className="py-2.5 px-4 text-right">{renderDelta(dreCurrent.cogs, drePrevious.cogs, true)}</td>
                  </tr>
                  <tr className="bg-emerald-500/5 font-extrabold">
                    <td className="py-3 px-4 text-emerald-700 dark:text-emerald-300">(=) Lucro Bruto</td>
                    <td className="py-3 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">{formatCurrencyBRL(dreCurrent.grossProfit)}</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-500">{formatCurrencyBRL(drePrevious.grossProfit)}</td>
                    <td className="py-3 px-4 text-right">{renderDelta(dreCurrent.grossProfit, drePrevious.grossProfit)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">(−) Taxas de Cartão / Pix</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-500">− {formatCurrencyBRL(dreCurrent.paymentFees)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500">− {formatCurrencyBRL(drePrevious.paymentFees)}</td>
                    <td className="py-2.5 px-4 text-right">{renderDelta(dreCurrent.paymentFees, drePrevious.paymentFees, true)}</td>
                  </tr>

                  {/* Expenses by category */}
                  {(() => {
                    const allCats = Array.from(
                      new Set([
                        ...dreCurrent.expensesByCategory.map(e => e.category),
                        ...drePrevious.expensesByCategory.map(e => e.category),
                      ])
                    );
                    if (allCats.length === 0) {
                      return (
                        <tr>
                          <td colSpan={4} className="py-2.5 px-4 text-slate-400 italic">
                            Nenhuma despesa lançada neste período em Contas a Pagar.
                          </td>
                        </tr>
                      );
                    }
                    return allCats.map(cat => {
                      const currAmt = dreCurrent.expensesByCategory.find(e => e.category === cat)?.amount || 0;
                      const prevAmt = drePrevious.expensesByCategory.find(e => e.category === cat)?.amount || 0;
                      return (
                        <tr key={cat}>
                          <td className="py-2 px-4 pl-8 text-slate-600 dark:text-slate-300">(−) {cat}</td>
                          <td className="py-2 px-3 text-right font-mono text-rose-500">− {formatCurrencyBRL(currAmt)}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-500">− {formatCurrencyBRL(prevAmt)}</td>
                          <td className="py-2 px-4 text-right">{renderDelta(currAmt, prevAmt, true)}</td>
                        </tr>
                      );
                    });
                  })()}

                  <tr className="font-bold">
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">(−) Total de Despesas Operacionais</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-500">− {formatCurrencyBRL(dreCurrent.totalExpenses)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-500">− {formatCurrencyBRL(drePrevious.totalExpenses)}</td>
                    <td className="py-2.5 px-4 text-right">{renderDelta(dreCurrent.totalExpenses, drePrevious.totalExpenses, true)}</td>
                  </tr>

                  <tr className={`${dreCurrent.netResult >= 0 ? 'bg-emerald-500/10' : 'bg-rose-500/10'} text-sm font-black`}>
                    <td className="py-4 px-4 text-slate-900 dark:text-white">(=) RESULTADO LÍQUIDO DO MÊS</td>
                    <td className={`py-4 px-3 text-right font-mono ${dreCurrent.netResult >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {formatCurrencyBRL(dreCurrent.netResult)}
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-slate-500">
                      {formatCurrencyBRL(drePrevious.netResult)}
                    </td>
                    <td className="py-4 px-4 text-right">{renderDelta(dreCurrent.netResult, drePrevious.netResult)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: TAXAS & LÍQUIDO POR VENDA ==================== */}
      {activeTab === 'fees' && (
        <div className="space-y-5">
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Valor Bruto</span>
              <p className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                {formatCurrencyBRL(feeTotals.gross)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Total de Taxas</span>
              <p className="text-xl font-black font-mono text-rose-500 mt-1">
                − {formatCurrencyBRL(feeTotals.fees)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Valor Líquido Previsto</span>
              <p className="text-xl font-black font-mono text-emerald-500 mt-1">
                {formatCurrencyBRL(feeTotals.net)}
              </p>
            </div>
          </div>

          {/* Configured rules preview + link to settings */}
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {paymentFeeRules.map(r => (
                  <span
                    key={r.id}
                    className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 font-mono"
                  >
                    {r.label}: <strong>{formatBRDecimal(r.feePercent)}%</strong> (D+{r.settlementDays})
                  </span>
                ))}
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="px-3 py-1.5 rounded-xl bg-app-light text-app-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Editar Taxas</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={feeSearch}
                    onChange={e => setFeeSearch(e.target.value)}
                    placeholder="Buscar venda ou cliente..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden"
                  />
                </div>
                <select
                  value={feeMethodFilter}
                  onChange={e => setFeeMethodFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden"
                >
                  <option value="all">Todas as formas</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="pix">Pix</option>
                  <option value="cartao_debito">Cartão de Débito</option>
                  <option value="cartao_credito">Cartão de Crédito</option>
                  <option value="crediario">Crediário</option>
                </select>
              </div>
              <button
                type="button"
                onClick={exportFeesCsv}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Venda / Cliente</th>
                    <th className="py-3 px-3">Forma</th>
                    <th className="py-3 px-3 text-right">Bruto</th>
                    <th className="py-3 px-3 text-right">Taxa (%)</th>
                    <th className="py-3 px-3 text-right">Taxa (R$)</th>
                    <th className="py-3 px-3 text-right">Líquido Prev.</th>
                    <th className="py-3 px-4">Previsão Receb.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {salesFeeRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nenhuma venda encontrada com o filtro atual.
                      </td>
                    </tr>
                  ) : (
                    salesFeeRows.map(({ sale, fee }) => (
                      <tr key={sale.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="py-3 px-4">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">{sale.code}</span>
                          <span className="block text-[11px] text-slate-400">{sale.clientName}</span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {PAYMENT_METHOD_LABEL_MAP[sale.paymentMethod]}
                          {sale.installments && sale.installments >= 2 ? ` (${sale.installments}x)` : ''}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">{formatCurrencyBRL(fee.grossAmount)}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-500">{formatBRDecimal(fee.feePercent)}%</td>
                        <td className="py-3 px-3 text-right font-mono text-rose-500">
                          {fee.feeAmount > 0 ? `− ${formatCurrencyBRL(fee.feeAmount)}` : formatCurrencyBRL(0)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyBRL(fee.netAmount)}
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          {formatDateBR(fee.expectedSettlementDate)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NOVA / EDITAR DESPESA ==================== */}
      {isPayableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleSavePayable}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingPayable ? 'Editar Despesa' : 'Nova Conta a Pagar'}
              </h3>
              <button type="button" onClick={() => setIsPayableModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">{formError}</div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Descrição *</label>
              <input
                type="text"
                required
                value={formDesc}
                onChange={e => setFormDesc(e.target.value)}
                placeholder="Ex: Aluguel da loja"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden focus:border-app-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Categoria *</label>
                <select
                  value={formCategory}
                  onChange={e => setFormCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
                >
                  {payableCategories.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Valor (R$) *</label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={formAmount}
                  onChange={e => setFormAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                  onBlur={() => setFormAmount(formAmount ? formatBRDecimal(parseBRDecimal(formAmount)) : '')}
                  placeholder="0,00"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Vencimento *</label>
                <input
                  type="date"
                  required
                  value={formDueDate}
                  onChange={e => setFormDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono outline-hidden"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Recorrência</label>
                <select
                  value={formRecurrence}
                  onChange={e => setFormRecurrence(e.target.value as PayableRecurrence)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
                >
                  <option value="none">Única</option>
                  <option value="monthly">Mensal recorrente</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Fornecedor / Credor (opcional)
              </label>
              <input
                type="text"
                value={formSupplier}
                onChange={e => setFormSupplier(e.target.value)}
                placeholder="Ex: Imobiliária Central"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Observações (opcional)</label>
              <input
                type="text"
                value={formNotes}
                onChange={e => setFormNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsPayableModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-500 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-app-primary text-white font-bold cursor-pointer"
              >
                Salvar Despesa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: DAR BAIXA EM CONTA A PAGAR ==================== */}
      {payingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmPayPayable}
            className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-500" />
                Dar Baixa em Despesa
              </h3>
              <button type="button" onClick={() => setPayingTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800">
              <p className="font-bold text-slate-900 dark:text-white">{payingTarget.description}</p>
              <p className="font-mono font-black text-rose-500 text-base mt-0.5">
                {formatCurrencyBRL(payingTarget.amount)}
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Data do pagamento</label>
              <input
                type="date"
                required
                value={paidDateInput}
                onChange={e => setPaidDateInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Forma de pagamento</label>
              <select
                value={paidMethodInput}
                onChange={e => setPaidMethodInput(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              >
                <option value="pix">Pix</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="cartao_debito">Cartão de Débito</option>
                <option value="cartao_credito">Cartão de Crédito</option>
              </select>
            </div>

            {payingTarget.recurrence === 'monthly' && (
              <label className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={generateNextRecurring}
                  onChange={e => setGenerateNextRecurring(e.target.checked)}
                />
                <span>Gerar automaticamente o lançamento do próximo mês</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingTarget(null)}
                className="px-4 py-2 rounded-xl text-slate-500 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Confirmar Pagamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: GERENCIAR CATEGORIAS ==================== */}
      {isCategoriesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-app-primary" />
                Categorias de Despesas
              </h3>
              <button type="button" onClick={() => setIsCategoriesModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={e => setNewCategoryName(e.target.value)}
                placeholder="Nova categoria..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCategoryName.trim()) return;
                  addPayableCategory(newCategoryName);
                  setNewCategoryName('');
                }}
                className="px-4 py-2 rounded-xl bg-app-primary text-white font-bold cursor-pointer"
              >
                Adicionar
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {payableCategories.map(cat => (
                <div
                  key={cat}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  {editingCategoryName?.old === cat ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="text"
                        value={editingCategoryName.draft}
                        onChange={e => setEditingCategoryName({ old: cat, draft: e.target.value })}
                        className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-[#0E172E] border border-app-primary outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          renamePayableCategory(cat, editingCategoryName.draft);
                          setEditingCategoryName(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{cat}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingCategoryName({ old: cat, draft: cat })}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        {payableCategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePayableCategory(cat)}
                            className="p-1 text-red-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NOVO RECEBÍVEL MANUAL ==================== */}
      {isManualRecModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleSaveManualReceivable}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Novo Recebível Manual</h3>
              <button type="button" onClick={() => setIsManualRecModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {mRecError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">{mRecError}</div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Selecionar cliente cadastrado (opcional)
              </label>
              <select
                value={mRecClientId}
                onChange={e => {
                  const cid = e.target.value;
                  setMRecClientId(cid);
                  const found = clients.find(c => c.id === cid);
                  if (found) setMRecClientName(found.name);
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              >
                <option value="">Outro / digitar nome abaixo</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nome do cliente / pagador *</label>
              <input
                type="text"
                required
                value={mRecClientName}
                onChange={e => setMRecClientName(e.target.value)}
                placeholder="Ex: Juliana Mendes"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Valor (R$) *</label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={mRecAmount}
                  onChange={e => setMRecAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                  onBlur={() => setMRecAmount(mRecAmount ? formatBRDecimal(parseBRDecimal(mRecAmount)) : '')}
                  placeholder="0,00"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Vencimento *</label>
                <input
                  type="date"
                  required
                  value={mRecDueDate}
                  onChange={e => setMRecDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Origem</label>
              <input
                type="text"
                value={mRecOrigin}
                onChange={e => setMRecOrigin(e.target.value)}
                placeholder="Ex: Venda fora do PDV"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Descrição *</label>
              <input
                type="text"
                required
                value={mRecDesc}
                onChange={e => setMRecDesc(e.target.value)}
                placeholder="Ex: Encomenda pelo Instagram"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsManualRecModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-500 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Salvar Recebível
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: REGISTRAR RECEBIMENTO ==================== */}
      {(receivingManual || receivingClientId) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmReceive}
            className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Registrar Recebimento</h3>
                <p className="text-[11px] text-slate-400">{receivingClientLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReceivingManual(null);
                  setReceivingClientId(null);
                }}
                className="cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 flex justify-between">
              <span className="text-slate-500">Saldo em aberto:</span>
              <strong className="font-mono text-amber-500">{formatCurrencyBRL(receivingMax)}</strong>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Valor recebido (R$) *</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={receiveAmountInput}
                onChange={e => setReceiveAmountInput(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() => setReceiveAmountInput(receiveAmountInput ? formatBRDecimal(parseBRDecimal(receiveAmountInput)) : '')}
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Data</label>
                <input
                  type="date"
                  value={receiveDateInput}
                  onChange={e => setReceiveDateInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Forma</label>
                <select
                  value={receiveMethodInput}
                  onChange={e => setReceiveMethodInput(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
                >
                  <option value="pix">Pix</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao_debito">Débito</option>
                  <option value="cartao_credito">Crédito</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Observação (opcional)</label>
              <input
                type="text"
                value={receiveNoteInput}
                onChange={e => setReceiveNoteInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setReceivingManual(null);
                  setReceivingClientId(null);
                }}
                className="px-4 py-2 rounded-xl text-slate-500 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
