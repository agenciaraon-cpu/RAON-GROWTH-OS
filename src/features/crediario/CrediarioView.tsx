import React, { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  X,
  CreditCard,
  Calendar,
  Wallet,
  Users,
} from 'lucide-react';
import { useRetailData, getClientFinancials } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { Client, PaymentMethod } from '../../types';
import { daysUntilYMD, formatCurrencyBRL, formatDateBR } from '../../lib/adminHelpers';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';

type CrediarioFilter = 'open' | 'overdue' | 'paid' | 'all';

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

function buildWhatsAppChargeUrl(client: Client, storeName: string): string | null {
  const digits = (client.phone || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;
  const fullNumber = digits.startsWith('55') ? digits : `55${digits}`;
  const fin = getClientFinancials(client);
  const dueText = client.paymentDueDate
    ? ` (vencimento em ${formatDateBR(client.paymentDueDate)})`
    : '';
  const msg = encodeURIComponent(
    `Olá ${client.name.split(' ')[0]}! Aqui é da loja ${storeName}. Passando para lembrar do seu saldo no crediário no valor de ${formatCurrencyBRL(fin.remainingDebt)}${dueText}. Qualquer dúvida estamos à disposição!`
  );
  return `https://wa.me/${fullNumber}?text=${msg}`;
}

export const CrediarioView: React.FC = () => {
  const { clients, recordClientPayment, addClientDebt } = useRetailData();
  const { currentTenant } = useAuth();

  const [filter, setFilter] = useState<CrediarioFilter>('open');
  const [search, setSearch] = useState('');

  // Modal: Dar Baixa
  const [payClient, setPayClient] = useState<Client | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('pix');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  // Modal: Novo Lançamento no Crediário
  const [debtClient, setDebtClient] = useState<Client | null>(null);
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDueDate, setDebtDueDate] = useState('');
  const [debtNote, setDebtNote] = useState('');
  const [debtError, setDebtError] = useState<string | null>(null);

  const enriched = useMemo(() => {
    return clients
      .map(client => {
        const fin = getClientFinancials(client);
        const days = client.paymentDueDate ? daysUntilYMD(client.paymentDueDate) : null;
        const limit = Number(client.creditLimit || 0);
        const limitUsedPercent =
          limit > 0 ? Math.min(100, Math.round((fin.remainingDebt / limit) * 100)) : 0;
        const availableLimit = limit > 0 ? Math.max(0, limit - fin.remainingDebt) : 0;

        const isOpen = fin.remainingDebt > 0;
        const isOverdue = isOpen && days !== null && days < 0;
        const isDueToday = isOpen && days === 0;
        const isPaid = !isOpen && fin.totalPaid > 0;
        const hasCrediarioHistory = isOpen || isPaid || fin.totalDebt > 0 || limit > 0;

        return {
          client,
          fin,
          days,
          limit,
          limitUsedPercent,
          availableLimit,
          isOpen,
          isOverdue,
          isDueToday,
          isPaid,
          hasCrediarioHistory,
        };
      })
      .filter(item => item.hasCrediarioHistory);
  }, [clients]);

  const kpis = useMemo(() => {
    return enriched.reduce(
      (acc, item) => {
        if (item.isOpen) {
          acc.openClients += 1;
          acc.totalOpen += item.fin.remainingDebt;
        }
        if (item.isOverdue) {
          acc.overdueClients += 1;
          acc.totalOverdue += item.fin.remainingDebt;
        }
        if (item.limit > 0) {
          acc.totalAvailableLimit += item.availableLimit;
        }
        return acc;
      },
      {
        openClients: 0,
        totalOpen: 0,
        overdueClients: 0,
        totalOverdue: 0,
        totalAvailableLimit: 0,
      }
    );
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(item => {
        if (filter === 'open' && !item.isOpen) return false;
        if (filter === 'overdue' && !item.isOverdue) return false;
        if (filter === 'paid' && !item.isPaid) return false;
        if (!q) return true;
        return (
          item.client.name.toLowerCase().includes(q) ||
          (item.client.phone || '').toLowerCase().includes(q) ||
          (item.client.cpf || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
        return b.fin.remainingDebt - a.fin.remainingDebt;
      });
  }, [enriched, filter, search]);

  const openPayModal = (client: Client) => {
    const fin = getClientFinancials(client);
    setPayClient(client);
    setPayAmount(fin.remainingDebt > 0 ? formatDecimalBR(fin.remainingDebt) : '');
    setPayMethod('pix');
    setPayNote('');
    setPayError(null);
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payClient) return;
    const parsed = parseDecimalBR(payAmount);
    if (parsed <= 0) {
      setPayError('Informe um valor pago maior que zero.');
      return;
    }
    await recordClientPayment(payClient.id, parsed, {
      paymentMethod: payMethod,
      description: payNote.trim() || `Baixa no crediário via ${payMethod.toUpperCase()}`,
    });
    setPayClient(null);
  };

  const openDebtModal = (client: Client) => {
    setDebtClient(client);
    setDebtAmount('');
    setDebtDueDate(client.paymentDueDate || '');
    setDebtNote('');
    setDebtError(null);
  };

  const handleConfirmDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtClient) return;
    const parsed = parseDecimalBR(debtAmount);
    if (parsed <= 0) {
      setDebtError('Informe um valor maior que zero.');
      return;
    }
    await addClientDebt(
      debtClient.id,
      parsed,
      debtNote.trim() || 'Compra no crediário',
      debtDueDate || undefined
    );
    setDebtClient(null);
  };

  const tabs: { id: CrediarioFilter; label: string; count: number }[] = [
    { id: 'open', label: 'Devedores', count: enriched.filter(i => i.isOpen).length },
    { id: 'overdue', label: 'Em Atraso', count: enriched.filter(i => i.isOverdue).length },
    { id: 'paid', label: 'Em Dia / Quitados', count: enriched.filter(i => i.isPaid).length },
    { id: 'all', label: 'Todos', count: enriched.length },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Wallet className="w-3.5 h-3.5" />
            <span>Carteira de Crediário</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Crediário da Loja
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
            Controle os clientes com saldo devedor, limite disponível, vencimentos, cobranças pelo WhatsApp e registro de baixas.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-left md:text-right shrink-0">
          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider block">
            Saldo a Receber
          </span>
          <span className="text-2xl font-black font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {formatCurrencyBRL(kpis.totalOpen)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            {kpis.openClients} {kpis.openClients === 1 ? 'cliente devedor' : 'clientes devedores'}
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <Users className="w-3 h-3" /> Clientes no Crediário
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-1">
            {kpis.openClients}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">Com saldo em aberto</span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Total em Aberto
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-amber-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(kpis.totalOpen)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">Valor pendente</span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Em Atraso
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-rose-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(kpis.totalOverdue)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {kpis.overdueClients} {kpis.overdueClients === 1 ? 'cliente vencido' : 'clientes vencidos'}
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Limite Disponível
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-500 font-mono tabular-nums mt-1">
            {formatCurrencyBRL(kpis.totalAvailableLimit)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">Soma dos limites livres</span>
        </div>
      </div>

      {/* Busca e Filtros */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar cliente por nome, WhatsApp ou CPF..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {tabs.map(tab => (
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

      {/* Lista de Clientes no Crediário */}
      {filtered.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3">
          <Wallet className="w-10 h-10 text-slate-400 mx-auto opacity-50" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Nenhum cliente encontrado neste filtro de crediário
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            As vendas feitas na forma de pagamento <strong>Crediário</strong> no PDV e os saldos lançados na ficha do cliente aparecem automaticamente aqui com as ações:
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              Cobrança no WhatsApp
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              Dar Baixa (parcial/total)
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              Novo Lançamento
            </span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map(
            ({ client, fin, days, limit, limitUsedPercent, availableLimit, isOpen, isOverdue, isDueToday }) => {
              const waUrl = isOpen
                ? buildWhatsAppChargeUrl(client, currentTenant?.name || 'nossa loja')
                : null;

              return (
                <div
                  key={client.id}
                  className="p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {client.name}
                        </h3>
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" />
                            Vencido ({Math.abs(days || 0)}d)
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
                        {client.phone && <span className="font-mono">{client.phone}</span>}
                        {client.paymentDueDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Venc.: <strong>{formatDateBR(client.paymentDueDate)}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-slate-400 uppercase block">Saldo Devedor</span>
                      <span
                        className={`text-base font-black font-mono tabular-nums ${
                          isOpen ? (isOverdue ? 'text-rose-500' : 'text-amber-500') : 'text-emerald-500'
                        }`}
                      >
                        {formatCurrencyBRL(fin.remainingDebt)}
                      </span>
                    </div>
                  </div>

                  {/* Resumo financeiro */}
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-100 dark:border-slate-800/80 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Total Compras</span>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatCurrencyBRL(fin.totalDebt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Pago</span>
                      <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatCurrencyBRL(fin.totalPaid)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Limite Livre</span>
                      <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                        {limit > 0 ? formatCurrencyBRL(availableLimit) : 'Sem limite'}
                      </span>
                    </div>
                  </div>

                  {limit > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-slate-400">
                        <span>Uso do limite ({formatCurrencyBRL(limit)})</span>
                        <span className="font-mono font-bold">{limitUsedPercent}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            limitUsedPercent >= 90
                              ? 'bg-rose-500'
                              : limitUsedPercent >= 70
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${limitUsedPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Ações */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openDebtModal(client)}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Novo Lançamento</span>
                    </button>

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center gap-1.5"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>Cobrar</span>
                      </a>
                    )}

                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => openPayModal(client)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Dar Baixa</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}

      {/* Modal: Dar Baixa */}
      {payClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Dar Baixa no Crediário
                </h3>
                <p className="text-[11px] text-slate-400">{payClient.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayClient(null)}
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

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-500">Saldo atual em aberto:</span>
              <strong className="font-mono text-amber-500">
                {formatCurrencyBRL(getClientFinancials(payClient).remainingDebt)}
              </strong>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Valor pago (R$) *
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPayAmount(
                        formatDecimalBR(getClientFinancials(payClient).remainingDebt * 0.5)
                      )
                    }
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPayAmount(formatDecimalBR(getClientFinancials(payClient).remainingDebt))
                    }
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
                placeholder="0,00"
                value={payAmount}
                onChange={e => setPayAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() => setPayAmount(payAmount ? formatDecimalBR(parseDecimalBR(payAmount)) : '')}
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
                value={payNote}
                onChange={e => setPayNote(e.target.value)}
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

      {/* Modal: Novo Lançamento */}
      {debtClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmDebt}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Novo Lançamento no Crediário
                </h3>
                <p className="text-[11px] text-slate-400">{debtClient.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDebtClient(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {debtError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">
                {debtError}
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
                placeholder="0,00"
                value={debtAmount}
                onChange={e => setDebtAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() =>
                  setDebtAmount(debtAmount ? formatDecimalBR(parseDecimalBR(debtAmount)) : '')
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono font-bold outline-hidden focus:border-app-primary"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Data de vencimento (opcional)
              </label>
              <input
                type="date"
                value={debtDueDate}
                onChange={e => setDebtDueDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono outline-hidden focus:border-app-primary"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Descrição (opcional)
              </label>
              <input
                type="text"
                value={debtNote}
                onChange={e => setDebtNote(e.target.value)}
                placeholder="Ex: Compra a prazo na loja"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden focus:border-app-primary"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDebtClient(null)}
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
    </div>
  );
};
