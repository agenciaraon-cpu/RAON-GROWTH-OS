import React, { useRef, useState } from 'react';
import {
  Users,
  UserPlus,
  Edit,
  Trash2,
  Search,
  Receipt,
  X,
  AlertCircle,
  Cake,
  Calendar,
  Camera,
  Link2,
  LayoutDashboard,
  CheckCircle2,
  User,
  Sparkles,
} from 'lucide-react';
import { getClientFinancials, useRetailData } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { Client, ClientCreditTransaction, PaymentMethod } from '../../types';
import {
  formatBirthDateBR,
  formatCPF,
  formatPhoneBR,
  matchesBirthDateQuery,
  analyzeClientBirthday,
} from '../../lib/birthdays';
import {
  addDaysToYMD,
  getClientWhatsAppUrl,
  getPaymentDueStatus,
} from '../../lib/whatsapp';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { compressImageFile, isValidImageFile } from '../../lib/imageUpload';
import { formatCurrencyBRL } from '../../lib/adminHelpers';
import { ClientDashboardView } from './ClientDashboardView';

export const ClientsView: React.FC = () => {
  const { clients, addClient, updateClient, deleteClient, recordClientPayment } = useRetailData();
  const { currentTenant } = useAuth();

  const [search, setSearch] = useState('');
  const [filterDebt, setFilterDebt] = useState<'todos' | 'em_debito' | 'em_dia'>('todos');

  // Exclusive Client Dashboard Selection
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const selectedClient = selectedClientId
    ? clients.find(c => c.id === selectedClientId) || null
    : null;

  // Modals
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  // Quick Payment Modal (from table row)
  const [payingClient, setPayingClient] = useState<Client | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [quickPaymentMethod, setQuickPaymentMethod] = useState<PaymentMethod>('pix');
  const [quickPaymentNote, setQuickPaymentNote] = useState('');
  const [quickPaymentError, setQuickPaymentError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  // Form State (Create / Edit Client + Dar Baixa)
  const photoFileInputRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [showPhotoLinkField, setShowPhotoLinkField] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [address, setAddress] = useState('');
  const [creditLimit, setCreditLimit] = useState('500.00');
  const [totalDebtInput, setTotalDebtInput] = useState('0.00');
  const [totalPaidInput, setTotalPaidInput] = useState('0.00');
  const [paymentDueDate, setPaymentDueDate] = useState('');
  const [baixaNowInput, setBaixaNowInput] = useState('');
  const [baixaMethod, setBaixaMethod] = useState<PaymentMethod>('pix');
  const [baixaNote, setBaixaNote] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openNewClientModal = () => {
    setEditingClient(null);
    setPhotoUrl('');
    setShowPhotoLinkField(false);
    setName('');
    setPhone('');
    setEmail('');
    setCpf('');
    setBirthDate('');
    setAddress('');
    setCreditLimit('500.00');
    setTotalDebtInput('0.00');
    setTotalPaidInput('0.00');
    setPaymentDueDate('');
    setBaixaNowInput('');
    setBaixaMethod('pix');
    setBaixaNote('');
    setNotes('');
    setFormError(null);
    setIsClientModalOpen(true);
  };

  const openEditModal = (c: Client) => {
    const fin = getClientFinancials(c);
    setEditingClient(c);
    setPhotoUrl(c.photoUrl || '');
    setShowPhotoLinkField(false);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email || '');
    setCpf(c.cpf || '');
    setBirthDate(c.birthDate || '');
    setAddress(c.address || '');
    setCreditLimit(c.creditLimit.toString());
    setTotalDebtInput(fin.totalDebt.toFixed(2));
    setTotalPaidInput(fin.totalPaid.toFixed(2));
    setPaymentDueDate(c.paymentDueDate || '');
    setBaixaNowInput('');
    setBaixaMethod('pix');
    setBaixaNote('');
    setNotes(c.notes || '');
    setFormError(null);
    setIsClientModalOpen(true);
  };

  const handleModalPhotoUpload = async (file?: File | null) => {
    if (!file) return;
    if (!isValidImageFile(file)) {
      setFormError('Selecione uma foto válida da sua galeria (JPG, PNG ou WEBP).');
      return;
    }
    setFormError(null);
    setIsUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFile(file, 520);
      setPhotoUrl(dataUrl);
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao carregar foto do cliente.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Informe o nome do cliente.');
      return;
    }

    if (!phone.trim()) {
      setFormError('Informe o telefone ou WhatsApp do cliente.');
      return;
    }

    const limit = Math.max(0, parseFloat(creditLimit) || 0);
    const parsedTotalDebt = Math.max(0, parseFloat(totalDebtInput) || 0);
    const parsedBasePaid = editingClient ? Math.max(0, parseFloat(totalPaidInput) || 0) : 0;
    const parsedBaixaNow = Math.max(0, parseFloat(baixaNowInput) || 0);

    const nextTotalPaid = Number((parsedBasePaid + parsedBaixaNow).toFixed(2));
    const nextRemaining = Math.max(0, Number((parsedTotalDebt - nextTotalPaid).toFixed(2)));

    if (editingClient) {
      const prevFin = getClientFinancials(editingClient);
      const updatedHistory: ClientCreditTransaction[] = [...(editingClient.creditHistory || [])];

      if (parsedTotalDebt > prevFin.totalDebt) {
        updatedHistory.unshift({
          id: `tx-${Date.now()}-adj`,
          type: 'charge',
          amount: Number((parsedTotalDebt - prevFin.totalDebt).toFixed(2)),
          description: 'Novo lançamento / ajuste de dívida na edição',
          createdAt: new Date().toISOString(),
        });
      }

      if (parsedBaixaNow > 0) {
        updatedHistory.unshift({
          id: `tx-${Date.now()}-pay`,
          type: 'payment',
          amount: parsedBaixaNow,
          description: baixaNote.trim() || 'Baixa registrada na edição do cliente',
          paymentMethod: baixaMethod,
          createdAt: new Date().toISOString(),
        });
      }

      await updateClient(editingClient.id, {
        photoUrl: photoUrl.trim() || undefined,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        cpf: cpf.trim() || undefined,
        birthDate: birthDate || undefined,
        address: address.trim() || undefined,
        creditLimit: limit,
        totalDebt: parsedTotalDebt,
        totalPaid: nextTotalPaid,
        currentDebt: nextRemaining,
        paymentDueDate: paymentDueDate || undefined,
        creditHistory: updatedHistory,
        notes: notes.trim() || undefined,
      });
    } else {
      const initialHistory: ClientCreditTransaction[] = [];
      const nowIso = new Date().toISOString();

      if (parsedBaixaNow > 0) {
        initialHistory.push({
          id: `tx-${Date.now()}-pay`,
          type: 'payment',
          amount: parsedBaixaNow,
          description: baixaNote.trim() || 'Baixa / Entrada registrada no cadastro',
          paymentMethod: baixaMethod,
          createdAt: nowIso,
        });
      }
      if (parsedTotalDebt > 0) {
        initialHistory.push({
          id: `tx-${Date.now()}-debt`,
          type: 'charge',
          amount: parsedTotalDebt,
          description: 'Valor total cadastrado no crediário',
          createdAt: nowIso,
        });
      }

      await addClient({
        photoUrl: photoUrl.trim() || undefined,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        cpf: cpf.trim() || undefined,
        birthDate: birthDate || undefined,
        address: address.trim() || undefined,
        creditLimit: limit,
        totalDebt: parsedTotalDebt,
        totalPaid: nextTotalPaid,
        currentDebt: nextRemaining,
        paymentDueDate: paymentDueDate || undefined,
        creditHistory: initialHistory,
        notes: notes.trim() || undefined,
      });
    }

    setIsClientModalOpen(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingClient) return;
    setQuickPaymentError(null);

    const amount = parseFloat(paymentAmount);
    if (!amount || amount <= 0) {
      setQuickPaymentError('Informe um valor de pagamento válido maior que zero.');
      return;
    }

    if (payingClient.currentDebt > 0 && amount > payingClient.currentDebt) {
      setQuickPaymentError(
        `O valor (${formatCurrencyBRL(amount)}) excede o saldo restante de ${formatCurrencyBRL(payingClient.currentDebt)}.`
      );
      return;
    }

    await recordClientPayment(payingClient.id, amount, {
      description: quickPaymentNote.trim() || 'Baixa rápida na lista de clientes',
      paymentMethod: quickPaymentMethod,
    });
    setPayingClient(null);
    setPaymentAmount('');
    setQuickPaymentNote('');
    setQuickPaymentError(null);
  };

  const filteredClients = clients.filter(c => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (qDigits && c.phone.replace(/\D/g, '').includes(qDigits)) ||
      (c.cpf && (c.cpf.includes(q) || (qDigits && c.cpf.replace(/\D/g, '').includes(qDigits)))) ||
      matchesBirthDateQuery(c.birthDate, q);

    if (filterDebt === 'em_debito') return matchesSearch && c.currentDebt > 0;
    if (filterDebt === 'em_dia') return matchesSearch && c.currentDebt === 0;
    return matchesSearch;
  });

  const totalDebtAll = clients.reduce((acc, c) => acc + getClientFinancials(c).totalDebt, 0);
  const totalPaidAll = clients.reduce((acc, c) => acc + getClientFinancials(c).totalPaid, 0);
  const totalReceivables = clients.reduce((acc, c) => acc + c.currentDebt, 0);

  // Live preview values for the Client Form modal
  const previewTotalDebt = Math.max(0, parseFloat(totalDebtInput) || 0);
  const previewBasePaid = editingClient ? Math.max(0, parseFloat(totalPaidInput) || 0) : 0;
  const previewBaixaNow = Math.max(0, parseFloat(baixaNowInput) || 0);
  const previewTotalPaid = previewBasePaid + previewBaixaNow;
  const previewRemaining = Math.max(0, previewTotalDebt - previewTotalPaid);

  const clientModalNode = isClientModalOpen && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
      <div className="w-full max-w-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-app-light text-app-primary flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingClient ? 'Editar Tudo do Cliente' : 'Cadastrar Novo Cliente'}
              </h3>
              <p className="text-xs text-slate-400">
                Foto, dados pessoais, crediário e baixa de pagamento em um só lugar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsClientModalOpen(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSaveClient} className="space-y-4 text-xs">
          {/* Foto do Cliente (Upload Manual da Galeria + Link Opcional) */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
            <input
              ref={photoFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => {
                handleModalPhotoUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => photoFileInputRef.current?.click()}
              className="group relative w-20 h-20 rounded-2xl overflow-hidden border-2 border-dashed border-app-primary/50 hover:border-app-primary bg-white dark:bg-[#0E172E] flex items-center justify-center shrink-0 cursor-pointer transition"
              title="Clique para selecionar a foto do cliente"
            >
              {photoUrl ? (
                <img src={photoUrl} alt="Foto do cliente" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1 text-slate-400">
                  <Camera className="w-5 h-5 text-app-primary" />
                  <span className="text-[9px] font-bold">Foto</span>
                </div>
              )}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[10px] font-bold">
                {isUploadingPhoto ? '...' : 'Alterar'}
              </div>
            </button>

            <div className="flex-1 space-y-2 text-center sm:text-left w-full">
              <p className="font-bold text-slate-800 dark:text-slate-200">
                Foto do Cliente (Opcional)
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => photoFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-app-gradient text-white font-bold text-[11px] inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{photoUrl ? 'Trocar Foto da Galeria' : 'Escolher Foto da Galeria'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPhotoLinkField(v => !v)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Usar Link</span>
                </button>

                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="px-2.5 py-1.5 rounded-xl bg-red-500/10 text-red-500 font-bold text-[11px] cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>

              {showPhotoLinkField && (
                <input
                  type="url"
                  placeholder="Cole a URL da foto (https://...)"
                  value={photoUrl.startsWith('data:') ? '' : photoUrl}
                  onChange={e => setPhotoUrl(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-[11px] outline-hidden"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nome Completo do Cliente *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Amanda Silva Vasconcelos"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-bold outline-hidden focus:border-app-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Telefone / WhatsApp *
              </label>
              <input
                type="text"
                required
                placeholder="(75) 99999-9999"
                value={phone}
                onChange={e => setPhone(formatPhoneBR(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                CPF (para promoções e cadastro)
              </label>
              <input
                type="text"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={e => setCpf(formatCPF(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-rose-500" />
                <span>Data de Nascimento (Aniversário)</span>
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={e => setBirthDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                E-mail
              </label>
              <input
                type="email"
                placeholder="amanda@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Endereço / Bairro
            </label>
            <input
              type="text"
              placeholder="Rua, número, bairro, cidade"
              value={address}
              onChange={e => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>

          {/* Crediário & Dar Baixa (no Cadastro ou Edição) */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-emerald-500" />
                <span>Crediário & Dar Baixa de Pagamento</span>
              </span>
              <span className="text-[10px] text-slate-400">Atualiza o painel do cliente</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Limite de Crediário (R$)
                </label>
                <input
                  type="number"
                  step="50"
                  min="0"
                  value={creditLimit}
                  onChange={e => setCreditLimit(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Quanto Deve no Total (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalDebtInput}
                  onChange={e => setTotalDebtInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              {editingClient && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Já Pago Anteriormente (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={totalPaidInput}
                    onChange={e => setTotalPaidInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-emerald-500"
                  />
                </div>
              )}
            </div>

            {/* Data de Vencimento para Pagamento */}
            <div className="p-3 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" />
                  <span>Data de Vencimento para Pagamento</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPaymentDueDate(addDaysToYMD(15))}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                  >
                    +15 dias
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentDueDate(addDaysToYMD(30))}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                  >
                    +30 dias
                  </button>
                  {paymentDueDate && (
                    <button
                      type="button"
                      onClick={() => setPaymentDueDate('')}
                      className="px-2 py-0.5 rounded bg-red-500/10 text-[10px] font-bold text-red-500 cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>
              <input
                type="date"
                value={paymentDueDate}
                onChange={e => setPaymentDueDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-hidden focus:border-amber-500"
              />
            </div>

            {/* Dar Baixa Agora */}
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  Dar Baixa Agora / Valor Pago pelo Cliente (R$)
                </label>
                {previewTotalDebt > previewBasePaid && (
                  <button
                    type="button"
                    onClick={() =>
                      setBaixaNowInput(Math.max(0, previewTotalDebt - previewBasePaid).toFixed(2))
                    }
                    className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    Quitar Restante
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  value={baixaNowInput}
                  onChange={e => setBaixaNowInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-emerald-500/40 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 outline-hidden"
                />
                <select
                  value={baixaMethod}
                  onChange={e => setBaixaMethod(e.target.value as PaymentMethod)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                >
                  <option value="pix">PIX</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao_debito">Cartão Débito</option>
                  <option value="cartao_credito">Cartão Crédito</option>
                </select>
                <input
                  type="text"
                  placeholder="Obs. da baixa (opcional)"
                  value={baixaNote}
                  onChange={e => setBaixaNote(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-[11px]"
                />
              </div>
            </div>

            {/* Live Financial Summary Inside Form */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block">Deve no Total</span>
                <strong className="font-mono text-slate-900 dark:text-white">
                  {formatCurrencyBRL(previewTotalDebt)}
                </strong>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-[#0E172E] border border-emerald-500/30">
                <span className="text-[10px] text-emerald-500 block">Já Pagou</span>
                <strong className="font-mono text-emerald-500">
                  {formatCurrencyBRL(previewTotalPaid)}
                </strong>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-[#0E172E] border border-amber-500/30">
                <span className="text-[10px] text-amber-500 block">Restou</span>
                <strong className="font-mono text-amber-500">
                  {formatCurrencyBRL(previewRemaining)}
                </strong>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Observações / Preferências
            </label>
            <textarea
              rows={2}
              placeholder="Ex: Veste tamanho M, gosta de tons pastéis, prefere ser lembrada via WhatsApp."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsClientModalOpen(false)}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-app-gradient hover:opacity-95 text-white font-bold text-xs transition shadow-md shadow-app-glow cursor-pointer"
            >
              {editingClient ? 'Salvar Alterações' : 'Cadastrar Cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  // If a specific client is selected, show their Exclusive Client Dashboard
  if (selectedClient) {
    return (
      <>
        <ClientDashboardView
          client={selectedClient}
          onBack={() => setSelectedClientId(null)}
          onEditClient={openEditModal}
          onDeleted={() => setSelectedClientId(null)}
        />
        {clientModalNode}
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 sm:p-6 md:p-8 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#15234A] to-[#0B1225] text-white border border-app-primary/30 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-app-primary bg-app-light px-2.5 py-0.5 rounded-full border border-app-primary/30">
              GESTÃO DE CLIENTES & CREDIÁRIO
            </span>
            <span className="text-xs text-slate-400">Loja: {currentTenant?.name}</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold text-white mt-1.5">
            Cadastro de Clientes & Painel Individual
          </h1>
          <p className="text-xs text-slate-300 max-w-xl mt-1">
            Toque na foto ou no nome do cliente para abrir o painel exclusivo, adicionar foto, editar dados e dar baixa no crediário.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
          <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/5 border border-white/10 text-center sm:text-right">
              <span className="text-[9px] sm:text-[10px] text-slate-400 block uppercase">Devido</span>
              <span className="text-xs sm:text-base font-black text-white font-mono">
                {formatCurrencyBRL(totalDebtAll)}
              </span>
            </div>

            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/5 border border-white/10 text-center sm:text-right">
              <span className="text-[9px] sm:text-[10px] text-emerald-300 block uppercase">Pago</span>
              <span className="text-xs sm:text-base font-black text-emerald-400 font-mono">
                {formatCurrencyBRL(totalPaidAll)}
              </span>
            </div>

            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/5 border border-white/10 text-center sm:text-right">
              <span className="text-[9px] sm:text-[10px] text-amber-300 block uppercase">Restante</span>
              <span className="text-xs sm:text-base font-black text-amber-400 font-mono">
                {formatCurrencyBRL(totalReceivables)}
              </span>
            </div>
          </div>

          <button
            onClick={openNewClientModal}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-app-gradient hover:opacity-95 text-white font-bold text-xs transition shadow-lg shadow-app-glow shrink-0 cursor-pointer min-h-[44px]"
          >
            <UserPlus className="w-4 h-4" />
            <span>Cadastrar Novo Cliente</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar por nome, celular/WhatsApp, CPF ou data de aniversário..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
          />
        </div>

        <div className="flex items-center gap-2 text-xs overflow-x-auto">
          <button
            onClick={() => setFilterDebt('todos')}
            className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
              filterDebt === 'todos'
                ? 'bg-app-primary text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Todos ({clients.length})
          </button>
          <button
            onClick={() => setFilterDebt('em_debito')}
            className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
              filterDebt === 'em_debito'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Com Débito Aberto ({clients.filter(c => c.currentDebt > 0).length})
          </button>
          <button
            onClick={() => setFilterDebt('em_dia')}
            className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer shrink-0 ${
              filterDebt === 'em_dia'
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Em Dia ({clients.filter(c => c.currentDebt === 0).length})
          </button>
        </div>
      </div>

      {/* Mobile Clients Cards (md:hidden) */}
      <div className="space-y-3 md:hidden">
        {filteredClients.map(c => {
          const fin = getClientFinancials(c);
          const hasDebt = fin.remainingDebt > 0;
          const whatsappUrl = getClientWhatsAppUrl(c, currentTenant?.name || 'loja', fin);
          const dueStatus = getPaymentDueStatus(c.paymentDueDate, fin.remainingDebt);
          const bday = analyzeClientBirthday(c);
          const initials = c.name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map(part => part[0]?.toUpperCase() || '')
            .join('');

          return (
            <div
              key={c.id}
              className="p-4 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setSelectedClientId(c.id)}
                    className="relative w-12 h-12 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-app-light/50 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {c.photoUrl ? (
                      <img src={c.photoUrl} alt={c.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-extrabold text-app-primary text-xs">
                        {initials || <User className="w-4 h-4" />}
                      </span>
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-app-primary text-white flex items-center justify-center">
                      <Camera className="w-2.5 h-2.5" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(c.id)}
                        className="text-sm font-extrabold text-slate-900 dark:text-white text-left truncate cursor-pointer"
                      >
                        {c.name}
                      </button>
                      {bday?.isToday && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[9px] font-extrabold inline-flex items-center gap-1">
                          <Cake className="w-2.5 h-2.5" /> Hoje!
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono truncate">{c.phone}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      {c.birthDate && (
                        <p className="text-[10px] text-slate-400 font-mono">
                          Nasc: {formatBirthDateBR(c.birthDate)}
                        </p>
                      )}
                      {c.paymentDueDate && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            dueStatus.tone === 'overdue'
                              ? 'bg-red-500/15 text-red-500'
                              : dueStatus.tone === 'today'
                              ? 'bg-amber-500/20 text-amber-500'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                          }`}
                        >
                          {dueStatus.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] text-white flex items-center justify-center shrink-0 shadow-xs transition"
                    title="Enviar resumo e vencimento no WhatsApp"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                  </a>
                )}
              </div>

              {/* 3 Financial Values */}
              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-[#080B14] p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[9px] text-slate-400 uppercase block">Total</span>
                  <strong className="text-xs font-mono text-slate-800 dark:text-slate-100">
                    {formatCurrencyBRL(fin.totalDebt)}
                  </strong>
                </div>
                <div>
                  <span className="text-[9px] text-emerald-500 uppercase block">Já Pagou</span>
                  <strong className="text-xs font-mono text-emerald-500">
                    {formatCurrencyBRL(fin.totalPaid)}
                  </strong>
                </div>
                <div>
                  <span className="text-[9px] text-amber-500 uppercase block">Restou</span>
                  <strong
                    className={`text-xs font-mono font-black ${
                      hasDebt ? 'text-amber-500' : 'text-emerald-500'
                    }`}
                  >
                    {formatCurrencyBRL(fin.remainingDebt)}
                  </strong>
                </div>
              </div>

              {fin.storeCreditBalance > 0 && (
                <div className="px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    Crédito de Troca
                  </span>
                  <strong className="font-mono font-black text-sky-700 dark:text-sky-300">
                    {formatCurrencyBRL(fin.storeCreditBalance)}
                  </strong>
                </div>
              )}

              {/* Mobile Action Row */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedClientId(c.id)}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-app-light text-app-primary font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Painel</span>
                </button>

                {hasDebt && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayingClient(c);
                      setPaymentAmount(fin.remainingDebt.toFixed(2));
                      setQuickPaymentMethod('pix');
                      setQuickPaymentNote('');
                      setQuickPaymentError(null);
                    }}
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => openEditModal(c)}
                  className="min-w-[40px] min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  title="Editar"
                >
                  <Edit className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(c)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center cursor-pointer"
                  title="Excluir"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {filteredClients.length === 0 && (
          <div className="p-10 text-center bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl text-slate-400 space-y-3">
            <Users className="w-10 h-10 mx-auto opacity-40" />
            <p className="text-xs">Nenhum cliente cadastrado no momento.</p>
            <button
              onClick={openNewClientModal}
              className="text-xs font-bold text-app-primary hover:underline cursor-pointer"
            >
              + Cadastrar primeiro cliente agora
            </button>
          </div>
        )}
      </div>

      {/* Desktop Clients Table */}
      <div className="hidden md:block bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Foto & Nome do Cliente</th>
                <th className="py-3 px-4">Contato / WhatsApp</th>
                <th className="py-3 px-4">CPF / Nascimento</th>
                <th className="py-3 px-4">Total Devido</th>
                <th className="py-3 px-4">Já Pagou</th>
                <th className="py-3 px-4">Restante</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredClients.map(c => {
                const fin = getClientFinancials(c);
                const hasDebt = fin.remainingDebt > 0;
                const whatsappUrl = getClientWhatsAppUrl(c, currentTenant?.name || 'loja', fin);
                const dueStatus = getPaymentDueStatus(c.paymentDueDate, fin.remainingDebt);
                const bday = analyzeClientBirthday(c);
                const initials = c.name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map(part => part[0]?.toUpperCase() || '')
                  .join('');

                return (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {/* Clickable Photo */}
                        <button
                          type="button"
                          onClick={() => setSelectedClientId(c.id)}
                          title="Clique para abrir o painel do cliente, adicionar foto ou editar"
                          className="group relative w-11 h-11 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 hover:border-app-primary bg-app-light/50 flex items-center justify-center shrink-0 cursor-pointer transition"
                        >
                          {c.photoUrl ? (
                            <img
                              src={c.photoUrl}
                              alt={c.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-extrabold text-app-primary text-xs">
                              {initials || <User className="w-4 h-4" />}
                            </span>
                          )}
                          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-app-primary text-white flex items-center justify-center shadow-xs opacity-90 group-hover:scale-110 transition">
                            <Camera className="w-2.5 h-2.5" />
                          </span>
                        </button>

                        {/* Clickable Name */}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedClientId(c.id)}
                              className="font-extrabold text-slate-900 dark:text-white hover:text-app-primary transition text-left cursor-pointer"
                            >
                              {c.name}
                            </button>
                            {bday?.isToday && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[9px] font-extrabold inline-flex items-center gap-1">
                                <Cake className="w-2.5 h-2.5" /> Hoje!
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedClientId(c.id)}
                            className="text-[10px] text-app-primary hover:underline font-semibold cursor-pointer block"
                          >
                            Abrir painel do cliente →
                          </button>
                          {fin.storeCreditBalance > 0 && (
                            <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-mono font-bold">
                              <Sparkles className="w-2.5 h-2.5" />
                              Crédito: {formatCurrencyBRL(fin.storeCreditBalance)}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 font-mono">
                      <div className="flex items-center gap-2">
                        <span>{c.phone}</span>
                        {whatsappUrl && (
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-7 h-7 rounded-lg bg-[#25D366] hover:bg-[#1ebe5b] text-white flex items-center justify-center shrink-0 shadow-xs transition"
                            title="Enviar resumo e vencimento no WhatsApp"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      {c.email && (
                        <span className="text-[10px] text-slate-400 block font-sans truncate max-w-[180px]">
                          {c.email}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-mono text-slate-700 dark:text-slate-300 block">
                        {c.cpf || 'CPF não inf.'}
                      </span>
                      {c.birthDate ? (
                        <span className="text-[10px] font-mono text-slate-500 block">
                          Nasc: {formatBirthDateBR(c.birthDate)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 block">Sem nascimento</span>
                      )}
                    </td>

                    <td className="py-3 px-4 font-mono">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {formatCurrencyBRL(fin.totalDebt)}
                      </span>
                    </td>

                    <td className="py-3 px-4 font-mono">
                      <span className="font-bold text-emerald-500">
                        {formatCurrencyBRL(fin.totalPaid)}
                      </span>
                    </td>

                    <td className="py-3 px-4 font-mono">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-black ${
                            hasDebt ? 'text-amber-500' : 'text-emerald-500'
                          }`}
                        >
                          {formatCurrencyBRL(fin.remainingDebt)}
                        </span>
                        {hasDebt ? (
                          <button
                            onClick={() => {
                              setPayingClient(c);
                              setPaymentAmount(fin.remainingDebt.toFixed(2));
                              setQuickPaymentMethod('pix');
                              setQuickPaymentNote('');
                              setQuickPaymentError(null);
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] hover:bg-emerald-500/25 transition cursor-pointer"
                          >
                            Baixar
                          </button>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[9px] font-bold inline-flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" /> Em dia
                          </span>
                        )}
                      </div>
                      {c.paymentDueDate && (
                        <span
                          className={`mt-1 inline-block font-sans text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            dueStatus.tone === 'overdue'
                              ? 'bg-red-500/15 text-red-500'
                              : dueStatus.tone === 'today'
                              ? 'bg-amber-500/20 text-amber-500'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                          }`}
                        >
                          {dueStatus.label}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedClientId(c.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-app-light text-app-primary hover:opacity-85 font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                          title="Abrir Dashboard do Cliente"
                        >
                          <LayoutDashboard className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">Painel</span>
                        </button>

                        <button
                          onClick={() => openEditModal(c)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          title="Editar Tudo do Cliente"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => setDeleteTarget(c)}
                          className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
                          title="Excluir Cliente"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredClients.length === 0 && (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <Users className="w-10 h-10 mx-auto opacity-40" />
            <p className="text-xs">Nenhum cliente cadastrado no momento.</p>
            <button
              onClick={openNewClientModal}
              className="text-xs font-bold text-app-primary hover:underline cursor-pointer"
            >
              + Cadastrar primeiro cliente agora
            </button>
          </div>
        )}
      </div>

      {/* Modal: New / Edit Client */}
      {clientModalNode}

      {/* Modal: Record Payment / Dar Baixa Rápida */}
      {payingClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-500" />
                <span>Dar Baixa / Receber Pagamento</span>
              </h3>
              <button onClick={() => setPayingClient(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cliente: <strong className="text-slate-900 dark:text-white">{payingClient.name}</strong>
            </p>

            {(() => {
              const pFin = getClientFinancials(payingClient);
              const parsedPay = Math.max(0, parseFloat(paymentAmount) || 0);
              const nextPaid = pFin.totalPaid + Math.min(parsedPay, pFin.remainingDebt || parsedPay);
              const nextRem = Math.max(0, pFin.totalDebt - nextPaid);
              return (
                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 block">Total</span>
                    <strong className="font-mono">{formatCurrencyBRL(pFin.totalDebt)}</strong>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <span className="text-emerald-500 block">Já Pago</span>
                    <strong className="font-mono text-emerald-500">{formatCurrencyBRL(nextPaid)}</strong>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <span className="text-amber-500 block">Restará</span>
                    <strong className="font-mono text-amber-500">{formatCurrencyBRL(nextRem)}</strong>
                  </div>
                </div>
              );
            })()}

            {quickPaymentError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-[11px] flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{quickPaymentError}</span>
              </div>
            )}

            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Valor Pago pelo Cliente (R$):
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0,00"
                  value={paymentAmount}
                  onChange={e => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Forma de Pagamento:
                </label>
                <select
                  value={quickPaymentMethod}
                  onChange={e => setQuickPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="pix">PIX</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao_debito">Cartão de Débito</option>
                  <option value="cartao_credito">Cartão de Crédito</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Observação (opcional):
                </label>
                <input
                  type="text"
                  placeholder="Ex: Parcela paga na loja"
                  value={quickPaymentNote}
                  onChange={e => setQuickPaymentNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentAmount(payingClient.currentDebt.toFixed(2))}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  Quitar Total
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-md cursor-pointer"
                >
                  Confirmar Baixa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Confirmar exclusão de cliente */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Excluir Cliente
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Deseja realmente remover o cliente <strong>{deleteTarget.name}</strong>? Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteClient(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
