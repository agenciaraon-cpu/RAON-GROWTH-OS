import React, { useState } from 'react';
import { 
  Lock, Mail, Eye, EyeOff, ArrowRight, 
  Sparkles, Palette, ExternalLink, Handshake
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { PlansModal } from './PlansModal';
import {
  BillingCycle,
  CUSTOM_STORE_WHATSAPP_DISPLAY,
  getCustomStoreWhatsAppUrl,
  SYSTEM_INFO_URL,
  VarejouPlanId,
} from '../../lib/plans';

interface LoginViewProps {
  onSwitchToRegister: () => void;
  onSwitchToPartnerRegister?: () => void;
  onSelectPlan?: (planId: VarejouPlanId, billingCycle: BillingCycle) => void;
  onOpenForgotPassword: () => void;
  onOpenSupabaseSetup: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onSwitchToRegister,
  onSwitchToPartnerRegister,
  onSelectPlan,
  onOpenForgotPassword,
}) => {
  const { login, isLoading } = useAuth();

  const [email, setEmail] = useState(() => {
    return localStorage.getItem('varejou_remembered_email') || localStorage.getItem('lucre_remembered_email') || localStorage.getItem('raon_remembered_email') || '';
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(Boolean(
    localStorage.getItem('varejou_remembered_email') || 
    localStorage.getItem('lucre_remembered_email') || 
    localStorage.getItem('raon_remembered_email')
  ));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPlansModalOpen, setIsPlansModalOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim()) {
      setErrorMessage('Por favor, informe seu e-mail de acesso.');
      return;
    }

    if (rememberEmail) {
      localStorage.setItem('varejou_remembered_email', email.trim());
    } else {
      localStorage.removeItem('varejou_remembered_email');
    }

    const res = await login(email.trim(), password);
    if (!res.success && res.error) {
      setErrorMessage(res.error);
    }
  };

  const handleSelectPlan = (planId: VarejouPlanId, billingCycle: BillingCycle) => {
    setIsPlansModalOpen(false);
    if (onSelectPlan) {
      onSelectPlan(planId, billingCycle);
    } else {
      onSwitchToRegister();
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
      {/* Painel Institucional Esquerdo */}
      <div className="lg:w-1/2 p-8 sm:p-12 lg:p-14 flex flex-col justify-between bg-linear-to-br from-[#0B1225] via-[#101A38] to-[#0B1225] text-white relative overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800">
        {/* Efeitos de iluminação sutil */}
        <div className="absolute top-0 right-0 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-20 bg-[#F59E0B]" />
        <div className="absolute bottom-0 left-0 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-15 bg-[#345CF3]" />

        {/* Topo do Painel com Logomarca Oficial */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-2xl p-2 shadow-lg inline-flex items-center justify-center shrink-0">
              <img 
                src="/logovarejo.png" 
                alt="Varejou" 
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
                }}
                className="h-14 sm:h-16 w-14 sm:w-16 object-contain"
              />
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            Sua loja. Seu controle.
          </span>
        </div>

        {/* Centro: Imagem top.png em destaque, grande, centralizada e sem nenhuma borda */}
        <div className="my-6 relative z-10 space-y-6 max-w-xl mx-auto w-full text-center">
          {/* Imagem top.png Grande, Centralizada e Chamativa (Sem nenhuma borda, fundo 100% transparente) */}
          <div className="w-full flex justify-center items-center py-2">
            <img 
              src="/top.png" 
              alt="Varejou — Gestão Comercial" 
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/assets/aistudio/top_3c38211a.png';
              }}
              className="w-full max-w-[520px] sm:max-w-[580px] h-auto object-contain select-none transform hover:scale-102 transition-transform duration-300 pointer-events-auto"
            />
          </div>

          {/* Título Principal */}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-tight">
            Mais vendas, controle total e máxima rentabilidade na sua loja.
          </h1>

          {/* Seção: Plano Único R$ 29,90/mês e Loja Personalizada */}
          <div className="p-5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-left space-y-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Plano Único Varejou
                </span>
              </div>
              <span className="text-[11px] text-slate-300">Sem fidelidade</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/50">
                <p className="text-xs font-extrabold text-white">Acesso Completo</p>
                <p className="text-lg font-black font-mono tabular-nums text-amber-400 mt-0.5">
                  R$ 29,90<span className="text-[11px] font-normal text-slate-200">/mês</span>
                </p>
                <p className="text-[10px] text-amber-200 mt-0.5">
                  PDV, estoque, clientes e recebimentos
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
                <p className="text-xs font-extrabold text-white">Loja Personalizada</p>
                <p className="text-xs font-bold text-emerald-300 mt-1.5">
                  Sua marca & cores
                </p>
                <p className="text-[10px] text-slate-300 mt-1">
                  Falar com a equipe sob medida
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsPlansModalOpen(true)}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:via-orange-400 hover:to-amber-500 text-slate-950 font-black text-sm sm:text-base shadow-xl shadow-amber-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Ver Tudo Incluso • R$ 29,90/mês</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Botão direto para Loja Personalizada no WhatsApp */}
          <a
            href={getCustomStoreWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full p-3.5 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-white transition flex flex-col sm:flex-row items-center justify-between gap-2.5 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Palette className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white">Loja Personalizada — Falar com a Equipe</p>
                <p className="text-[11px] text-emerald-200 truncate">
                  Sua logomarca, suas cores exclusivas e muito mais
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-white font-bold text-xs whitespace-nowrap shrink-0">
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span className="font-mono">{CUSTOM_STORE_WHATSAPP_DISPLAY}</span>
            </span>
          </a>

          {/* Botão: Quer saber mais sobre nosso sistema */}
          <a
            href={SYSTEM_INFO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/25 hover:border-amber-400/60 text-white font-extrabold text-xs sm:text-sm tracking-wide uppercase transition flex items-center justify-center gap-2 shadow-lg"
          >
            <span>QUER SABER MAIS SOBRE NOSSO SISTEMA CLIQUE AQUI</span>
            <ExternalLink className="w-4 h-4 text-amber-400 shrink-0" />
          </a>
        </div>

        {/* Rodapé institucional limpo */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-4">
          <span>Varejou • Gestão Comercial</span>
          <span>RAON Tecnologia</span>
        </div>
      </div>

      {/* Painel Direito: Formulário Limpo de Login */}
      <div className="lg:w-1/2 p-6 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md space-y-7">
          {/* Cabeçalho do Login */}
          <div className="text-center sm:text-left space-y-2">
            <div className="flex items-center justify-center sm:justify-start gap-2 mb-3 lg:hidden">
              <div className="bg-white rounded-2xl p-2 border border-slate-200 shadow-xs inline-flex items-center justify-center shrink-0">
                <img 
                  src="/logovarejo.png" 
                  alt="Varejou" 
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
                  }}
                  className="h-14 w-14 object-contain"
                />
              </div>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Acesse o Varejou
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Entre com suas credenciais para gerenciar sua loja comercial.
            </p>
          </div>

          {/* Mensagem de Erro (se houver) */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2 animate-in fade-in">
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Formulário com E-mail de Acesso e Senha */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                E-mail de acesso
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="email"
                  placeholder="seuemail@loja.com.br"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#345CF3] focus:ring-2 focus:ring-[#345CF3]/20 outline-hidden transition shadow-xs font-medium"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Senha
                </label>
                <button
                  type="button"
                  onClick={onOpenForgotPassword}
                  className="text-xs font-semibold text-[#345CF3] hover:underline cursor-pointer"
                >
                  Esqueci minha senha
                </button>
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#345CF3] focus:ring-2 focus:ring-[#345CF3]/20 outline-hidden transition shadow-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Lembrar e-mail */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="remember"
                checked={rememberEmail}
                onChange={e => setRememberEmail(e.target.checked)}
                className="w-4 h-4 rounded text-[#345CF3] focus:ring-[#345CF3] border-slate-300 dark:border-slate-700 cursor-pointer"
              />
              <label htmlFor="remember" className="text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                Lembrar preferência de e-mail neste navegador
              </label>
            </div>

            {/* Botão de Login Exato: "Entrar no Varejou" */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0B1225] via-[#101A38] to-[#0B1225] hover:from-[#15234A] hover:to-[#15234A] text-white font-extrabold text-sm transition shadow-lg shadow-slate-900/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 border border-slate-700/60"
            >
              <span>{isLoading ? 'Autenticando...' : 'Entrar no Varejou'}</span>
              <ArrowRight className="w-4 h-4 text-amber-400" />
            </button>
          </form>

          {/* Destaque Obrigatório: Não tem uma conta ainda? Cadastre a sua empresa agora mesmo */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 text-center">
            <div className="p-4 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border-2 border-amber-500/30 text-center space-y-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Não tem uma conta ainda?
              </p>
              <button
                type="button"
                onClick={onSwitchToRegister}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm transition shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Cadastre a sua empresa agora mesmo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {onSwitchToPartnerRegister && (
              <button
                type="button"
                onClick={onSwitchToPartnerRegister}
                className="mt-3 w-full py-2.5 px-4 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 hover:border-amber-500/60 text-slate-700 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Handshake className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Indique lojas: 30% recorrente (R$ 8,97/mês) via Pix</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modal Interativo de Planos */}
      <PlansModal
        isOpen={isPlansModalOpen}
        onClose={() => setIsPlansModalOpen(false)}
        onSelectPlan={handleSelectPlan}
      />
    </div>
  );
};

export default LoginView;
