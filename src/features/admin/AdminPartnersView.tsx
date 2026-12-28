import React, { useMemo, useState } from 'react';
import {
  Handshake,
  Search,
  UserPlus,
  PauseCircle,
  PlayCircle,
  Ban,
  Eye,
  Copy,
  Check,
  DollarSign,
  Download,
  Settings,
  ShieldAlert,
  BarChart3,
  CheckCircle2,
  X,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { PartnerRecord, PartnerStatus, PixKeyType } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { formatCurrencyBRL, formatDateBR, getTodayYMD } from '../../lib/adminHelpers';
import { formatPhoneBR } from '../../lib/birthdays';
import { exportToCsv } from '../../lib/financeHelpers';
import {
  buildAdminToPartnerWhatsAppUrl,
  buildPartnerReferralUrl,
  calculateCommissionPerActiveStore,
  computePartnerBalance,
  formatCPF,
  formatMonthLabelBR,
  getReferredStoreStatus,
  maskCPF,
  PARTNER_AUDIT_ACTION_LABELS,
  PARTNER_STATUS_BADGE,
  PARTNER_STATUS_LABELS,
  PIX_KEY_TYPE_LABELS,
  roundMoney,
} from '../../lib/partnerHelpers';
import { SINGLE_PLAN_PRICE } from '../../lib/plans';

type AdminPartnerTab = 'partners' | 'payouts' | 'reports' | 'settings' | 'audit';

export const AdminPartnersView: React.FC = () => {
  const {
    partners,
    managedStores,
    partnerCommissions,
    partnerPayouts,
    partnerProgramSettings,
    partnerAuditLogs,
    registerPartner,
    adminUpdatePartnerStatus,
    adminMarkPartnerPayoutPaid,
    updatePartnerProgramSettings,
  } = useAuth();

  const [tab, setTab] = useState<AdminPartnerTab>('partners');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PartnerStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Partner Modal
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newCpf, setNewCpf] = useState('');
  const [newWhatsapp, setNewWhatsapp] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCityState, setNewCityState] = useState('');
  const [newPixKeyType, setNewPixKeyType] = useState<PixKeyType>('cpf');
  const [newPixKeyValue, setNewPixKeyValue] = useState('');
  const [newPixHolderName, setNewPixHolderName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newError, setNewError] = useState<string | null>(null);
  const [createdPartner, setCreatedPartner] = useState<PartnerRecord | null>(null);

  // Partner Details Modal
  const [detailsPartner, setDetailsPartner] = useState<PartnerRecord | null>(null);

  // Mark Payout Modal
  const [payoutTarget, setPayoutTarget] = useState<{
    partner: PartnerRecord;
    amount: number;
    periodLabel: string;
  } | null>(null);
  const [payoutDate, setPayoutDate] = useState(getTodayYMD());
  const [payoutNotes, setPayoutNotes] = useState('');
  const [payoutFeedback, setPayoutFeedback] = useState<string | null>(null);

  // Status confirmation modal (for terminate/pause with reason)
  const [statusModal, setStatusModal] = useState<{
    partner: PartnerRecord;
    nextStatus: PartnerStatus;
  } | null>(null);
  const [statusReason, setStatusReason] = useState('');

  // Settings local form
  const [cfgPercent, setCfgPercent] = useState(String(partnerProgramSettings.commissionPercent));
  const [cfgMin, setCfgMin] = useState(partnerProgramSettings.minPayoutAmount.toFixed(2).replace('.', ','));
  const [cfgDay, setCfgDay] = useState(String(partnerProgramSettings.payoutDay));
  const [cfgAllowSignups, setCfgAllowSignups] = useState(partnerProgramSettings.allowNewSignups);
  const [cfgSavedMsg, setCfgSavedMsg] = useState(false);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  // Enriched partner rows
  const enrichedPartners = useMemo(() => {
    return partners.map(p => {
      const stores = managedStores.filter(s => s.partnerId === p.id);
      const activeStores = stores.filter(s => getReferredStoreStatus(s).key === 'active').length;
      const balance = computePartnerBalance(p.id, partnerCommissions, partnerPayouts);
      return {
        partner: p,
        totalStores: stores.length,
        activeStores,
        stores,
        balance,
      };
    });
  }, [partners, managedStores, partnerCommissions, partnerPayouts]);

  const filteredPartners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedPartners.filter(({ partner }) => {
      if (statusFilter !== 'all' && partner.status !== statusFilter) return false;
      if (!q) return true;
      return (
        partner.fullName.toLowerCase().includes(q) ||
        partner.referralCode.toLowerCase().includes(q) ||
        partner.email.toLowerCase().includes(q) ||
        partner.cityState.toLowerCase().includes(q)
      );
    });
  }, [enrichedPartners, search, statusFilter]);

  const eligibleForPayout = useMemo(
    () =>
      enrichedPartners
        .filter(e => e.balance.availableBalance >= partnerProgramSettings.minPayoutAmount)
        .sort((a, b) => b.balance.availableBalance - a.balance.availableBalance),
    [enrichedPartners, partnerProgramSettings.minPayoutAmount]
  );

  const accumulating = useMemo(
    () =>
      enrichedPartners
        .filter(
          e =>
            e.balance.availableBalance > 0 &&
            e.balance.availableBalance < partnerProgramSettings.minPayoutAmount
        )
        .sort((a, b) => b.balance.availableBalance - a.balance.availableBalance),
    [enrichedPartners, partnerProgramSettings.minPayoutAmount]
  );

  // Reports
  const monthlyReport = useMemo(() => {
    const map = new Map<string, { month: string; generated: number; paid: number }>();
    for (const c of partnerCommissions) {
      const cur = map.get(c.referenceMonth) || { month: c.referenceMonth, generated: 0, paid: 0 };
      cur.generated = roundMoney(cur.generated + c.amount);
      map.set(c.referenceMonth, cur);
    }
    for (const p of partnerPayouts) {
      const mk = (p.paidDate || '').slice(0, 7);
      if (!mk) continue;
      const cur = map.get(mk) || { month: mk, generated: 0, paid: 0 };
      cur.paid = roundMoney(cur.paid + p.amount);
      map.set(mk, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [partnerCommissions, partnerPayouts]);

  const topPartners = useMemo(
    () =>
      [...enrichedPartners]
        .sort((a, b) => b.activeStores - a.activeStores || b.totalStores - a.totalStores)
        .slice(0, 10),
    [enrichedPartners]
  );

  const handleExportPayoutList = () => {
    const rows: (string | number)[][] = eligibleForPayout.map(e => [
      e.partner.fullName,
      formatCPF(e.partner.cpf),
      e.partner.referralCode,
      PIX_KEY_TYPE_LABELS[e.partner.pixKeyType],
      e.partner.pixKeyValue,
      e.partner.pixHolderName,
      e.balance.availablePeriodLabel,
      e.balance.availableBalance.toFixed(2).replace('.', ','),
    ]);
    exportToCsv(
      `comissoes_a_pagar_${getTodayYMD().slice(0, 7)}.csv`,
      ['Parceiro', 'CPF', 'Código', 'Tipo Chave Pix', 'Chave Pix', 'Titular', 'Período', 'Valor (R$)'],
      rows
    );
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewError(null);
    const res = await registerPartner(
      {
        fullName: newFullName,
        cpf: newCpf,
        whatsapp: newWhatsapp,
        email: newEmail,
        cityState: newCityState,
        pixKeyType: newPixKeyType,
        pixKeyValue: newPixKeyValue,
        pixHolderName: newPixHolderName,
        password: newPassword,
        acceptedTerms: true,
      },
      { autoLogin: false }
    );
    if (!res.success || !res.partner) {
      setNewError(res.error || 'Não foi possível cadastrar o parceiro.');
      return;
    }
    setCreatedPartner(res.partner);
    setNewFullName('');
    setNewCpf('');
    setNewWhatsapp('');
    setNewEmail('');
    setNewCityState('');
    setNewPixKeyValue('');
    setNewPixHolderName('');
    setNewPassword('');
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPct = Number(cfgPercent.replace(',', '.'));
    const parsedMin = Number(cfgMin.replace(/\./g, '').replace(',', '.'));
    const parsedDay = parseInt(cfgDay, 10);
    updatePartnerProgramSettings({
      commissionPercent: Number.isFinite(parsedPct) ? Math.max(0, Math.min(100, parsedPct)) : 30,
      minPayoutAmount: Number.isFinite(parsedMin) ? Math.max(0, parsedMin) : 50,
      payoutDay: Number.isFinite(parsedDay) ? Math.max(1, Math.min(28, parsedDay)) : 10,
      allowNewSignups: cfgAllowSignups,
    });
    setCfgSavedMsg(true);
    setTimeout(() => setCfgSavedMsg(false), 3000);
  };

  const tabs: { id: AdminPartnerTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'partners', label: 'Parceiros', icon: Handshake, badge: partners.length || undefined },
    { id: 'payouts', label: 'Comissões a Pagar', icon: DollarSign, badge: eligibleForPayout.length || undefined },
    { id: 'reports', label: 'Relatórios', icon: BarChart3 },
    { id: 'settings', label: 'Configurações', icon: Settings },
    { id: 'audit', label: 'Auditoria', icon: ShieldAlert },
  ];

  const totalAvailableAll = roundMoney(enrichedPartners.reduce((s, e) => s + e.balance.availableBalance, 0));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Parceiros & Comissões
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Gestão do programa de indicação ({partnerProgramSettings.commissionPercent}% sobre mensalidades pagas, mínimo {formatCurrencyBRL(partnerProgramSettings.minPayoutAmount)}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreatedPartner(null);
            setNewError(null);
            setIsNewModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap cursor-pointer transition"
        >
          <UserPlus className="w-4 h-4" />
          <span>Novo Parceiro</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Parceiros Ativos</p>
          <p className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {partners.filter(p => p.status === 'active').length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Lojas Indicadas</p>
          <p className="text-2xl font-black font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-1">
            {managedStores.filter(s => Boolean(s.partnerId)).length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Prontos p/ Pagar</p>
          <p className="text-2xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {eligibleForPayout.length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Saldo em Aberto</p>
          <p className="text-2xl font-black font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrencyBRL(totalAvailableAll)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map(t => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer transition ${
                active
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                  : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/10">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PARTNERS LIST */}
      {tab === 'partners' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nome, código, e-mail ou cidade..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs outline-hidden"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(['all', 'active', 'paused', 'terminated'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                      : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st === 'all' ? 'Todos' : PARTNER_STATUS_LABELS[st]}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {filteredPartners.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum parceiro cadastrado ainda. Clique em <strong>Novo Parceiro</strong> ou aguarde autocadastros na tela inicial.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Parceiro / Código</th>
                      <th className="py-3 px-4">Cidade / Contato</th>
                      <th className="py-3 px-4 text-center">Lojas (Ativas/Total)</th>
                      <th className="py-3 px-4 text-right">Saldo Disp.</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredPartners.map(({ partner, totalStores, activeStores, balance }) => {
                      const waUrl = buildAdminToPartnerWhatsAppUrl(partner, balance.availableBalance);
                      return (
                        <tr key={partner.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900 dark:text-white">{partner.fullName}</p>
                            <p className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                              {partner.referralCode}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-slate-700 dark:text-slate-300">{partner.cityState}</p>
                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {partner.whatsapp}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-center font-mono tabular-nums font-bold">
                            <span className="text-emerald-600 dark:text-emerald-400">{activeStores}</span> / {totalStores}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                            {formatCurrencyBRL(balance.availableBalance)}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${PARTNER_STATUS_BADGE[partner.status]}`}>
                              {PARTNER_STATUS_LABELS[partner.status]}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailsPartner(partner)}
                                title="Ver detalhes e link"
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Chamar no WhatsApp"
                                  className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {partner.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStatusReason('');
                                    setStatusModal({ partner, nextStatus: 'paused' });
                                  }}
                                  title="Pausar parceiro"
                                  className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                                >
                                  <PauseCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {partner.status !== 'active' && partner.status !== 'terminated' && (
                                <button
                                  type="button"
                                  onClick={() => adminUpdatePartnerStatus(partner.id, 'active', 'Reativado pelo Super Admin')}
                                  title="Reativar parceiro"
                                  className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white cursor-pointer"
                                >
                                  <PlayCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {partner.status !== 'terminated' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStatusReason('');
                                    setStatusModal({ partner, nextStatus: 'terminated' });
                                  }}
                                  title="Encerrar parceiro"
                                  className="p-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: COMISSÕES A PAGAR */}
      {tab === 'payouts' && (
        <div className="space-y-6">
          {payoutFeedback && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{payoutFeedback}</span>
            </div>
          )}

          {/* Eligible (>= minimum) */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Prontos para Pagamento (saldo ≥ {formatCurrencyBRL(partnerProgramSettings.minPayoutAmount)})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dia padrão de repasse: dia {partnerProgramSettings.payoutDay} de cada mês.
                </p>
              </div>
              {eligibleForPayout.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportPayoutList}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar CSV</span>
                </button>
              )}
            </div>
            {eligibleForPayout.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum parceiro atingiu o valor mínimo de {formatCurrencyBRL(partnerProgramSettings.minPayoutAmount)} neste momento.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Parceiro</th>
                      <th className="py-3 px-4">Chave Pix</th>
                      <th className="py-3 px-4">Período</th>
                      <th className="py-3 px-4 text-right">Valor Total</th>
                      <th className="py-3 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {eligibleForPayout.map(({ partner, balance }) => (
                      <tr key={partner.id}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{partner.fullName}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{partner.referralCode}</p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div>
                              <p className="font-mono text-slate-900 dark:text-white">{partner.pixKeyValue}</p>
                              <p className="text-[10px] text-slate-500">
                                {PIX_KEY_TYPE_LABELS[partner.pixKeyType]} • {partner.pixHolderName}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(partner.pixKeyValue, `pix-${partner.id}`)}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
                              title="Copiar chave Pix"
                            >
                              {copiedId === `pix-${partner.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">{balance.availablePeriodLabel}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-black text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyBRL(balance.availableBalance)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setPayoutDate(getTodayYMD());
                              setPayoutNotes('');
                              setPayoutTarget({
                                partner,
                                amount: balance.availableBalance,
                                periodLabel: balance.availablePeriodLabel,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Marcar como pago</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Accumulating (< minimum) */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Acumulando (abaixo de {formatCurrencyBRL(partnerProgramSettings.minPayoutAmount)})
                </h2>
              </div>
            </div>
            {accumulating.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum parceiro acumulando saldo abaixo do mínimo.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {accumulating.map(({ partner, balance }) => (
                  <div key={partner.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{partner.fullName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {partner.referralCode} • {balance.availablePeriodLabel}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                      {formatCurrencyBRL(balance.availableBalance)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent payouts history */}
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Pagamentos Realizados</h2>
            </div>
            {partnerPayouts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum repasse registrado ainda.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4">Parceiro</th>
                      <th className="py-3 px-4">Período</th>
                      <th className="py-3 px-4">Pago por</th>
                      <th className="py-3 px-4 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {partnerPayouts.map(p => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-mono">{formatDateBR(p.paidDate)}</td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{p.partnerName}</p>
                          <p className="text-[10px] font-mono text-slate-500">{p.pixKeyValue}</p>
                        </td>
                        <td className="py-3 px-4">{p.periodLabel}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.paidByName}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyBRL(p.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportPayoutList}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Lista de Pagamento (Excel/CSV)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Comissões Geradas × Pagas por Mês
                </h2>
              </div>
              {monthlyReport.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Sem movimentações registradas ainda.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-3 px-4">Mês</th>
                      <th className="py-3 px-4 text-right">Geradas</th>
                      <th className="py-3 px-4 text-right">Pagas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {monthlyReport.map(m => (
                      <tr key={m.month}>
                        <td className="py-3 px-4 font-semibold">{formatMonthLabelBR(m.month)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-600 dark:text-blue-400 font-bold">
                          {formatCurrencyBRL(m.generated)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                          {formatCurrencyBRL(m.paid)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Top Parceiros por Clientes Ativos
                </h2>
              </div>
              {topPartners.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Nenhum parceiro cadastrado ainda.</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-3 px-4">Parceiro</th>
                      <th className="py-3 px-4 text-center">Ativos</th>
                      <th className="py-3 px-4 text-right">Total Gerado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {topPartners.map(({ partner, activeStores, balance }) => (
                      <tr key={partner.id}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{partner.fullName}</p>
                          <p className="text-[10px] font-mono text-slate-500">{partner.referralCode}</p>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {activeStores}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                          {formatCurrencyBRL(balance.totalGenerated)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 text-xs"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Configurações do Programa de Parceiros
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Alterações de percentual aplicam-se apenas a lançamentos futuros, sem alterar comissões anteriores.
            </p>
          </div>

          {cfgSavedMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 font-semibold">
              Configurações salvas e registradas na auditoria!
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Comissão (%)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={cfgPercent}
                onChange={e => setCfgPercent(e.target.value.replace(/[^\d.,]/g, ''))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Mínimo p/ Pagto (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={cfgMin}
                onChange={e => setCfgMin(e.target.value.replace(/[^\d.,]/g, ''))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Dia de Pagamento
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={cfgDay}
                onChange={e => setCfgDay(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300">
            Cálculo atual no plano de <strong>{formatCurrencyBRL(SINGLE_PLAN_PRICE)}/mês</strong>:{' '}
            <strong>
              {formatCurrencyBRL(
                calculateCommissionPerActiveStore(Number(cfgPercent.replace(',', '.')) || 0)
              )}{' '}
              por cliente ativo/mês
            </strong>{' '}
            (pagamento mensal via Pix todo dia {parseInt(cfgDay, 10) || 10}).
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={cfgAllowSignups}
              onChange={e => setCfgAllowSignups(e.target.checked)}
              className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
            />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Permitir novos cadastros de parceiros pelo aplicativo
            </span>
          </label>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
          >
            Salvar Configurações
          </button>
        </form>
      )}

      {/* TAB 5: AUDIT LOG */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Registro de Auditoria</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Histórico de trocas de vínculo, alterações de percentual, pagamentos marcados como pagos e mudanças de status.
            </p>
          </div>
          {partnerAuditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Nenhuma ação registrada ainda.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Data/Hora</th>
                    <th className="py-3 px-4">Ação</th>
                    <th className="py-3 px-4">Responsável</th>
                    <th className="py-3 px-4">Alvo / Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {partnerAuditLogs.map(log => (
                    <tr key={log.id}>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-500">
                        {new Date(log.createdAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {PARTNER_AUDIT_ACTION_LABELS[log.action] || log.action}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {log.actorName}
                      </td>
                      <td className="py-3 px-4">
                        {log.targetLabel && <p className="font-semibold text-slate-800 dark:text-slate-200">{log.targetLabel}</p>}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{log.details}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* NEW PARTNER MODAL */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-[#0F172A]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {createdPartner ? 'Parceiro Cadastrado!' : 'Novo Parceiro'}
              </h3>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdPartner ? (
              <div className="p-5 space-y-4 text-xs">
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold">
                  Parceiro <strong>{createdPartner.fullName}</strong> criado com código{' '}
                  <strong className="font-mono">{createdPartner.referralCode}</strong>.
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                  <p className="font-mono text-xs break-all text-blue-600 dark:text-blue-400">
                    {buildPartnerReferralUrl(createdPartner.referralCode)}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(buildPartnerReferralUrl(createdPartner.referralCode), 'new-link')}
                      className="flex-1 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
                    >
                      {copiedId === 'new-link' ? 'Link copiado!' : 'Copiar link'}
                    </button>
                    {buildAdminToPartnerWhatsAppUrl(createdPartner) && (
                      <a
                        href={buildAdminToPartnerWhatsAppUrl(createdPartner) || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-1.5"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>Enviar no WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreatePartner} className="p-5 space-y-3 text-xs">
                {newError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{newError}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Nome Completo *</label>
                    <input type="text" required value={newFullName} onChange={e => setNewFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">CPF *</label>
                    <input type="text" required value={newCpf} onChange={e => setNewCpf(formatCPF(e.target.value))} placeholder="000.000.000-00" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">WhatsApp *</label>
                    <input type="text" required value={newWhatsapp} onChange={e => setNewWhatsapp(formatPhoneBR(e.target.value))} placeholder="(75) 99999-9999" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">E-mail *</label>
                    <input type="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Cidade/UF *</label>
                    <input type="text" required value={newCityState} onChange={e => setNewCityState(e.target.value)} placeholder="Salvador/BA" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Tipo Chave Pix *</label>
                    <select value={newPixKeyType} onChange={e => setNewPixKeyType(e.target.value as PixKeyType)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      {(Object.keys(PIX_KEY_TYPE_LABELS) as PixKeyType[]).map(k => (
                        <option key={k} value={k}>{PIX_KEY_TYPE_LABELS[k]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Chave Pix *</label>
                    <input type="text" required value={newPixKeyValue} onChange={e => setNewPixKeyValue(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Titular da Conta Pix *</label>
                    <input type="text" required value={newPixHolderName} onChange={e => setNewPixHolderName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Senha Inicial *</label>
                    <input type="password" required minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Mínimo 6 caracteres" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button type="button" onClick={() => setIsNewModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer">Cancelar</button>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer">Cadastrar Parceiro</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* PARTNER DETAILS MODAL */}
      {detailsPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{detailsPartner.fullName}</h3>
                <p className="text-[11px] font-mono text-amber-600 dark:text-amber-400 font-bold">
                  {detailsPartner.referralCode}
                </p>
              </div>
              <button type="button" onClick={() => setDetailsPartner(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                  <span className="text-[10px] text-slate-400 block">E-mail</span>
                  <span className="font-semibold break-all">{detailsPartner.email}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                  <span className="text-[10px] text-slate-400 block">CPF</span>
                  <span className="font-mono font-semibold">{maskCPF(detailsPartner.cpf)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                  <span className="text-[10px] text-slate-400 block">WhatsApp</span>
                  <span className="font-mono font-semibold">{detailsPartner.whatsapp}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                  <span className="text-[10px] text-slate-400 block">Cidade/UF</span>
                  <span className="font-semibold">{detailsPartner.cityState}</span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block">Chave Pix ({PIX_KEY_TYPE_LABELS[detailsPartner.pixKeyType]})</span>
                <p className="font-mono font-bold text-slate-900 dark:text-white">{detailsPartner.pixKeyValue}</p>
                <p className="text-[11px] text-slate-500">Titular: {detailsPartner.pixHolderName}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="text-[10px] text-slate-400 block">Link de Indicação</span>
                <p className="font-mono text-[11px] text-blue-600 dark:text-blue-400 break-all">
                  {buildPartnerReferralUrl(detailsPartner.referralCode)}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(buildPartnerReferralUrl(detailsPartner.referralCode), 'det-link')}
                    className="flex-1 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
                  >
                    {copiedId === 'det-link' ? 'Copiado!' : 'Copiar link'}
                  </button>
                  {buildAdminToPartnerWhatsAppUrl(detailsPartner) && (
                    <a
                      href={buildAdminToPartnerWhatsAppUrl(detailsPartner) || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-1.5"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MARK PAYOUT PAID MODAL */}
      {payoutTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Confirmar Pagamento de Comissão</h3>
              <button type="button" onClick={() => setPayoutTarget(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                const res = adminMarkPartnerPayoutPaid(payoutTarget.partner.id, {
                  paidDate: payoutDate,
                  notes: payoutNotes,
                });
                if (res.success) {
                  setPayoutFeedback(
                    `Pagamento de ${formatCurrencyBRL(payoutTarget.amount)} para ${payoutTarget.partner.fullName} registrado com sucesso!`
                  );
                  setTimeout(() => setPayoutFeedback(null), 5000);
                }
                setPayoutTarget(null);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <p className="font-bold text-slate-900 dark:text-white">{payoutTarget.partner.fullName}</p>
                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  Pix ({PIX_KEY_TYPE_LABELS[payoutTarget.partner.pixKeyType]}): {payoutTarget.partner.pixKeyValue}
                </p>
                <p className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                  {formatCurrencyBRL(payoutTarget.amount)}
                </p>
                <p className="text-[10px] text-slate-500">Período: {payoutTarget.periodLabel}</p>
              </div>
              <div>
                <label className="block font-semibold mb-1">Data do Pagamento</label>
                <input type="date" required value={payoutDate} onChange={e => setPayoutDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Observação / Comprovante (opcional)</label>
                <input type="text" value={payoutNotes} onChange={e => setPayoutNotes(e.target.value)} placeholder="Ex: Transferido via Pix Banco X" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setPayoutTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">Confirmar Pago</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STATUS CHANGE MODAL */}
      {statusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {statusModal.nextStatus === 'paused' ? 'Pausar Parceiro' : 'Encerrar Parceiro'}
              </h3>
              <button type="button" onClick={() => setStatusModal(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                adminUpdatePartnerStatus(statusModal.partner.id, statusModal.nextStatus, statusReason.trim() || undefined);
                setStatusModal(null);
              }}
              className="p-5 space-y-3 text-xs"
            >
              <p className="text-slate-600 dark:text-slate-300">
                {statusModal.nextStatus === 'paused'
                  ? `Ao pausar ${statusModal.partner.fullName}, novas lojas que usarem o link não serão vinculadas.`
                  : `Ao encerrar ${statusModal.partner.fullName}, o acesso ao painel de parceiro será bloqueado e o link deixará de gerar indicações.`}
              </p>
              <div>
                <label className="block font-semibold mb-1">Motivo (opcional — salvo na auditoria)</label>
                <textarea rows={2} value={statusReason} onChange={e => setStatusReason(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setStatusModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer">Cancelar</button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer ${
                    statusModal.nextStatus === 'paused' ? 'bg-amber-600' : 'bg-red-600'
                  }`}
                >
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPartnersView;
