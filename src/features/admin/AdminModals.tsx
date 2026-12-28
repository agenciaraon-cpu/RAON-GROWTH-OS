import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  CalendarPlus,
  Lock,
  Trash2,
  UserPlus,
  Pencil,
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Copy,
  Check,
  Mail,
} from 'lucide-react';
import { AdminFinancialMethod, ManagedStoreRecord } from '../../types';
import {
  AdminCreateClientData,
  AdminRenewOptions,
  AdminUpdateClientData,
} from '../../context/AuthContext';
import { formatPhoneBR } from '../../lib/birthdays';
import {
  computeNextDueDate,
  DEFAULT_MONTHLY_FEE,
  formatCurrencyBRL,
  formatDateBR,
} from '../../lib/adminHelpers';

function formatDecimalBR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(2).replace('.', ',');
}

function parseDecimalBR(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;

  const getIndex = (max: number) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  };

  const chars = [
    upper[getIndex(upper.length)],
    lower[getIndex(lower.length)],
    digits[getIndex(digits.length)],
    symbols[getIndex(symbols.length)],
  ];
  for (let i = chars.length; i < length; i++) {
    chars.push(all[getIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

// ============================================================================
// Client Create / Edit Modal
// ============================================================================

interface ClientFormModalProps {
  isOpen: boolean;
  editingRecord: ManagedStoreRecord | null;
  defaultMonthlyFee?: number;
  onClose: () => void;
  onCreate: (data: AdminCreateClientData) => { success: boolean; error?: string };
  onUpdate: (tenantId: string, data: AdminUpdateClientData) => { success: boolean; error?: string };
}

export const ClientFormModal: React.FC<ClientFormModalProps> = ({
  isOpen,
  editingRecord,
  defaultMonthlyFee = DEFAULT_MONTHLY_FEE,
  onClose,
  onCreate,
  onUpdate,
}) => {
  const [ownerName, setOwnerName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [sendInviteByEmail, setSendInviteByEmail] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<{
    ownerName: string;
    storeName: string;
    email: string;
    tempPassword: string;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [segment, setSegment] = useState('Moda & Varejo Comercial');
  const [ownerBirthDate, setOwnerBirthDate] = useState('');
  const [monthlyFee, setMonthlyFee] = useState(formatDecimalBR(defaultMonthlyFee));
  const [dueDate, setDueDate] = useState(computeNextDueDate(undefined, 30));
  const [isPaymentExempt, setIsPaymentExempt] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'confirmed'>('confirmed');
  const [recordInitialPayment, setRecordInitialPayment] = useState(true);
  const [initialPaymentMethod, setInitialPaymentMethod] = useState<AdminFinancialMethod>('pix');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setShowPassword(false);
    setCopiedPassword(false);
    setSendInviteByEmail(false);
    setCreatedInvite(null);
    setCopiedInvite(false);
    if (editingRecord) {
      setOwnerName(editingRecord.ownerName || '');
      setStoreName(editingRecord.tenant.name || '');
      setOwnerEmail(editingRecord.ownerEmail || '');
      setOwnerPhone(editingRecord.ownerPhone || '');
      setSegment(editingRecord.tenant.segment || 'Moda & Varejo Comercial');
      setOwnerBirthDate(editingRecord.ownerBirthDate || '');
      setMonthlyFee(
        formatDecimalBR(
          Number(editingRecord.isPaymentExempt ? 0 : editingRecord.monthlyFee ?? defaultMonthlyFee)
        )
      );
      setDueDate(editingRecord.dueDate || '');
      setIsPaymentExempt(Boolean(editingRecord.isPaymentExempt));
      setPaymentStatus(editingRecord.paymentStatus);
      setNotes(editingRecord.notes || '');
      setPassword('');
    } else {
      setOwnerName('');
      setStoreName('');
      setOwnerEmail('');
      setOwnerPhone('');
      setPassword('');
      setSegment('Moda & Varejo Comercial');
      setOwnerBirthDate('');
      setMonthlyFee(formatDecimalBR(defaultMonthlyFee));
      setDueDate(computeNextDueDate(undefined, 30));
      setIsPaymentExempt(false);
      setPaymentStatus('confirmed');
      setRecordInitialPayment(true);
      setInitialPaymentMethod('pix');
      setNotes('');
    }
  }, [isOpen, editingRecord, defaultMonthlyFee]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!ownerName.trim()) return setError('Informe o nome do responsável.');
    if (!storeName.trim()) return setError('Informe o nome da loja.');
    if (!ownerEmail.trim() || !ownerEmail.includes('@')) return setError('Informe um e-mail válido.');

    const parsedFee = isPaymentExempt ? 0 : parseDecimalBR(monthlyFee);

    if (editingRecord) {
      const res = onUpdate(editingRecord.tenant.id, {
        ownerName: ownerName.trim(),
        storeName: storeName.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        ownerPhone: ownerPhone.trim(),
        segment: segment.trim() || 'Moda & Varejo Comercial',
        ownerBirthDate: ownerBirthDate || undefined,
        monthlyFee: parsedFee,
        dueDate: isPaymentExempt ? undefined : dueDate || undefined,
        isPaymentExempt,
        paymentStatus: isPaymentExempt ? 'confirmed' : paymentStatus,
        notes: notes.trim() || undefined,
      });
      if (!res.success) return setError(res.error || 'Não foi possível salvar.');
      onClose();
    } else {
      const finalPassword =
        password.trim().length > 0
          ? password.trim()
          : sendInviteByEmail
          ? generateStrongPassword(12)
          : '';

      if (finalPassword.length < 6) {
        return setError('Defina uma senha inicial com pelo menos 6 caracteres ou clique em "Gerar senha".');
      }

      const normalizedEmail = ownerEmail.trim().toLowerCase();
      const res = onCreate({
        ownerName: ownerName.trim(),
        storeName: storeName.trim(),
        ownerEmail: normalizedEmail,
        ownerPhone: ownerPhone.trim(),
        password: finalPassword,
        segment: segment.trim() || 'Moda & Varejo Comercial',
        ownerBirthDate: ownerBirthDate || undefined,
        monthlyFee: parsedFee,
        dueDate: isPaymentExempt ? undefined : dueDate || undefined,
        isPaymentExempt,
        paymentStatus: isPaymentExempt ? 'confirmed' : recordInitialPayment ? 'confirmed' : paymentStatus,
        recordInitialPayment: !isPaymentExempt && recordInitialPayment,
        initialPaymentMethod,
        notes: notes.trim() || undefined,
      });
      if (!res.success) return setError(res.error || 'Não foi possível cadastrar.');

      if (sendInviteByEmail) {
        setCreatedInvite({
          ownerName: ownerName.trim(),
          storeName: storeName.trim(),
          email: normalizedEmail,
          tempPassword: finalPassword,
        });
        return;
      }
      onClose();
    }
  };

  const handleGeneratePassword = () => {
    const generated = generateStrongPassword(12);
    setPassword(generated);
    setShowPassword(true);
    setCopiedPassword(false);
    setError(null);
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedPassword(true);
      setTimeout(() => setCopiedPassword(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteText = createdInvite
    ? `Olá ${createdInvite.ownerName}!\n\nSua loja "${createdInvite.storeName}" no Varejou está pronta.\n\nAcesse: ${appUrl}\nE-mail: ${createdInvite.email}\nSenha temporária: ${createdInvite.tempPassword}\n\nRecomendamos alterar sua senha em "Meu Perfil" após o primeiro acesso.`
    : '';
  const mailtoUrl = createdInvite
    ? `mailto:${encodeURIComponent(createdInvite.email)}?subject=${encodeURIComponent(
        `Convite de acesso — Varejou (${createdInvite.storeName})`
      )}&body=${encodeURIComponent(inviteText)}`
    : '';

  const handleCopyInvite = async () => {
    if (!inviteText) return;
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      // Fallback silencioso
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-[#0F172A] z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-slate-800 text-amber-400 flex items-center justify-center">
              {editingRecord ? <Pencil className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingRecord ? 'Editar Cliente e Loja' : 'Cadastrar Novo Cliente'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {editingRecord
                  ? 'Atualize dados, vencimento, valor da mensalidade e aniversário.'
                  : 'Cria a conta e registra a loja no painel administrativo.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdInvite ? (
          <div className="p-5 space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold">
              Cliente <strong>{createdInvite.ownerName}</strong> ({createdInvite.storeName}) cadastrado com sucesso!
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-blue-500" />
                <span>Convite pronto para envio ao cliente</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                O envio automático por e-mail depende de um servidor de e-mail (SMTP) conectado. Use os botões abaixo para abrir seu e-mail já preenchido ou copiar os dados com segurança e enviar ao cliente.
              </p>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-200 space-y-1">
                <div>E-mail: <strong>{createdInvite.email}</strong></div>
                <div>Senha temporária: <strong>{createdInvite.tempPassword}</strong></div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedInvite ? 'Convite copiado!' : 'Copiar convite'}</span>
              </button>
              <a
                href={mailtoUrl}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Abrir no e-mail</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome do Responsável *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={e => setOwnerName(e.target.value)}
                placeholder="Ex: Sandra Danila"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-blue-500 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome da Loja *
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={e => setStoreName(e.target.value)}
                placeholder="Ex: Boutique Elegance"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-blue-500 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                E-mail de Acesso *
              </label>
              <input
                type="email"
                required
                value={ownerEmail}
                onChange={e => setOwnerEmail(e.target.value)}
                placeholder="cliente@email.com"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-blue-500 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                WhatsApp / Celular
              </label>
              <input
                type="text"
                value={ownerPhone}
                onChange={e => setOwnerPhone(formatPhoneBR(e.target.value))}
                placeholder="(75) 99999-9999"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:border-blue-500 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Data de Nascimento
              </label>
              <input
                type="date"
                value={ownerBirthDate}
                onChange={e => setOwnerBirthDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:border-blue-500 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Segmento
              </label>
              <input
                type="text"
                value={segment}
                onChange={e => setSegment(e.target.value)}
                placeholder="Ex: Moda Feminina"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-blue-500 outline-hidden"
              />
            </div>

            {!editingRecord && (
              <div className="sm:col-span-2 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    {sendInviteByEmail
                      ? 'Senha Temporária (opcional — gerada automaticamente se vazia)'
                      : 'Senha Inicial de Acesso *'}
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[11px] font-bold transition cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Gerar senha</span>
                  </button>
                </div>

                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!sendInviteByEmail}
                    minLength={sendInviteByEmail ? undefined : 6}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={
                      sendInviteByEmail
                        ? 'Deixe em branco para gerar uma senha forte automática'
                        : 'Mínimo 6 caracteres'
                    }
                    className="w-full pl-3 pr-20 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:border-blue-500 outline-hidden"
                  />
                  <div className="absolute right-2 flex items-center gap-1">
                    {password && (
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        title={copiedPassword ? 'Copiada!' : 'Copiar senha'}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        {copiedPassword ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendInviteByEmail}
                    onChange={e => setSendInviteByEmail(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded accent-blue-600 cursor-pointer"
                  />
                  <span className="text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                    <strong className="block text-slate-900 dark:text-white">
                      Enviar convite por e-mail
                    </strong>
                    Prepara o convite com acesso e senha temporária para o cliente entrar e definir a própria senha no perfil.
                  </span>
                </label>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isPaymentExempt}
                onChange={e => {
                  const checked = e.target.checked;
                  setIsPaymentExempt(checked);
                  if (checked) {
                    setMonthlyFee('0,00');
                    setPaymentStatus('confirmed');
                  } else {
                    setMonthlyFee(formatDecimalBR(defaultMonthlyFee));
                    if (!dueDate) setDueDate(computeNextDueDate(undefined, 30));
                  }
                }}
                className="w-4 h-4 rounded accent-sky-600 cursor-pointer"
              />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Acesso Livre / Isento de Mensalidade
              </span>
            </label>

            {!isPaymentExempt && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Valor Mensal (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="29,90"
                    value={monthlyFee}
                    onChange={e => setMonthlyFee(e.target.value.replace(/[^\d.,]/g, ''))}
                    onBlur={() => setMonthlyFee(formatDecimalBR(parseDecimalBR(monthlyFee)))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono tabular-nums focus:border-blue-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Data de Vencimento
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono focus:border-blue-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Status do Pagamento
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={e => setPaymentStatus(e.target.value as 'pending' | 'confirmed')}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-blue-500 outline-hidden"
                  >
                    <option value="confirmed">Pago / Em dia</option>
                    <option value="pending">Pendente</option>
                  </select>
                </div>
              </div>
            )}

            {!editingRecord && !isPaymentExempt && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={recordInitialPayment}
                    onChange={e => setRecordInitialPayment(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Registrar pagamento inicial no Financeiro
                  </span>
                </label>
                {recordInitialPayment && (
                  <select
                    value={initialPaymentMethod}
                    onChange={e => setInitialPaymentMethod(e.target.value as AdminFinancialMethod)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    <option value="pix">Pix</option>
                    <option value="cartao">Cartão</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="transferencia">Transferência</option>
                  </select>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Observações Internas
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Anotações visíveis apenas para o Super Admin..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-blue-500 outline-hidden resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold cursor-pointer"
            >
              {editingRecord ? 'Salvar Alterações' : 'Cadastrar Cliente'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Renew Subscription Modal
// ============================================================================

interface RenewModalProps {
  record: ManagedStoreRecord | null;
  defaultMonthlyFee?: number;
  onClose: () => void;
  onConfirm: (tenantId: string, options: AdminRenewOptions) => void;
}

export const RenewModal: React.FC<RenewModalProps> = ({
  record,
  defaultMonthlyFee = DEFAULT_MONTHLY_FEE,
  onClose,
  onConfirm,
}) => {
  const [days, setDays] = useState(30);
  const [customDueDate, setCustomDueDate] = useState('');
  const [amount, setAmount] = useState(formatDecimalBR(defaultMonthlyFee));
  const [method, setMethod] = useState<AdminFinancialMethod>('pix');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!record) return;
    setDays(30);
    setCustomDueDate(computeNextDueDate(record.dueDate, 30));
    const suggested = record.monthlyFee && record.monthlyFee > 0 ? record.monthlyFee : defaultMonthlyFee;
    setAmount(formatDecimalBR(suggested));
    setMethod('pix');
    setNotes('');
  }, [record, defaultMonthlyFee]);

  if (!record) return null;

  const handleSelectPeriod = (periodDays: number, multiplier: number) => {
    setDays(periodDays);
    setCustomDueDate(computeNextDueDate(record.dueDate, periodDays));
    const base = record.monthlyFee && record.monthlyFee > 0 ? record.monthlyFee : defaultMonthlyFee;
    setAmount(formatDecimalBR(base * multiplier));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(record.tenant.id, {
      days,
      customDueDate: customDueDate || undefined,
      amount: parseDecimalBR(amount),
      method,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Renovar Assinatura</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                {record.ownerName} • {record.tenant.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-700 dark:text-slate-300 block">Período de Renovação</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '+30 dias', d: 30, mult: 1 },
                { label: '+90 dias', d: 90, mult: 3 },
                { label: '+1 ano', d: 365, mult: 12 },
              ].map(opt => (
                <button
                  key={opt.d}
                  type="button"
                  onClick={() => handleSelectPeriod(opt.d, opt.mult)}
                  className={`py-2 rounded-xl border font-bold cursor-pointer transition ${
                    days === opt.d
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Novo Vencimento
              </label>
              <input
                type="date"
                required
                value={customDueDate}
                onChange={e => setCustomDueDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white outline-hidden focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Valor Recebido (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="29,90"
                required
                value={amount}
                onChange={e => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                onBlur={() => setAmount(formatDecimalBR(parseDecimalBR(amount)))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-white outline-hidden focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Forma de Pagamento
            </label>
            <select
              value={method}
              onChange={e => setMethod(e.target.value as AdminFinancialMethod)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
            >
              <option value="pix">Pix</option>
              <option value="cartao">Cartão</option>
              <option value="dinheiro">Dinheiro</option>
              <option value="transferencia">Transferência</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Observação (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Ex: Comprovante enviado no WhatsApp"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
            />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Ao confirmar, o acesso será liberado automaticamente (caso esteja suspenso) e o valor de{' '}
            <strong className="text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {formatCurrencyBRL(parseDecimalBR(amount))}
            </strong>{' '}
            será lançado no seu Financeiro.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
            >
              Confirmar Renovação
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// Grant Courtesy Access Days Modal
// ============================================================================

interface GrantDaysModalProps {
  record: ManagedStoreRecord | null;
  onClose: () => void;
  onConfirm: (tenantId: string, days: number, notes?: string) => void;
}

export const GrantDaysModal: React.FC<GrantDaysModalProps> = ({
  record,
  onClose,
  onConfirm,
}) => {
  const [days, setDays] = useState(7);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!record) return;
    setDays(7);
    setNotes('');
  }, [record]);

  if (!record) return null;

  const previewDate = computeNextDueDate(record.dueDate, Math.max(1, days));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (days <= 0) return;
    onConfirm(record.tenant.id, days, notes.trim() || undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Liberar Dias de Acesso</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                {record.ownerName} • {record.tenant.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-4 gap-2">
            {[3, 7, 15, 30].map(opt => (
              <button
                key={opt}
                type="button"
                onClick={() => setDays(opt)}
                className={`py-2 rounded-xl border font-bold font-mono cursor-pointer transition ${
                  days === opt
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500'
                }`}
              >
                +{opt}d
              </button>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Quantidade personalizada de dias
            </label>
            <input
              type="number"
              min="1"
              max="365"
              value={days}
              onChange={e => setDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-white outline-hidden focus:border-sky-500"
            />
          </div>

          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-800 dark:text-sky-300 text-[11px]">
            Acesso ficará liberado até{' '}
            <strong className="font-mono">{formatDateBR(previewDate)}</strong> (sem cobrança no financeiro).
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Motivo / Observação (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Ex: Cortesia para teste / prazo extra de pagamento"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
            >
              Liberar +{days} {days === 1 ? 'dia' : 'dias'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// Block / Suspend Modal
// ============================================================================

interface BlockModalProps {
  record: ManagedStoreRecord | null;
  onClose: () => void;
  onConfirm: (tenantId: string, reason: string) => void;
}

export const BlockModal: React.FC<BlockModalProps> = ({ record, onClose, onConfirm }) => {
  const [reason, setReason] = useState('Acesso suspenso pelo gestor por pendência de pagamento.');

  useEffect(() => {
    if (!record) return;
    setReason(record.blockedReason || 'Acesso suspenso pelo gestor por pendência de pagamento.');
  }, [record]);

  if (!record) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Suspender Acesso</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                {record.ownerName} • {record.tenant.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            onConfirm(record.tenant.id, reason.trim());
            onClose();
          }}
          className="p-5 space-y-4 text-xs"
        >
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            O cliente perderá o acesso imediato ao aplicativo e verá a tela de aviso com o motivo abaixo até você liberar novamente.
          </p>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Motivo da suspensão
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden resize-none focus:border-amber-500"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
            >
              Confirmar Suspensão
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// Delete Client Confirmation Modal
// ============================================================================

interface DeleteClientModalProps {
  record: ManagedStoreRecord | null;
  onClose: () => void;
  onConfirm: (tenantId: string) => void;
}

export const DeleteClientModal: React.FC<DeleteClientModalProps> = ({
  record,
  onClose,
  onConfirm,
}) => {
  if (!record) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-red-500/30 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Excluir Cliente Definitivamente</h3>
              <p className="text-[11px] text-red-600 dark:text-red-400">Esta ação não pode ser desfeita</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Você está prestes a remover o cadastro de{' '}
            <strong className="text-slate-900 dark:text-white">{record.ownerName}</strong> e a loja{' '}
            <strong className="text-slate-900 dark:text-white">{record.tenant.name}</strong> ({record.ownerEmail}), incluindo os dados locais vinculados.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(record.tenant.id);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir Definitivamente</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
