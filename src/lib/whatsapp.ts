import { Client } from '../types';
import { formatBirthDateBR } from './birthdays';

export function formatDueDateBR(dueDate?: string): string {
  return formatBirthDateBR(dueDate);
}

export function addDaysToYMD(days: number, fromDate: Date = new Date()): string {
  const target = new Date(fromDate);
  target.setDate(target.getDate() + days);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPaymentDueStatus(dueDate?: string, remainingDebt: number = 0): {
  label: string;
  tone: 'none' | 'overdue' | 'today' | 'upcoming' | 'paid';
} {
  if (!dueDate) {
    return { label: 'Sem vencimento', tone: 'none' };
  }
  const formatted = formatDueDateBR(dueDate);
  if (remainingDebt <= 0) {
    return { label: `Venc.: ${formatted}`, tone: 'paid' };
  }

  const now = new Date();
  const todayYMD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (dueDate < todayYMD) {
    return { label: `Vencido em ${formatted}`, tone: 'overdue' };
  }
  if (dueDate === todayYMD) {
    return { label: `Vence hoje (${formatted})`, tone: 'today' };
  }
  return { label: `Vence em ${formatted}`, tone: 'upcoming' };
}

export function buildClientWhatsAppSummaryMessage(
  client: Client,
  storeName: string,
  financials?: { totalDebt: number; totalPaid: number; remainingDebt: number }
): string {
  const firstName = client.name.trim().split(' ')[0] || client.name;
  const totalPaid = financials ? financials.totalPaid : Math.max(0, Number(client.totalPaid ?? 0) || 0);
  const remainingDebt = financials ? financials.remainingDebt : Math.max(0, Number(client.currentDebt ?? 0) || 0);
  const totalDebt = financials
    ? financials.totalDebt
    : client.totalDebt !== undefined
    ? Math.max(0, Number(client.totalDebt) || 0)
    : remainingDebt + totalPaid;

  const formattedDue = client.paymentDueDate ? formatDueDateBR(client.paymentDueDate) : '';

  if (remainingDebt > 0 || totalDebt > 0) {
    const lines = [
      `Olá ${firstName}! Aqui é da ${storeName || 'loja'}. Passando para informar o resumo do seu pagamento:`,
      `• Valor Total: R$ ${totalDebt.toFixed(2)}`,
      `• Já Pago: R$ ${totalPaid.toFixed(2)}`,
      `• Restante a Pagar: R$ ${remainingDebt.toFixed(2)}`,
    ];
    if (formattedDue) {
      lines.push(`• Data de Vencimento: ${formattedDue}`);
    }
    lines.push('Qualquer dúvida estamos à disposição!');
    return lines.join('\n');
  }

  if (formattedDue) {
    return `Olá ${firstName}! Aqui é da ${storeName || 'loja'}. Data de vencimento registrada: ${formattedDue}. Qualquer dúvida estamos à disposição!`;
  }

  return `Olá ${firstName}! Tudo bem? Aqui é da ${storeName || 'loja'}.`;
}

export function getClientWhatsAppUrl(
  client: Client,
  storeName: string,
  financials?: { totalDebt: number; totalPaid: number; remainingDebt: number }
): string | null {
  const digits = (client.phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  const msg = buildClientWhatsAppSummaryMessage(client, storeName, financials);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(msg)}`;
}
