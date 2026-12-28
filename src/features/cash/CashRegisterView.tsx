import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Lock,
  Unlock,
  ArrowDownCircle,
  ArrowUpCircle,
  Download,
  History,
  ShieldCheck,
  X,
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { useRetailData } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { CashRegister } from '../../types';
import { formatCurrencyBRL } from '../../lib/adminHelpers';

type CashTab = 'current' | 'history' | 'audit';
type PeriodFilter = 'today' | '7d' | '30d' | 'all' | 'custom';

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

const MOVEMENT_LABELS: Record<string, { label: string; color: string; sign: string }> = {
  opening: { label: 'Abertura', color: 'text-sky-600 dark:text-sky-400', sign: '+' },
  sale_cash: { label: 'Venda Dinheiro', color: 'text-emerald-600 dark:text-emerald-400', sign: '+' },
  suprimento: { label: 'Suprimento', color: 'text-emerald-600 dark:text-emerald-400', sign: '+' },
  sangria: { label: 'Sangria', color: 'text-rose-600 dark:text-rose-400', sign: '-' },
  refund_cash: { label: 'Estorno Dinheiro', color: 'text-rose-600 dark:text-rose-400', sign: '-' },
  adjustment_refund: { label: 'Ajuste Estorno', color: 'text-amber-600 dark:text-amber-400', sign: '-' },
  closing: { label: 'Fechamento', color: 'text-slate-600 dark:text-slate-300', sign: '' },
  reopen: { label: 'Reabertura', color: 'text-indigo-600 dark:text-indigo-400', sign: '' },
};

const AUDIT_LABELS: Record<string, string> = {
  cash_open: 'Abertura de caixa',
  cash_close: 'Fechamento de caixa',
  cash_reopen: 'Reabertura de caixa',
  cash_sangria: 'Sangria de caixa',
  cash_suprimento: 'Suprimento de caixa',
  sale_cancel: 'Cancelamento de venda',
  sale_return: 'Devolução / Troca',
  credit_issue: 'Crédito de troca gerado',
  credit_use: 'Crédito de troca utilizado',
};

