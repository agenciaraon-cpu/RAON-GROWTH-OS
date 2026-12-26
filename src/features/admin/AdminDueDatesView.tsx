import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  RefreshCw,
  CalendarPlus,
  Lock,
  Unlock,
  CheckCircle2,
} from 'lucide-react';
import { ManagedStoreRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import {
  buildAdminWhatsAppSummaryUrl,
  DEFAULT_MONTHLY_FEE,
  formatCurrencyBRL,
  formatDateBR,
  getClientHealth,
} from '../../lib/adminHelpers';

type DueTab = 'overdue' | 'today' | 'week' | 'active' | 'exempt';

interface AdminDueDatesViewProps {
  onRenewClient: (record: ManagedStoreRecord) => void;
  onGrantDays: (record: ManagedStoreRecord) => void;
  onBlockClient: (record: ManagedStoreRecord) => void;
}

export const AdminDueDatesView: React.FC<AdminDueDatesViewProps> = ({
  onRenewClient,
  onGrantDays,
  onBlockClient,
}) => {
  const { managedStores, toggleStoreBlock, adminRenewSubscription, adminGrantAccessDays, adminSettings } = useAuth();
  const [tab, setTab] = useState<DueTab>('overdue');

  const buckets = useMemo(() => {
    const all = managedStores
      .map(rec => ({ rec, health: getClientHealth(rec) }))
      .sort((a, b) => (a.health.daysUntilDue ?? 9999) - (b.health.daysUntilDue ?? 9999));

    return {
      overdue: all.filter(i => i.health.status === 'overdue' || i.health.status === 'blocked'),
      today: all.filter(i => i.health.status === 'due_today'),
      week: all.filter(i => i.health.status === 'due_soon' || i.health.status === 'pending'),
      active: all.filter(i => i.health.status === 'active'),
      exempt: all.filter(i => i.health.status === 'exempt'),
    };
  }, [managedStores]);

  const currentList = buckets[tab];

  const tabs: { id: DueTab; label: string; count: number }[] = [
    { id: 'overdue', label: 'Vencidos / Susp.', count: buckets.overdue.length },
    { id: 'today', label: 'Vence Hoje', count: buckets.today.length },
    { id: 'week', label: 'Próximos 7d / Pend.', count: buckets.week.length },
    { id: 'active', label: 'Em Dia', count: buckets.active.length },
    { id: 'exempt', label: 'Isentos', count: buckets.exempt.length },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Controle de Vencimentos
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Acompanhe vencimentos, faça renovação rápida (+30d), libere dias cortesia (+7d) ou cobre no WhatsApp.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition cursor-pointer ${
              tab === t.id
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}{' '}
            <span className="font-mono tabular-nums opacity-75 ml-1">{t.count}</span>
          </button>
        ))}
      </div>

      {/* Queue List */}
      {currentList.length === 0 ? (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2.5" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhum cliente nesta fila
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Alterne as abas acima para consultar outros vencimentos.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {currentList.map(({ rec, health }) => {
            const waUrl = buildAdminWhatsAppSummaryUrl(rec, 'billing');
            const fee = rec.isPaymentExempt
              ? 0
              : rec.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE;

            return (
              <div
                key={rec.tenant.id}
                className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {rec.ownerName}
                    </span>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${health.badgeClass}`}
                    >
                      {health.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {rec.tenant.name} • {rec.ownerEmail}
                    {rec.ownerPhone ? ` • ${rec.ownerPhone}` : ''}
                  </p>
                  <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 pt-0.5">
                    <span className="flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                      Venc.: {rec.isPaymentExempt ? 'Livre' : formatDateBR(health.effectiveDueDate)}
                    </span>
                    <span>•</span>
                    <span className="font-bold">
                      {rec.isPaymentExempt ? 'Isento' : formatCurrencyBRL(fee)}/mês
                    </span>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 shrink-0">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white font-bold text-xs transition"
                    >
                      <WhatsAppIcon className="w-4 h-4" />
                      <span>Cobrar</span>
                    </a>
                  )}

                  {!rec.isPaymentExempt && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          adminRenewSubscription(rec.tenant.id, {
                            days: 30,
                            amount: fee,
                            method: 'pix',
                            notes: 'Renovação rápida +30 dias',
                          })
                        }
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Renovar +30d</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRenewClient(rec)}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs cursor-pointer"
                      >
                        Personalizar
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (rec.isPaymentExempt) return onGrantDays(rec);
                      adminGrantAccessDays(rec.tenant.id, 7, 'Liberação rápida de +7 dias');
                    }}
                    className="px-3 py-2 rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-400 hover:bg-sky-600 hover:text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>{rec.isPaymentExempt ? '+Dias' : 'Liberar +7d'}</span>
                  </button>

                  {rec.isBlocked ? (
                    <button
                      type="button"
                      onClick={() => toggleStoreBlock(rec.tenant.id, false)}
                      className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reativar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onBlockClient(rec)}
                      className="px-3 py-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Suspender</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
