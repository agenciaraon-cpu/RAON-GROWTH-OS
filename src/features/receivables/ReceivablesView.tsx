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
} from 'lucide-react';
import { useRetailData, getClientFinancials } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { Client, PaymentMethod } from '../../types';
import { daysUntilYMD, formatCurrencyBRL, formatDateBR } from '../../lib/adminHelpers';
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

export const ReceivablesView: React.FC = () => {
  const { clients, recordClientPayment, addClientDebt } = useRetailData();
  const { currentTenant } = useAuth();

  const [filter, setFilter] = useState<ReceivableFilter>('open');
  const [search, setSearch] = useState('');

  // Modal de Baixa (Recebimento)
  const [payClient, setPayClient] = useState<Client | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('pix');
  const [payDescription, setPayDescription] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  // Modal de Novo Lançamento (A Receber)
  const [chargeClient, setChargeClient] = useState<Client | null>(null);
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDueDate, setChargeDueDate] = useState('');
  const [chargeDescription, setChargeDescription] = useState('');
  const [chargeError, setChargeError] = useState<string | null>(null);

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

        return {
          client,
          fin,
          days,
          isOpen,
          isOverdue,
          isDueToday,
          isUpcoming,
          isPaid,
        };
      })
      .filter(item => item.isOpen || item.isPaid || item.fin.totalDebt > 0);
  }, [clients]);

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
    setPayClient(client);
    setPayAmount(fin.remainingDebt > 0 ? fin.remainingDebt.toFixed(2) : '');
    setPayMethod('pix');
    setPayDescription('');
    setPayError(null);
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payClient) return;
    const parsed = parseFloat(payAmount.replace(',', '.'));
    if (!parsed || parsed <= 0) {
      setPayError('Informe um valor recebido maior que zero.');
      return;
    }
    await recordClientPayment(payClient.id, parsed, {
      paymentMethod: payMethod,
      description: payDescription.trim() || `Recebimento via ${payMethod.toUpperCase()}`,
    });
    setPayClient(null);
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
    const parsed = parseFloat(chargeAmount.replace(',', '.'));
    if (!parsed || parsed <= 0) {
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
      </div>

      {/* Lista de Contas a Receber */}
      {filteredList.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3">
          <DollarSign className="w-10 h-10 text-slate-400 mx-auto opacity-50" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Nenhuma conta encontrada neste filtro
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Quando você realizar uma venda no crediário pelo PDV ou cadastrar um saldo em aberto na ficha do cliente, ele aparecerá automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map(({ client, fin, days, isOpen, isOverdue, isDueToday }) => {
            const waUrl = isOpen
              ? buildWhatsAppReminderUrl(client, currentTenant?.name || 'nossa loja')
              : null;

            return (
              <div
                key={client.id}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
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

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {client.phone && <span className="font-mono">{client.phone}</span>}
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        Vencimento: <strong>{formatDateBR(client.paymentDueDate)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 sm:gap-5 text-left md:text-right shrink-0">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Total</span>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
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
                      <span className="text-[10px] text-slate-400 block uppercase">Em Aberto</span>
                      <span
                        className={`text-sm font-mono font-black tabular-nums ${
                          isOpen ? 'text-amber-500' : 'text-emerald-500'
                        }`}
                      >
                        {formatCurrencyBRL(fin.remainingDebt)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Barra de progresso */}
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isOpen ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${fin.paidPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>{fin.paidPercent}% recebido</span>
                    <span>
                      {isOpen
                        ? `Falta receber ${formatCurrencyBRL(fin.remainingDebt)}`
                        : 'Saldo totalmente quitado'}
                    </span>
                  </div>
                </div>

                {/* Ações */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openChargeModal(client)}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo Débito</span>
                  </button>

                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center gap-1.5"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5" />
                      <span>Cobrar no WhatsApp</span>
                    </a>
                  )}

                  {isOpen && (
                    <button
                      type="button"
                      onClick={() => openPayModal(client)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Dar Baixa</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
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
                  Registrar Recebimento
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

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex justify-between">
              <span className="text-slate-500">Saldo em aberto:</span>
              <strong className="font-mono text-amber-500">
                {formatCurrencyBRL(getClientFinancials(payClient).remainingDebt)}
              </strong>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Valor recebido (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={payAmount}
                onChange={e => setPayAmount(e.target.value)}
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
                <option value="debito">Cartão de Débito</option>
                <option value="credito">Cartão de Crédito</option>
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
                type="number"
                step="0.01"
                min="0.01"
                required
                value={chargeAmount}
                onChange={e => setChargeAmount(e.target.value)}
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
    </div>
  );
};