export const CashRegisterView: React.FC = () => {
  const {
    cashRegisters,
    cashMovements,
    auditLogs,
    currentOpenRegister,
    canManageAllRegisters,
    getRegisterSummary,
    openCashRegister,
    addCashMovement,
    closeCashRegister,
    reopenCashRegister,
  } = useRetailData();
  const { currentUser } = useAuth();

  const [tab, setTab] = useState<CashTab>('current');
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Open Register Modal
  const [isOpenModal, setIsOpenModal] = useState(false);
  const [openingAmount, setOpeningAmount] = useState('0,00');

  // Sangria / Suprimento Modal
  const [moveModal, setMoveModal] = useState<'sangria' | 'suprimento' | null>(null);
  const [moveAmount, setMoveAmount] = useState('');
  const [moveReason, setMoveReason] = useState('');

  // Close Register Modal
  const [isCloseModal, setIsCloseModal] = useState(false);
  const [countedAmount, setCountedAmount] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  // Reopen Modal
  const [reopenTarget, setReopenTarget] = useState<CashRegister | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  // Detail Modal
  const [detailRegister, setDetailRegister] = useState<CashRegister | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const currentSummary = useMemo(
    () => (currentOpenRegister ? getRegisterSummary(currentOpenRegister.id) : null),
    [currentOpenRegister, cashMovements, cashRegisters]
  );

  const currentMoves = useMemo(
    () =>
      currentOpenRegister
        ? cashMovements.filter(m => m.cashRegisterId === currentOpenRegister.id)
        : [],
    [currentOpenRegister, cashMovements]
  );

  // History filtered by permission + date period
  const filteredRegisters = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return cashRegisters.filter(reg => {
      if (!canManageAllRegisters && reg.openedByUserId !== currentUser?.id) return false;
      const ts = new Date(reg.openedAt).getTime();
      if (period === 'today') return ts >= todayStart;
      if (period === '7d') return ts >= now.getTime() - 7 * 86400000;
      if (period === '30d') return ts >= now.getTime() - 30 * 86400000;
      if (period === 'custom') {
        if (startDate && ts < new Date(`${startDate}T00:00:00`).getTime()) return false;
        if (endDate && ts > new Date(`${endDate}T23:59:59`).getTime()) return false;
      }
      return true;
    });
  }, [cashRegisters, canManageAllRegisters, currentUser?.id, period, startDate, endDate]);

  const handleOpenRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await openCashRegister(parseDecimalBR(openingAmount));
    if (!res.success) return showNotice('error', res.error || 'Erro ao abrir caixa.');
    setIsOpenModal(false);
    setOpeningAmount('0,00');
    showNotice('success', `Caixa ${res.register?.code} aberto com sucesso!`);
  };

  const handleAddMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOpenRegister || !moveModal) return;
    const res = await addCashMovement(
      currentOpenRegister.id,
      moveModal,
      parseDecimalBR(moveAmount),
      moveReason
    );
    if (!res.success) return showNotice('error', res.error || 'Erro na movimentação.');
    setMoveModal(null);
    setMoveAmount('');
    setMoveReason('');
    showNotice(
      'success',
      moveModal === 'sangria' ? 'Sangria registrada no caixa!' : 'Suprimento registrado no caixa!'
    );
  };

  const handleCloseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOpenRegister) return;
    const res = await closeCashRegister(
      currentOpenRegister.id,
      parseDecimalBR(countedAmount),
      closingNotes
    );
    if (!res.success) return showNotice('error', res.error || 'Erro ao fechar caixa.');
    setIsCloseModal(false);
    setCountedAmount('');
    setClosingNotes('');
    showNotice('success', 'Caixa fechado com conferência registrada!');
  };

  const handleReopenRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget) return;
    const res = await reopenCashRegister(reopenTarget.id, reopenReason);
    if (!res.success) return showNotice('error', res.error || 'Não foi possível reabrir.');
    setReopenTarget(null);
    setReopenReason('');
    showNotice('success', `Caixa ${reopenTarget.code} reaberto e registrado em auditoria.`);
  };

  const handleExportCSV = () => {
    const header = [
      'Código',
      'Status',
      'Operador',
      'Abertura',
      'Fechamento',
      'Fundo Troco',
      'Esperado Dinheiro',
      'Contado Dinheiro',
      'Diferença',
      'Vendas Dinheiro',
      'Pix',
      'Cartão Crédito',
      'Cartão Débito',
      'Crediário',
      'Crédito Troca',
    ].join(';');

    const rows = filteredRegisters.map(r => {
      const s = r.status === 'closed' && r.totalsByPayment ? r.totalsByPayment : getRegisterSummary(r.id).totalsByPayment;
      const expected = r.expectedCash ?? getRegisterSummary(r.id).expectedCash;
      const counted = r.countedAmount ?? '';
      const diff = r.difference ?? '';
      const fmt = (v: number | string) =>
        typeof v === 'number' ? v.toFixed(2).replace('.', ',') : v;
      return [
        r.code,
        r.status === 'open' ? 'Aberto' : 'Fechado',
        `"${r.openedByName}"`,
        new Date(r.openedAt).toLocaleString('pt-BR'),
        r.closedAt ? new Date(r.closedAt).toLocaleString('pt-BR') : '',
        fmt(r.initialAmount),
        fmt(expected),
        fmt(counted),
        fmt(diff),
        fmt(s.dinheiro),
        fmt(s.pix),
        fmt(s.cartao_credito),
        fmt(s.cartao_debito),
        fmt(s.crediario),
        fmt(s.credito_cliente),
      ].join(';');
    });

    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historico-caixas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewDifference = currentSummary
    ? Number((parseDecimalBR(countedAmount) - currentSummary.expectedCash).toFixed(2))
    : 0;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-app-primary">
            <Wallet className="w-3.5 h-3.5" />
            <span>Controle de Caixa</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Abertura, Movimentações e Fechamento
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
            Gerencie o dinheiro físico da gaveta, sangrias, suprimentos, conferência por forma de pagamento e auditoria completa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentOpenRegister ? (
            <>
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold flex items-center gap-1.5">
                <Unlock className="w-3.5 h-3.5" />
                {currentOpenRegister.code} Aberto
              </span>
              <button
                type="button"
                onClick={() => {
                  setMoveAmount('');
                  setMoveReason('');
                  setMoveModal('suprimento');
                }}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>Suprimento</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoveAmount('');
                  setMoveReason('');
                  setMoveModal('sangria');
                }}
                className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowDownCircle className="w-3.5 h-3.5" />
                <span>Sangria</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCountedAmount(formatDecimalBR(currentSummary?.expectedCash || 0));
                  setClosingNotes('');
                  setIsCloseModal(true);
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Fechar Caixa</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOpeningAmount('0,00');
                setIsOpenModal(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Abrir Caixa</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {[
          { id: 'current', label: 'Caixa Atual', icon: Wallet },
          { id: 'history', label: 'Histórico de Caixas', icon: History },
          { id: 'audit', label: 'Auditoria', icon: ShieldCheck },
        ].map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as CashTab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition cursor-pointer ${
                tab === t.id
                  ? 'bg-app-primary text-white shadow-xs'
                  : 'bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: CAIXA ATUAL */}
      {tab === 'current' && (
        <>
          {!currentOpenRegister || !currentSummary ? (
            <div className="p-12 text-center bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl space-y-3">
              <Lock className="w-10 h-10 text-amber-500 mx-auto opacity-80" />
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                Nenhum caixa aberto no momento para o seu usuário
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Abra o caixa informando o fundo de troco inicial para liberar as vendas no PDV e acompanhar sangrias, suprimentos e conferência de fechamento.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpeningAmount('0,00');
                  setIsOpenModal(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-app-primary text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>Abrir Caixa Agora</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Resumo Dinheiro Físico */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Fundo Inicial</span>
                  <p className="text-lg font-extrabold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatCurrencyBRL(currentSummary.initialAmount)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-emerald-500">+ Vendas Dinheiro</span>
                  <p className="text-lg font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    {formatCurrencyBRL(currentSummary.cashSales)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-sky-500">+ Suprimentos</span>
                  <p className="text-lg font-extrabold font-mono text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
                    {formatCurrencyBRL(currentSummary.suprimentos)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-rose-500">− Sangrias / Estornos</span>
                  <p className="text-lg font-extrabold font-mono text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                    {formatCurrencyBRL(
                      currentSummary.sangrias +
                        currentSummary.refundsCash +
                        currentSummary.adjustmentsCash
                    )}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 col-span-2 lg:col-span-1">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Esperado na Gaveta
                  </span>
                  <p className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                    {formatCurrencyBRL(currentSummary.expectedCash)}
                  </p>
                </div>
              </div>

              {/* Recebimentos que NÃO somam no dinheiro físico */}
              <div className="p-5 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Outros Recebimentos do Turno (não somam no dinheiro físico)
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  {[
                    { label: 'Pix', value: currentSummary.totalsByPayment.pix },
                    { label: 'Cartão Crédito', value: currentSummary.totalsByPayment.cartao_credito },
                    { label: 'Cartão Débito', value: currentSummary.totalsByPayment.cartao_debito },
                    { label: 'Crediário', value: currentSummary.totalsByPayment.crediario },
                    { label: 'Crédito de Troca', value: currentSummary.totalsByPayment.credito_cliente },
                  ].map(item => (
                    <div
                      key={item.label}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-100 dark:border-slate-800"
                    >
                      <span className="text-[10px] text-slate-400 block">{item.label}</span>
                      <strong className="font-mono text-sm text-slate-900 dark:text-white tabular-nums">
                        {formatCurrencyBRL(item.value)}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Movimentações do Caixa */}
              <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Movimentações do Caixa {currentOpenRegister.code}
                  </h2>
                  <span className="text-[11px] font-mono text-slate-400">
                    Aberto em {new Date(currentOpenRegister.openedAt).toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#080B14] text-[10px] font-bold uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3 px-4">Horário</th>
                        <th className="py-3 px-3">Tipo</th>
                        <th className="py-3 px-3">Motivo / Referência</th>
                        <th className="py-3 px-3">Usuário</th>
                        <th className="py-3 px-4 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {currentMoves.map(m => {
                        const meta = MOVEMENT_LABELS[m.type] || { label: m.type, color: 'text-slate-500', sign: '' };
                        return (
                          <tr key={m.id}>
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                              {new Date(m.createdAt).toLocaleString('pt-BR')}
                            </td>
                            <td className={`py-3 px-3 font-bold whitespace-nowrap ${meta.color}`}>
                              {meta.label}
                            </td>
                            <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{m.reason}</td>
                            <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{m.userName}</td>
                            <td className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${meta.color}`}>
                              {meta.sign} {formatCurrencyBRL(m.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB: HISTÓRICO DE CAIXAS */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'today', label: 'Hoje' },
                { id: '7d', label: '7 dias' },
                { id: '30d', label: '30 dias' },
                { id: 'all', label: 'Todos' },
                { id: 'custom', label: 'Período' },
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id as PeriodFilter)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    period === p.id
                      ? 'bg-app-primary text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {period === 'custom' && (
                <div className="flex items-center gap-1.5 ml-1">
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                  <span className="text-xs text-slate-400">até</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer self-start lg:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#080B14] text-[10px] font-bold uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Caixa</th>
                    <th className="py-3 px-3">Operador</th>
                    <th className="py-3 px-3">Abertura / Fechamento</th>
                    <th className="py-3 px-3 text-right">Esperado</th>
                    <th className="py-3 px-3 text-right">Contado</th>
                    <th className="py-3 px-3 text-right">Diferença</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredRegisters.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Nenhum caixa encontrado neste período.
                      </td>
                    </tr>
                  ) : (
                    filteredRegisters.map(r => {
                      const expected = r.expectedCash ?? getRegisterSummary(r.id).expectedCash;
                      const diff = r.difference ?? 0;
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {r.code}
                          </td>
                          <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {r.openedByName}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            <div>{new Date(r.openedAt).toLocaleString('pt-BR')}</div>
                            {r.closedAt && <div>→ {new Date(r.closedAt).toLocaleString('pt-BR')}</div>}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatCurrencyBRL(expected)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {r.countedAmount !== undefined ? formatCurrencyBRL(r.countedAmount) : '—'}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              r.status === 'open'
                                ? 'text-slate-400'
                                : diff === 0
                                ? 'text-emerald-500'
                                : diff > 0
                                ? 'text-sky-500'
                                : 'text-rose-500'
                            }`}
                          >
                            {r.status === 'open'
                              ? '—'
                              : `${diff > 0 ? '+' : ''}${formatCurrencyBRL(diff)}`}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {r.status === 'open' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                                Aberto
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                Fechado
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setDetailRegister(r)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Detalhes</span>
                              </button>
                              {r.status === 'closed' && canManageAllRegisters && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReopenTarget(r);
                                    setReopenReason('');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Reabrir</span>
                                </button>
                              )}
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
          {!canManageAllRegisters && (
            <p className="text-[11px] text-slate-400">
              Você está visualizando apenas os seus próprios caixas. Proprietário, Administrador e Gerente podem consultar os caixas de toda a equipe e reabrir caixas fechados.
            </p>
          )}
        </div>
      )}

      {/* TAB: AUDITORIA */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Registro de Auditoria (Caixa, Cancelamentos, Devoluções e Créditos)
            </h2>
            <span className="text-[11px] font-mono text-slate-400">{auditLogs.length} eventos</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#080B14] text-[10px] font-bold uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-3">Ação</th>
                  <th className="py-3 px-3">Responsável</th>
                  <th className="py-3 px-3">Motivo / Detalhes</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      Nenhuma ação registrada em auditoria ainda.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map(log => (
                    <tr key={log.id}>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {AUDIT_LABELS[log.action] || log.action}
                        {log.metadata?.code && (
                          <span className="ml-1.5 text-[10px] font-mono text-app-primary">
                            ({log.metadata.code})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {log.actorName || 'Usuário'}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                        {log.metadata?.reason || log.metadata?.items || '—'}
                        {log.metadata?.adjustedOnOpenRegister && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                            Ajuste caixa atual
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        {log.metadata?.amount !== undefined
                          ? formatCurrencyBRL(Number(log.metadata.amount))
                          : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Abrir Caixa */}
      {isOpenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleOpenRegister}
            className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Abrir Caixa</h3>
              <button type="button" onClick={() => setIsOpenModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Valor inicial / Fundo de troco (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={openingAmount}
                onChange={e => setOpeningAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() => setOpeningAmount(formatDecimalBR(parseDecimalBR(openingAmount)))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono text-sm font-bold outline-hidden focus:border-app-primary"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsOpenModal(false)} className="px-4 py-2 rounded-xl font-semibold text-slate-500 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-app-primary text-white font-bold cursor-pointer">
                Confirmar Abertura
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Sangria / Suprimento */}
      {moveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleAddMove}
            className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {moveModal === 'sangria' ? 'Registrar Sangria (Retirada)' : 'Registrar Suprimento (Entrada)'}
              </h3>
              <button type="button" onClick={() => setMoveModal(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Valor (R$) *</label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0,00"
                value={moveAmount}
                onChange={e => setMoveAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() => setMoveAmount(moveAmount ? formatDecimalBR(parseDecimalBR(moveAmount)) : '')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono text-sm font-bold outline-hidden focus:border-app-primary"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Motivo *</label>
              <input
                type="text"
                required
                placeholder={moveModal === 'sangria' ? 'Ex: Depósito / Retirada para pagamento' : 'Ex: Reforço de troco'}
                value={moveReason}
                onChange={e => setMoveReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden focus:border-app-primary"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMoveModal(null)} className="px-4 py-2 rounded-xl font-semibold text-slate-500 cursor-pointer">
                Cancelar
              </button>
              <button
                type="submit"
                className={`px-5 py-2 rounded-xl text-white font-bold cursor-pointer ${
                  moveModal === 'sangria' ? 'bg-rose-600' : 'bg-emerald-600'
                }`}
              >
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Fechamento de Caixa */}
      {isCloseModal && currentSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleCloseRegister}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Conferência e Fechamento de Caixa
              </h3>
              <button type="button" onClick={() => setIsCloseModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 space-y-1.5 font-mono">
              <div className="flex justify-between"><span>Abertura:</span><span>{formatCurrencyBRL(currentSummary.initialAmount)}</span></div>
              <div className="flex justify-between text-emerald-600"><span>(+) Vendas dinheiro:</span><span>{formatCurrencyBRL(currentSummary.cashSales)}</span></div>
              <div className="flex justify-between text-sky-600"><span>(+) Suprimentos:</span><span>{formatCurrencyBRL(currentSummary.suprimentos)}</span></div>
              <div className="flex justify-between text-rose-600"><span>(−) Sangrias:</span><span>{formatCurrencyBRL(currentSummary.sangrias)}</span></div>
              {(currentSummary.refundsCash > 0 || currentSummary.adjustmentsCash > 0) && (
                <div className="flex justify-between text-rose-600">
                  <span>(−) Estornos/Ajustes:</span>
                  <span>{formatCurrencyBRL(currentSummary.refundsCash + currentSummary.adjustmentsCash)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-black text-sm">
                <span>Esperado em dinheiro:</span>
                <span>{formatCurrencyBRL(currentSummary.expectedCash)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50/70 dark:bg-slate-900/50 p-3 rounded-xl">
              <div>Pix: <strong className="font-mono">{formatCurrencyBRL(currentSummary.totalsByPayment.pix)}</strong></div>
              <div>Crédito: <strong className="font-mono">{formatCurrencyBRL(currentSummary.totalsByPayment.cartao_credito)}</strong></div>
              <div>Débito: <strong className="font-mono">{formatCurrencyBRL(currentSummary.totalsByPayment.cartao_debito)}</strong></div>
              <div>Crediário: <strong className="font-mono">{formatCurrencyBRL(currentSummary.totalsByPayment.crediario)}</strong></div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Valor contado na gaveta (R$) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0,00"
                value={countedAmount}
                onChange={e => setCountedAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() => setCountedAmount(formatDecimalBR(parseDecimalBR(countedAmount)))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono text-sm font-bold outline-hidden focus:border-app-primary"
              />
            </div>

            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-between font-bold">
              <span>Diferença ({previewDifference === 0 ? 'Conferido' : previewDifference > 0 ? 'Sobra' : 'Falta'}):</span>
              <span
                className={`font-mono text-sm ${
                  previewDifference === 0
                    ? 'text-emerald-600'
                    : previewDifference > 0
                    ? 'text-sky-600'
                    : 'text-rose-600'
                }`}
              >
                {previewDifference > 0 ? '+' : ''}
                {formatCurrencyBRL(previewDifference)}
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observações do fechamento (opcional)
              </label>
              <textarea
                rows={2}
                value={closingNotes}
                onChange={e => setClosingNotes(e.target.value)}
                placeholder="Ex: Diferença justificada por moedas..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsCloseModal(false)} className="px-4 py-2 rounded-xl font-semibold text-slate-500 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-extrabold cursor-pointer">
                Confirmar Fechamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Reabrir Caixa */}
      {reopenTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleReopenRegister}
            className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Reabrir Caixa {reopenTarget.code}
              </h3>
              <button type="button" onClick={() => setReopenTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Motivo da reabertura (obrigatório) *
              </label>
              <textarea
                rows={3}
                required
                value={reopenReason}
                onChange={e => setReopenReason(e.target.value)}
                placeholder="Descreva por que o caixa está sendo reaberto..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReopenTarget(null)} className="px-4 py-2 rounded-xl font-semibold text-slate-500 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 text-white font-bold cursor-pointer">
                Confirmar Reabertura
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Detalhes do Caixa */}
      {detailRegister && (() => {
        const s = getRegisterSummary(detailRegister.id);
        const payTotals =
          detailRegister.status === 'closed' && detailRegister.totalsByPayment
            ? detailRegister.totalsByPayment
            : s.totalsByPayment;
        const moves = cashMovements.filter(m => m.cashRegisterId === detailRegister.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
            <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Caixa {detailRegister.code} • {detailRegister.openedByName}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {new Date(detailRegister.openedAt).toLocaleString('pt-BR')}
                    {detailRegister.closedAt ? ` → ${new Date(detailRegister.closedAt).toLocaleString('pt-BR')}` : ' (Aberto)'}
                  </p>
                </div>
                <button type="button" onClick={() => setDetailRegister(null)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14]">Dinheiro: <strong>{formatCurrencyBRL(payTotals.dinheiro)}</strong></div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14]">Pix: <strong>{formatCurrencyBRL(payTotals.pix)}</strong></div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14]">Crédito: <strong>{formatCurrencyBRL(payTotals.cartao_credito)}</strong></div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14]">Débito: <strong>{formatCurrencyBRL(payTotals.cartao_debito)}</strong></div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14]">Crediário: <strong>{formatCurrencyBRL(payTotals.crediario)}</strong></div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14]">Troca: <strong>{formatCurrencyBRL(payTotals.credito_cliente)}</strong></div>
              </div>

              <div className="space-y-1.5">
                <span className="font-bold text-slate-500 uppercase text-[10px]">Movimentações ({moves.length})</span>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {moves.map(m => {
                    const meta = MOVEMENT_LABELS[m.type] || { label: m.type, color: 'text-slate-500', sign: '' };
                    return (
                      <div key={m.id} className="p-2.5 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <span className={`font-bold ${meta.color}`}>{meta.label}</span>
                          <span className="text-slate-500 ml-1.5">{m.reason}</span>
                        </div>
                        <span className={`font-mono font-bold shrink-0 ${meta.color}`}>
                          {meta.sign} {formatCurrencyBRL(m.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
