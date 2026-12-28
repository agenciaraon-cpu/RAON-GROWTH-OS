import React, { useMemo, useState } from 'react';
import {
  Plus,
  DollarSign,
  TrendingUp,
  Clock,
  AlertCircle,
  CheckCircle2,
  Trash2,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  AdminFinancialMethod,
  AdminFinancialStatus,
  AdminFinancialType,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_MONTHLY_FEE,
  FINANCIAL_METHOD_LABELS,
  FINANCIAL_STATUS_LABELS,
  FINANCIAL_TYPE_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  getClientHealth,
  getTodayYMD,
} from '../../lib/adminHelpers';

export const AdminFinanceView: React.FC = () => {
  const {
    managedStores,
    adminFinancialEntries,
    adminSettings,
    adminAddFinancialEntry,
    adminMarkFinancialEntryPaid,
    adminCancelFinancialEntry,
    adminDeleteFinancialEntry,
  } = useAuth();

  const [statusFilter, setStatusFilter] = useState<'all' | AdminFinancialStatus>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Manual entry form state
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [customOwnerName, setCustomOwnerName] = useState('');
  const [customStoreName, setCustomStoreName] = useState('');
  const [type, setType] = useState<AdminFinancialType>('payment');
  const formatFeeBR = (val: number) => (Number.isFinite(val) ? val : DEFAULT_MONTHLY_FEE).toFixed(2).replace('.', ',');
  const parseFeeBR = (raw: string) => {
    const clean = raw.replace(/[^\d.,]/g, '').trim();
    if (!clean) return 0;
    const norm = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
    const num = Number(norm);
    return Number.isFinite(num) ? Math.max(0, num) : 0;
  };
  const [amount, setAmount] = useState(formatFeeBR(adminSettings.defaultMonthlyFee || DEFAULT_MONTHLY_FEE));
  const [method, setMethod] = useState<AdminFinancialMethod>('pix');
  const [status, setStatus] = useState<AdminFinancialStatus>('paid');
  const [referenceDate, setReferenceDate] = useState(getTodayYMD());
  const [notes, setNotes] = useState('');

  const metrics = useMemo(() => {
    const currentMonthPrefix = getTodayYMD().slice(0, 7);

    const receivedMonth = adminFinancialEntries
      .filter(e => e.status === 'paid' && (e.referenceDate || '').startsWith(currentMonthPrefix))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const totalHistorical = adminFinancialEntries
      .filter(e => e.status === 'paid')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const pendingLedger = adminFinancialEntries
      .filter(e => e.status === 'pending')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const payingActive = managedStores.filter(
      s => !s.isBlocked && !s.isPaymentExempt && s.paymentStatus === 'confirmed'
    );
    const mrr = payingActive.reduce(
      (sum, s) => sum + (s.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE),
      0
    );

    const overdueClients = managedStores.filter(s => {
      const h = getClientHealth(s);
      return h.status === 'overdue';
    });
    const overdueAmount = overdueClients.reduce(
      (sum, s) => sum + (s.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE),
      0
    );

    // Last 6 months revenue chart
    const now = new Date();
    const monthlySeries: { key: string; label: string; value: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      const value = adminFinancialEntries
        .filter(e => e.status === 'paid' && (e.referenceDate || '').startsWith(key))
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      monthlySeries.push({ key, label, value });
    }
    const maxMonthly = Math.max(1, ...monthlySeries.map(m => m.value));

    return {
      receivedMonth,
      totalHistorical,
      pendingLedger,
      mrr,
      overdueAmount,
      overdueCount: overdueClients.length,
      monthlySeries,
      maxMonthly,
    };
  }, [managedStores, adminFinancialEntries, adminSettings.defaultMonthlyFee]);

  const filteredEntries = useMemo(() => {
    if (statusFilter === 'all') return adminFinancialEntries;
    return adminFinancialEntries.filter(e => e.status === statusFilter);
  }, [adminFinancialEntries, statusFilter]);

  const handleSubmitEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = managedStores.find(s => s.tenant.id === selectedTenantId);
    const ownerName = matched ? matched.ownerName : customOwnerName.trim() || 'Cliente avulso';
    const storeName = matched ? matched.tenant.name : customStoreName.trim() || '—';
    const ownerEmail = matched ? matched.ownerEmail : '';

    adminAddFinancialEntry({
      tenantId: matched?.tenant.id,
      ownerName,
      storeName,
      ownerEmail,
      type,
      amount: parseFeeBR(amount),
      method,
      status,
      referenceDate: referenceDate || getTodayYMD(),
      notes: notes.trim() || undefined,
    });

    setIsModalOpen(false);
    setSelectedTenantId('');
    setCustomOwnerName('');
    setCustomStoreName('');
    setNotes('');
    setAmount(formatFeeBR(adminSettings.defaultMonthlyFee || DEFAULT_MONTHLY_FEE));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Financeiro da Plataforma
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Receita mensal recorrente (MRR), pagamentos confirmados, cobranças em aberto e atrasos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer transition"
        >
          <Plus className="w-4 h-4" />
          <span>Lançar Pagamento</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Recebido no Mês
            </span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
            {formatCurrencyBRL(metrics.receivedMonth)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            Histórico: {formatCurrencyBRL(metrics.totalHistorical)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              MRR Previsto
            </span>
            <TrendingUp className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrencyBRL(metrics.mrr)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Base recorrente mensal ativa
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Em Aberto
            </span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
            {formatCurrencyBRL(metrics.pendingLedger)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Lançamentos pendentes
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Em Atraso
            </span>
            <AlertCircle className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-2xl font-extrabold text-red-600 dark:text-red-400 font-mono tabular-nums">
            {formatCurrencyBRL(metrics.overdueAmount)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {metrics.overdueCount} assinatura{metrics.overdueCount === 1 ? '' : 's'} vencida{metrics.overdueCount === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* 6-Month Revenue Bar Chart */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Evolução de Receita (6 meses)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Soma de mensalidades e renovações confirmadas por mês
            </p>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-36 pt-4">
          {metrics.monthlySeries.map(m => {
            const pct = m.value > 0 ? Math.max(10, Math.round((m.value / metrics.maxMonthly) * 100)) : 4;
            return (
              <div key={m.key} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {m.value > 0 ? formatCurrencyBRL(m.value) : '—'}
                </span>
                <div className="w-full max-w-[44px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-500 ${
                      m.value > 0 ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                  {m.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Histórico de Lançamentos
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'paid', label: 'Recebidos' },
                { id: 'pending', label: 'Em aberto' },
              ] as const
            ).map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                  statusFilter === t.id
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum lançamento financeiro registrado ainda. Renovações de clientes e pagamentos manuais aparecerão aqui.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Cliente / Loja</th>
                  <th className="py-3 px-4">Tipo / Método</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredEntries.map(entry => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatDateBR(entry.referenceDate)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 dark:text-white">{entry.ownerName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.storeName}
                        {entry.notes ? ` • ${entry.notes}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{FINANCIAL_TYPE_LABELS[entry.type] || entry.type}</span>
                      <span className="text-slate-400 ml-1">
                        ({FINANCIAL_METHOD_LABELS[entry.method] || entry.method})
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          entry.status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                            : entry.status === 'pending'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
                            : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/25'
                        }`}
                      >
                        {FINANCIAL_STATUS_LABELS[entry.status] || entry.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {entry.amount === 0 ? 'Cortesia' : formatCurrencyBRL(entry.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {entry.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => adminMarkFinancialEntryPaid(entry.id)}
                            title="Marcar como recebido"
                            className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {entry.status === 'paid' && entry.amount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTargetId(entry.id);
                              setCancelReason('');
                            }}
                            title="Estornar / Cancelar pagamento (estorna comissão vinculada)"
                            className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-slate-950 transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => adminDeleteFinancialEntry(entry.id)}
                          title="Excluir lançamento"
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Manual Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Novo Lançamento Financeiro
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEntry} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cliente vinculado (opcional)
                </label>
                <select
                  value={selectedTenantId}
                  onChange={e => setSelectedTenantId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                >
                  <option value="">Selecionar cliente ou informar manualmente...</option>
                  {managedStores.map(s => (
                    <option key={s.tenant.id} value={s.tenant.id}>
                      {s.ownerName} — {s.tenant.name}
                    </option>
                  ))}
                </select>
              </div>

              {!selectedTenantId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nome
                    </label>
                    <input
                      type="text"
                      required
                      value={customOwnerName}
                      onChange={e => setCustomOwnerName(e.target.value)}
                      placeholder="Ex: João Silva"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Loja / Descrição
                    </label>
                    <input
                      type="text"
                      value={customStoreName}
                      onChange={e => setCustomStoreName(e.target.value)}
                      placeholder="Ex: Loja Central"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Tipo</label>
                  <select
                    value={type}
                    onChange={e => setType(e.target.value as AdminFinancialType)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                  >
                    <option value="payment">Pagamento</option>
                    <option value="renewal">Renovação</option>
                    <option value="charge">Cobrança</option>
                    <option value="adjustment">Ajuste</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Valor (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="29,90"
                    required
                    value={amount}
                    onChange={e => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                    onBlur={() => setAmount(formatFeeBR(parseFeeBR(amount)))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-white outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Método</label>
                  <select
                    value={method}
                    onChange={e => setMethod(e.target.value as AdminFinancialMethod)}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                  >
                    <option value="pix">Pix</option>
                    <option value="cartao">Cartão</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="transferencia">Transf.</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as AdminFinancialStatus)}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                  >
                    <option value="paid">Recebido</option>
                    <option value="pending">Em aberto</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Data</label>
                  <input
                    type="date"
                    value={referenceDate}
                    onChange={e => setReferenceDate(e.target.value)}
                    className="w-full px-2 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Observação</label>
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Ex: Referente ao mês atual"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  Salvar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel / Refund Confirmation Modal */}
      {cancelTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Estornar / Cancelar Pagamento
              </h3>
              <button
                type="button"
                onClick={() => setCancelTargetId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                adminCancelFinancialEntry(cancelTargetId, cancelReason.trim() || undefined);
                setCancelTargetId(null);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <p className="text-slate-600 dark:text-slate-300">
                Ao estornar este pagamento, ele será marcado como cancelado e, caso haja comissão de parceiro vinculada, um lançamento negativo de estorno será gerado automaticamente.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Motivo do estorno (opcional)
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  placeholder="Ex: Reembolso solicitado pelo cliente"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-hidden"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCancelTargetId(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
                >
                  Confirmar Estorno
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
