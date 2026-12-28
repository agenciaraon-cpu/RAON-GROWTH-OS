import {
  ManagedStoreRecord,
  PartnerCommission,
  PartnerPayout,
  PartnerRecord,
  PartnerStatus,
  PixKeyType,
} from '../types';
import { formatCurrencyBRL, getClientHealth, getTodayYMD, normalizeWhatsAppDigits } from './adminHelpers';
import { SINGLE_PLAN_PRICE } from './plans';

export const PARTNER_REFERRAL_BASE_URL = 'https://varejou.netlify.app/';

export const DEFAULT_PARTNER_TERMS_TEXT = `TERMOS DO PROGRAMA DE PARCEIROS VAREJOU

1. OBJETO
O Programa de Parceiros Varejou permite que pessoas físicas ou jurídicas indiquem lojistas interessados no sistema Varejou e recebam comissão recorrente sobre as mensalidades efetivamente pagas pelas lojas vinculadas ao seu código de indicação.

2. COMISSÃO E ELEGIBILIDADE
- A comissão é recorrente e incide apenas sobre mensalidades confirmadas como pagas (no plano de R$ 29,90/mês com 30%, equivale a R$ 8,97 por cliente ativo/mês).
- Não há comissão sobre períodos de teste grátis, contas isentas, cortesias ou faturas não pagas.
- Em caso de cancelamento, estorno ou reembolso de uma mensalidade, o valor correspondente será estornado do saldo de comissões.
- O percentual de comissão vigente é definido pela administração da plataforma e aplica-se apenas a novos lançamentos futuros, nunca alterando comissões já registradas.

3. VÍNCULO DE INDICAÇÃO E ANTI-FRAUDE
- Cada loja indicada é vinculada permanentemente ao parceiro no momento do cadastro via link (?ref=CODIGO) ou preenchimento manual do código.
- É vedada a autoindicação: não será permitido vínculo quando o CPF ou e-mail do parceiro for igual ao do responsável pela loja.
- Parceiros com status "Pausado" ou "Encerrado" não geram novos vínculos de indicação.

4. PAGAMENTOS
- O repasse é realizado mensalmente via Pix para a chave cadastrada pelo parceiro, sempre que o saldo disponível atingir o valor mínimo configurado para o programa.
- Saldos abaixo do valor mínimo permanecem acumulados até atingir o piso de pagamento.
- A alteração de chave Pix e WhatsApp exige confirmação de senha na área "Meus Dados".

5. PRIVACIDADE E DADOS
- O parceiro visualiza apenas o resumo das lojas que indicou (nome da loja, cidade, data de cadastro, status da assinatura e comissões geradas), sem acesso a vendas, produtos, clientes ou dados internos dos lojistas.

6. DISPOSIÇÕES GERAIS
- A administração poderá pausar ou encerrar cadastros em caso de violação destes termos, fraude ou uso indevido da marca Varejou.`;

export const PIX_KEY_TYPE_LABELS: Record<PixKeyType, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  phone: 'Celular / WhatsApp',
  random: 'Chave Aleatória',
};

export const PARTNER_STATUS_LABELS: Record<PartnerStatus, string> = {
  active: 'Ativo',
  paused: 'Pausado',
  terminated: 'Encerrado',
};

export const PARTNER_STATUS_BADGE: Record<PartnerStatus, string> = {
  active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  paused: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
  terminated: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
};

export const PARTNER_COMMISSION_STATUS_LABELS: Record<PartnerCommission['status'], string> = {
  available: 'Disponível',
  paid: 'Pago',
  reversed: 'Estornado',
};

export const PARTNER_AUDIT_ACTION_LABELS: Record<string, string> = {
  partner_created: 'Parceiro criado',
  partner_status_changed: 'Status do parceiro alterado',
  partner_link_updated: 'Vínculo de loja corrigido',
  commission_percent_changed: 'Percentual alterado',
  program_settings_changed: 'Configurações do programa',
  commission_generated: 'Comissão gerada',
  commission_reversed: 'Comissão estornada',
  payout_marked_paid: 'Pagamento registrado',
  partner_pix_updated: 'Chave Pix / contato atualizado',
};

export function onlyDigits(value: string): string {
  return (value || '').replace(/\D/g, '');
}

export function formatCPF(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length > 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length > 6) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  if (d.length > 3) return `${d.slice(0, 3)}.${d.slice(3)}`;
  return d;
}

export function isValidCPF(value: string): boolean {
  const d = onlyDigits(value);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(d[i], 10) * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== parseInt(d[9], 10)) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(d[i], 10) * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === parseInt(d[10], 10);
}

export function roundMoney(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function calculateCommissionPerActiveStore(
  commissionPercent: number,
  monthlyPrice: number = SINGLE_PLAN_PRICE
): number {
  const pct = Number.isFinite(commissionPercent) ? Math.max(0, Math.min(100, commissionPercent)) : 0;
  return roundMoney(monthlyPrice * (pct / 100));
}

export function generateUniquePartnerCode(fullName: string, existingCodes: Iterable<string>): string {
  const used = new Set(Array.from(existingCodes).map(c => c.trim().toUpperCase()));
  const firstRaw = (fullName || 'PARCEIRO').trim().split(/\s+/)[0] || 'PARCEIRO';
  const normalized = firstRaw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 10) || 'PARCEIRO';

  for (let attempt = 0; attempt < 100; attempt++) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const candidate = `${normalized}${rand}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${normalized}${String(Date.now()).slice(-5)}`;
}

