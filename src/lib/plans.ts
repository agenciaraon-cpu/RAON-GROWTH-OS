export type VarejouPlanId = 'starter' | 'essential';
export type BillingCycle = 'monthly' | 'yearly';

export interface PlanFeatureItem {
  label: string;
  included: boolean;
}

export interface VarejouPlanConfig {
  id: VarejouPlanId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  recommended?: boolean;
  features: PlanFeatureItem[];
}

export const SELECTED_PLAN_STORAGE_KEY = 'varejou_selected_plan';
export const CUSTOM_STORE_WHATSAPP_NUMBER = '5575988644742';
export const CUSTOM_STORE_WHATSAPP_DISPLAY = '(75) 98864-4742';
export const SYSTEM_INFO_URL = 'https://varejouapp.netlify.app/';

export interface SelectedPlanState {
  planId: VarejouPlanId;
  billingCycle: BillingCycle;
}

export const VAREJOU_PLANS: VarejouPlanConfig[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Para organizar o caixa, estoque e clientes da sua loja.',
    monthlyPrice: 1.9,
    yearlyPrice: 290,
    features: [
      { label: 'PDV / Frente de Caixa completo', included: true },
      { label: 'Controle de roupas, produtos e estoque', included: true },
      { label: 'Clientes, crediário e aniversariantes', included: true },
      { label: 'Envio de resumos no WhatsApp', included: true },
      { label: 'Catálogo online', included: false },
      { label: 'Página de vendas', included: false },
      { label: 'Vendedor cadastrado extra', included: false },
      { label: 'Atendimento VIP', included: false },
    ],
  },
  {
    id: 'essential',
    name: 'Essential',
    tagline: 'Para vender mais no online com atendimento prioritário.',
    monthlyPrice: 49.9,
    yearlyPrice: 490,
    recommended: true,
    features: [
      { label: 'Tudo do plano Starter incluso', included: true },
      { label: 'Catálogo online para clientes', included: true },
      { label: 'Página de vendas exclusiva', included: true },
      { label: '1 vendedor cadastrado', included: true },
      { label: 'Atendimento VIP prioritário', included: true },
    ],
  },
];

export function getPlanConfig(planId?: VarejouPlanId): VarejouPlanConfig {
  return VAREJOU_PLANS.find(p => p.id === planId) || VAREJOU_PLANS[0];
}

export function getPlanPrice(planId: VarejouPlanId, billingCycle: BillingCycle): number {
  const plan = getPlanConfig(planId);
  return billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
}

export function getPlanDisplayName(planId: VarejouPlanId, billingCycle: BillingCycle): string {
  const plan = getPlanConfig(planId);
  return `Plano ${plan.name} (${billingCycle === 'yearly' ? 'Anual' : 'Mensal'})`;
}

export function getPlanYearlySavings(planId: VarejouPlanId): number {
  const plan = getPlanConfig(planId);
  return Math.max(0, plan.monthlyPrice * 12 - plan.yearlyPrice);
}

export function formatPlanPriceBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function saveSelectedPlan(selection: SelectedPlanState): void {
  try {
    localStorage.setItem(SELECTED_PLAN_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSelectedPlan(): SelectedPlanState {
  try {
    const raw = localStorage.getItem(SELECTED_PLAN_STORAGE_KEY);
    if (!raw) return { planId: 'starter', billingCycle: 'monthly' };
    const parsed = JSON.parse(raw);
    const planId: VarejouPlanId = parsed?.planId === 'essential' ? 'essential' : 'starter';
    const billingCycle: BillingCycle = parsed?.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    return { planId, billingCycle };
  } catch {
    return { planId: 'starter', billingCycle: 'monthly' };
  }
}

export function getCustomStoreWhatsAppUrl(): string {
  const message = encodeURIComponent(
    'Olá! Gostaria de falar com a equipe sobre a Loja Personalizada no Varejou (com minha logomarca, minhas cores e recursos sob medida).'
  );
  return `https://wa.me/${CUSTOM_STORE_WHATSAPP_NUMBER}?text=${message}`;
}
