import React, { useMemo, useState } from 'react';
import {
  DollarSign,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  X,
  CreditCard,
  Calendar,
  FileSpreadsheet,
  Trash2,
} from 'lucide-react';
import { useRetailData, getClientFinancials } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { Client, ManualReceivable, PaymentMethod } from '../../types';
import { daysUntilYMD, formatCurrencyBRL, formatDateBR, getTodayYMD } from '../../lib/adminHelpers';
import { exportToCsv } from '../../lib/financeHelpers';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';

type ReceivableFilter = 'open' | 'overdue' | 'upcoming' | 'paid' | 'all';

function buildWhatsAppReminderUrl(client: Client, storeName: string): string | null {
  const digits = (client.phone || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;
  const fullNumber = digits.startsWith('55') ? digits : `55${digits}`;
  const fin = getClientFinancials(client);
  const dueText = client.paymentDueDate ? ` com vencimento em ${formatDateBR(client.paymentDueDate)}` : '';
  const msg = encodeURIComponent(
    `Olá ${client.name.split(' ')[0]}! Passando com carinho da loja ${storeName} para lembrar do seu saldo em aberto no crediário de ${formatCurrencyBRL(fin.remainingDebt)}${dueText}. Qualquer dúvida estamos à disposição!`
  );
  return `https://wa.me/${fullNumber}?text=${msg}`;
}

function formatDecimalBR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(2).replace('.', ',');
}

