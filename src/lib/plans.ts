export type VarejouPlanId = 'varejou';
export type BillingCycle = 'monthly';

export interface PlanFeatureItem {
  label: string;
  included: boolean;
}

export interface VarejouPlanConfig {
  id: VarejouPlanId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  recommended?: boolean;
  features: PlanFeatureItem[];
}

export const SELECTED_PLAN_STORAGE_KEY = 'varejou_selected_plan';
export const SINGLE_PLAN_PRICE = 29.9;
export const SINGLE_PLAN_NAME = 'Plano Varejou Mensal';
export const CUSTOM_STORE_WHATSAPP_NUMBER = '5575988644742';
export const CUSTOM_STORE_WHATSAPP_DISPLAY = '(75) 98864-4742';
export const SYSTEM_INFO_URL = 'https://varejouapp.netlify.app/';

export interface SelectedPlanState {
  planId: VarejouPlanId;
  billingCycle: BillingCycle;
}

export const VAREJOU_PLANS: VarejouPlanConfig[] = [
  {
    id: 'varejou',
    name: 'Varejou Mensal',
    tagline: 'Acesso completo para organizar o caixa, estoque, vendas e clientes da sua loja.',
    monthlyPrice: SINGLE_PLAN_PRICE,
    recommended: true,
    features: [
      { label: 'PDV / Frente de Caixa completo', included: true },
      { label: 'Cadastro de roupas, produtos e controle de estoque', included: true },
      { label: 'Clientes, crediário e contas a receber', included: true },
      { label: 'Aniversariantes do mês com envio no WhatsApp', included: true },
      { label: 'Histórico de vendas e recibos', included: true },
      { label: 'Equipe, permissões e suporte', included: true },
    ],
  },
];

export function getPlanConfig(_planId?: string): VarejouPlanConfig {
  return VAREJOU_PLANS[0];
}

export function getPlanPrice(_planId?: string, _billingCycle?: string): number {
  return SINGLE_PLAN_PRICE;
}

export function getPlanDisplayName(_planId?: string, _billingCycle?: string): string {
  return SINGLE_PLAN_NAME;
}

export function formatPlanPriceBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function saveSelectedPlan(_selection: SelectedPlanState): void {
  try {
    localStorage.setItem(
      SELECTED_PLAN_STORAGE_KEY,
      JSON.stringify({ planId: 'varejou', billingCycle: 'monthly' })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadSelectedPlan(): SelectedPlanState {
  return { planId: 'varejou', billingCycle: 'monthly' };
}

export function getCustomStoreWhatsAppUrl(): string {
  const message = encodeURIComponent(
    'Olá! Gostaria de falar com a equipe sobre a Loja Personalizada no Varejou (com minha logomarca, minhas cores e recursos sob medida).'
  );
  return `https://wa.me/${CUSTOM_STORE_WHATSAPP_NUMBER}?text=${message}`;
}
