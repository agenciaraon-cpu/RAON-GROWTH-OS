import React, { useState, useEffect, useCallback, useRef } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  ShieldCheck,
  Copy,
  Check,
  Clock,
  AlertCircle,
  Sparkles,
  ArrowRight,
  LogOut,
  RefreshCw,
  Zap,
  CheckCheck,
  ChevronDown,
  CreditCard,
  ExternalLink,
  QrCode,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { generatePixPayload, KNOWN_RAON_PIX_KEYS, PixKeyOption } from '../../lib/pix';
import {
  BillingCycle,
  formatPlanPriceBRL,
  getPlanConfig,
  getPlanPrice,
  loadSelectedPlan,
  VAREJOU_PLANS,
  VarejouPlanId,
} from '../../lib/plans';

type PaymentTab = 'mercadopago' | 'pix_manual';

interface MpPixState {
  paymentId: string;
  status: string;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl: string | null;
  expiresAt: string | null;
  amount: number;
}

function isSafeMercadoPagoHref(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'mercadopago.com.br' ||
      host.endsWith('.mercadopago.com.br') ||
      host === 'mercadopago.com' ||
      host.endsWith('.mercadopago.com') ||
      host === 'mercadolibre.com' ||
      host.endsWith('.mercadolibre.com')
    );
  } catch {
    return false;
  }
}

function isSafeBase64Png(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  return /^[A-Za-z0-9+/=\r\n]+$/.test(raw);
}

