import React, { useMemo } from 'react';
import {
  Users,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  Cake,
  CalendarClock,
  ArrowRight,
  UserPlus,
  RefreshCw,
} from 'lucide-react';
import { AppNavigationRoute, ManagedStoreRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import {
  buildAdminWhatsAppSummaryUrl,
  categorizeOwnerBirthdays,
  DEFAULT_MONTHLY_FEE,
  FINANCIAL_TYPE_LABELS,
  formatCurrencyBRL,
  formatDateBR,
  getClientHealth,
  getTodayYMD,
} from '../../lib/adminHelpers';

interface AdminOverviewViewProps {
  onNavigate: (route: AppNavigationRoute) => void;
  onOpenNewClient: () => void;
  onRenewClient: (record: ManagedStoreRecord) => void;
}

export const AdminOverviewView: React.FC<AdminOverviewViewProps> = ({
  onNavigate,
  onOpenNewClient,
  onRenewClient,
}) => {
  const { managedStores, adminFinancialEntries, adminSettings } = useAuth();

  const stats = useMemo(() => {
    const healthList = managedStores.map(rec => ({ rec, health: getClientHealth(rec) }));
    const active = healthList.filter(i => i.health.status === 'active' || i.health.status === 'exempt');
    const attention = healthList.filter(i =>
      ['overdue', 'due_today', 'due_soon', 'pending'].includes(i.health.status)
    );
    const overdue = healthList.filter(i => i.health.status === 'overdue');
    const suspended = healthList.filter(i => i.health.status === 'blocked');
    const exempt = healthList.filter(i => i.health.status === 'exempt');
    const payingActive = healthList.filter(
      i => !i.rec.isBlocked && !i.rec.isPaymentExempt && i.rec.paymentStatus === 'confirmed'
    );

    const mrr = payingActive.reduce(
      (sum, i) => sum + (i.rec.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE),
      0
    );

    const currentMonthPrefix = getTodayYMD().slice(0, 7); // YYYY-MM
    const receivedThisMonth = adminFinancialEntries
      .filter(e => e.status === 'paid' && (e.referenceDate || '').startsWith(currentMonthPrefix))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const birthdays = categorizeOwnerBirthdays(managedStores);

    return {
      total: managedStores.length,
      activeCount: active.length,
      payingActiveCount: payingActive.length,
      attentionList: attention.sort((a, b) => (a.health.daysUntilDue ?? 999) - (b.health.daysUntilDue ?? 999)),
      overdueCount: overdue.length,
      suspendedCount: suspended.length,
      exemptCount: exempt.length,
      mrr,
      receivedThisMonth,
      birthdays,
      healthList,
    };
  }, [managedStores, adminFinancialEntries, adminSettings.defaultMonthlyFee]);

  const statusBreakdown = [
    { label: 'Em dia (Pagantes)', count: stats.payingActiveCount, color: 'bg-emerald-500' },
    { label: 'Acesso Livre (Isentos)', count: stats.exemptCount, color: 'bg-sky-500' },
    { label: 'A vencer / Pendentes', count: Math.max(0, stats.attentionList.length - stats.overdueCount), color: 'bg-amber-500' },
    { label: 'Vencidos', count: stats.overdueCount, color: 'bg-red-500' },
    { label: 'Suspensos', count: stats.suspendedCount, color: 'bg-slate-500' },
  ];
  const totalForBar = Math.max(1, stats.total);

  return (
    <div className="space-y-6">
      {/* Page Title & Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Dashboard de Gestão de Clientes
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Visão administrativa consolidada dos assinantes, vencimentos, aniversários e receitas.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewClient}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer transition"
        >
          <UserPlus className="w-4 h-4" />
          <span>Cadastrar Cliente</span>
        </button>
      </div>

      {/* KPI Strip (2 cols mobile, 4 cols desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('admin_clients')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Clientes / Lojas
            </span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
            {stats.total}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {stats.exemptCount} isento{stats.exemptCount === 1 ? '' : 's'} • {stats.suspendedCount} suspenso{stats.suspendedCount === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin_clients')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Ativos / Em dia
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
            {stats.activeCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {stats.payingActiveCount} pagante{stats.payingActiveCount === 1 ? '' : 's'} ativos
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin_due_dates')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-amber-500/40 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Vencendo / Atraso
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
            {stats.attentionList.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {stats.overdueCount} vencido{stats.overdueCount === 1 ? '' : 's'} no momento
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin_finance')}
          className="text-left p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Recebido no Mês
            </span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrencyBRL(stats.receivedThisMonth)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            MRR previsto: {formatCurrencyBRL(stats.mrr)}
          </p>
        </button>
      </div>

      {/* Birthday Alert Banner (when birthdays detected this month) */}
      {stats.birthdays.month.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {stats.birthdays.today.length > 0
                  ? `${stats.birthdays.today.length} cliente(s) faz(em) aniversário HOJE!`
                  : `${stats.birthdays.month.length} aniversariante(s) neste mês`}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {stats.birthdays.month
                  .slice(0, 3)
                  .map(b => `${b.record.ownerName.split(' ')[0]} (${b.formattedDayMonth})`)
                  .join(' • ')}
                {stats.birthdays.month.length > 3 ? ` +${stats.birthdays.month.length - 3}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('admin_birthdays')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Ver Aniversariantes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Grid: Attention Queue + Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Upcoming / Overdue Attention */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Vencimentos e Pendências
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin_due_dates')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Ver todos</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {stats.attentionList.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Nenhum vencimento pendente
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Todos os clientes cadastrados estão em dia ou com acesso livre.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {stats.attentionList.slice(0, 6).map(({ rec, health }) => {
                const waUrl = buildAdminWhatsAppSummaryUrl(rec, 'billing');
                return (
                  <div
                    key={rec.tenant.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {rec.ownerName}
                        </p>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${health.badgeClass}`}
                        >
                          {health.shortLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {rec.tenant.name}
                        {health.effectiveDueDate ? ` • Venc.: ${formatDateBR(health.effectiveDueDate)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {formatCurrencyBRL(rec.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRenewClient(rec)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Renovar</span>
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Cobrar no WhatsApp"
                          className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Status Distribution */}
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              Situação da Carteira
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribuição atual dos clientes no aplicativo
            </p>

            <div className="mt-4 space-y-3">
              {statusBreakdown.map(item => {
                const pct = Math.round((item.count / totalForBar) * 100);
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">{item.label}</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color} transition-all duration-500`}
                        style={{ width: `${item.count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('admin_clients')}
            className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Gerenciar Todos os Clientes
          </button>
        </div>
      </div>

      {/* Bottom Split: Recent Clients & Recent Financial Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recent Signups */}
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Últimos Cadastros</h2>
            <button
              type="button"
              onClick={() => onNavigate('admin_clients')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Ver lista
            </button>
          </div>
          {managedStores.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum cliente cadastrado ainda.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {managedStores.slice(0, 5).map(rec => {
                const health = getClientHealth(rec);
                return (
                  <div key={rec.tenant.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {rec.ownerName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {rec.tenant.name} • {rec.ownerEmail}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${health.badgeClass}`}
                      >
                        {health.shortLabel}
                      </span>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {formatDateBR(rec.registeredAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Financial Entries */}
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Movimentações Financeiras</h2>
            <button
              type="button"
              onClick={() => onNavigate('admin_finance')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Abrir Financeiro
            </button>
          </div>
          {adminFinancialEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Renovações e pagamentos recebidos aparecerão aqui automaticamente.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {adminFinancialEntries.slice(0, 5).map(entry => (
                <div key={entry.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {entry.ownerName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {FINANCIAL_TYPE_LABELS[entry.type] || entry.type} • {entry.storeName}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-xs font-bold font-mono tabular-nums ${
                        entry.amount === 0
                          ? 'text-sky-600 dark:text-sky-400'
                          : entry.status === 'paid'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {entry.amount === 0 ? 'Cortesia' : formatCurrencyBRL(entry.amount)}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {formatDateBR(entry.referenceDate)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
