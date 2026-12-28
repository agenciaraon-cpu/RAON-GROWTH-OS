import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Edit,
  History,
  Link2,
  Mail,
  MapPin,
  Phone,
  PlusCircle,
  Receipt,
  ShoppingBag,
  Trash2,
  User,
  Cake,
  AlertCircle,
  X,
  Sparkles,
} from 'lucide-react';
import { Client, PaymentMethod } from '../../types';
import { getClientFinancials, useRetailData } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { analyzeClientBirthday, formatBirthDateBR } from '../../lib/birthdays';
import {
  addDaysToYMD,
  getClientWhatsAppUrl,
  getPaymentDueStatus,
} from '../../lib/whatsapp';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { compressImageFile, isValidImageFile } from '../../lib/imageUpload';
import { formatCurrencyBRL } from '../../lib/adminHelpers';

interface ClientDashboardViewProps {
  client: Client;
  onBack: () => void;
  onEditClient: (client: Client) => void;
  onDeleted: () => void;
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  dinheiro: 'Dinheiro',
  cartao_debito: 'Cartão de Débito',
  cartao_credito: 'Cartão de Crédito',
  crediario: 'Crediário / Fiado',
  credito_cliente: 'Crédito de Troca',
};

export const ClientDashboardView: React.FC<ClientDashboardViewProps> = ({
  client,
  onBack,
  onEditClient,
  onDeleted,
}) => {
  const { sales, updateClient, deleteClient, recordClientPayment, addClientDebt } = useRetailData();
  const { currentTenant } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Photo quick controls
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showPhotoLinkInput, setShowPhotoLinkInput] = useState(false);
  const [photoLinkDraft, setPhotoLinkDraft] = useState(client.photoUrl || '');
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Dar Baixa (Payment Entry) state
  const [baixaAmount, setBaixaAmount] = useState('');
  const [baixaMethod, setBaixaMethod] = useState<PaymentMethod>('pix');
  const [baixaNote, setBaixaNote] = useState('');
  const [baixaFeedback, setBaixaFeedback] = useState<string | null>(null);
  const [baixaError, setBaixaError] = useState<string | null>(null);

  // Lançar Novo Débito state
  const [newDebtAmount, setNewDebtAmount] = useState('');
  const [newDebtNote, setNewDebtNote] = useState('');
  const [newDebtDueDate, setNewDebtDueDate] = useState(client.paymentDueDate || '');
  const [debtFeedback, setDebtFeedback] = useState<string | null>(null);
  const [debtError, setDebtError] = useState<string | null>(null);

  // History tabs & delete confirm
  const [historyTab, setHistoryTab] = useState<'extrato' | 'vendas'>(() => {
    const hasSales = sales.some(s => s.clientId === client.id);
    const hasCredit =
      (client.creditHistory && client.creditHistory.length > 0) ||
      (client.totalDebt ?? client.currentDebt ?? 0) > 0;
    return hasSales && !hasCredit ? 'vendas' : 'extrato';
  });
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fin = getClientFinancials(client);
  const bday = analyzeClientBirthday(client);
  const dueStatus = getPaymentDueStatus(client.paymentDueDate, fin.remainingDebt);
  const clientSales = sales
    .filter(s => s.clientId === client.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const totalPdvSpent = clientSales
    .filter(s => s.status === 'completed')
    .reduce((acc, s) => acc + s.total, 0);
  const history = [...(client.creditHistory || [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const availableLimit = Math.max(0, client.creditLimit - fin.remainingDebt);
  const whatsappUrl = getClientWhatsAppUrl(client, currentTenant?.name || 'loja', fin);
  const initials = client.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('');

  const parsedBaixa = Math.max(0, parseFloat(baixaAmount) || 0);
  const effectivePreviewPaid =
    fin.remainingDebt > 0 ? Math.min(parsedBaixa, fin.remainingDebt) : parsedBaixa;
  const previewNextPaid = fin.totalPaid + effectivePreviewPaid;
  const previewNextRemaining = Math.max(0, fin.totalDebt - previewNextPaid);

  const handlePhotoFileChange = async (file?: File | null) => {
    if (!file) return;
    if (!isValidImageFile(file)) {
      setPhotoError('Selecione uma imagem válida (JPG, PNG ou WEBP).');
      return;
    }
    setPhotoError(null);
    setIsUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFile(file, 520);
      await updateClient(client.id, { photoUrl: dataUrl });
      setPhotoLinkDraft(dataUrl);
    } catch (err: any) {
      setPhotoError(err?.message || 'Não foi possível carregar a foto.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSavePhotoLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhotoError(null);
    await updateClient(client.id, { photoUrl: photoLinkDraft.trim() || undefined });
    setShowPhotoLinkInput(false);
  };

  const handleRemovePhoto = async () => {
    await updateClient(client.id, { photoUrl: undefined });
    setPhotoLinkDraft('');
  };

  const handleConfirmBaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBaixaError(null);
    setBaixaFeedback(null);

    const amount = parseFloat(baixaAmount);
    if (!amount || amount <= 0) {
      setBaixaError('Informe um valor válido maior que zero para dar baixa.');
      return;
    }

    if (fin.remainingDebt > 0 && amount > fin.remainingDebt) {
      setBaixaError(
        `O valor informado (${formatCurrencyBRL(amount)}) é maior que o saldo restante de ${formatCurrencyBRL(fin.remainingDebt)}. Use o botão "Quitar Tudo" para fechar exatamente o restante.`
      );
      return;
    }

    await recordClientPayment(client.id, amount, {
      description: baixaNote.trim() || `Baixa recebida (${PAYMENT_METHOD_LABELS[baixaMethod]})`,
      paymentMethod: baixaMethod,
    });

    setBaixaAmount('');
    setBaixaNote('');
    setBaixaFeedback(`Baixa de ${formatCurrencyBRL(amount)} registrada! Painel do cliente atualizado.`);
    setTimeout(() => setBaixaFeedback(null), 5000);
  };

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    setDebtError(null);
    setDebtFeedback(null);

    const amount = parseFloat(newDebtAmount);
    if (!amount || amount <= 0) {
      setDebtError('Informe um valor válido maior que zero para lançar no crediário.');
      return;
    }

    await addClientDebt(
      client.id,
      amount,
      newDebtNote.trim() || 'Novo lançamento de débito no crediário',
      newDebtDueDate || undefined
    );

    setNewDebtAmount('');
    setNewDebtNote('');
    setDebtFeedback(`Débito de ${formatCurrencyBRL(amount)} adicionado ao saldo do cliente.`);
    setTimeout(() => setDebtFeedback(null), 5000);
  };

  const handleUpdateDueDate = async (nextDueDate: string) => {
    await updateClient(client.id, {
      paymentDueDate: nextDueDate || undefined,
    });
    setNewDebtDueDate(nextDueDate);
  };

  const handleDeleteClient = async () => {
    await deleteClient(client.id);
    onDeleted();
  };

  const formatDateTimeBR = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-app-primary transition shadow-xs cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para Lista de Clientes</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] text-white text-xs font-bold transition shadow-xs"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>{fin.remainingDebt > 0 ? 'Enviar Resumo no WhatsApp' : 'WhatsApp'}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => onEditClient(client)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-app-gradient hover:opacity-95 text-white text-xs font-bold transition shadow-md shadow-app-glow cursor-pointer"
          >
            <Edit className="w-4 h-4" />
            <span>Editar Tudo (Dados & Foto)</span>
          </button>

          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-500 text-xs font-bold transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-red-500/10 border border-red-500/30">
              <span className="text-[11px] font-bold text-red-500">Confirmar exclusão?</span>
              <button
                type="button"
                onClick={handleDeleteClient}
                className="px-2.5 py-1 rounded-xl bg-red-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="px-2 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
              >
                Não
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Exclusive Client Hero Profile Card */}
      <div className="p-4 sm:p-6 md:p-8 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#15234A] to-[#0B1225] text-white border border-app-primary/30 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center gap-5 sm:gap-6">
          {/* Client Photo (Clickable to upload directly from gallery) */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => {
                handlePhotoFileChange(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Clique para adicionar ou alterar a foto do cliente"
              className="group relative w-28 h-28 rounded-3xl overflow-hidden border-2 border-white/25 hover:border-app-primary bg-white/10 flex items-center justify-center shadow-lg transition cursor-pointer"
            >
              {client.photoUrl ? (
                <img
                  src={client.photoUrl}
                  alt={client.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-white/80">
                  <span className="text-2xl font-black tracking-tight">{initials || <User className="w-8 h-8" />}</span>
                </div>
              )}

              <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center gap-1 text-white text-[11px] font-bold">
                <Camera className="w-5 h-5" />
                <span>{isUploadingPhoto ? 'Carregando...' : client.photoUrl ? 'Trocar Foto' : 'Adicionar Foto'}</span>
              </div>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Camera className="w-3 h-3" />
                <span>{client.photoUrl ? 'Alterar Foto' : 'Adicionar Foto'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPhotoLinkInput(v => !v)}
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 cursor-pointer"
                title="Colar link da foto"
              >
                <Link2 className="w-3 h-3" />
              </button>

              {client.photoUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="p-1 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-300 cursor-pointer"
                  title="Remover foto"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {photoError && (
              <p className="text-[10px] text-red-300 max-w-[180px] text-center">{photoError}</p>
            )}

            {showPhotoLinkInput && (
              <form onSubmit={handleSavePhotoLink} className="flex items-center gap-1 mt-1">
                <input
                  type="url"
                  placeholder="https://..."
                  value={photoLinkDraft}
                  onChange={e => setPhotoLinkDraft(e.target.value)}
                  className="w-36 px-2 py-1 rounded-lg bg-black/40 border border-white/20 text-[10px] text-white outline-hidden"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded-lg bg-app-primary text-[10px] font-bold text-white cursor-pointer"
                >
                  OK
                </button>
              </form>
            )}
          </div>

          {/* Client Info */}
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-app-primary bg-app-light px-2.5 py-0.5 rounded-full border border-app-primary/30">
                DASHBOARD EXCLUSIVO DO CLIENTE
              </span>

              {fin.remainingDebt > 0 ? (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-[10px] font-bold">
                  Saldo em Aberto: {formatCurrencyBRL(fin.remainingDebt)}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Em Dia / Quitado
                </span>
              )}

              {fin.storeCreditBalance > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-[10px] font-bold inline-flex items-center gap-1 font-mono">
                  <Sparkles className="w-3 h-3" /> Crédito de Troca: {formatCurrencyBRL(fin.storeCreditBalance)}
                </span>
              )}

              {bday?.isThisMonth && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-300 text-[10px] font-bold inline-flex items-center gap-1">
                  <Cake className="w-3 h-3" />{' '}
                  {bday.isToday
                    ? 'Aniversariante de Hoje!'
                    : bday.isThisWeek
                    ? 'Aniversário esta semana'
                    : 'Aniversariante do mês'}
                </span>
              )}

              {client.paymentDueDate && (
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 ${
                    dueStatus.tone === 'overdue'
                      ? 'bg-red-500/20 border-red-400/30 text-red-200'
                      : dueStatus.tone === 'today'
                      ? 'bg-amber-500/25 border-amber-400/40 text-amber-200'
                      : 'bg-white/10 border-white/20 text-slate-200'
                  }`}
                >
                  <Calendar className="w-3 h-3" /> {dueStatus.label}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-2xl sm:text-3xl font-black text-white">{client.name}</h1>
              <span className="text-xs text-slate-400 font-mono">
                Limite: {formatCurrencyBRL(client.creditLimit)} • Disponível: {formatCurrencyBRL(availableLimit)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-300">
              <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
                <Phone className="w-3.5 h-3.5 text-[#17B897] shrink-0" />
                <span className="font-mono truncate">{client.phone}</span>
              </div>

              <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
                <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono truncate">CPF: {client.cpf || 'Não informado'}</span>
              </div>

              <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
                <Cake className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="font-mono truncate">
                  {client.birthDate ? formatBirthDateBR(client.birthDate) : 'Nascimento não inf.'}
                </span>
              </div>

              <div className="flex items-center gap-2 bg-white/5 px-3 py-2 rounded-xl border border-white/10">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{client.email || 'Sem e-mail'}</span>
              </div>
            </div>

            {(client.address || client.notes) && (
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
                {client.address && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {client.address}
                  </span>
                )}
                {client.notes && (
                  <span className="text-slate-400 italic">Obs: {client.notes}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Financial KPI Cards: Total Devido | Já Pagou | Restante | Total no PDV */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quanto Deve no Total
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-3xl font-black font-mono text-slate-900 dark:text-white mt-2">
            {formatCurrencyBRL(fin.totalDebt)}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-400 mt-1">
            Débitos e compras no crediário
          </p>
        </div>

        <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-emerald-500/30 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Quanto Já Pagou (Baixas)
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-2">
            {formatCurrencyBRL(fin.totalPaid)}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-400 mt-1">
            Total acumulado de baixas confirmadas
          </p>
        </div>

        <div
          className={`p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0E172E] border shadow-xs ${
            fin.remainingDebt > 0
              ? 'border-amber-500/40'
              : 'border-emerald-500/30'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider ${
                fin.remainingDebt > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              Quanto Restou a Pagar
            </span>
            <div
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${
                fin.remainingDebt > 0
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'bg-emerald-500/15 text-emerald-500'
              }`}
            >
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-xl sm:text-3xl font-black font-mono mt-2 ${
              fin.remainingDebt > 0
                ? 'text-amber-500'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatCurrencyBRL(fin.remainingDebt)}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-400 mt-1">
            {fin.remainingDebt > 0
              ? 'Saldo devedor atualizado automaticamente'
              : 'Nenhum valor pendente no momento'}
          </p>
        </div>

        <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-app-primary/30 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-app-primary">
              Compras no PDV
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-app-light text-app-primary flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-3xl font-black font-mono text-slate-900 dark:text-white mt-2">
            {formatCurrencyBRL(totalPdvSpent)}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-400 mt-1">
            {clientSales.length} {clientSales.length === 1 ? 'compra realizada' : 'compras realizadas'} na loja
          </p>
        </div>
      </div>

      {/* Payment Progress Bar + Inline Data de Vencimento */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              Progresso de Quitação do Cliente
            </span>
            <span className="font-mono font-extrabold text-app-primary">
              {fin.paidPercent}% pago ({formatCurrencyBRL(fin.totalPaid)} de {formatCurrencyBRL(fin.totalDebt)})
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-linear-to-r from-emerald-500 to-[#17B897] transition-all duration-500"
              style={{ width: `${fin.paidPercent}%` }}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <span className="font-bold text-slate-700 dark:text-slate-200 block">
                Data de Vencimento do Pagamento
              </span>
              <span className="text-[11px] text-slate-400">
                Enviada automaticamente junto com o resumo no WhatsApp
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={client.paymentDueDate || ''}
              onChange={e => handleUpdateDueDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => handleUpdateDueDate(addDaysToYMD(15))}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
            >
              +15d
            </button>
            <button
              type="button"
              onClick={() => handleUpdateDueDate(addDaysToYMD(30))}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
            >
              +30d
            </button>
            {client.paymentDueDate && (
              <button
                type="button"
                onClick={() => handleUpdateDueDate('')}
                className="px-2.5 py-1.5 rounded-xl bg-red-500/10 text-[11px] font-bold text-red-500 cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Actions: Dar Baixa + Lançar Novo Débito */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dar Baixa / Entrada de Pagamento */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-emerald-500/30 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Dar Baixa (Entrada de Pagamento)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Ao registrar o valor pago, os cards acima atualizam na hora.
                </p>
              </div>
            </div>
          </div>

          {baixaFeedback && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{baixaFeedback}</span>
            </div>
          )}

          {baixaError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{baixaError}</span>
            </div>
          )}

          <form onSubmit={handleConfirmBaixa} className="space-y-4 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Valor Pago pelo Cliente (R$) *
                </label>
                {fin.remainingDebt > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setBaixaAmount((fin.remainingDebt * 0.25).toFixed(2))}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                    >
                      25%
                    </button>
                    <button
                      type="button"
                      onClick={() => setBaixaAmount((fin.remainingDebt * 0.5).toFixed(2))}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setBaixaAmount(fin.remainingDebt.toFixed(2))}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      Quitar Tudo
                    </button>
                  </div>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Ex: 100,00"
                value={baixaAmount}
                onChange={e => setBaixaAmount(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white outline-hidden focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Forma de Pagamento
                </label>
                <select
                  value={baixaMethod}
                  onChange={e => setBaixaMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white outline-hidden"
                >
                  <option value="pix">PIX</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao_debito">Cartão de Débito</option>
                  <option value="cartao_credito">Cartão de Crédito</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Parcela 2, pago na loja"
                  value={baixaNote}
                  onChange={e => setBaixaNote(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden"
                />
              </div>
            </div>

            {parsedBaixa > 0 && (
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">
                  Simulação após baixa:
                </span>
                <div className="flex items-center gap-3 font-mono font-bold">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Já Pago: {formatCurrencyBRL(previewNextPaid)}
                  </span>
                  <span className="text-amber-500">
                    Restará: {formatCurrencyBRL(previewNextRemaining)}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-md cursor-pointer"
            >
              Confirmar Baixa e Atualizar Painel
            </button>
          </form>
        </div>

        {/* Lançar Novo Débito */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <PlusCircle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Lançar Novo Débito / Compra Avulsa
                </h2>
                <p className="text-[11px] text-slate-400">
                  Adicione um novo valor à conta do cliente quando necessário.
                </p>
              </div>
            </div>
          </div>

          {debtFeedback && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{debtFeedback}</span>
            </div>
          )}

          {debtError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{debtError}</span>
            </div>
          )}

          <form onSubmit={handleAddDebt} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor do Novo Débito (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Ex: 150,00"
                value={newDebtAmount}
                onChange={e => setNewDebtAmount(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Descrição do Lançamento
              </label>
              <input
                type="text"
                placeholder="Ex: Vestido branco no fiado / Ajuste de saldo"
                value={newDebtNote}
                onChange={e => setNewDebtNote(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Data de Vencimento para Pagamento (opcional)
              </label>
              <input
                type="date"
                value={newDebtDueDate}
                onChange={e => setNewDebtDueDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition shadow-md cursor-pointer"
            >
              Adicionar ao Total Devido
            </button>
          </form>
        </div>
      </div>

      {/* History Section */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-app-primary" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Histórico Individual do Cliente
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setHistoryTab('extrato')}
              className={`px-3.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                historyTab === 'extrato'
                  ? 'bg-app-primary text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              Extrato de Baixas & Débitos ({history.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('vendas')}
              className={`px-3.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                historyTab === 'vendas'
                  ? 'bg-app-primary text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              Compras no PDV ({clientSales.length})
            </button>
          </div>
        </div>

        {historyTab === 'extrato' ? (
          history.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Nenhuma movimentação de crediário ou baixa registrada ainda para este cliente.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map(tx => {
                const isPayment = tx.type === 'payment';
                return (
                  <div
                    key={tx.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isPayment
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {isPayment ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <Receipt className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {tx.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                          <span>{formatDateTimeBR(tx.createdAt)}</span>
                          {tx.paymentMethod && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 font-semibold">
                              {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <span
                        className={`text-sm font-black ${
                          isPayment ? 'text-emerald-500' : 'text-amber-500'
                        }`}
                      >
                        {isPayment ? '- ' : '+ '}{formatCurrencyBRL(tx.amount)}
                      </span>
                      <span className="block text-[10px] text-slate-400 font-sans">
                        {isPayment ? 'Baixa / Pago' : 'Débito Lançado'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : clientSales.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 space-y-2">
            <ShoppingBag className="w-8 h-8 mx-auto opacity-40" />
            <p>Nenhuma venda registrada no PDV para este cliente ainda.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {clientSales.map(sale => (
              <div
                key={sale.id}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-app-primary">{sale.code}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {sale.items.map(i => `${i.quantity}x ${i.productName}`).join(', ')}
                  </p>
                  <span className="text-[10px] text-slate-400">
                    {formatDateTimeBR(sale.createdAt)} • Vendedor: {sale.sellerName}
                  </span>
                </div>

                <div className="text-right font-mono">
                  <span className="text-sm font-black text-slate-900 dark:text-white">
                    {formatCurrencyBRL(sale.total)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