export function buildPartnerReferralUrl(code: string): string {
  const clean = (code || '').trim().toUpperCase();
  return `${PARTNER_REFERRAL_BASE_URL}?ref=${encodeURIComponent(clean)}`;
}

export function extractRefCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('ref');
    return raw ? raw.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export type ReferredStoreStatusKey = 'trial' | 'active' | 'overdue' | 'canceled';

export function getReferredStoreStatus(store: ManagedStoreRecord): {
  key: ReferredStoreStatusKey;
  label: string;
  badgeClass: string;
} {
  if (store.isBlocked || store.tenant.status === 'suspended' || store.tenant.status === 'inactive') {
    return {
      key: 'canceled',
      label: 'Cancelada',
      badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
    };
  }
  const health = getClientHealth(store);
  if (store.tenant.status === 'trial' || store.paymentStatus === 'pending') {
    return {
      key: 'trial',
      label: 'Teste',
      badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25',
    };
  }
  if (health.status === 'overdue') {
    return {
      key: 'overdue',
      label: 'Atrasada',
      badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    };
  }
  return {
    key: 'active',
    label: 'Ativa',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  };
}

export interface PartnerBalanceSummary {
  availableBalance: number;
  currentMonthCommission: number;
  totalReceived: number;
  totalGenerated: number;
  availableCommissionIds: string[];
  availablePeriodLabel: string;
}

export function computePartnerBalance(
  partnerId: string,
  commissions: PartnerCommission[],
  payouts: PartnerPayout[],
  referenceMonth?: string
): PartnerBalanceSummary {
  const monthKey = referenceMonth || getTodayYMD().slice(0, 7);
  const mine = commissions.filter(c => c.partnerId === partnerId);
  const myPayouts = payouts.filter(p => p.partnerId === partnerId);

  const availableEntries = mine.filter(c => c.status === 'available');
  const availableBalance = roundMoney(availableEntries.reduce((sum, c) => sum + c.amount, 0));

  const currentMonthCommission = roundMoney(
    mine
      .filter(c => c.referenceMonth === monthKey)
      .reduce((sum, c) => sum + c.amount, 0)
  );

  const totalReceived = roundMoney(myPayouts.reduce((sum, p) => sum + p.amount, 0));
  const totalGenerated = roundMoney(mine.reduce((sum, c) => sum + c.amount, 0));

  const months = Array.from(new Set(availableEntries.map(c => c.referenceMonth).filter(Boolean))).sort();
  let availablePeriodLabel = monthKey;
  if (months.length === 1) {
    const [y, m] = months[0].split('-');
    availablePeriodLabel = m && y ? `${m}/${y}` : months[0];
  } else if (months.length > 1) {
    const fmt = (ym: string) => {
      const [y, m] = ym.split('-');
      return m && y ? `${m}/${y}` : ym;
    };
    availablePeriodLabel = `${fmt(months[0])} a ${fmt(months[months.length - 1])}`;
  }

  return {
    availableBalance,
    currentMonthCommission,
    totalReceived,
    totalGenerated,
    availableCommissionIds: availableEntries.map(c => c.id),
    availablePeriodLabel,
  };
}

export function buildPartnerShareWhatsAppUrl(code: string, partnerName?: string): string {
  const link = buildPartnerReferralUrl(code);
  const firstName = (partnerName || '').trim().split(' ')[0];
  const msg = [
    `Olá! Aqui ${firstName ? `é ${firstName}` : 'é parceiro Varejou'}.`,
    `Quero te indicar o *Varejou*, o sistema completo e simples para controlar vendas, estoque, crediário e financeiro da sua loja por apenas R$ 29,90/mês.`,
    `Cadastre sua loja pelo meu link de indicação:`,
    link,
    `Ou informe o código: *${code.toUpperCase()}*`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function buildAdminToPartnerWhatsAppUrl(
  partner: PartnerRecord,
  availableBalance?: number
): string | null {
  const digits = normalizeWhatsAppDigits(partner.whatsapp);
  if (!digits) return null;
  const firstName = partner.fullName.trim().split(' ')[0] || 'Parceiro';
  const lines = [
    `Olá ${firstName}! Aqui é a equipe do Varejou (RAON).`,
    `Seu código de indicação é *${partner.referralCode}*.`,
    `Link: ${buildPartnerReferralUrl(partner.referralCode)}`,
  ];
  if (availableBalance && availableBalance > 0) {
    lines.push(`Saldo de comissões disponível atualmente: ${formatCurrencyBRL(availableBalance)}.`);
  }
  lines.push('Qualquer dúvida, estamos à disposição!');
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildPartnerToSupportWhatsAppUrl(
  supportWhatsApp: string,
  partner: PartnerRecord
): string {
  const digits = normalizeWhatsAppDigits(supportWhatsApp) || '5571983032979';
  const msg = [
    `Olá, suporte RAON / Varejou!`,
    `Sou parceiro(a) do programa: *${partner.fullName}*`,
    `Código de indicação: *${partner.referralCode}*`,
    `Preciso de ajuda com:`,
  ].join('\n');
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function formatMonthLabelBR(ym: string): string {
  const [y, m] = (ym || '').split('-');
  if (!y || !m) return ym || '—';
  const d = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');
}

export function maskCPF(cpf: string): string {
  const d = onlyDigits(cpf);
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.***.***-${d.slice(9)}`;
}
