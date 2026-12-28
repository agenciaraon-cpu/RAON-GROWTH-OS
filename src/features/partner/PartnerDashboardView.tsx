import React, { useMemo, useState } from 'react';
import {
  Handshake,
  LayoutDashboard,
  Store,
  ReceiptText,
  UserCog,
  LogOut,
  Copy,
  Check,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Sun,
  Moon,
  Lock,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { PixKeyType } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { formatCurrencyBRL, formatDateBR } from '../../lib/adminHelpers';
import { formatPhoneBR } from '../../lib/birthdays';
import {
  buildPartnerReferralUrl,
  buildPartnerShareWhatsAppUrl,
  buildPartnerToSupportWhatsAppUrl,
  calculateCommissionPerActiveStore,
  computePartnerBalance,
  formatMonthLabelBR,
  getReferredStoreStatus,
  PARTNER_COMMISSION_STATUS_LABELS,
  PARTNER_STATUS_BADGE,
  PARTNER_STATUS_LABELS,
  PIX_KEY_TYPE_LABELS,
  roundMoney,
} from '../../lib/partnerHelpers';

type PartnerTab = 'summary' | 'stores' | 'ledger' | 'profile';

export const PartnerDashboardView: React.FC = () => {
  const {
    currentPartner,
    managedStores,
    partnerCommissions,
    partnerPayouts,
    partnerProgramSettings,
    adminSettings,
    updatePartnerSelfData,
    logout,
  } = useAuth();
  const { effectiveTheme, toggleTheme } = useTheme();

  const [tab, setTab] = useState<PartnerTab>('summary');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Self edit form (requires password confirmation)
  const [whatsapp, setWhatsapp] = useState(currentPartner?.whatsapp || '');
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>(currentPartner?.pixKeyType || 'cpf');
  const [pixKeyValue, setPixKeyValue] = useState(currentPartner?.pixKeyValue || '');
  const [pixHolderName, setPixHolderName] = useState(currentPartner?.pixHolderName || '');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const referredStores = useMemo(() => {
    if (!currentPartner) return [];
    return managedStores
      .filter(s => s.partnerId === currentPartner.id)
      .map(s => {
        const status = getReferredStoreStatus(s);
        const totalCommission = roundMoney(
          partnerCommissions
            .filter(c => c.partnerId === currentPartner.id && c.tenantId === s.tenant.id)
            .reduce((sum, c) => sum + c.amount, 0)
        );
        return {
          id: s.tenant.id,
          storeName: s.tenant.name,
          city: s.city || s.tenant.city || '—',
          registeredAt: s.registeredAt,
          status,
          totalCommission,
        };
      });
  }, [currentPartner, managedStores, partnerCommissions]);

  const balance = useMemo(() => {
    if (!currentPartner) {
      return {
        availableBalance: 0,
        currentMonthCommission: 0,
        totalReceived: 0,
        totalGenerated: 0,
        availableCommissionIds: [],
        availablePeriodLabel: '—',
      };
    }
    return computePartnerBalance(currentPartner.id, partnerCommissions, partnerPayouts);
  }, [currentPartner, partnerCommissions, partnerPayouts]);

  const myCommissions = useMemo(() => {
    if (!currentPartner) return [];
    return partnerCommissions
      .filter(c => c.partnerId === currentPartner.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [currentPartner, partnerCommissions]);

  const myPayouts = useMemo(() => {
    if (!currentPartner) return [];
    return partnerPayouts
      .filter(p => p.partnerId === currentPartner.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [currentPartner, partnerPayouts]);

  if (!currentPartner) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F3F6FB] dark:bg-[#0B1225]">
        <div className="max-w-md w-full bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Não foi possível carregar seu perfil de parceiro.
          </p>
          <button
            type="button"
            onClick={() => logout()}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
          >
            Voltar ao login
          </button>
        </div>
      </div>
    );
  }

  const referralUrl = buildPartnerReferralUrl(currentPartner.referralCode);
  const shareUrl = buildPartnerShareWhatsAppUrl(currentPartner.referralCode, currentPartner.fullName);
  const supportUrl = buildPartnerToSupportWhatsAppUrl(adminSettings.adminWhatsApp, currentPartner);

  const activeCount = referredStores.filter(s => s.status.key === 'active').length;
  const trialCount = referredStores.filter(s => s.status.key === 'trial').length;
  const canceledCount = referredStores.filter(s => s.status.key === 'canceled').length;
  const commissionPerStore = calculateCommissionPerActiveStore(partnerProgramSettings.commissionPercent);
  const estimatedMonthlyRecurring = roundMoney(activeCount * commissionPerStore);

  const handleCopy = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // ignore
    }
  };

  const handleSaveSelfData = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);
    const res = updatePartnerSelfData({
      whatsapp,
      pixKeyType,
      pixKeyValue,
      pixHolderName,
      confirmPassword,
    });
    if (!res.success) {
      setSaveFeedback({ type: 'err', msg: res.error || 'Não foi possível atualizar.' });
      return;
    }
    setConfirmPassword('');
    setSaveFeedback({ type: 'ok', msg: 'Dados de contato e chave Pix atualizados com sucesso!' });
  };

  const tabs: { id: PartnerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'summary', label: 'Resumo', icon: LayoutDashboard },
    { id: 'stores', label: 'Lojas Indicadas', icon: Store },
    { id: 'ledger', label: 'Extrato & Pagamentos', icon: ReceiptText },
    { id: 'profile', label: 'Meus Dados & Termos', icon: UserCog },
  ];

  return (
    <div className="min-h-screen bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  Painel do Parceiro
                </p>
                <span
                  className={`hidden sm:inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${PARTNER_STATUS_BADGE[currentPartner.status]}`}
                >
                  {PARTNER_STATUS_LABELS[currentPartner.status]}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {currentPartner.fullName} • Código <span className="font-mono font-bold">{currentPartner.referralCode}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span>Suporte RAON</span>
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              title="Alternar tema"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {effectiveTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto pb-2">
          {tabs.map(t => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {currentPartner.status === 'paused' && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Seu perfil está <strong>pausado</strong>. Novas lojas que usarem seu link não serão vinculadas até a reativação pela equipe RAON.
            </span>
          </div>
        )}

        {/* SUMMARY TAB */}
        {tab === 'summary' && (
          <div className="space-y-6">
            {/* Referral Box */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
              <div className="lg:col-span-2 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Meu Link & Código de Indicação
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-mono text-base font-black tracking-wider">
                    {currentPartner.referralCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(currentPartner.referralCode, 'code')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copiado!' : 'Copiar código'}</span>
                  </button>
                </div>
                <p className="text-xs font-mono text-blue-600 dark:text-blue-400 break-all">{referralUrl}</p>
              </div>
              <div className="flex flex-col sm:flex-row lg:flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(referralUrl, 'link')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold cursor-pointer"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? 'Link copiado!' : 'Copiar link'}</span>
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  <span>Compartilhar no WhatsApp</span>
                </a>
              </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Lojas Ativas
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
                <p className="text-2xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {activeCount}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Em Teste
                  </span>
                  <Clock className="w-4 h-4 text-sky-500" />
                </div>
                <p className="text-2xl font-black font-mono tabular-nums text-sky-600 dark:text-sky-400">
                  {trialCount}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Canceladas
                  </span>
                  <XCircle className="w-4 h-4 text-red-500" />
                </div>
                <p className="text-2xl font-black font-mono tabular-nums text-red-600 dark:text-red-400">
                  {canceledCount}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Comissão do Mês
                  </span>
                  <TrendingUp className="w-4 h-4 text-blue-500" />
                </div>
                <p className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatCurrencyBRL(balance.currentMonthCommission)}
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  {partnerProgramSettings.commissionPercent}% ({formatCurrencyBRL(commissionPerStore)}/loja ativa) • Previsão: {formatCurrencyBRL(estimatedMonthlyRecurring)}/mês
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-emerald-500/30">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                    Saldo Disponível
                  </span>
                  <DollarSign className="w-4 h-4 text-emerald-500" />
                </div>
                <p className="text-2xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrencyBRL(balance.availableBalance)}
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Mínimo p/ repasse: {formatCurrencyBRL(partnerProgramSettings.minPayoutAmount)} (dia {partnerProgramSettings.payoutDay})
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Total Já Recebido
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-slate-400" />
                </div>
                <p className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatCurrencyBRL(balance.totalReceived)}
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Total gerado: {formatCurrencyBRL(balance.totalGenerated)}
                </p>
              </div>
            </div>

            <div className="sm:hidden">
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>Falar com o Suporte RAON</span>
              </a>
            </div>
          </div>
        )}

        {/* REFERRED STORES TAB (strictly summary fields only) */}
        {tab === 'stores' && (
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Lojas Indicadas</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Resumo das lojas cadastradas com o seu código de indicação (sem acesso a vendas, clientes ou produtos).
              </p>
            </div>
            {referredStores.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhuma loja vinculada ainda. Compartilhe seu link de indicação para começar a faturar comissões.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Loja</th>
                      <th className="py-3 px-4">Cidade</th>
                      <th className="py-3 px-4">Cadastro</th>
                      <th className="py-3 px-4">Status da Assinatura</th>
                      <th className="py-3 px-4 text-right">Comissão Gerada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {referredStores.map(st => (
                      <tr key={st.id}>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{st.storeName}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{st.city}</td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {formatDateBR(st.registeredAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${st.status.badgeClass}`}>
                            {st.status.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyBRL(st.totalCommission)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* LEDGER & PAYOUTS TAB */}
        {tab === 'ledger' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Extrato de Comissões</h2>
              </div>
              {myCommissions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma comissão gerada ainda.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Loja</th>
                        <th className="py-3 px-4">Mês Ref.</th>
                        <th className="py-3 px-4">Tipo / %</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {myCommissions.map(c => (
                        <tr key={c.id}>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900 dark:text-white">{c.storeName}</p>
                            {c.notes && <p className="text-[10px] text-slate-400">{c.notes}</p>}
                          </td>
                          <td className="py-3 px-4 font-mono">{formatMonthLabelBR(c.referenceMonth)}</td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {c.type === 'reversal' ? 'Estorno' : `Comissão (${c.percent}%)`}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                c.status === 'paid'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                  : c.status === 'reversed'
                                  ? 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
                              }`}
                            >
                              {PARTNER_COMMISSION_STATUS_LABELS[c.status]}
                            </span>
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                              c.amount < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatCurrencyBRL(c.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Histórico de Pagamentos Recebidos</h2>
              </div>
              {myPayouts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Nenhum pagamento recebido até o momento.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4">Período</th>
                        <th className="py-3 px-4">Chave Pix</th>
                        <th className="py-3 px-4 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {myPayouts.map(p => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono">{formatDateBR(p.paidDate)}</td>
                          <td className="py-3 px-4">{p.periodLabel}</td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                            {PIX_KEY_TYPE_LABELS[p.pixKeyType]}: {p.pixKeyValue}
                          </td>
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

        {/* PROFILE & TERMS TAB */}
        {tab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveSelfData}
              className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 text-xs"
            >
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Atualizar WhatsApp e Chave Pix
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Por segurança, informe sua senha atual para confirmar qualquer alteração.
                </p>
              </div>

              {saveFeedback && (
                <div
                  className={`p-3 rounded-xl border font-medium ${
                    saveFeedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                      : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
                  }`}
                >
                  {saveFeedback.msg}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">WhatsApp</label>
                <input
                  type="text"
                  required
                  value={whatsapp}
                  onChange={e => setWhatsapp(formatPhoneBR(e.target.value))}
                  placeholder="(75) 99999-9999"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tipo da Chave Pix</label>
                  <select
                    value={pixKeyType}
                    onChange={e => setPixKeyType(e.target.value as PixKeyType)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                  >
                    {(Object.keys(PIX_KEY_TYPE_LABELS) as PixKeyType[]).map(k => (
                      <option key={k} value={k}>
                        {PIX_KEY_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Chave Pix</label>
                  <input
                    type="text"
                    required
                    value={pixKeyValue}
                    onChange={e => setPixKeyValue(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Titular da Conta
                </label>
                <input
                  type="text"
                  required
                  value={pixHolderName}
                  onChange={e => setPixHolderName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 mb-1">
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Confirmar Senha Atual *</span>
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Digite sua senha para salvar"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold cursor-pointer"
              >
                Salvar Alterações
              </button>
            </form>

            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Termos do Programa de Parceiros
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Aceito em {formatDateBR(currentPartner.termsAcceptedAt)} • Código: <strong className="font-mono">{currentPartner.referralCode}</strong>
              </p>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed max-h-96 overflow-y-auto">
                {partnerProgramSettings.termsText}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PartnerDashboardView;
