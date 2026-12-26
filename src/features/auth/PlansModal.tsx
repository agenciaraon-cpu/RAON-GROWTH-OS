import React, { useState } from 'react';
import { X, Check, Minus, ArrowRight, Sparkles, Palette, ExternalLink } from 'lucide-react';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import {
  BillingCycle,
  CUSTOM_STORE_WHATSAPP_DISPLAY,
  formatPlanPriceBRL,
  getCustomStoreWhatsAppUrl,
  getPlanPrice,
  getPlanYearlySavings,
  SYSTEM_INFO_URL,
  VAREJOU_PLANS,
  VarejouPlanId,
} from '../../lib/plans';

interface PlansModalProps {
  isOpen: boolean;
  initialCycle?: BillingCycle;
  onClose: () => void;
  onSelectPlan: (planId: VarejouPlanId, billingCycle: BillingCycle) => void;
}

export const PlansModal: React.FC<PlansModalProps> = ({
  isOpen,
  initialCycle = 'monthly',
  onClose,
  onSelectPlan,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initialCycle);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#0E172E]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-5 sm:px-7 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logovarejo.png"
              alt="Varejou"
              onError={e => {
                (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
              }}
              className="h-9 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                Planos Varejou
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Escolha o plano ideal para ativar sua loja agora
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar planos"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          {/* Billing Cycle Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Selecione a forma de cobrança desejada antes de seguir para o cadastro e pagamento:
            </p>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  billingCycle === 'yearly'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Anual (economize)
              </button>
            </div>
          </div>

          {/* Plans Grid (3 columns on lg) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {VAREJOU_PLANS.map(plan => {
              const price = getPlanPrice(plan.id, billingCycle);
              const altPrice = billingCycle === 'monthly' ? plan.yearlyPrice : plan.monthlyPrice;
              const savings = getPlanYearlySavings(plan.id);
              const isRecommended = Boolean(plan.recommended);

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col rounded-2xl p-5 border transition ${
                    isRecommended
                      ? 'bg-slate-950 dark:bg-[#081022] text-white border-amber-500/70 shadow-xl shadow-amber-500/10'
                      : 'bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <h3
                        className={`text-lg font-extrabold ${
                          isRecommended ? 'text-white' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        Plano {plan.name}
                      </h3>
                      <p
                        className={`text-xs mt-0.5 ${
                          isRecommended ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {plan.tagline}
                      </p>
                    </div>
                    {isRecommended && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0">
                        <Sparkles className="w-3 h-3" />
                        Destaque
                      </span>
                    )}
                  </div>

                  {/* Price */}
                  <div
                    className={`py-3.5 border-y ${
                      isRecommended
                        ? 'border-white/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-3xl font-black font-mono tabular-nums ${
                          isRecommended
                            ? 'text-amber-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {formatPlanPriceBRL(price)}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          isRecommended ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {billingCycle === 'yearly' ? '/ano' : '/mês'}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-1 font-mono tabular-nums ${
                        isRecommended ? 'text-emerald-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {billingCycle === 'yearly'
                        ? savings > 0
                          ? `Economia de ${formatPlanPriceBRL(savings)} vs. mensal (${formatPlanPriceBRL(altPrice)}/mês)`
                          : `Ou ${formatPlanPriceBRL(altPrice)}/mês no plano mensal`
                        : savings > 0
                        ? `Ou ${formatPlanPriceBRL(altPrice)}/ano (economize ${formatPlanPriceBRL(savings)})`
                        : `Ou ${formatPlanPriceBRL(altPrice)}/ano`}
                    </p>
                  </div>

                  {/* Features */}
                  <ul className="space-y-2.5 py-4 flex-1 text-xs">
                    {plan.features.map(feat => (
                      <li key={feat.label} className="flex items-start gap-2.5">
                        {feat.included ? (
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                              isRecommended
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                        ) : (
                          <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-slate-200 dark:bg-slate-800 text-slate-400">
                            <Minus className="w-3 h-3" />
                          </span>
                        )}
                        <span
                          className={
                            feat.included
                              ? isRecommended
                                ? 'text-slate-100 font-medium'
                                : 'text-slate-700 dark:text-slate-200 font-medium'
                              : 'text-slate-400 line-through'
                          }
                        >
                          {feat.label}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* CTA */}
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan.id, billingCycle)}
                    className={`w-full py-3 px-4 rounded-xl font-extrabold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer ${
                      isRecommended
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-lg shadow-amber-500/20'
                        : 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950'
                    }`}
                  >
                    <span>Obter {plan.name} e Pagar</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}

            {/* Loja Personalizada */}
            <div className="flex flex-col rounded-2xl p-5 border border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-500/10 text-slate-900 dark:text-slate-100">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Loja Personalizada
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Seu sistema exclusivo com a identidade da sua marca.
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Palette className="w-4 h-4" />
                </span>
              </div>

              <div className="py-3.5 border-y border-emerald-500/20">
                <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 block">
                  Falar com a Equipe
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  Projeto sob medida via WhatsApp: <strong className="font-mono">{CUSTOM_STORE_WHATSAPP_DISPLAY}</strong>
                </p>
              </div>

              <ul className="space-y-2.5 py-4 flex-1 text-xs">
                {[
                  'Sua própria logomarca no sistema',
                  'Suas cores e identidade visual exclusivas',
                  'Configuração e implantação assistida',
                  'Atendimento direto com a equipe',
                  'Recursos extras sob consulta',
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3 h-3" />
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 font-medium">{item}</span>
                  </li>
                ))}
              </ul>

              <a
                href={getCustomStoreWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>WhatsApp {CUSTOM_STORE_WHATSAPP_DISPLAY}</span>
              </a>

              <a
                href={SYSTEM_INFO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full mt-2.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500 text-slate-800 dark:text-slate-100 font-bold text-[11px] uppercase tracking-wide transition flex items-center justify-center gap-1.5 text-center"
              >
                <span>QUER SABER MAIS SOBRE NOSSO SISTEMA CLIQUE AQUI</span>
                <ExternalLink className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              </a>
            </div>
          </div>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            Ao escolher o plano Starter ou Essential, você cria sua loja e segue direto para o pagamento via Mercado Pago (Pix ou Cartão).
          </p>
        </div>
      </div>
    </div>
  );
};
