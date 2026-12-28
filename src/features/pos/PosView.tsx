import React, { useState, useMemo } from 'react';
import { 
  ShoppingCart, Search, Plus, Minus, 
  CreditCard, DollarSign, QrCode, CheckCircle2, 
  User, Receipt, ArrowRight, Printer, AlertCircle, X, 
  UserPlus, Cake, Phone, Check, UserCheck, Wallet, Lock, Sparkles
} from 'lucide-react';
import { useRetailData } from '../../context/RetailDataContext';
import { useAuth } from '../../context/AuthContext';
import { Product, SaleItem, PaymentMethod, Sale, AppNavigationRoute } from '../../types';
import { 
  matchesBirthDateQuery, 
  formatBirthDateBR, 
  formatCPF, 
  formatPhoneBR 
} from '../../lib/birthdays';
import { formatCurrencyBRL } from '../../lib/adminHelpers';

function parseBRDecimal(raw: string): number {
  const cleaned = raw.trim().replace(/\s/g, '').replace(/[R$]/g, '');
  if (!cleaned) return 0;
  // If both comma and dot exist, assume pt-BR thousands dot + decimal comma
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function formatBRDecimalInput(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return safe.toFixed(2).replace('.', ',');
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'PIX',
  cartao_credito: 'Cartão de Crédito',
  cartao_debito: 'Cartão de Débito',
  crediario: 'Crediário / Fiado',
  credito_cliente: 'Crédito de Troca',
};

interface PosViewProps {
  onNavigate?: (route: AppNavigationRoute) => void;
}

export const PosView: React.FC<PosViewProps> = ({ onNavigate }) => {
  const { products, clients, createSale, addClient, currentOpenRegister, openCashRegister } = useRetailData();
  const { currentTenant, currentUser } = useAuth();

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('todos');

  // Client search & selection (Cliente Avulso OU Cliente Cadastrado)
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [isAnonymousSale, setIsAnonymousSale] = useState<boolean>(false);
  const [cartError, setCartError] = useState<string | null>(null);

  // Quick client creation modal
  const [isQuickClientModalOpen, setIsQuickClientModalOpen] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientCpf, setNewClientCpf] = useState('');
  const [newClientBirthDate, setNewClientBirthDate] = useState('');
  const [quickClientError, setQuickClientError] = useState<string | null>(null);

  // Cart State
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [discount, setDiscount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('dinheiro');
  const [installments, setInstallments] = useState<number>(1);
  const [crediarioDueDate, setCrediarioDueDate] = useState<string>('');
  const [amountPaid, setAmountPaid] = useState<string>('');

  // Store credit (Crédito de Troca)
  const [useStoreCredit, setUseStoreCredit] = useState<boolean>(false);
  const [storeCreditAmountInput, setStoreCreditAmountInput] = useState<string>('');

  // Cash Register opening modal
  const [isOpenRegisterModalOpen, setIsOpenRegisterModalOpen] = useState<boolean>(false);
  const [initialFloatInput, setInitialFloatInput] = useState<string>('0,00');
  const [registerOpenError, setRegisterOpenError] = useState<string | null>(null);
  const [isOpeningRegister, setIsOpeningRegister] = useState<boolean>(false);

  // UI state
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Available categories
  const categories = ['todos', ...Array.from(new Set(products.map(p => p.category)))];

  // Filtered products
  const filteredProducts = products.filter(p => {
    const matchesSearch = 
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCategory = selectedCategory === 'todos' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // Filtered clients by name, birth date (aniversário) or phone/celular (and CPF)
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    const qDigits = q.replace(/\D/g, '');
    return clients.filter(c => {
      const matchName = c.name.toLowerCase().includes(q);
      const matchPhone = c.phone.toLowerCase().includes(q) || (qDigits.length >= 2 && c.phone.replace(/\D/g, '').includes(qDigits));
      const matchCpf = c.cpf ? (c.cpf.toLowerCase().includes(q) || (qDigits.length >= 2 && c.cpf.replace(/\D/g, '').includes(qDigits))) : false;
      const matchBirth = matchesBirthDateQuery(c.birthDate, q);
      return matchName || matchPhone || matchCpf || matchBirth;
    });
  }, [clients, clientSearch]);

  // Cart operations
  const addToCart = (product: Product) => {
    if (product.currentStock <= 0) {
      setCartError(`O produto "${product.name}" está sem estoque no momento.`);
      return;
    }

    setCartError(null);
    setCart(prev => {
      const existing = prev.find(item => item.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.currentStock) {
          setCartError(`Estoque máximo disponível atingido (${product.currentStock} un).`);
          return prev;
        }
        return prev.map(item => 
          item.productId === product.id 
            ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * item.unitPrice }
            : item
        );
      }

      const newItem: SaleItem = {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        size: product.size,
        color: product.color,
        unitPrice: product.salePrice,
        quantity: 1,
        subtotal: product.salePrice,
      };
      return [...prev, newItem];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    const product = products.find(p => p.id === productId);
    setCart(prev => {
      return prev.map(item => {
        if (item.productId === productId) {
          const newQty = item.quantity + delta;
          if (newQty <= 0) return null;
          if (product && newQty > product.currentStock) {
            setCartError(`Estoque máximo (${product.currentStock} un) atingido.`);
            return item;
          }
          setCartError(null);
          return { ...item, quantity: newQty, subtotal: newQty * item.unitPrice };
        }
        return item;
      }).filter(Boolean) as SaleItem[];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.productId !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setDiscount(0);
    setAmountPaid('');
    setUseStoreCredit(false);
    setStoreCreditAmountInput('');
    setCartError(null);
  };

  // Totals
  const subtotal = cart.reduce((acc, i) => acc + i.subtotal, 0);
  const total = Math.max(0, Number((subtotal - discount).toFixed(2)));
  const selectedClient = clients.find(c => c.id === selectedClientId);
  const availableClientCredit =
    !isAnonymousSale && selectedClient
      ? Math.max(0, Number(selectedClient.storeCreditBalance ?? 0) || 0)
      : 0;
  const maxApplicableCredit = Math.min(availableClientCredit, total);

  const appliedStoreCredit = useMemo(() => {
    if (isAnonymousSale || !selectedClient || availableClientCredit <= 0 || total <= 0) {
      return 0;
    }
    if (paymentMethod === 'credito_cliente') {
      return Number(maxApplicableCredit.toFixed(2));
    }
    if (!useStoreCredit) return 0;
    const requested = parseBRDecimal(storeCreditAmountInput);
    return Number(Math.min(requested, maxApplicableCredit).toFixed(2));
  }, [isAnonymousSale, selectedClient, availableClientCredit, total, paymentMethod, useStoreCredit, storeCreditAmountInput, maxApplicableCredit]);

  const netTotal = Math.max(0, Number((total - appliedStoreCredit).toFixed(2)));
  const paidNum = amountPaid ? parseBRDecimal(amountPaid) : 0;

  const handleOpenCashRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterOpenError(null);
    const amount = parseBRDecimal(initialFloatInput);
    setIsOpeningRegister(true);
    const res = await openCashRegister(amount);
    setIsOpeningRegister(false);
    if (res.success) {
      setIsOpenRegisterModalOpen(false);
      setInitialFloatInput('0,00');
      setCartError(null);
      setErrorMessage(null);
    } else {
      setRegisterOpenError(res.error || 'Não foi possível abrir o caixa.');
    }
  };

  const handleSelectAnonymousClient = () => {
    setSelectedClientId('');
    setIsAnonymousSale(true);
    setCrediarioDueDate('');
    setUseStoreCredit(false);
    setStoreCreditAmountInput('');
    setCartError(null);
    if (paymentMethod === 'crediario' || paymentMethod === 'credito_cliente') {
      setPaymentMethod('dinheiro');
    }
    if (cart.length > 0 && currentOpenRegister) {
      setIsCheckoutModalOpen(true);
    }
  };

  const handleSelectRegisteredClient = (clientId: string) => {
    setSelectedClientId(clientId);
    setIsAnonymousSale(false);
    const chosen = clients.find(c => c.id === clientId);
    setCrediarioDueDate(chosen?.paymentDueDate || '');
    setUseStoreCredit(false);
    setStoreCreditAmountInput('');
    if (paymentMethod === 'credito_cliente') {
      setPaymentMethod('dinheiro');
    }
    setCartError(null);
    if (cart.length > 0 && currentOpenRegister) {
      setIsCheckoutModalOpen(true);
    }
  };

  const handleOpenCheckout = () => {
    setCartError(null);
    setErrorMessage(null);

    if (!currentOpenRegister) {
      setIsOpenRegisterModalOpen(true);
      setCartError('Abra o caixa com o fundo de troco antes de finalizar vendas.');
      return;
    }

    if (cart.length === 0) {
      setCartError('Adicione pelo menos um item ao carrinho antes de ir para o pagamento.');
      return;
    }

    if (!isAnonymousSale && !selectedClientId) {
      setCartError('Escolha um cliente cadastrado abaixo ou clique em "Cliente Avulso" para ir ao pagamento.');
      return;
    }

    if (isAnonymousSale && (paymentMethod === 'crediario' || paymentMethod === 'credito_cliente')) {
      setPaymentMethod('dinheiro');
    }

    setIsCheckoutModalOpen(true);
  };

  const handleFinishSale = async () => {
    setErrorMessage(null);

    if (!currentOpenRegister) {
      setIsCheckoutModalOpen(false);
      setIsOpenRegisterModalOpen(true);
      return;
    }

    if (cart.length === 0) {
      setErrorMessage('O carrinho está vazio.');
      return;
    }

    if (!isAnonymousSale && (!selectedClientId || !selectedClient)) {
      setErrorMessage('Selecione um cliente cadastrado ou clique em "Cliente Avulso" para finalizar o pagamento.');
      return;
    }

    if (isAnonymousSale && (paymentMethod === 'crediario' || paymentMethod === 'credito_cliente')) {
      setErrorMessage('Esta forma de pagamento está disponível apenas para cliente cadastrado.');
      return;
    }

    const effectiveMethod: PaymentMethod =
      appliedStoreCredit >= total && total > 0 ? 'credito_cliente' : paymentMethod;

    if (effectiveMethod === 'credito_cliente' && availableClientCredit < total) {
      setErrorMessage('O crédito de troca disponível não cobre o valor total. Marque "Abater crédito de troca" e escolha outra forma para o restante.');
      return;
    }

    setIsSubmitting(true);

    const res = await createSale({
      clientId: isAnonymousSale ? undefined : selectedClient?.id,
      clientName: isAnonymousSale ? 'Cliente Avulso' : selectedClient?.name || 'Cliente Avulso',
      items: cart,
      discount,
      storeCreditUsed: appliedStoreCredit > 0 ? appliedStoreCredit : undefined,
      paymentMethod: effectiveMethod,
      installments: effectiveMethod === 'cartao_credito' ? installments : undefined,
      paymentDueDate: effectiveMethod === 'crediario' ? (crediarioDueDate || undefined) : undefined,
      amountPaid: effectiveMethod === 'dinheiro' && amountPaid ? paidNum : undefined,
    });
    setIsSubmitting(false);

    if (res.success && res.sale) {
      setCompletedSale(res.sale);
      setIsCheckoutModalOpen(false);
      clearCart();
      setSelectedClientId('');
      setIsAnonymousSale(false);
      setCrediarioDueDate('');
      setClientSearch('');
      setPaymentMethod('dinheiro');
      setInstallments(1);
    } else {
      setErrorMessage(res.error || 'Erro ao processar venda.');
    }
  };

  const handleCreateQuickClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickClientError(null);
    if (!newClientName.trim() || !newClientPhone.trim()) {
      setQuickClientError('Informe o nome completo e o celular/WhatsApp do cliente.');
      return;
    }

    const created = await addClient({
      name: newClientName.trim(),
      phone: newClientPhone.trim(),
      cpf: newClientCpf.trim() || undefined,
      birthDate: newClientBirthDate || undefined,
      creditLimit: 500,
      currentDebt: 0,
    });

    setSelectedClientId(created.id);
    setIsAnonymousSale(false);
    setClientSearch('');
    setIsQuickClientModalOpen(false);
    setNewClientName('');
    setNewClientPhone('');
    setNewClientCpf('');
    setNewClientBirthDate('');
    setCartError(null);
    setErrorMessage(null);
    if (cart.length > 0) {
      setIsCheckoutModalOpen(true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 sm:p-6 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#15234A] to-[#0B1225] text-white border border-app-primary/30 shadow-xl flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-app-primary bg-app-light px-2.5 py-0.5 rounded-full border border-app-primary/30">
              FRENTE DE CAIXA • PDV
            </span>
            <span className="text-xs text-slate-300">
              Operador: {currentUser?.fullName || 'Vendedor'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
            Frente de Caixa / PDV Varejou
          </h1>
          <p className="text-xs text-slate-400">
            Realize vendas rápidas para cliente cadastrado ou Cliente Avulso, com baixa automática no estoque e painéis.
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-right">
            <span className="text-[10px] text-slate-400 block uppercase">Loja Ativa</span>
            <span className="text-xs font-bold text-white">{currentTenant?.name}</span>
          </div>
        </div>
      </div>

      {/* Cash Register Status Bar */}
      {currentOpenRegister ? (
        <div className="p-3.5 sm:px-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-2 flex-wrap">
                <span>Caixa Aberto • {currentOpenRegister.code}</span>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15">
                  Fundo: {formatCurrencyBRL(currentOpenRegister.initialAmount)}
                </span>
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                Aberto por {currentOpenRegister.openedByName} em {new Date(currentOpenRegister.openedAt).toLocaleString('pt-BR')}
              </p>
            </div>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('cash_register')}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E172E] border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition cursor-pointer shrink-0"
            >
              Controle de Caixa
            </button>
          )}
        </div>
      ) : (
        <div className="p-4 sm:px-5 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                Caixa Fechado — Abertura obrigatória para vender no PDV
              </p>
              <p className="text-[11px] text-amber-700/90 dark:text-amber-200/80">
                Informe o valor inicial em dinheiro (fundo de troco) para liberar o registro de vendas.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('cash_register')}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-amber-500 transition cursor-pointer"
              >
                Histórico
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setRegisterOpenError(null);
                setIsOpenRegisterModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Abrir Caixa</span>
            </button>
          </div>
        </div>
      )}

      {/* Main PDV Area: Products Grid + Cart Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Side: Product Search & Grid (8 cols) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {/* Search bar & Category filters */}
          <div className="p-4 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Buscar por nome da roupa/produto, código ou código de barras..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-app-primary outline-hidden"
              />
            </div>

            {/* Category chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl font-bold capitalize transition shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-app-primary text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat === 'todos' ? 'Todos os Itens' : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Products Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map(product => {
              const inCart = cart.find(i => i.productId === product.id);
              const isOutOfStock = product.currentStock <= 0;
              const thumbUrl = (product.images && product.images[0]) || product.imageUrl;

              return (
                <div
                  key={product.id}
                  onClick={() => !isOutOfStock && addToCart(product)}
                  className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between group cursor-pointer relative overflow-hidden ${
                    isOutOfStock
                      ? 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed'
                      : 'bg-white dark:bg-[#0E172E] border-slate-200 dark:border-slate-800 hover:border-app-primary hover:shadow-md'
                  }`}
                >
                  {inCart && (
                    <span className="absolute top-2 right-2 z-10 bg-app-primary text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                      {inCart.quantity}x
                    </span>
                  )}

                  <div>
                    {thumbUrl && (
                      <div className="w-full h-28 rounded-xl overflow-hidden mb-2 bg-slate-100 dark:bg-slate-800">
                        <img 
                          src={thumbUrl} 
                          alt={product.name} 
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300" 
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      {product.size && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Tam: {product.size}
                        </span>
                      )}
                      {product.color && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {product.color}
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-tight">
                      {product.name}
                    </h4>
                    <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">
                      {product.sku}
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Preço</span>
                      <span className="text-sm font-black text-app-primary font-mono">
                        {formatCurrencyBRL(product.salePrice)}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[9px] text-slate-400 block">Estoque</span>
                      <span className={`text-[11px] font-bold font-mono ${
                        isOutOfStock ? 'text-red-500' : product.currentStock <= product.minStock ? 'text-amber-500' : 'text-emerald-500'
                      }`}>
                        {product.currentStock} un
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredProducts.length === 0 && (
            <div className="p-12 text-center bg-white dark:bg-[#0E172E] rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
              <ShoppingCart className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Nenhum produto encontrado com os filtros atuais.
              </p>
            </div>
          )}
        </div>

        {/* Right Side: Cart Summary & Checkout (4-5 cols) */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-lg space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-app-primary" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Carrinho de Venda
              </h3>
            </div>
            {cart.length > 0 && (
              <button
                onClick={clearCart}
                className="text-[11px] text-red-500 hover:underline cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>

          {/* Client Selection: Cliente Avulso OR Full List of Registered Clients */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-app-primary" />
                <span>Cliente da Venda</span>
              </label>

              <button
                type="button"
                onClick={() => setIsQuickClientModalOpen(true)}
                className="text-[11px] font-bold text-app-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                <span>Novo Cliente</span>
              </button>
            </div>

            {isAnonymousSale ? (
              <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      Cliente Avulso
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Venda avulsa sem cadastro obrigatório
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAnonymousSale(false)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-app-primary shrink-0 cursor-pointer"
                >
                  Trocar
                </button>
              </div>
            ) : selectedClient ? (
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {selectedClient.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                    <span>{selectedClient.phone}</span>
                    {selectedClient.birthDate && (
                      <span className="flex items-center gap-0.5 text-rose-500 font-semibold">
                        <Cake className="w-3 h-3" />
                        {formatBirthDateBR(selectedClient.birthDate)}
                      </span>
                    )}
                    {availableClientCredit > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold">
                        <Sparkles className="w-2.5 h-2.5" />
                        Crédito: {formatCurrencyBRL(availableClientCredit)}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClientId('')}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-app-primary shrink-0 cursor-pointer"
                >
                  Trocar
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {/* 1-Click Cliente Avulso Option */}
                <button
                  type="button"
                  onClick={handleSelectAnonymousClient}
                  className="w-full p-2.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/15 border border-indigo-500/30 text-left flex items-center justify-between gap-2 transition cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500 text-white flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300 block">
                        Cliente Avulso
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                        Clique para vender sem cadastro obrigatório
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-indigo-500 shrink-0 group-hover:translate-x-0.5 transition" />
                </button>

                {/* Registered Clients Search + Full Always-Visible List */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={e => setClientSearch(e.target.value)}
                    placeholder="Filtrar cliente por nome, aniversário ou celular..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
                  />
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#080B14] overflow-hidden">
                  <div className="px-3 py-1.5 bg-slate-100/80 dark:bg-slate-900/80 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    <span>Clientes Cadastrados ({filteredClients.length})</span>
                    <span>Clique para selecionar</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredClients.length === 0 ? (
                      <div className="p-3 text-center space-y-2">
                        <p className="text-[11px] text-slate-500">
                          {clientSearch.trim()
                            ? `Nenhum cliente encontrado para "${clientSearch}".`
                            : 'Nenhum cliente cadastrado ainda nesta loja.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNewClientName(clientSearch);
                            setIsQuickClientModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-app-primary text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Cadastrar Novo Cliente</span>
                        </button>
                      </div>
                    ) : (
                      filteredClients.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectRegisteredClient(c.id)}
                          className="w-full px-3 py-2.5 text-left hover:bg-app-light/50 dark:hover:bg-slate-800/80 transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {c.photoUrl ? (
                              <img
                                src={c.photoUrl}
                                alt={c.name}
                                className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-app-light text-app-primary font-bold text-xs flex items-center justify-center shrink-0">
                                {c.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {c.name}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono flex items-center gap-2">
                                <span>{c.phone}</span>
                                {c.birthDate && (
                                  <span className="text-rose-500 font-semibold">
                                    • Nasc: {formatBirthDateBR(c.birthDate)}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {Number(c.storeCreditBalance || 0) > 0 && (
                              <span className="text-[9px] font-mono font-bold text-sky-600 dark:text-sky-400 bg-sky-500/10 px-1.5 py-0.5 rounded">
                                Créd: {formatCurrencyBRL(Number(c.storeCreditBalance || 0))}
                              </span>
                            )}
                            {c.currentDebt > 0 && (
                              <span className="text-[9px] font-mono font-bold text-amber-500">
                                Déb: {formatCurrencyBRL(c.currentDebt)}
                              </span>
                            )}
                            <ArrowRight className="w-3.5 h-3.5 text-app-primary" />
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {cartError && (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cartError}</span>
            </div>
          )}

          {/* Cart Item List */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {cart.map(item => (
              <div
                key={item.productId}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <h5 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {item.productName}
                  </h5>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono">
                    <span>{formatCurrencyBRL(item.unitPrice)} un</span>
                    {item.size && <span>• Tam: {item.size}</span>}
                  </div>
                </div>

                {/* Qty controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => updateQuantity(item.productId, -1)}
                    className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer text-xs"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-bold font-mono">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateQuantity(item.productId, 1)}
                    className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer text-xs"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <div className="text-right shrink-0 min-w-[65px]">
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono block">
                    {formatCurrencyBRL(item.subtotal)}
                  </span>
                  <button
                    onClick={() => removeFromCart(item.productId)}
                    className="text-[10px] text-red-500 hover:underline cursor-pointer"
                  >
                    remover
                  </button>
                </div>
              </div>
            ))}

            {cart.length === 0 && (
              <div className="py-7 text-center text-slate-400 space-y-1">
                <ShoppingCart className="w-8 h-8 mx-auto opacity-40 mb-2" />
                <p className="text-xs">Nenhum item adicionado ao carrinho.</p>
                <p className="text-[10px]">Clique nos produtos ao lado para incluir na venda.</p>
              </div>
            )}
          </div>

          {/* Subtotal, Discount & Total */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal dos Itens:</span>
              <span className="font-mono font-bold">{formatCurrencyBRL(subtotal)}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500">Desconto (R$):</span>
              <input
                type="number"
                min="0"
                step="0.5"
                placeholder="0,00"
                value={discount || ''}
                onChange={e => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-24 px-2 py-1 text-right rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-baseline">
              <span className="text-sm font-bold text-slate-900 dark:text-white">Total a Pagar:</span>
              <span className="text-xl font-black text-app-primary font-mono">
                {formatCurrencyBRL(total)}
              </span>
            </div>
          </div>

          {/* Checkout Button */}
          <button
            disabled={cart.length === 0 && Boolean(currentOpenRegister)}
            onClick={currentOpenRegister ? handleOpenCheckout : () => setIsOpenRegisterModalOpen(true)}
            className={`w-full py-3.5 rounded-2xl text-white font-extrabold text-sm transition shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              currentOpenRegister
                ? 'bg-app-gradient hover:opacity-95 shadow-app-glow'
                : 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/20'
            }`}
          >
            {currentOpenRegister ? (
              <>
                <span>Ir para Pagamento</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Abrir Caixa para Vender</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Checkout Modal */}
      {isCheckoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Finalizar Venda no Caixa
                </h3>
                <p className="text-xs text-slate-400">
                  {cart.length} itens • Total: <strong>{formatCurrencyBRL(total)}</strong>
                </p>
              </div>
              <button
                onClick={() => setIsCheckoutModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Selected Client Confirmation Card */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Cliente da Venda
                </span>
                <strong className="text-slate-900 dark:text-white truncate block">
                  {isAnonymousSale ? 'Cliente Avulso (Sem Cadastro)' : selectedClient?.name || 'Nenhum cliente selecionado'}
                </strong>
                {isAnonymousSale ? (
                  <span className="text-[10px] text-indigo-500 font-semibold">
                    Venda anônima • Entra direto no dashboard da loja
                  </span>
                ) : (
                  selectedClient && (
                    <span className="text-[10px] text-slate-500 font-mono">
                      {selectedClient.phone}
                      {selectedClient.birthDate ? ` • Nasc: ${formatBirthDateBR(selectedClient.birthDate)}` : ''}
                    </span>
                  )
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCheckoutModalOpen(false);
                  setSelectedClientId('');
                  setIsAnonymousSale(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-app-primary shrink-0 cursor-pointer"
              >
                Alterar
              </button>
            </div>

            {/* Store Credit (Crédito de Troca) Box */}
            {!isAnonymousSale && selectedClient && availableClientCredit > 0 && (
              <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-sky-700 dark:text-sky-300">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Crédito de Troca disponível</span>
                  </div>
                  <span className="font-mono text-xs font-black text-sky-700 dark:text-sky-300">
                    {formatCurrencyBRL(availableClientCredit)}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useStoreCredit || paymentMethod === 'credito_cliente'}
                    disabled={paymentMethod === 'credito_cliente'}
                    onChange={e => {
                      const checked = e.target.checked;
                      setUseStoreCredit(checked);
                      if (checked && !storeCreditAmountInput) {
                        setStoreCreditAmountInput(formatBRDecimalInput(maxApplicableCredit));
                      }
                      if (!checked) {
                        setStoreCreditAmountInput('');
                      }
                    }}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>Abater crédito de troca nesta venda</span>
                </label>

                {useStoreCredit && paymentMethod !== 'credito_cliente' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={storeCreditAmountInput}
                      onChange={e => setStoreCreditAmountInput(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0E172E] border border-sky-500/40 text-xs font-mono font-bold text-slate-900 dark:text-white outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setStoreCreditAmountInput(formatBRDecimalInput(maxApplicableCredit))}
                      className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Usar máximo
                    </button>
                  </div>
                )}

                {appliedStoreCredit > 0 && (
                  <div className="pt-2 border-t border-sky-500/20 flex items-center justify-between text-xs font-bold">
                    <span className="text-sky-800 dark:text-sky-200">Restante a pagar:</span>
                    <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                      {formatCurrencyBRL(netTotal)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {appliedStoreCredit >= total && total > 0
                  ? 'Total coberto pelo Crédito de Troca:'
                  : 'Selecione a Forma de Pagamento:'}
              </label>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { id: 'dinheiro', label: 'Dinheiro', icon: DollarSign },
                  { id: 'pix', label: 'PIX', icon: QrCode },
                  { id: 'cartao_credito', label: 'Cartão de Crédito', icon: CreditCard },
                  { id: 'cartao_debito', label: 'Cartão de Débito', icon: CreditCard },
                  { id: 'crediario', label: 'Crediário / Fiado', icon: Receipt },
                  ...(availableClientCredit >= total && total > 0
                    ? [{ id: 'credito_cliente', label: 'Crédito de Troca', icon: Sparkles }]
                    : []),
                ].map(opt => {
                  const Icon = opt.icon;
                  const isSelected =
                    appliedStoreCredit >= total && total > 0
                      ? opt.id === 'credito_cliente'
                      : paymentMethod === opt.id;
                  const isDisabledForAnonymous = isAnonymousSale && opt.id === 'crediario';
                  const isCoveredByCredit =
                    appliedStoreCredit >= total && total > 0 && opt.id !== 'credito_cliente';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isDisabledForAnonymous || isCoveredByCredit}
                      onClick={() => {
                        if (isDisabledForAnonymous || isCoveredByCredit) return;
                        setPaymentMethod(opt.id as PaymentMethod);
                      }}
                      title={
                        isDisabledForAnonymous
                          ? 'Crediário / Fiado exige selecionar um cliente cadastrado'
                          : undefined
                      }
                      className={`p-3 rounded-xl border font-bold flex items-center gap-2 transition ${
                        isDisabledForAnonymous || isCoveredByCredit
                          ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 opacity-50 cursor-not-allowed'
                          : isSelected
                          ? 'bg-app-primary text-white border-app-primary shadow-xs cursor-pointer'
                          : 'bg-slate-50 dark:bg-[#080B14] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {isDisabledForAnonymous ? 'Crediário (Só Cadastro)' : opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* If Dinheiro: calculate change */}
            {paymentMethod === 'dinheiro' && netTotal > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Valor recebido em dinheiro (R$):
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Ex: 100,00"
                  value={amountPaid}
                  onChange={e => setAmountPaid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold"
                />
                {paidNum > netTotal && (
                  <div className="text-xs text-emerald-600 font-bold flex items-center justify-between pt-1">
                    <span>Troco a devolver:</span>
                    <span className="text-sm font-mono font-black">
                      {formatCurrencyBRL(paidNum - netTotal)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* If Cartao de Credito: choose 1x vs parcelado (for accurate fee calculation) */}
            {paymentMethod === 'cartao_credito' && netTotal > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">
                  Condição do Cartão de Crédito:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInstallments(1)}
                    className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                      installments === 1
                        ? 'bg-app-primary text-white border-app-primary'
                        : 'bg-white dark:bg-[#0E172E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    À vista (1x)
                  </button>
                  <button
                    type="button"
                    onClick={() => setInstallments(installments >= 2 ? installments : 2)}
                    className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                      installments >= 2
                        ? 'bg-app-primary text-white border-app-primary'
                        : 'bg-white dark:bg-[#0E172E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Parcelado (2x+)
                  </button>
                </div>
                {installments >= 2 && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-slate-500">Número de parcelas:</span>
                    <select
                      value={installments}
                      onChange={e => setInstallments(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-900 dark:text-white outline-hidden"
                    >
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => (
                        <option key={n} value={n}>
                          {n}x de {formatCurrencyBRL(netTotal / n)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* If Crediario */}
            {paymentMethod === 'crediario' && netTotal > 0 && selectedClient && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs space-y-2.5">
                <div>
                  <p className="font-bold">Venda a Prazo no Crediário da Loja:</p>
                  <p>
                    O valor de <strong>{formatCurrencyBRL(netTotal)}</strong> será adicionado automaticamente ao saldo devedor do cliente <strong>{selectedClient.name}</strong> e ao painel individual dele.
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-amber-800 dark:text-amber-200 mb-1">
                    Data de Vencimento para Pagamento (enviada no resumo do WhatsApp):
                  </label>
                  <input
                    type="date"
                    value={crediarioDueDate}
                    onChange={e => setCrediarioDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E172E] border border-amber-500/40 text-xs font-mono font-bold text-slate-900 dark:text-white outline-hidden"
                  />
                </div>
              </div>
            )}

            {/* Final Action Button */}
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsCheckoutModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Voltar
              </button>

              <button
                type="button"
                disabled={isSubmitting || (!isAnonymousSale && !selectedClientId)}
                onClick={handleFinishSale}
                className="px-6 py-3 rounded-2xl bg-app-gradient hover:opacity-95 text-white font-extrabold text-xs transition shadow-lg shadow-app-glow flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Gravando Venda...' : 'Confirmar e Finalizar Venda'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Client Registration Modal inside POS */}
      {isQuickClientModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-app-primary" />
                <span>Cadastro Rápido de Cliente</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsQuickClientModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {quickClientError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
                {quickClientError}
              </div>
            )}

            <form onSubmit={handleCreateQuickClient} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={newClientName}
                  onChange={e => setNewClientName(e.target.value)}
                  placeholder="Ex: Maria Clara Oliveira"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Celular / WhatsApp *
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="tel"
                    required
                    value={newClientPhone}
                    onChange={e => setNewClientPhone(formatPhoneBR(e.target.value))}
                    placeholder="(75) 99999-9999"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    CPF (Opcional)
                  </label>
                  <input
                    type="text"
                    value={newClientCpf}
                    onChange={e => setNewClientCpf(formatCPF(e.target.value))}
                    placeholder="000.000.000-00"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Data de Nascimento
                  </label>
                  <input
                    type="date"
                    value={newClientBirthDate}
                    onChange={e => setNewClientBirthDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white outline-hidden focus:border-app-primary"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsQuickClientModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-bold shadow-md cursor-pointer"
                >
                  Salvar e Selecionar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sale Success / Receipt Modal */}
      {completedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-sm bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Venda Concluída com Sucesso!
              </h3>
              <p className="text-xs text-slate-400">
                Código: <strong className="text-slate-700 dark:text-slate-200 font-mono">{completedSale.code}</strong>
              </p>
            </div>

            {/* Receipt Summary */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-2">
              <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                <p className="font-bold text-slate-900 dark:text-white uppercase">{currentTenant?.name}</p>
                <p className="text-[10px] text-slate-400">{new Date(completedSale.createdAt).toLocaleString('pt-BR')}</p>
              </div>

              <div className="space-y-1 py-1">
                {completedSale.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <span className="truncate max-w-[170px]">{item.quantity}x {item.productName}</span>
                    <span>{formatCurrencyBRL(item.subtotal)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-2 space-y-1">
                <div className="flex justify-between font-bold text-slate-900 dark:text-white text-xs">
                  <span>TOTAL:</span>
                  <span>{formatCurrencyBRL(completedSale.total)}</span>
                </div>
                {Number(completedSale.storeCreditUsed || 0) > 0 && (
                  <div className="flex justify-between text-[10px] text-sky-600 dark:text-sky-400 font-bold">
                    <span>Crédito de troca:</span>
                    <span>-{formatCurrencyBRL(Number(completedSale.storeCreditUsed || 0))}</span>
                  </div>
                )}
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Forma:</span>
                  <span className="uppercase">
                    {PAYMENT_LABELS[completedSale.paymentMethod] || completedSale.paymentMethod}
                  </span>
                </div>
                {completedSale.change && completedSale.change > 0 && (
                  <div className="flex justify-between text-[10px] text-emerald-500 font-bold">
                    <span>Troco:</span>
                    <span>{formatCurrencyBRL(completedSale.change)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Cliente:</span>
                  <span>{completedSale.clientName}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Recibo</span>
              </button>

              <button
                onClick={() => setCompletedSale(null)}
                className="flex-1 py-2.5 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-app-glow"
              >
                <span>Nova Venda</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Open Cash Register */}
      {isOpenRegisterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-500" />
                <span>Abrir Caixa do PDV</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsOpenRegisterModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <p className="text-slate-600 dark:text-slate-300">
                Operador: <strong>{currentUser?.fullName || 'Usuário'}</strong>
              </p>
              <p className="text-slate-500 font-mono text-[11px]">
                Data/hora: {new Date().toLocaleString('pt-BR')}
              </p>
            </div>

            {registerOpenError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{registerOpenError}</span>
              </div>
            )}

            <form onSubmit={handleOpenCashRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Valor inicial em dinheiro (fundo de troco) — R$
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={initialFloatInput}
                  onChange={e => setInitialFloatInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-lg font-mono font-black text-slate-900 dark:text-white outline-hidden focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Informe 0,00 se iniciar o caixa sem fundo de troco.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsOpenRegisterModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isOpeningRegister}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isOpeningRegister ? 'Abrindo...' : 'Confirmar Abertura'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