function parseDecimalBR(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export const ReceivablesView: React.FC = () => {
  const {
    clients,
    sales,
    manualReceivables,
    recordClientPayment,
    addClientDebt,
    addManualReceivable,
    receiveManualReceivable,
    deleteManualReceivable,
  } = useRetailData();
  const { currentTenant } = useAuth();

  const todayYMD = getTodayYMD();
  const [filter, setFilter] = useState<ReceivableFilter>('open');
  const [search, setSearch] = useState('');

  // Modal de Baixa (Recebimento)
  const [payClient, setPayClient] = useState<Client | null>(null);
  const [payManual, setPayManual] = useState<ManualReceivable | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('pix');
  const [payDescription, setPayDescription] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  // Modal de Novo Recebível Manual
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [mClientId, setMClientId] = useState('');
  const [mClientName, setMClientName] = useState('');
  const [mOrigin, setMOrigin] = useState('Venda fora do PDV');
  const [mDesc, setMDesc] = useState('');
  const [mAmount, setMAmount] = useState('');
  const [mDueDate, setMDueDate] = useState(todayYMD);
  const [mError, setMError] = useState<string | null>(null);

  // Modal de Novo Lançamento (A Receber)
  const [chargeClient, setChargeClient] = useState<Client | null>(null);
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDueDate, setChargeDueDate] = useState('');
  const [chargeDescription, setChargeDescription] = useState('');
  const [chargeError, setChargeError] = useState<string | null>(null);

  const latestSaleByClient = useMemo(() => {
    const map = new Map<string, string>();
    for (const sale of sales) {
      if (sale.clientId && sale.paymentMethod === 'crediario' && !map.has(sale.clientId)) {
        map.set(sale.clientId, sale.code || sale.id);
      }
    }
    return map;
  }, [sales]);

  const enriched = useMemo(() => {
    return clients
      .map(client => {
        const fin = getClientFinancials(client);
        const days = client.paymentDueDate ? daysUntilYMD(client.paymentDueDate) : null;
        const isOpen = fin.remainingDebt > 0;
        const isOverdue = isOpen && days !== null && days < 0;
        const isDueToday = isOpen && days === 0;
        const isUpcoming = isOpen && days !== null && days > 0;
        const isPaid = !isOpen && fin.totalPaid > 0;
        const saleOrigin = latestSaleByClient.get(client.id) || 'Lançamento manual';

        return {
          client,
          fin,
          days,
          isOpen,
          isOverdue,
          isDueToday,
          isUpcoming,
          isPaid,
          saleOrigin,
        };
      })
      .filter(item => item.isOpen || item.isPaid || item.fin.totalDebt > 0);
  }, [clients, latestSaleByClient]);

  const totals = useMemo(() => {
    return enriched.reduce(
      (acc, item) => {
        if (item.isOpen) {
          acc.totalOpen += item.fin.remainingDebt;
          acc.openCount += 1;
        }
        if (item.isOverdue) {
          acc.totalOverdue += item.fin.remainingDebt;
          acc.overdueCount += 1;
        }
        if (item.isUpcoming || item.isDueToday) {
          acc.totalUpcoming += item.fin.remainingDebt;
        }
        acc.totalReceived += item.fin.totalPaid;
        return acc;
      },
      {
        totalOpen: 0,
        openCount: 0,
        totalOverdue: 0,
        overdueCount: 0,
        totalUpcoming: 0,
        totalReceived: 0,
      }
    );
  }, [enriched]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(item => {
        if (filter === 'open' && !item.isOpen) return false;
        if (filter === 'overdue' && !item.isOverdue) return false;
        if (filter === 'upcoming' && !(item.isUpcoming || item.isDueToday)) return false;
        if (filter === 'paid' && !item.isPaid) return false;

        if (!q) return true;
        return (
          item.client.name.toLowerCase().includes(q) ||
          (item.client.phone || '').toLowerCase().includes(q) ||
          (item.client.email || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Vencidos primeiro, depois mais próximos do vencimento
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
        if (a.days !== null && b.days !== null) return a.days - b.days;
        return b.fin.remainingDebt - a.fin.remainingDebt;
      });
  }, [enriched, filter, search]);

  const openPayModal = (client: Client) => {
    const fin = getClientFinancials(client);
    setPayManual(null);
    setPayClient(client);
    setPayAmount(fin.remainingDebt > 0 ? formatDecimalBR(fin.remainingDebt) : '');
    setPayMethod('pix');
    setPayDescription('');
    setPayError(null);
  };

  const openPayManualModal = (rec: ManualReceivable) => {
    const remaining = Math.max(0, Number((rec.amount - rec.receivedAmount).toFixed(2)));
    setPayClient(null);
    setPayManual(rec);
    setPayAmount(remaining > 0 ? formatDecimalBR(remaining) : '');
    setPayMethod('pix');
    setPayDescription('');
    setPayError(null);
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseDecimalBR(payAmount);
    if (parsed <= 0) {
      setPayError('Informe um valor recebido maior que zero.');
      return;
    }
    if (payManual) {
      await receiveManualReceivable(payManual.id, {
        amount: parsed,
        date: todayYMD,
        method: payMethod,
        note: payDescription.trim() || `Recebimento via ${payMethod.toUpperCase()}`,
      });
      setPayManual(null);
      return;
    }
    if (!payClient) return;
    await recordClientPayment(payClient.id, parsed, {
      paymentMethod: payMethod,
      description: payDescription.trim() || `Recebimento via ${payMethod.toUpperCase()}`,
    });
    setPayClient(null);
  };

  const handleCreateManualReceivable = async (e: React.FormEvent) => {
    e.preventDefault();
    setMError(null);
    const chosen = clients.find(c => c.id === mClientId);
    const finalName = chosen?.name || mClientName.trim();
    const parsed = parseDecimalBR(mAmount);
    if (!finalName) {
      setMError('Informe ou selecione o cliente.');
      return;
    }
    if (!mDesc.trim()) {
      setMError('Informe a descrição.');
      return;
    }
    if (parsed <= 0) {
      setMError('Informe um valor maior que zero.');
      return;
    }
    await addManualReceivable({
      clientId: chosen?.id,
      clientName: finalName,
      description: mDesc.trim(),
      origin: mOrigin.trim() || 'Venda fora do PDV',
      amount: parsed,
      dueDate: mDueDate || todayYMD,
    });
    setIsManualModalOpen(false);
    setMClientId('');
    setMClientName('');
    setMDesc('');
    setMAmount('');
    setMOrigin('Venda fora do PDV');
  };

  const handleExportCsv = () => {
    const rows: (string | number)[][] = [
      ...filteredList.map(({ client, fin, isOpen, isOverdue, saleOrigin }) => [
        client.name,
        saleOrigin,
        client.paymentDueDate ? formatDateBR(client.paymentDueDate) : '',
        formatDecimalBR(fin.totalDebt),
        formatDecimalBR(fin.totalPaid),
        formatDecimalBR(fin.remainingDebt),
        isOverdue ? 'Vencido' : isOpen ? 'Em aberto' : 'Quitado',
      ]),
      ...manualReceivables.map(r => {
        const rem = Math.max(0, r.amount - r.receivedAmount);
        return [
          r.clientName,
          r.origin,
          formatDateBR(r.dueDate),
          formatDecimalBR(r.amount),
          formatDecimalBR(r.receivedAmount),
          formatDecimalBR(rem),
          rem <= 0 ? 'Quitado' : r.dueDate < todayYMD ? 'Vencido' : 'Em aberto',
        ];
      }),
    ];
    exportToCsv(
      `contas-a-receber-${todayYMD}.csv`,
      ['Cliente', 'Origem/Venda', 'Vencimento', 'Valor (R$)', 'Recebido (R$)', 'Saldo (R$)', 'Situação'],
      rows
    );
  };

  const openChargeModal = (client: Client) => {
    setChargeClient(client);
    setChargeAmount('');
    setChargeDueDate(client.paymentDueDate || '');
    setChargeDescription('');
    setChargeError(null);
  };

  const handleConfirmCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chargeClient) return;
    const parsed = parseDecimalBR(chargeAmount);
    if (parsed <= 0) {
      setChargeError('Informe um valor maior que zero.');
      return;
    }
    await addClientDebt(
      chargeClient.id,
      parsed,
      chargeDescription.trim() || 'Lançamento em contas a receber',
      chargeDueDate || undefined
    );
    setChargeClient(null);
  };

  const filterTabs: { id: ReceivableFilter; label: string; count: number }[] = [
    { id: 'open', label: 'Em Aberto', count: enriched.filter(i => i.isOpen).length },
    { id: 'overdue', label: 'Vencidos', count: enriched.filter(i => i.isOverdue).length },
    {
      id: 'upcoming',
      label: 'A Vencer',
      count: enriched.filter(i => i.isUpcoming || i.isDueToday).length,
    },
    { id: 'paid', label: 'Quitados', count: enriched.filter(i => i.isPaid).length },
    { id: 'all', label: 'Todos', count: enriched.length },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="p-5 sm:p-8 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#15234A] to-[#0B1225] text-white border border-app-primary/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-400/30">
            Contas a Receber
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-2">
            Recebimentos e Crediário da Loja
          </h1>
          <p className="text-xs text-slate-300 max-w-xl mt-1">
            Acompanhe valores em aberto, contas vencidas, dê baixa em pagamentos parciais ou totais e envie lembretes no WhatsApp.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-left md:text-right shrink-0">
          <span className="text-[10px] text-slate-300 uppercase tracking-wider block">
            Total em Aberto
          </span>
          <span className="text-2xl font-black font-mono tabular-nums text-amber-400">
            {formatCurrencyBRL(totals.totalOpen)}
          </span>
          <span className="text-[11px] text-slate-300 block">
            {totals.openCount} {totals.openCount === 1 ? 'cliente com saldo' : 'clientes com saldo'}
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Em Aberto
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-amber-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(totals.totalOpen)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {totals.openCount} {totals.openCount === 1 ? 'conta ativa' : 'contas ativas'}
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Vencidos
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-rose-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(totals.totalOverdue)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {totals.overdueCount} {totals.overdueCount === 1 ? 'em atraso' : 'em atraso'}
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            A Vencer / Hoje
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-sky-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(totals.totalUpcoming)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Com data agendada
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Já Recebido
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(totals.totalReceived)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Baixas registradas
          </span>
        </div>
      </div>

      {/* Filtros e Busca */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Buscar cliente por nome, telefone ou e-mail..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {filterTabs.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  filter === tab.id
                    ? 'bg-app-primary text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar Excel/CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMError(null);
              setIsManualModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Recebível Manual</span>
          </button>
        </div>
      </div>

      {/* Tabela (Desktop) + Cards (Mobile) de Contas a Receber */}
      <div className="hidden md:block bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4">Cliente</th>
                <th className="py-3.5 px-3">Venda</th>
                <th className="py-3.5 px-3">Vencimento</th>
                <th className="py-3.5 px-3 text-right">Valor</th>
                <th className="py-3.5 px-3 text-right">Recebido</th>
                <th className="py-3.5 px-3 text-right">Saldo</th>
                <th className="py-3.5 px-3">Situação</th>
                <th className="py-3.5 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-6 text-center">
                    <DollarSign className="w-9 h-9 text-slate-400 mx-auto opacity-45 mb-2" />
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      Nenhuma conta a receber neste filtro ainda
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                      Ao realizar uma venda no <strong>Crediário</strong> pelo PDV ou lançar um saldo na ficha do cliente, a linha aparecerá aqui com o botão <strong>Registrar recebimento</strong> (baixa total ou parcial).
                    </p>
                  </td>
                </tr>
              ) : (
                filteredList.map(({ client, fin, days, isOpen, isOverdue, isDueToday, saleOrigin }) => {
                  const waUrl = isOpen
                    ? buildWhatsAppReminderUrl(client, currentTenant?.name || 'nossa loja')
                    : null;

                  return (
                    <tr
                      key={client.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition"
                    >
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{client.name}</div>
                          {client.phone && (
                            <div className="text-[11px] font-mono text-slate-400">{client.phone}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {saleOrigin}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {client.paymentDueDate ? formatDateBR(client.paymentDueDate) : '—'}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatCurrencyBRL(fin.totalDebt)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {formatCurrencyBRL(fin.totalPaid)}
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right font-mono font-extrabold tabular-nums whitespace-nowrap ${
                            isOpen ? 'text-amber-500' : 'text-emerald-500'
                          }`}
                        >
                          {formatCurrencyBRL(fin.remainingDebt)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {isOverdue ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" />
                              Vencido ({Math.abs(days || 0)}d)
                            </span>
                          ) : isDueToday ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              <Clock className="w-3 h-3" />
                              Vence hoje
                            </span>
                          ) : isOpen ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                              <Clock className="w-3 h-3" />
                              Em aberto
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Quitado
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            {isOpen && (
                              <button
                                type="button"
                                onClick={() => openPayModal(client)}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Registrar recebimento</span>
                              </button>
                            )}
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Cobrar no WhatsApp"
                                className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openChargeModal(client)}
                              title="Lançar novo débito"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards Mobile */}
      <div className="md:hidden space-y-3">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl space-y-2">
            <DollarSign className="w-9 h-9 text-slate-400 mx-auto opacity-45" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Nenhuma conta a receber neste filtro
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Vendas no crediário aparecerão aqui com botão Registrar recebimento.
            </p>
          </div>
        ) : null}
            {filteredList.map(({ client, fin, days, isOpen, isOverdue, isDueToday, saleOrigin }) => {
              const waUrl = isOpen
                ? buildWhatsAppReminderUrl(client, currentTenant?.name || 'nossa loja')
                : null;

              return (
                <div
                  key={client.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {client.name}
                      </h3>

                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          Vencido há {Math.abs(days || 0)} dia(s)
                        </span>
                      )}

                      {isDueToday && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                          <Clock className="w-3 h-3" />
                          Vence hoje
                        </span>
                      )}

                      {!isOpen && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Quitado
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{saleOrigin}</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        Venc.: <strong>{formatDateBR(client.paymentDueDate)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-left">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Valor</span>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                        {formatCurrencyBRL(fin.totalDebt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Recebido</span>
                      <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatCurrencyBRL(fin.totalPaid)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Saldo</span>
                      <span
                        className={`text-sm font-mono font-black tabular-nums ${
                          isOpen ? 'text-amber-500' : 'text-emerald-500'
                        }`}
                      >
                        {formatCurrencyBRL(fin.remainingDebt)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openChargeModal(client)}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Novo Débito</span>
                    </button>

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center gap-1.5"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>Cobrar</span>
                      </a>
                    )}

                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => openPayModal(client)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Registrar recebimento</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

      {/* Recebíveis Manuais (Vendas fora do PDV / outros) */}
      {manualReceivables.length > 0 && (
        <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              Recebíveis Manuais ({manualReceivables.length})
            </h3>
            <span className="text-[11px] text-slate-400">Vendas fora do PDV e avulsos</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#080B14] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-3">Origem / Descrição</th>
                  <th className="py-3 px-3">Vencimento</th>
                  <th className="py-3 px-3 text-right">Valor</th>
                  <th className="py-3 px-3 text-right">Recebido</th>
                  <th className="py-3 px-3 text-right">Saldo</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {manualReceivables.map(rec => {
                  const rem = Math.max(0, Number((rec.amount - rec.receivedAmount).toFixed(2)));
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{rec.clientName}</td>
                      <td className="py-3 px-3">
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold mr-1.5">
                          {rec.origin}
                        </span>
                        <span className="text-slate-500 dark:text-slate-300">{rec.description}</span>
                      </td>
                      <td className="py-3 px-3 font-mono whitespace-nowrap">{formatDateBR(rec.dueDate)}</td>
                      <td className="py-3 px-3 text-right font-mono">{formatCurrencyBRL(rec.amount)}</td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyBRL(rec.receivedAmount)}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono font-extrabold ${rem > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
                        {formatCurrencyBRL(rem)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {rem > 0 && (
                            <button
                              type="button"
                              onClick={() => openPayManualModal(rec)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Registrar recebimento
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteManualReceivable(rec.id)}
                            className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Dar Baixa */}
      {(payClient || payManual) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Registrar Recebimento
                </h3>
                <p className="text-[11px] text-slate-400">
                  {payManual ? payManual.clientName : payClient?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPayClient(null);
                  setPayManual(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {payError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">
                {payError}
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex justify-between">
              <span className="text-slate-500">Saldo em aberto:</span>
              <strong className="font-mono text-amber-500">
                {formatCurrencyBRL(
                  payManual
                    ? Math.max(0, payManual.amount - payManual.receivedAmount)
                    : getClientFinancials(payClient!).remainingDebt
                )}
              </strong>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">
                  Valor recebido (R$) *
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const bal = payManual
                        ? Math.max(0, payManual.amount - payManual.receivedAmount)
                        : getClientFinancials(payClient!).remainingDebt;
                      setPayAmount(formatDecimalBR(bal * 0.5));
                    }}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const bal = payManual
                        ? Math.max(0, payManual.amount - payManual.receivedAmount)
                        : getClientFinancials(payClient!).remainingDebt;
                      setPayAmount(formatDecimalBR(bal));
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-500/15 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer"
                  >
                    Quitar tudo
                  </button>
                </div>
              </div>
              <input
                type="text"
                inputMode="decimal"
                required
                value={payAmount}
                onChange={e => setPayAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() =>
                  setPayAmount(payAmount ? formatDecimalBR(parseDecimalBR(payAmount)) : '')
                }
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold outline-hidden focus:border-app-primary"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Forma de pagamento
              </label>
              <select
                value={payMethod}
                onChange={e => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden focus:border-app-primary"
              >
                <option value="pix">Pix</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="cartao_debito">Cartão de Débito</option>
                <option value="cartao_credito">Cartão de Crédito</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={payDescription}
                onChange={e => setPayDescription(e.target.value)}
                placeholder="Ex: Pagamento parcial via Pix"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden focus:border-app-primary"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayClient(null)}
                className="px-4 py-2 rounded-xl font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Confirmar Baixa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Novo Débito */}
      {chargeClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmCharge}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Lançar Novo Débito
                </h3>
                <p className="text-[11px] text-slate-400">{chargeClient.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setChargeClient(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {chargeError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">
                {chargeError}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Valor (R$) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={chargeAmount}
                onChange={e => setChargeAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() =>
                  setChargeAmount(
                    chargeAmount ? formatDecimalBR(parseDecimalBR(chargeAmount)) : ''
                  )
                }
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold outline-hidden focus:border-app-primary"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Data de vencimento (opcional)
              </label>
              <input
                type="date"
                value={chargeDueDate}
                onChange={e => setChargeDueDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono outline-hidden focus:border-app-primary"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Descrição (opcional)
              </label>
              <input
                type="text"
                value={chargeDescription}
                onChange={e => setChargeDescription(e.target.value)}
                placeholder="Ex: Compra a prazo na loja"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden focus:border-app-primary"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setChargeClient(null)}
                className="px-4 py-2 rounded-xl font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white font-bold cursor-pointer"
              >
                Salvar Lançamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Novo Recebível Manual */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleCreateManualReceivable}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Novo Recebível Manual
              </h3>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">
                {mError}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cliente cadastrado (opcional)
              </label>
              <select
                value={mClientId}
                onChange={e => {
                  const id = e.target.value;
                  setMClientId(id);
                  const found = clients.find(c => c.id === id);
                  if (found) setMClientName(found.name);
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
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome do cliente / pagador *
              </label>
              <input
                type="text"
                required
                value={mClientName}
                onChange={e => setMClientName(e.target.value)}
                placeholder="Ex: Juliana Mendes"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Valor (R$) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={mAmount}
                  onChange={e => setMAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                  onBlur={() => setMAmount(mAmount ? formatDecimalBR(parseDecimalBR(mAmount)) : '')}
                  placeholder="0,00"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Vencimento *
                </label>
                <input
                  type="date"
                  required
                  value={mDueDate}
                  onChange={e => setMDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Origem
              </label>
              <input
                type="text"
                value={mOrigin}
                onChange={e => setMOrigin(e.target.value)}
                placeholder="Ex: Venda fora do PDV"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Descrição *
              </label>
              <input
                type="text"
                required
                value={mDesc}
                onChange={e => setMDesc(e.target.value)}
                placeholder="Ex: Venda feita pelo WhatsApp"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="px-4 py-2 rounded-xl font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
    </div>
  );
};
