import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Phone,
  MapPin,
  FileText,
  KeyRound,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  Handshake,
  X,
  PauseCircle,
} from 'lucide-react';
import { PartnerRecord, PixKeyType } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { formatPhoneBR } from '../../lib/birthdays';
import {
  buildPartnerReferralUrl,
  buildPartnerShareWhatsAppUrl,
  calculateCommissionPerActiveStore,
  formatCPF,
  PIX_KEY_TYPE_LABELS,
} from '../../lib/partnerHelpers';
import { formatPlanPriceBRL, SINGLE_PLAN_PRICE } from '../../lib/plans';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';

interface PartnerRegisterViewProps {
  onSwitchToLogin: () => void;
  onSuccessEnterDashboard: () => void;
}

export const PartnerRegisterView: React.FC<PartnerRegisterViewProps> = ({
  onSwitchToLogin,
  onSuccessEnterDashboard,
}) => {
  const { registerPartner, partnerProgramSettings } = useAuth();
  const commissionPerStore = calculateCommissionPerActiveStore(partnerProgramSettings.commissionPercent);

  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [cityState, setCityState] = useState('');
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>('cpf');
  const [pixKeyValue, setPixKeyValue] = useState('');
  const [pixHolderName, setPixHolderName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdPartner, setCreatedPartner] = useState<PartnerRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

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
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (password !== confirmPassword) {
      setErrorMessage('As senhas informadas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerPartner(
        {
          fullName,
          cpf,
          whatsapp,
          email,
          cityState,
          pixKeyType,
          pixKeyValue,
          pixHolderName,
          password,
          acceptedTerms,
        },
        { autoLogin: false }
      );
      if (!res.success || !res.partner) {
        setErrorMessage(res.error || 'Não foi possível concluir seu cadastro.');
        return;
      }
      setCreatedPartner(res.partner);
    } finally {
      setSubmitting(false);
    }
  };

  const { login } = useAuth();
  const handleEnterDashboard = async () => {
    if (!createdPartner) return;
    const res = await login(createdPartner.email, password);
    if (res.success) {
      onSuccessEnterDashboard();
    } else {
      onSwitchToLogin();
    }
  };

  if (createdPartner) {
    const referralUrl = buildPartnerReferralUrl(createdPartner.referralCode);
    const shareUrl = buildPartnerShareWhatsAppUrl(createdPartner.referralCode, createdPartner.fullName);

    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
        <div className="w-full max-w-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Cadastro de Parceiro Concluído!
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Bem-vindo(a), <strong>{createdPartner.fullName}</strong>! Compartilhe seu código ou link abaixo para começar a indicar lojas.
            </p>
          </div>

          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Seu Código de Indicação
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-2xl font-black font-mono tracking-wider text-slate-900 dark:text-amber-400">
                  {createdPartner.referralCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(createdPartner.referralCode, 'code')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copiado!' : 'Copiar código'}</span>
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Seu Link Exclusivo de Indicação
              </p>
              <p className="text-xs font-mono text-blue-600 dark:text-blue-400 break-all mb-2.5">
                {referralUrl}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(referralUrl, 'link')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Link copiado!' : 'Copiar link'}</span>
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  <span>Enviar no WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
              Comissão recorrente vigente: <strong>{partnerProgramSettings.commissionPercent}%</strong> sobre cada mensalidade paga (
              <strong>{formatPlanPriceBRL(commissionPerStore)} por cliente ativo/mês</strong> no plano de {formatPlanPriceBRL(SINGLE_PLAN_PRICE)}). Pagamento mensal via Pix a partir de{' '}
              <strong>{formatPlanPriceBRL(partnerProgramSettings.minPayoutAmount)}</strong>{' '}
              (todo dia {partnerProgramSettings.payoutDay}).
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleEnterDashboard}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Acessar Painel do Parceiro</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
        <div>
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white transition mb-3 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar ao login</span>
          </button>

          <div className="flex items-center gap-4">
            <div className="bg-white rounded-2xl p-2 border border-slate-200 shadow-xs flex items-center justify-center shrink-0 w-16 h-16">
              <img
                src="/logovarejo.png"
                alt="Varejou"
                onError={e => {
                  (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
                }}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <Handshake className="w-3.5 h-3.5" />
                <span>Programa de Parceiros</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Seja um Parceiro Varejou
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Indique lojas e ganhe <strong>{partnerProgramSettings.commissionPercent}% recorrente</strong> (<strong>{formatPlanPriceBRL(commissionPerStore)} por cliente ativo/mês</strong>), com pagamento mensal via Pix.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {[10, 30, 50].map(count => (
              <div
                key={count}
                className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-center"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {count} lojas ativas
                </p>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                  {formatPlanPriceBRL(count * commissionPerStore)}
                  <span className="text-[10px] font-semibold">/mês</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {!partnerProgramSettings.allowNewSignups ? (
          <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2">
            <PauseCircle className="w-8 h-8 text-amber-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Novos cadastros pausados temporariamente
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              No momento não estamos recebendo novos cadastros de parceiros. Se você já é parceiro, volte à tela de login para acessar seu painel.
            </p>
            <button
              type="button"
              onClick={onSwitchToLogin}
              className="mt-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
            >
              Ir para o Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Ex: Maria Oliveira Santos"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">CPF *</label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={cpf}
                    onChange={e => setCpf(formatCPF(e.target.value))}
                    placeholder="000.000.000-00"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">WhatsApp *</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={whatsapp}
                    onChange={e => setWhatsapp(formatPhoneBR(e.target.value))}
                    placeholder="(75) 99999-9999"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">E-mail de Acesso *</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="voce@email.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Cidade / UF *</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={cityState}
                    onChange={e => setCityState(e.target.value)}
                    placeholder="Ex: Feira de Santana/BA"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-emerald-500" />
                <span>Dados Pix para Recebimento das Comissões</span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tipo da Chave *</label>
                  <select
                    value={pixKeyType}
                    onChange={e => setPixKeyType(e.target.value as PixKeyType)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
                  >
                    {(Object.keys(PIX_KEY_TYPE_LABELS) as PixKeyType[]).map(k => (
                      <option key={k} value={k}>
                        {PIX_KEY_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Chave Pix *</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={pixKeyValue}
                      onChange={e => setPixKeyValue(e.target.value)}
                      placeholder={
                        pixKeyType === 'cpf'
                          ? '000.000.000-00'
                          : pixKeyType === 'email'
                          ? 'sua-chave@email.com'
                          : pixKeyType === 'phone'
                          ? '(75) 99999-9999'
                          : 'Informe sua chave Pix'
                      }
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-hidden focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular da Conta Pix *
                  </label>
                  <input
                    type="text"
                    required
                    value={pixHolderName}
                    onChange={e => setPixHolderName(e.target.value)}
                    placeholder="Nome completo conforme cadastro no banco"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Senha *</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-hidden focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(p => !p)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Confirmar Senha *</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repita sua senha"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={e => setAcceptedTerms(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-amber-500 cursor-pointer"
              />
              <span className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                Li e aceito os{' '}
                <button
                  type="button"
                  onClick={e => {
                    e.preventDefault();
                    setShowTermsModal(true);
                  }}
                  className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Termos do Programa de Parceiros Varejou
                </button>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>{submitting ? 'Cadastrando parceiro...' : 'Concluir Cadastro de Parceiro'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          Já é parceiro ou lojista?{' '}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="font-bold text-[#345CF3] hover:underline cursor-pointer"
          >
            Fazer login
          </button>
        </div>
      </div>

      {/* Terms Modal */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Termos do Programa de Parceiros
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {partnerProgramSettings.termsText}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setShowTermsModal(false);
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Li e aceito os termos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PartnerRegisterView;
