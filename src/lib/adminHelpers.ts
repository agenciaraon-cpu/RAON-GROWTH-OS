import { ManagedStoreRecord } from '../types';
import { formatBirthDateBR } from './birthdays';
import { addDaysToYMD } from './whatsapp';

export const DEFAULT_MONTHLY_FEE = 29.9;
export const DEFAULT_PLAN_NAME = 'Plano Varejou Mensal';

export function getTodayYMD(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCurrencyBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBR(dateStr?: string): string {
  if (!dateStr) return '—';
  // Accept ISO timestamp or YYYY-MM-DD
  const ymd = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  return formatBirthDateBR(ymd) || '—';
}

export function daysUntilYMD(targetYMD?: string, referenceDate: Date = new Date()): number | null {
  if (!targetYMD) return null;
  const clean = targetYMD.includes('T') ? targetYMD.split('T')[0] : targetYMD;
  const parts = clean.split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;

  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const target = new Date(y, m, d);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getEffectiveDueDate(record: ManagedStoreRecord): string | undefined {
  if (record.accessGrantedUntil && record.dueDate) {
    return record.accessGrantedUntil > record.dueDate ? record.accessGrantedUntil : record.dueDate;
  }
  return record.dueDate || record.accessGrantedUntil;
}

export type ClientHealthStatus =
  | 'blocked'
  | 'exempt'
  | 'overdue'
  | 'due_today'
  | 'due_soon'
  | 'pending'
  | 'active';

export interface ClientHealthInfo {
  status: ClientHealthStatus;
  label: string;
  shortLabel: string;
  daysUntilDue: number | null;
  effectiveDueDate?: string;
  badgeClass: string;
  dotClass: string;
}

export function getClientHealth(record: ManagedStoreRecord, referenceDate: Date = new Date()): ClientHealthInfo {
  const effectiveDueDate = getEffectiveDueDate(record);
  const days = daysUntilYMD(effectiveDueDate, referenceDate);

  if (record.isBlocked) {
    return {
      status: 'blocked',
      label: 'Suspenso / Bloqueado',
      shortLabel: 'Suspenso',
      daysUntilDue: days,
      effectiveDueDate,
      badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
      dotClass: 'bg-red-500',
    };
  }

  if (record.isPaymentExempt) {
    return {
      status: 'exempt',
      label: 'Acesso Livre (Isento)',
      shortLabel: 'Isento',
      daysUntilDue: days,
      effectiveDueDate,
      badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25',
      dotClass: 'bg-sky-500',
    };
  }

  if (days !== null) {
    if (days < 0) {
      const lateDays = Math.abs(days);
      return {
        status: 'overdue',
        label: `Vencido há ${lateDays} ${lateDays === 1 ? 'dia' : 'dias'}`,
        shortLabel: `Vencido (${lateDays}d)`,
        daysUntilDue: days,
        effectiveDueDate,
        badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25',
        dotClass: 'bg-red-500',
      };
    }
    if (days === 0) {
      return {
        status: 'due_today',
        label: 'Vence hoje',
        shortLabel: 'Vence hoje',
        daysUntilDue: 0,
        effectiveDueDate,
        badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
        dotClass: 'bg-amber-500',
      };
    }
    if (days <= 7) {
      return {
        status: 'due_soon',
        label: `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`,
        shortLabel: `Em ${days}d`,
        daysUntilDue: days,
        effectiveDueDate,
        badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
        dotClass: 'bg-amber-500',
      };
    }
  }

  if (record.paymentStatus === 'pending') {
    return {
      status: 'pending',
      label: 'Pagamento pendente',
      shortLabel: 'Pendente',
      daysUntilDue: days,
      effectiveDueDate,
      badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
      dotClass: 'bg-amber-500',
    };
  }

  return {
    status: 'active',
    label: days !== null ? `Em dia (${days}d restantes)` : 'Ativo / Em dia',
    shortLabel: 'Em dia',
    daysUntilDue: days,
    effectiveDueDate,
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    dotClass: 'bg-emerald-500',
  };
}

export interface OwnerBirthdayInfo {
  record: ManagedStoreRecord;
  day: number;
  month: number;
  year: number;
  formattedDate: string;
  formattedDayMonth: string;
  ageTurning: number;
  isToday: boolean;
  isThisWeek: boolean;
  isThisMonth: boolean;
  daysUntil: number;
}

export function analyzeOwnerBirthday(
  record: ManagedStoreRecord,
  referenceDate: Date = new Date()
): OwnerBirthdayInfo | null {
  const birthDate = record.ownerBirthDate;
  if (!birthDate) return null;
  const parts = birthDate.split('-');
  if (parts.length !== 3) return null;

  const birthYear = parseInt(parts[0], 10);
  const birthMonth = parseInt(parts[1], 10);
  const birthDay = parseInt(parts[2], 10);
  if (!birthYear || !birthMonth || !birthDay) return null;

  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();

  const isToday = birthMonth === currentMonth && birthDay === currentDay;
  const isThisMonth = birthMonth === currentMonth;

  const dayOfWeek = today.getDay();
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - dayOfWeek);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);

  let isThisWeek = false;
  for (const yr of [currentYear - 1, currentYear, currentYear + 1]) {
    const candidate = new Date(yr, birthMonth - 1, birthDay);
    if (candidate >= startOfWeek && candidate <= endOfWeek) {
      isThisWeek = true;
      break;
    }
  }

  let nextBday = new Date(currentYear, birthMonth - 1, birthDay);
  if (nextBday < today) {
    nextBday = new Date(currentYear + 1, birthMonth - 1, birthDay);
  }
  const daysUntil = Math.round((nextBday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  return {
    record,
    day: birthDay,
    month: birthMonth,
    year: birthYear,
    formattedDate: formatBirthDateBR(birthDate),
    formattedDayMonth: `${String(birthDay).padStart(2, '0')}/${String(birthMonth).padStart(2, '0')}`,
    ageTurning: Math.max(0, currentYear - birthYear),
    isToday,
    isThisWeek,
    isThisMonth,
    daysUntil,
  };
}

export function categorizeOwnerBirthdays(records: ManagedStoreRecord[], referenceDate: Date = new Date()) {
  const all = records
    .map(r => analyzeOwnerBirthday(r, referenceDate))
    .filter((item): item is OwnerBirthdayInfo => item !== null)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  return {
    all,
    today: all.filter(b => b.isToday),
    week: all.filter(b => b.isThisWeek),
    month: all.filter(b => b.isThisMonth).sort((a, b) => a.day - b.day),
    missingCount: records.filter(r => !r.ownerBirthDate).length,
  };
}

export function normalizeWhatsAppDigits(phone?: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  return digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
}

export function buildAdminWhatsAppSummaryUrl(
  record: ManagedStoreRecord,
  mode: 'summary' | 'billing' | 'welcome' | 'birthday' = 'summary',
  customTemplate?: string
): string | null {
  const digits = normalizeWhatsAppDigits(record.ownerPhone || record.tenant.phone);
  if (!digits) return null;

  const firstName = (record.ownerName || 'Cliente').trim().split(' ')[0];
  const storeName = record.tenant.name || 'sua loja';
  const fee = record.isPaymentExempt ? 0 : record.monthlyFee ?? DEFAULT_MONTHLY_FEE;
  const dueDate = getEffectiveDueDate(record);
  const dueBR = dueDate ? formatDateBR(dueDate) : 'Não definida';
  const health = getClientHealth(record);

  let message = '';

  if (customTemplate && mode === 'birthday') {
    message = customTemplate
      .replace(/\{nome\}/gi, firstName)
      .replace(/\{loja\}/gi, storeName);
  } else if (mode === 'birthday') {
    message = `Parabéns, ${firstName}! A equipe Varejou deseja a você um feliz aniversário, muita saúde, paz e ótimas vendas na ${storeName}!`;
  } else if (mode === 'welcome') {
    const lines = [
      `Olá ${firstName}! Seja bem-vindo(a) ao Varejou.`,
      `Sua loja "${storeName}" está registrada no sistema.`,
      `• E-mail de acesso: ${record.ownerEmail}`,
    ];
    if (record.isPaymentExempt) {
      lines.push('• Plano: Acesso Livre (Isento de mensalidade)');
    } else {
      lines.push(`• Mensalidade: ${formatCurrencyBRL(fee)}`);
      if (dueDate) lines.push(`• Vencimento: ${dueBR}`);
    }
    lines.push('Qualquer dúvida, estou à disposição!');
    message = lines.join('\n');
  } else if (mode === 'billing') {
    const lines = [
      `Olá ${firstName}! Passando para enviar o resumo da sua assinatura Varejou:`,
      `• Loja: ${storeName}`,
      `• Status: ${health.label}`,
      `• Valor Mensal: ${record.isPaymentExempt ? 'Isento' : formatCurrencyBRL(fee)}`,
      `• Data de Vencimento: ${record.isPaymentExempt ? 'Acesso Livre' : dueBR}`,
    ];
    if (record.isBlocked) {
      lines.push('Seu acesso está temporariamente suspenso. Assim que confirmar o pagamento, liberamos na hora!');
    } else if (!record.isPaymentExempt && health.status === 'overdue') {
      lines.push('Identificamos que a mensalidade está vencida. Podemos enviar o Pix para renovação?');
    } else if (!record.isPaymentExempt) {
      lines.push('Precisando da chave Pix para renovação ou suporte, é só responder aqui.');
    }
    message = lines.join('\n');
  } else {
    const lines = [
      `Olá ${firstName}! Tudo bem? Segue o resumo da sua conta no Varejou:`,
      `• Loja: ${storeName}`,
      `• Situação: ${health.label}`,
      `• Plano: ${record.isPaymentExempt ? 'Acesso Livre (Isento)' : formatCurrencyBRL(fee) + '/mês'}`,
    ];
    if (!record.isPaymentExempt) {
      lines.push(`• Data de Vencimento: ${dueBR}`);
    }
    lines.push('Qualquer dúvida ou solicitação, estou por aqui!');
    message = lines.join('\n');
  }

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function computeNextDueDate(currentDueDate: string | undefined, addDays: number): string {
  const todayYMD = getTodayYMD();
  const baseStr = currentDueDate && currentDueDate > todayYMD ? currentDueDate : todayYMD;
  const parts = baseStr.split('-').map(p => parseInt(p, 10));
  const baseDate =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  return addDaysToYMD(addDays, baseDate);
}

export const FINANCIAL_TYPE_LABELS: Record<string, string> = {
  renewal: 'Renovação',
  payment: 'Pagamento',
  courtesy: 'Dias Cortesia',
  charge: 'Cobrança',
  adjustment: 'Ajuste',
};

export const FINANCIAL_METHOD_LABELS: Record<string, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
  isento: 'Isento / Cortesia',
};

export const FINANCIAL_STATUS_LABELS: Record<string, string> = {
  paid: 'Recebido',
  pending: 'Em aberto',
  canceled: 'Cancelado',
};
