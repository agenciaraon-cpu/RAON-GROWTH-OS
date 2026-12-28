import React, { useState } from 'react';
import {
  ShoppingBag,
  Search,
  Receipt,
  Printer,
  X,
  Ban,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useRetailData } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { Sale, AppNavigationRoute } from '../../types';
import { formatCurrencyBRL } from '../../lib/adminHelpers';

interface SalesHistoryViewProps {
  onNavigate?: (route: AppNavigationRoute) => void;
}

const STATUS_BADGE: Record<Sale['status'], { label: string; className: string }> = {
  completed: {
    label: 'Concluída',
    className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
  partially_returned: {
    label: 'Dev. Parcial',
    className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  },
  returned: {
    label: 'Devolvida',
    className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  },
  canceled: {
    label: 'Cancelada',
    className: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  },
};

export const SalesHistoryView: React.FC<SalesHistoryViewProps> = () => {
  const { sales, saleReturns, cancelSale, processSaleReturn } = useRetailData();
  const { currentTenant } = useAuth();

  const [search, setSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<Sale | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Return / Exchange Modal
  const [returnTarget, setReturnTarget] = useState<Sale | null>(null);
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState('');
  const [returnResolution, setReturnResolution] = useState<'refund' | 'exchange_credit'>('refund');
  const [returnError, setReturnError] = useState<string | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const filteredSales = sales.filter(
    s =>
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      s.clientName.toLowerCase().includes(search.toLowerCase()) ||
      s.sellerName.toLowerCase().includes(search.toLowerCase())
  );

  const totalRevenue = sales
    .filter(s => s.status !== 'canceled')
    .reduce((acc, s) => acc + Math.max(0, s.total - Number(s.returnedTotal || 0)), 0);

  const openCancelModal = (sale: Sale) => {
    setCancelTarget(sale);
    setCancelReason('');
    setCancelError(null);
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const res = await cancelSale(cancelTarget.id, cancelReason);
    if (!res.success) {
      setCancelError(res.error || 'Não foi possível cancelar a venda.');
      return;
    }
    setCancelTarget(null);
    notify('success', `Venda ${cancelTarget.code} cancelada. Estoque e financeiro atualizados.`);
  };

  const openReturnModal = (sale: Sale) => {
    const initial: Record<string, number> = {};
    for (const item of sale.items) {
      initial[item.productId] = 0;
    }
    setReturnTarget(sale);
    setReturnQtyMap(initial);
    setReturnReason('');
    setReturnResolution(sale.clientId ? 'exchange_credit' : 'refund');
    setReturnError(null);
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    const items = Object.entries(returnQtyMap)
      .filter(([, qty]) => qty > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    if (items.length === 0) {
      setReturnError('Selecione ao menos 1 item e quantidade maior que zero.');
      return;
    }
    const res = await processSaleReturn({
      saleId: returnTarget.id,
      items,
      reason: returnReason,
      resolution: returnResolution,
    });
    if (!res.success) {
      setReturnError(res.error || 'Erro ao registrar devolução.');
      return;
    }
    setReturnTarget(null);
    notify(
      'success',
      returnResolution === 'exchange_credit'
        ? `Troca registrada! Crédito de ${formatCurrencyBRL(res.saleReturn?.totalAmount || 0)} adicionado ao cliente.`
        : `Devolução registrada! Estoque e financeiro atualizados.`
    );
  };

  const returnTotalPreview = returnTarget
    ? returnTarget.items.reduce(
        (acc, item) => acc + Number(returnQtyMap[item.productId] || 0) * item.unitPrice,
        0
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#15234A] to-[#0B1225] text-white border border-app-primary/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-app-primary bg-app-light px-2.5 py-0.5 rounded-full border border-app-primary/30">
              HISTÓRICO DE VENDAS
            </span>
            <span className="text-xs text-slate-400">Loja: {currentTenant?.name}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1.5">
            Relatório de Vendas, Cancelamentos e Trocas
          </h1>
          <p className="text-xs text-slate-300 max-w-xl mt-1">
            Consulte recibos, cancele vendas com motivo obrigatório ou faça devoluções e trocas gerando crédito para o cliente.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-right">
            <span className="text-[10px] text-slate-400 block uppercase">Faturamento Líquido</span>
            <span className="text-lg font-black text-emerald-400 font-mono tabular-nums">
              {formatCurrencyBRL(totalRevenue)}
            </span>
          </div>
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

      {/* Search Bar */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar por código (VEN-...), nome do cliente ou vendedor..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
          />
        </div>

        <span className="text-xs text-slate-400 font-mono">
          {filteredSales.length} vendas registradas
        </span>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {filteredSales.map(s => {
          const st = STATUS_BADGE[s.status] || STATUS_BADGE.completed;
          const canOperate = s.status === 'completed' || s.status === 'partially_returned';
          return (
            <div
              key={s.id}
              className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-black text-xs text-app-primary">{s.code}</span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${st.className}`}>
                      {st.label}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{s.clientName}</p>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(s.createdAt).toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="text-right">
                  <span
                    className={`font-mono font-black text-base block ${
                      s.status === 'canceled' ? 'line-through text-slate-400' : 'text-app-primary'
                    }`}
                  >
                    {formatCurrencyBRL(s.total)}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 uppercase text-slate-700 dark:text-slate-300">
                    {s.paymentMethod.replace('_', ' ')}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  onClick={() => setSelectedSale(s)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Recibo</span>
                </button>
                {canOperate && (
                  <>
                    <button
                      onClick={() => openReturnModal(s)}
                      className="px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Devolução/Troca</span>
                    </button>
                    <button
                      onClick={() => openCancelModal(s)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Cancelar</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {filteredSales.length === 0 && (
          <div className="p-10 text-center bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl text-slate-400 space-y-3">
            <ShoppingBag className="w-10 h-10 mx-auto opacity-40" />
            <p className="text-xs">Nenhuma venda realizada nesta loja ainda.</p>
          </div>
        )}
      </div>

      {/* Desktop Sales Table */}
      <div className="hidden md:block bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-3">Data & Hora</th>
                <th className="py-3 px-3">Cliente</th>
                <th className="py-3 px-3">Pagamento</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-3">Situação</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <ShoppingBag className="w-9 h-9 mx-auto opacity-40 mb-2" />
                    Nenhuma venda realizada nesta loja ainda.
                  </td>
                </tr>
              ) : (
                filteredSales.map(s => {
                  const st = STATUS_BADGE[s.status] || STATUS_BADGE.completed;
                  const canOperate = s.status === 'completed' || s.status === 'partially_returned';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {s.code}
                      </td>
                      <td className="py-3 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                        {new Date(s.createdAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-200">
                        {s.clientName}
                        {s.cancelReason && (
                          <span className="block text-[10px] text-rose-500 font-normal">
                            Motivo: {s.cancelReason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 uppercase text-slate-700 dark:text-slate-300">
                          {s.paymentMethod.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-black text-sm whitespace-nowrap">
                        <span className={s.status === 'canceled' ? 'line-through text-slate-400' : 'text-app-primary'}>
                          {formatCurrencyBRL(s.total)}
                        </span>
                        {Number(s.returnedTotal || 0) > 0 && s.status !== 'canceled' && (
                          <span className="block text-[10px] text-amber-600 font-normal">
                            Dev.: -{formatCurrencyBRL(Number(s.returnedTotal || 0))}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.className}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <button
                            onClick={() => setSelectedSale(s)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>Recibo</span>
                          </button>
                          {canOperate && (
                            <>
                              <button
                                onClick={() => openReturnModal(s)}
                                className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Devolução/troca</span>
                              </button>
                              <button
                                onClick={() => openCancelModal(s)}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Cancelar venda</span>
                              </button>
                            </>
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

      {/* Receipt Modal */}
      {selectedSale && (() => {
        const returnsForSale = saleReturns.filter(r => r.saleId === selectedSale.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold uppercase text-slate-400">Comprovante de Venda</span>
                <button onClick={() => setSelectedSale(null)}>
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-2">
                <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                  <p className="font-bold text-slate-900 dark:text-white uppercase">{currentTenant?.name}</p>
                  <p className="text-[10px] text-slate-400">{new Date(selectedSale.createdAt).toLocaleString('pt-BR')}</p>
                  <p className="text-[10px] font-bold text-app-primary mt-1">
                    {selectedSale.code} • {(STATUS_BADGE[selectedSale.status] || STATUS_BADGE.completed).label.toUpperCase()}
                  </p>
                </div>

                <div className="space-y-1.5 py-2">
                  {selectedSale.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-[11px]">
                      <span className="truncate max-w-[170px]">{item.quantity}x {item.productName}</span>
                      <span>{formatCurrencyBRL(item.subtotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-2 space-y-1">
                  <div className="flex justify-between text-slate-500 text-[11px]">
                    <span>Subtotal:</span>
                    <span>{formatCurrencyBRL(selectedSale.subtotal)}</span>
                  </div>
                  {selectedSale.discount > 0 && (
                    <div className="flex justify-between text-emerald-500 text-[11px]">
                      <span>Desconto:</span>
                      <span>- {formatCurrencyBRL(selectedSale.discount)}</span>
                    </div>
                  )}
                  {Number(selectedSale.storeCreditUsed || 0) > 0 && (
                    <div className="flex justify-between text-sky-500 text-[11px]">
                      <span>Crédito Troca:</span>
                      <span>- {formatCurrencyBRL(Number(selectedSale.storeCreditUsed || 0))}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white text-sm pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span>TOTAL:</span>
                    <span className="text-app-primary">{formatCurrencyBRL(selectedSale.total)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400 pt-1">
                    <span>Pagamento:</span>
                    <span className="uppercase">{selectedSale.paymentMethod.replace('_', ' ')}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Cliente:</span>
                    <span>{selectedSale.clientName}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Operador:</span>
                    <span>{selectedSale.sellerName}</span>
                  </div>
                </div>

                {returnsForSale.length > 0 && (
                  <div className="pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 space-y-1 text-[10px]">
                    <span className="font-bold text-amber-600 block">Histórico de Cancelamento / Devoluções:</span>
                    {returnsForSale.map(r => (
                      <div key={r.id} className="text-slate-600 dark:text-slate-300">
                        • {r.type === 'cancel' ? 'Cancelada' : r.type === 'exchange_credit' ? 'Troca c/ crédito' : 'Devolução'} ({formatCurrencyBRL(r.totalAmount)}) — {r.reason} • {r.userName}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  onClick={() => setSelectedSale(null)}
                  className="flex-1 py-2.5 rounded-xl bg-app-primary text-white text-xs font-bold cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cancel Sale Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-rose-600 flex items-center gap-1.5">
                <Ban className="w-4 h-4" />
                Cancelar venda {cancelTarget.code}
              </h3>
              <button type="button" onClick={() => setCancelTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {cancelError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">
                {cancelError}
              </div>
            )}
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              O registro da venda será mantido como <strong>Cancelada</strong>. Os itens restantes voltam ao estoque automaticamente, o valor em dinheiro é estornado do caixa (ou registrado como ajuste no caixa atual) e o saldo do crediário é reduzido se aplicável.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Motivo do cancelamento (obrigatório) *
              </label>
              <textarea
                rows={3}
                required
                value={cancelReason}
                onChange={e => setCancelReason(e.target.value)}
                placeholder="Ex: Desistência do cliente / erro de lançamento"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 rounded-xl font-semibold text-slate-500 cursor-pointer">
                Voltar
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer">
                Confirmar Cancelamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Return / Exchange Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmReturn}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-sky-500" />
                Devolução / Troca — {returnTarget.code}
              </h3>
              <button type="button" onClick={() => setReturnTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {returnError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500">
                {returnError}
              </div>
            )}

            <div className="space-y-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">
                Selecione os itens e quantidades devolvidas:
              </span>
              {returnTarget.items.map(item => {
                const already = Number(returnTarget.returnedQuantities?.[item.productId] || 0);
                const maxAvail = Math.max(0, item.quantity - already);
                return (
                  <div
                    key={item.productId}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{item.productName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {formatCurrencyBRL(item.unitPrice)} • Disponível p/ devolução: {maxAvail} de {item.quantity}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={maxAvail}
                      disabled={maxAvail === 0}
                      value={returnQtyMap[item.productId] ?? 0}
                      onChange={e => {
                        const val = Math.max(0, Math.min(maxAvail, Math.floor(Number(e.target.value) || 0)));
                        setReturnQtyMap(prev => ({ ...prev, [item.productId]: val }));
                      }}
                      className="w-20 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-center"
                    />
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">Destino do valor:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!returnTarget.clientId}
                  onClick={() => setReturnResolution('exchange_credit')}
                  className={`p-3 rounded-xl border text-left transition ${
                    !returnTarget.clientId
                      ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      : returnResolution === 'exchange_credit'
                      ? 'bg-sky-500/15 border-sky-500 text-sky-700 dark:text-sky-300 font-bold cursor-pointer'
                      : 'bg-slate-50 dark:bg-[#080B14] border-slate-200 dark:border-slate-700 cursor-pointer'
                  }`}
                >
                  <div className="font-bold">Gerar crédito para o cliente</div>
                  <div className="text-[10px] opacity-80">
                    {returnTarget.clientId ? 'Usável em nova venda no PDV' : 'Requer cliente cadastrado'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setReturnResolution('refund')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    returnResolution === 'refund'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold'
                      : 'bg-slate-50 dark:bg-[#080B14] border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="font-bold">Estorno / Abatimento</div>
                  <div className="text-[10px] opacity-80">
                    Estorna caixa (dinheiro) ou reduz crediário
                  </div>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 flex justify-between font-bold">
              <span>Valor da devolução / crédito:</span>
              <span className="font-mono text-sm text-app-primary">
                {formatCurrencyBRL(returnTotalPreview)}
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Motivo da devolução/troca *
              </label>
              <textarea
                rows={2}
                required
                value={returnReason}
                onChange={e => setReturnReason(e.target.value)}
                placeholder="Ex: Troca de tamanho / peça com defeito"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 outline-hidden resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReturnTarget(null)} className="px-4 py-2 rounded-xl font-semibold text-slate-500 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer">
                Confirmar Devolução/Troca
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