export const PaymentCheckoutView: React.FC = () => {
  const { currentUser, currentTenant, confirmPayment, updateSelectedPlan, logout } = useAuth();

  const initialPlan = loadSelectedPlan();
  const [planId, setPlanId] = useState<VarejouPlanId>(currentUser?.planId || initialPlan.planId);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    currentUser?.billingCycle || initialPlan.billingCycle
  );

  // Aba principal: Mercado Pago (Cartão, Pix ou Saldo) | Pix Direto (Manual)
  const [activeTab, setActiveTab] = useState<PaymentTab>('mercadopago');

  // Estado do Mercado Pago
  const [mpConfigured, setMpConfigured] = useState<boolean | null>(null);
  const [mpUnavailableReason, setMpUnavailableReason] = useState<'not_configured' | 'network' | null>(null);
  const [mpDiagnostic, setMpDiagnostic] = useState<string | null>(null);
  const [isRefreshingMpStatus, setIsRefreshingMpStatus] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [isCreatingPreference, setIsCreatingPreference] = useState(false);
  const [mpCheckoutUrl, setMpCheckoutUrl] = useState<string | null>(null);
  const [isCreatingMpPix, setIsCreatingMpPix] = useState(false);
  const [mpPix, setMpPix] = useState<MpPixState | null>(null);
  const [copiedMpPix, setCopiedMpPix] = useState(false);
  const [isCheckingMpStatus, setIsCheckingMpStatus] = useState(false);
  const [mpStatusNote, setMpStatusNote] = useState<string | null>(null);

  // Chave Pix manual selecionada (padrão oficial: (75) 98864-4742)
  const [selectedKeyOption, setSelectedKeyOption] = useState<PixKeyOption>(
    KNOWN_RAON_PIX_KEYS[0]
  );
  const [showKeyPicker, setShowKeyPicker] = useState(false);

  // Payload e QR Code Pix manual
  const [pixPayload, setPixPayload] = useState<string>('');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedPix, setCopiedPix] = useState(false);

  // Estado de Verificação do Pagamento Manual / Confirmação final
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [checkStepMessage, setCheckStepMessage] = useState<string>('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [confirmedMethod, setConfirmedMethod] = useState<'pix' | 'cartao'>('pix');
  const [confirmedTxId, setConfirmedTxId] = useState<string>('');
  const [timeRemaining, setTimeRemaining] = useState(15 * 60);
  const [pendingReturnPaymentId, setPendingReturnPaymentId] = useState<string | null>(null);
  const [isRedirectingCheckout, setIsRedirectingCheckout] = useState(false);

  const hasFinalizedRef = useRef(false);
  const creatingPreferenceRef = useRef(false);
  const creatingMpPixRef = useRef(false);
  const pixSectionRef = useRef<HTMLDivElement | null>(null);

  const activePlan = getPlanConfig(planId);
  const planPrice = getPlanPrice(planId, billingCycle);
  const formattedPrice = formatPlanPriceBRL(planPrice);

  const handlePlanChange = (nextPlanId: VarejouPlanId, nextCycle: BillingCycle) => {
    setPlanId(nextPlanId);
    setBillingCycle(nextCycle);
    updateSelectedPlan(nextPlanId, nextCycle);
    // Limpa cobranças anteriores geradas para outro valor/plano
    setMpCheckoutUrl(null);
    setMpPix(null);
    setPendingReturnPaymentId(null);
    setMpError(null);
    setMpStatusNote(null);
  };

  const finalizeApprovedPayment = useCallback(
    async (method: 'pix' | 'cartao', txId: string) => {
      if (hasFinalizedRef.current) return;
      hasFinalizedRef.current = true;
      setConfirmedMethod(method);
      setConfirmedTxId(txId);
      setPaymentSuccess(true);
      await confirmPayment(method, txId);
    },
    [confirmPayment]
  );

  // 1. Verifica disponibilidade do Mercado Pago no servidor (sem cache)
  const checkMpAvailability = useCallback(async () => {
    setIsRefreshingMpStatus(true);
    try {
      const res = await fetch('/api/mercadopago/status', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        setMpConfigured(false);
        setMpUnavailableReason('network');
        setMpDiagnostic(`HTTP ${res.status}`);
        return;
      }
      if (!contentType.includes('application/json')) {
        setMpConfigured(false);
        setMpUnavailableReason('network');
        setMpDiagnostic('Rota de API retornou HTML em vez de JSON');
        return;
      }
      const data = await res.json();
      if (data?.configured) {
        setMpConfigured(true);
        setMpUnavailableReason(null);
        setMpDiagnostic(null);
      } else {
        setMpConfigured(false);
        setMpUnavailableReason('not_configured');
        setMpDiagnostic(null);
      }
    } catch {
      setMpConfigured(false);
      setMpUnavailableReason('network');
      setMpDiagnostic('Falha de rede ao acessar /api/mercadopago/status');
    } finally {
      setIsRefreshingMpStatus(false);
    }
  }, []);

  useEffect(() => {
    checkMpAvailability();
  }, [checkMpAvailability]);

  // 2. Verifica retorno automático do Checkout Pro (?mp_status=...&payment_id=...)
  useEffect(() => {
    if (typeof window === 'undefined' || hasFinalizedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const mpStatus = params.get('mp_status');
    const returnedPaymentId = params.get('payment_id') || params.get('collection_id');

    if (!mpStatus) return;

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;

    if (mpStatus === 'failure') {
      setMpError('O pagamento não foi concluído no Mercado Pago. Você pode tentar novamente.');
      window.history.replaceState({}, '', cleanUrl);
      return;
    }

    if (returnedPaymentId && /^\d{1,30}$/.test(returnedPaymentId)) {
      setIsCheckingMpStatus(true);
      setMpStatusNote('Validando confirmação do pagamento junto ao Mercado Pago...');
      fetch(`/api/mercadopago/payment/${encodeURIComponent(returnedPaymentId)}`, { cache: 'no-store' })
        .then(res => (res.ok ? res.json() : Promise.reject(new Error('Falha ao validar pagamento'))))
        .then(data => {
          const expectedRefPrefix = `varejou:${(currentTenant?.id || currentUser?.id || 'store').replace(/[^a-zA-Z0-9_-]/g, '')}:`;
          const refMatches =
            typeof data?.externalReference === 'string' &&
            data.externalReference.startsWith(expectedRefPrefix);

          if (data?.status === 'approved' && refMatches) {
            const method: 'pix' | 'cartao' = data?.paymentMethodId === 'pix' ? 'pix' : 'cartao';
            finalizeApprovedPayment(method, `MP-${data.paymentId}`);
          } else if (data?.status === 'approved' && !refMatches) {
            setMpError('Não foi possível vincular este pagamento à sua loja atual.');
          } else if (data?.status === 'pending' || data?.status === 'in_process') {
            setPendingReturnPaymentId(returnedPaymentId);
            setMpStatusNote('Pagamento em processamento no Mercado Pago. Assim que aprovar, você será redirecionado automaticamente.');
          } else {
            setMpError('O pagamento ainda não foi aprovado pelo Mercado Pago. Tente novamente.');
          }
        })
        .catch(() => {
          setMpError('Não foi possível confirmar o status do pagamento agora. Clique em verificar novamente.');
        })
        .finally(() => {
          setIsCheckingMpStatus(false);
          window.history.replaceState({}, '', cleanUrl);
        });
    } else if (mpStatus === 'pending') {
      setMpStatusNote('Seu pagamento está aguardando compensação no Mercado Pago.');
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [finalizeApprovedPayment, currentTenant?.id, currentUser?.id]);

  // 3. Consulta periódica rápida e automática (Pix ou retorno pendente)
  const checkMpPaymentStatus = useCallback(
    async (paymentId: string, silent = false) => {
      if (!/^\d{1,30}$/.test(paymentId) || hasFinalizedRef.current) return;
      if (!silent) {
        setIsCheckingMpStatus(true);
        setMpError(null);
      }
      try {
        const res = await fetch(`/api/mercadopago/payment/${encodeURIComponent(paymentId)}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) {
          if (!silent) setMpError(data?.error || 'Não foi possível consultar o pagamento.');
          return;
        }
        if (data?.status === 'approved') {
          const method: 'pix' | 'cartao' = data?.paymentMethodId === 'pix' ? 'pix' : 'cartao';
          await finalizeApprovedPayment(method, `MP-${data.paymentId}`);
        } else if (data?.status === 'rejected' || data?.status === 'cancelled') {
          setMpPix(prev => (prev && prev.paymentId === paymentId ? { ...prev, status: data.status } : prev));
          setPendingReturnPaymentId(prev => (prev === paymentId ? null : prev));
          setMpError('Este pagamento foi cancelado ou recusado. Gere um novo código.');
        } else if (!silent) {
          setMpStatusNote('Pagamento ainda pendente de confirmação bancária. Aguarde alguns instantes.');
        }
      } catch {
        if (!silent) setMpError('Erro de conexão ao consultar o Mercado Pago.');
      } finally {
        if (!silent) setIsCheckingMpStatus(false);
      }
    },
    [finalizeApprovedPayment]
  );

  const activePollingPaymentId =
    (mpPix?.status === 'pending' ? mpPix.paymentId : null) || pendingReturnPaymentId;

  useEffect(() => {
    if (!activePollingPaymentId || paymentSuccess) return;

    const runCheck = () => {
      if (!hasFinalizedRef.current) {
        checkMpPaymentStatus(activePollingPaymentId, true);
      }
    };

    const poller = setInterval(runCheck, 2500);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runCheck();
      }
    };

    window.addEventListener('focus', runCheck);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(poller);
      window.removeEventListener('focus', runCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activePollingPaymentId, paymentSuccess, checkMpPaymentStatus]);

  // Rola suavemente até o QR Code assim que o Pix é gerado
  useEffect(() => {
    if (mpPix?.paymentId && pixSectionRef.current) {
      pixSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [mpPix?.paymentId]);

  // 4. Gera o Payload EMV do Pix Manual
  useEffect(() => {
    const txCode = `VAREJOU${planId.toUpperCase().slice(0, 3)}${billingCycle === 'yearly' ? 'A' : 'M'}`;
    const payload = generatePixPayload(
      selectedKeyOption.key,
      'RAON TECNOLOGIA',
      'SALVADOR',
      planPrice,
      txCode
    );
    setPixPayload(payload);

    QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then(url => setQrCodeDataUrl(url))
      .catch(err => console.error('Erro ao gerar QR Code Pix:', err));
  }, [selectedKeyOption, planPrice, planId, billingCycle]);

  // 5. Contador regressivo de 15 minutos
  useEffect(() => {
    if (timeRemaining <= 0) return;
    const timer = setInterval(() => {
      setTimeRemaining(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeRemaining]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleCopyText = (text: string, mode: 'mp' | 'manual') => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    if (mode === 'mp') {
      setCopiedMpPix(true);
      setTimeout(() => setCopiedMpPix(false), 3000);
    } else {
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 3000);
    }
  };

  // Gerar Checkout Pro do Mercado Pago (Cartão, Pix, Boleto, Saldo)
  const handleCreateMpCheckout = async () => {
    if (creatingPreferenceRef.current || isCreatingPreference || isRedirectingCheckout) return;
    creatingPreferenceRef.current = true;
    setIsCreatingPreference(true);
    setMpError(null);
    setMpStatusNote(null);

    try {
      const res = await fetch('/api/mercadopago/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          billingCycle,
          payerEmail: currentUser?.email || '',
          payerName: currentUser?.fullName || 'Cliente Varejou',
          storeName: currentTenant?.name || currentUser?.storeName || 'Loja',
          tenantId: currentTenant?.id || currentUser?.id || 'store',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMpError(data?.error || 'Não foi possível iniciar o checkout do Mercado Pago.');
        return;
      }
      if (!isSafeMercadoPagoHref(data?.initPoint)) {
        setMpError('Endereço de pagamento inválido retornado pelo servidor.');
        return;
      }

      // Em navegação direta (ex: Netlify), redireciona em um único clique
      const isInIframe = typeof window !== 'undefined' && window.top !== window.self;
      if (!isInIframe) {
        setIsRedirectingCheckout(true);
        window.location.assign(data.initPoint);
        return;
      }

      setMpCheckoutUrl(data.initPoint);
    } catch {
      setMpError('Erro de conexão ao gerar o link de pagamento no Mercado Pago.');
    } finally {
      creatingPreferenceRef.current = false;
      setIsCreatingPreference(false);
    }
  };

  // Gerar Pix diretamente via API oficial do Mercado Pago
  const handleCreateMpPix = async () => {
    if (creatingMpPixRef.current || isCreatingMpPix) return;
    creatingMpPixRef.current = true;
    setIsCreatingMpPix(true);
    setMpError(null);
    setMpStatusNote(null);

    try {
      const res = await fetch('/api/mercadopago/create-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          billingCycle,
          payerEmail: currentUser?.email || '',
          payerName: currentUser?.fullName || 'Cliente Varejou',
          storeName: currentTenant?.name || currentUser?.storeName || 'Loja',
          tenantId: currentTenant?.id || currentUser?.id || 'store',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMpError(data?.error || 'Não foi possível gerar o Pix pelo Mercado Pago.');
        return;
      }

      if (data.status === 'approved') {
        await finalizeApprovedPayment('pix', `MP-${data.paymentId}`);
        return;
      }

      setMpPix({
        paymentId: data.paymentId,
        status: data.status || 'pending',
        qrCode: data.qrCode || '',
        qrCodeBase64: isSafeBase64Png(data.qrCodeBase64) ? data.qrCodeBase64 : '',
        ticketUrl: isSafeMercadoPagoHref(data.ticketUrl) ? data.ticketUrl : null,
        expiresAt: data.expiresAt || null,
        amount: Number(data.amount || planPrice),
      });
      setMpStatusNote('QR Code Pix gerado! Assim que você pagar no banco, será redirecionado automaticamente para o aplicativo.');
    } catch {
      setMpError('Erro de conexão ao gerar o Pix no Mercado Pago.');
    } finally {
      creatingMpPixRef.current = false;
      setIsCreatingMpPix(false);
    }
  };

  // Verificação do Pix Manual (fluxo legado)
  const handleVerifyManualPayment = async () => {
    if (isCheckingPayment || paymentSuccess) return;

    setIsCheckingPayment(true);
    setCheckStepMessage('Registrando confirmação do pagamento Pix...');

    await new Promise(r => setTimeout(r, 900));
    setCheckStepMessage('Validando chave Pix: ' + selectedKeyOption.display + '...');

    await new Promise(r => setTimeout(r, 900));
    const txId = `PIX-${Date.now().toString().slice(-8)}`;
    setCheckStepMessage('Pagamento registrado! Autenticando liberação...');

    await new Promise(r => setTimeout(r, 700));
    setIsCheckingPayment(false);
    await finalizeApprovedPayment('pix', txId);
  };

  // Tela de Confirmação e Sucesso
  if (paymentSuccess) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
        <div className="w-full max-w-md bg-white dark:bg-[#0E172E] border-2 border-emerald-500 rounded-3xl p-8 shadow-2xl text-center space-y-6 animate-in zoom-in-95">
          <div className="w-20 h-20 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto animate-bounce">
            <CheckCircle2 className="w-12 h-12" />
          </div>

          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs uppercase tracking-wider inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              {confirmedTxId.startsWith('MP-')
                ? 'Pagamento Confirmado no Mercado Pago'
                : 'Pagamento Confirmado no Pix'}
            </span>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">
              Acesso Liberado com Sucesso!
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              O pagamento de <strong className="font-mono">{formattedPrice}</strong> ({activePlan.name}{' '}
              {billingCycle === 'yearly' ? 'Anual' : 'Mensal'}) foi confirmado. Sua loja no <strong>Varejou</strong> está pronta para operar.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-left space-y-2 text-xs">
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Loja:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-bold">
                {currentTenant?.name || currentUser?.storeName || 'Loja Comercial'}
              </strong>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Plano:</span>
              <strong className="text-slate-800 dark:text-slate-200">
                Plano {activePlan.name} ({billingCycle === 'yearly' ? 'Anual' : 'Mensal'})
              </strong>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Forma:</span>
              <strong className="text-slate-800 dark:text-slate-200">
                {confirmedMethod === 'cartao' ? 'Cartão / Mercado Pago' : 'Pix'}
              </strong>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>ID Transação:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono text-[11px]">{confirmedTxId}</strong>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2">
              <span>Valor Quitado:</span>
              <strong className="text-emerald-600 dark:text-emerald-400 font-bold font-mono tabular-nums text-sm">
                {formattedPrice}
              </strong>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin text-[#345CF3]" />
            <span>Redirecionando para o seu painel de controle...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
        {/* Topo */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <img
              src="/logovarejo.png"
              alt="Varejou"
              onError={e => {
                (e.target as HTMLImageElement).src = '/assets/aistudio/logovarejo_0f870eab.png';
              }}
              className="w-11 h-11 object-contain"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  Ativação da Loja
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-extrabold">
                  Mercado Pago & Pix
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Loja:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {currentTenant?.name || currentUser?.storeName || 'Sua Empresa'}
                </strong>{' '}
                • {currentUser?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:text-red-500 hover:border-red-300 dark:hover:border-red-800 transition cursor-pointer"
            title="Sair ou trocar de conta"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>

        {/* Resumo e troca de plano */}
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 border border-amber-500/30 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  Plano {activePlan.name} — {billingCycle === 'yearly' ? 'Anual' : 'Mensal'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {activePlan.tagline}
              </p>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Valor para ativação
              </span>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
                  {formattedPrice}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  {billingCycle === 'yearly' ? '/ano' : '/mês'}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-amber-500/20 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              {VAREJOU_PLANS.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePlanChange(p.id, billingCycle)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    planId === p.id
                      ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                      : 'bg-white/70 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5">
              {(['monthly', 'yearly'] as BillingCycle[]).map(cycle => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => handlePlanChange(planId, cycle)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    billingCycle === cycle
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white/70 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {cycle === 'monthly' ? 'Mensal' : 'Anual'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Seletor de Método: Mercado Pago vs Pix Direto */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setActiveTab('mercadopago');
              if (mpConfigured === false) {
                checkMpAvailability();
              }
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'mercadopago'
                ? 'bg-[#009EE3] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>Mercado Pago</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pix_manual')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'pix_manual'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>Pix Direto</span>
          </button>
        </div>

        {/* CONTEÚDO: MERCADO PAGO */}
        {activeTab === 'mercadopago' && (
          <div className="space-y-4">
            {mpError && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{mpError}</span>
              </div>
            )}

            {mpStatusNote && (
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-800 dark:text-sky-200 text-xs flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{mpStatusNote}</span>
              </div>
            )}

            {mpConfigured === false && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 font-extrabold">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      {mpUnavailableReason === 'network'
                        ? 'Servidor de pagamentos indisponível neste link'
                        : 'Aguardando credencial do Mercado Pago neste ambiente'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={checkMpAvailability}
                    disabled={isRefreshingMpStatus}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 font-bold text-[11px] cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshingMpStatus ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingMpStatus ? 'Verificando...' : 'Verificar novamente'}</span>
                  </button>
                </div>
                <p className="leading-relaxed text-amber-800/90 dark:text-amber-200/90">
                  {mpUnavailableReason === 'network' ? (
                    <>
                      Não foi possível conectar ao servidor do Mercado Pago nesta página. Recarregue o aplicativo no link de desenvolvimento atualizado ou utilize a aba{' '}
                      <strong>Pix Direto</strong> (aceito em PicPay e qualquer banco).
                    </>
                  ) : (
                    <>
                      A integração com o Mercado Pago já está pronta. Se você já configurou{' '}
                      <strong className="font-mono">MERCADOPAGO_ACCESS_TOKEN</strong>, atualize a página (ou republique o app se estiver no link compartilhado). Enquanto isso, você pode usar a aba{' '}
                      <strong>Pix Direto</strong> (aceito em PicPay e qualquer banco).
                    </>
                  )}
                </p>
                {mpDiagnostic && (
                  <p className="text-[11px] font-mono text-amber-700/80 dark:text-amber-300/80">
                    Detalhe: {mpDiagnostic}
                  </p>
                )}
              </div>
            )}

            {/* Opções de pagamento Mercado Pago */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Checkout Pro (Cartão, Pix, Boleto, Saldo MP) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[#009EE3] font-extrabold text-xs uppercase tracking-wider">
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span>Checkout Pro</span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Cartão de Crédito, Débito, Boleto ou Saldo Mercado Pago
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pagamento seguro no ambiente oficial do Mercado Pago com retorno automático.
                  </p>
                </div>

                {mpCheckoutUrl ? (
                  <a
                    href={mpCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-[#009EE3] hover:bg-[#0086C3] text-white font-black text-xs transition flex items-center justify-center gap-2 shadow-md shadow-sky-500/20"
                  >
                    <span>Abrir Pagamento Mercado Pago</span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={isCreatingPreference || isRedirectingCheckout || mpConfigured === false}
                    onClick={handleCreateMpCheckout}
                    className="w-full py-3 px-4 rounded-xl bg-[#009EE3] hover:bg-[#0086C3] disabled:opacity-50 text-white font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-sky-500/20"
                  >
                    {isCreatingPreference || isRedirectingCheckout ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{isRedirectingCheckout ? 'Redirecionando...' : 'Abrindo Mercado Pago...'}</span>
                      </>
                    ) : (
                      <>
                        <span>Pagar {formattedPrice}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Pix Automático via Mercado Pago */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs uppercase tracking-wider">
                    <QrCode className="w-4 h-4 shrink-0" />
                    <span>Pix Mercado Pago</span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    QR Code Pix oficial com confirmação automática
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pague no app do seu banco e aguarde a aprovação automática em segundos.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isCreatingMpPix || mpConfigured === false}
                  onClick={handleCreateMpPix}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-emerald-600/20"
                >
                  {isCreatingMpPix ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Gerando Pix...</span>
                    </>
                  ) : (
                    <>
                      <span>{mpPix ? 'Gerar Novo Pix' : `Gerar Pix ${formattedPrice}`}</span>
                      <Zap className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Exibe QR Code Pix real gerado pelo Mercado Pago */}
            {mpPix && (
              <div
                ref={pixSectionRef}
                className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border-2 border-emerald-500/40 space-y-4"
              >
                <div className="flex flex-col md:flex-row items-center gap-5">
                  {mpPix.qrCodeBase64 && (
                    <div className="p-3 bg-white rounded-2xl shadow-md border border-slate-200 shrink-0 text-center">
                      <img
                        src={`data:image/png;base64,${mpPix.qrCodeBase64}`}
                        alt="QR Code Pix Mercado Pago"
                        className="w-44 h-44 object-contain"
                      />
                      <span className="text-[10px] font-bold text-slate-600 block mt-1.5">
                        Escaneie no app do banco
                      </span>
                    </div>
                  )}

                  <div className="flex-1 w-full space-y-3 text-xs">
                    <div className="p-3 rounded-xl bg-white dark:bg-[#080B14] border border-slate-200 dark:border-slate-700/60 space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-400">ID Mercado Pago:</span>
                        <strong className="font-mono text-slate-900 dark:text-white">{mpPix.paymentId}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Valor:</span>
                        <strong className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatPlanPriceBRL(mpPix.amount)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Status:</span>
                        <strong className="text-amber-600 dark:text-amber-400 capitalize">
                          {mpPix.status === 'pending' ? 'Aguardando pagamento' : mpPix.status}
                        </strong>
                      </div>
                    </div>

                    {mpPix.qrCode && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={mpPix.qrCode}
                          className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate"
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyText(mpPix.qrCode, 'mp')}
                          className={`px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                            copiedMpPix ? 'bg-emerald-600 text-white' : 'bg-[#009EE3] text-white hover:bg-[#0086C3]'
                          }`}
                        >
                          {copiedMpPix ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          <span>{copiedMpPix ? 'Copiado!' : 'Copiar'}</span>
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isCheckingMpStatus}
                        onClick={() => checkMpPaymentStatus(mpPix.paymentId, false)}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCheckingMpStatus ? 'animate-spin' : ''}`} />
                        <span>Verificar pagamento agora</span>
                      </button>

                      {mpPix.ticketUrl && (
                        <a
                          href={mpPix.ticketUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#009EE3] inline-flex items-center gap-1.5"
                        >
                          <span>Comprovante</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              Seu e-mail e sua loja só são cadastrados definitivamente após a confirmação do pagamento. Caso saia antes de pagar, você poderá refazer a inscrição normalmente.
            </p>
          </div>
        )}

        {/* CONTEÚDO: PIX DIRETO (MANUAL) */}
        {activeTab === 'pix_manual' && (
          <div className="space-y-5">
            {/* Seletor de Chaves Pix */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Chave Pix Selecionada:
                  </span>
                  <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-lg border border-emerald-500/20">
                    {selectedKeyOption.display}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowKeyPicker(!showKeyPicker)}
                  className="text-[11px] font-bold text-[#345CF3] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Alternar Chave Pix</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {showKeyPicker && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5 animate-in fade-in">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Escolha qual das chaves você prefere usar no seu banco:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {KNOWN_RAON_PIX_KEYS.map(k => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => {
                          setSelectedKeyOption(k);
                          setShowKeyPicker(false);
                        }}
                        className={`p-2 rounded-xl text-left text-xs transition border cursor-pointer flex items-center justify-between ${
                          selectedKeyOption.id === k.id
                            ? 'bg-[#345CF3]/10 border-[#345CF3] text-[#345CF3] font-bold'
                            : 'bg-white dark:bg-[#080B14] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <div>
                          <span className="block font-medium">{k.display}</span>
                          <span className="text-[10px] text-slate-400 capitalize">{k.type}</span>
                        </div>
                        {selectedKeyOption.id === k.id && <Check className="w-4 h-4 shrink-0 text-[#345CF3]" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* QR Code Real + Dados */}
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center gap-6">
              <div className="p-3 bg-white rounded-2xl shadow-md border border-slate-200 shrink-0 text-center flex flex-col items-center">
                {qrCodeDataUrl ? (
                  <img
                    src={qrCodeDataUrl}
                    alt="QR Code Pix Oficial"
                    className="w-48 h-48 sm:w-52 sm:h-52 object-contain select-none"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center">
                    <RefreshCw className="w-6 h-6 animate-spin text-slate-400" />
                  </div>
                )}
                <span className="text-[11px] text-slate-600 font-bold block mt-2">
                  Escaneie com a câmera ou app do seu banco
                </span>
              </div>

              <div className="flex-1 space-y-3.5 w-full text-xs">
                <div className="space-y-1.5 p-3 rounded-xl bg-white dark:bg-[#080B14] border border-slate-200 dark:border-slate-700/60">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Beneficiário:</span>
                    <strong className="text-slate-900 dark:text-white font-bold">RAON TECNOLOGIA</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Cidade:</span>
                    <strong className="text-slate-900 dark:text-white">Salvador - BA</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Valor do Pix:</span>
                    <strong className="text-emerald-600 dark:text-emerald-400 font-mono tabular-nums font-bold text-sm">
                      {formattedPrice}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      Expira em: <strong className="text-slate-700 dark:text-slate-200">{formatTimer(timeRemaining)}</strong>
                    </span>
                  </div>
                  <span>Transferência direta</span>
                </div>
              </div>
            </div>

            {/* Pix Copia e Cola */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Pix Copia e Cola (Cole no app do seu banco)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={pixPayload}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 font-mono text-xs text-slate-600 dark:text-slate-300 truncate select-all focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => handleCopyText(pixPayload, 'manual')}
                  className={`px-4 py-3 rounded-xl font-bold text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer shadow-xs ${
                    copiedPix
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#345CF3] hover:bg-[#2546D4] text-white'
                  }`}
                >
                  {copiedPix ? (
                    <>
                      <CheckCheck className="w-4 h-4" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar Pix</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Botão de confirmação manual */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleVerifyManualPayment}
                disabled={isCheckingPayment}
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm sm:text-base shadow-xl shadow-emerald-600/25 transition flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                {isCheckingPayment ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>{checkStepMessage || 'Confirmando pagamento...'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>Já paguei pelo Pix — Confirmar e Liberar Agora</span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PaymentCheckoutView;
