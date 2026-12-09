import React, { createContext, useContext, useEffect, useState } from 'react';
import { Product, Client, ClientCreditTransaction, Sale, SaleItem, PaymentMethod } from '../types';
import { useAuth } from './AuthContext';

export function getClientFinancials(client: Client) {
  const totalPaid = Math.max(0, Number(client.totalPaid ?? 0) || 0);
  const currentDebt = Math.max(0, Number(client.currentDebt ?? 0) || 0);
  const totalDebt =
    client.totalDebt !== undefined
      ? Math.max(0, Number(client.totalDebt) || 0)
      : currentDebt + totalPaid;
  const remainingDebt = currentDebt;
  const paidPercent =
    totalDebt > 0
      ? Math.min(100, Math.round((totalPaid / totalDebt) * 100))
      : remainingDebt === 0 && totalPaid > 0
      ? 100
      : 0;

  return {
    totalDebt,
    totalPaid,
    remainingDebt,
    paidPercent,
  };
}

interface RetailDataContextType {
  products: Product[];
  clients: Client[];
  sales: Sale[];
  isLoading: boolean;

  // Product Actions
  addProduct: (data: Omit<Product, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  adjustStock: (id: string, delta: number) => Promise<void>;

  // Client Actions
  addClient: (data: Omit<Client, 'id' | 'tenantId' | 'createdAt'>) => Promise<Client>;
  updateClient: (id: string, updates: Partial<Client>) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  recordClientPayment: (
    clientId: string,
    amount: number,
    options?: { description?: string; paymentMethod?: PaymentMethod }
  ) => Promise<void>;
  addClientDebt: (
    clientId: string,
    amount: number,
    description?: string,
    paymentDueDate?: string
  ) => Promise<void>;

  // PDV / Sales Actions
  createSale: (data: {
    clientId?: string;
    clientName: string;
    items: SaleItem[];
    discount: number;
    paymentMethod: PaymentMethod;
    paymentDueDate?: string;
    amountPaid?: number;
  }) => Promise<{ success: boolean; sale?: Sale; error?: string }>;

  // Dashboard Aggregates
  metrics: {
    todaySalesCount: number;
    todayRevenue: number;
    monthRevenue: number;
    lowStockCount: number;
    totalReceivables: number;
    totalStockCost: number;
    totalStockRetail: number;
  };
}

const RetailDataContext = createContext<RetailDataContextType | undefined>(undefined);

// Initial starter clothing / retail products
const INITIAL_DEMO_PRODUCTS = (tenantId: string): Product[] => [
  {
    id: `prod-${tenantId}-1`,
    tenantId,
    name: 'Vestido Midi Canelado Elegance',
    sku: 'VEST-001',
    barcode: '7891000100011',
    category: 'Vestuário',
    size: 'M',
    color: 'Preto',
    costPrice: 45.0,
    salePrice: 119.9,
    currentStock: 18,
    minStock: 5,
    imageUrl: 'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=400&auto=format&fit=crop&q=80',
    images: ['https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=400&auto=format&fit=crop&q=80'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: `prod-${tenantId}-2`,
    tenantId,
    name: 'Camisa Linho Masculina Slim',
    sku: 'CAM-002',
    barcode: '7891000100028',
    category: 'Vestuário',
    size: 'G',
    color: 'Branco',
    costPrice: 55.0,
    salePrice: 139.9,
    currentStock: 12,
    minStock: 4,
    imageUrl: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=400&auto=format&fit=crop&q=80',
    images: ['https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=400&auto=format&fit=crop&q=80'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: `prod-${tenantId}-3`,
    tenantId,
    name: 'Calça Jeans Skinny Cintura Alta',
    sku: 'CALC-003',
    barcode: '7891000100035',
    category: 'Vestuário',
    size: '38',
    color: 'Azul Escuro',
    costPrice: 65.0,
    salePrice: 159.9,
    currentStock: 8,
    minStock: 3,
    imageUrl: 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=400&auto=format&fit=crop&q=80',
    images: ['https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=400&auto=format&fit=crop&q=80'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: `prod-${tenantId}-4`,
    tenantId,
    name: 'Tênis Casual Confort Varejo',
    sku: 'CALC-004',
    barcode: '7891000100042',
    category: 'Calçados',
    size: '40',
    color: 'Branco / Caramelo',
    costPrice: 85.0,
    salePrice: 199.9,
    currentStock: 4,
    minStock: 5,
    imageUrl: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?w=400&auto=format&fit=crop&q=80',
    images: ['https://images.unsplash.com/photo-1549298916-b41d501d3772?w=400&auto=format&fit=crop&q=80'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: `prod-${tenantId}-5`,
    tenantId,
    name: 'Bolsa Tiracolo em Couro Sintético',
    sku: 'ACESS-005',
    barcode: '7891000100059',
    category: 'Acessórios',
    size: 'Único',
    color: 'Nude',
    costPrice: 40.0,
    salePrice: 99.9,
    currentStock: 2,
    minStock: 3,
    imageUrl: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=400&auto=format&fit=crop&q=80',
    images: ['https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=400&auto=format&fit=crop&q=80'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Initial starter clients with birthDate for birthday promotions
const INITIAL_DEMO_CLIENTS = (tenantId: string): Client[] => {
  const now = new Date();
  const formatMonthDay = (d: Date) =>
    `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const todayMD = formatMonthDay(now);
  const plus2Days = new Date(now);
  plus2Days.setDate(now.getDate() + (now.getDay() === 6 ? -1 : 1)); // stays in same week
  const weekMD = formatMonthDay(plus2Days);
  const monthOtherDay = `${String(now.getMonth() + 1).padStart(2, '0')}-${now.getDate() >= 25 ? '05' : '28'}`;

  const in5Days = new Date(now);
  in5Days.setDate(now.getDate() + 5);
  const in5DaysYMD = `${in5Days.getFullYear()}-${String(in5Days.getMonth() + 1).padStart(2, '0')}-${String(in5Days.getDate()).padStart(2, '0')}`;

  const minus2Days = new Date(now);
  minus2Days.setDate(now.getDate() - 2);
  const minus2DaysYMD = `${minus2Days.getFullYear()}-${String(minus2Days.getMonth() + 1).padStart(2, '0')}-${String(minus2Days.getDate()).padStart(2, '0')}`;

  return [
    {
      id: `cli-${tenantId}-1`,
      tenantId,
      name: 'Mariana Vasconcelos',
      phone: '(71) 99234-5678',
      email: 'mariana.vasconcelos@email.com',
      cpf: '123.456.789-01',
      birthDate: `1994-${todayMD}`,
      address: 'Rua das Flores, 142 - Pituba',
      creditLimit: 600.0,
      totalDebt: 320.0,
      totalPaid: 200.0,
      currentDebt: 120.0,
      paymentDueDate: in5DaysYMD,
      creditHistory: [
        {
          id: `tx-${tenantId}-1b`,
          type: 'payment',
          amount: 200.0,
          description: 'Entrada / Pagamento parcial (PIX)',
          paymentMethod: 'pix',
          createdAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
        },
        {
          id: `tx-${tenantId}-1a`,
          type: 'charge',
          amount: 320.0,
          description: 'Compra no Crediário - Vestuário',
          createdAt: new Date(now.getTime() - 5 * 86400000).toISOString(),
        },
      ],
      notes: 'Cliente vip de moda feminina, compra no crediário',
      createdAt: new Date().toISOString(),
    },
    {
      id: `cli-${tenantId}-2`,
      tenantId,
      name: 'Carlos Eduardo Mendes',
      phone: '(75) 98877-6655',
      email: 'carlos.mendes@email.com',
      cpf: '987.654.321-00',
      birthDate: `1990-${weekMD}`,
      address: 'Av. Senhor do Bonfim, 88 - Centro',
      creditLimit: 400.0,
      totalDebt: 250.0,
      totalPaid: 250.0,
      currentDebt: 0.0,
      creditHistory: [
        {
          id: `tx-${tenantId}-2b`,
          type: 'payment',
          amount: 250.0,
          description: 'Quitação total (PIX)',
          paymentMethod: 'pix',
          createdAt: new Date(now.getTime() - 3 * 86400000).toISOString(),
        },
        {
          id: `tx-${tenantId}-2a`,
          type: 'charge',
          amount: 250.0,
          description: 'Compra no Crediário',
          createdAt: new Date(now.getTime() - 10 * 86400000).toISOString(),
        },
      ],
      notes: 'Paga sempre pontual no PIX',
      createdAt: new Date().toISOString(),
    },
    {
      id: `cli-${tenantId}-3`,
      tenantId,
      name: 'Ana Paula Ribeiro',
      phone: '(71) 98112-3344',
      email: 'ana.ribeiro@email.com',
      cpf: '456.789.123-55',
      birthDate: `1997-${monthOtherDay}`,
      address: 'Rua da Bahia, 500 - Ondina',
      creditLimit: 800.0,
      totalDebt: 400.0,
      totalPaid: 160.0,
      currentDebt: 240.0,
      paymentDueDate: minus2DaysYMD,
      creditHistory: [
        {
          id: `tx-${tenantId}-3b`,
          type: 'payment',
          amount: 160.0,
          description: 'Baixa parcial (Dinheiro)',
          paymentMethod: 'dinheiro',
          createdAt: new Date(now.getTime() - 4 * 86400000).toISOString(),
        },
        {
          id: `tx-${tenantId}-3a`,
          type: 'charge',
          amount: 400.0,
          description: 'Compra no Crediário',
          createdAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
        },
      ],
      notes: 'Em débito há 5 dias - envio de lembrete cordial',
      createdAt: new Date().toISOString(),
    },
  ];
};

export const RetailDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentTenant, currentUser } = useAuth();
  const tenantId = currentTenant?.id || 'default-tenant';

  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load tenant-isolated data from localStorage
  useEffect(() => {
    if (!currentTenant) return;
    setIsLoading(true);

    const productsKey = `varejou_products_${currentTenant.id}`;
    const clientsKey = `varejou_clients_${currentTenant.id}`;
    const salesKey = `varejou_sales_${currentTenant.id}`;

    // Products
    const savedProducts = localStorage.getItem(productsKey);
    if (savedProducts) {
      try {
        setProducts(JSON.parse(savedProducts));
      } catch {
        setProducts(INITIAL_DEMO_PRODUCTS(currentTenant.id));
      }
    } else {
      const initial = INITIAL_DEMO_PRODUCTS(currentTenant.id);
      setProducts(initial);
      localStorage.setItem(productsKey, JSON.stringify(initial));
    }

    // Clients
    const savedClients = localStorage.getItem(clientsKey);
    if (savedClients) {
      try {
        setClients(JSON.parse(savedClients));
      } catch {
        setClients(INITIAL_DEMO_CLIENTS(currentTenant.id));
      }
    } else {
      const initial = INITIAL_DEMO_CLIENTS(currentTenant.id);
      setClients(initial);
      localStorage.setItem(clientsKey, JSON.stringify(initial));
    }

    // Sales
    const savedSales = localStorage.getItem(salesKey);
    if (savedSales) {
      try {
        setSales(JSON.parse(savedSales));
      } catch {
        setSales([]);
      }
    } else {
      setSales([]);
    }

    setIsLoading(false);
  }, [currentTenant?.id]);

  // Sync back to localStorage
  const saveProducts = (newProducts: Product[]) => {
    setProducts(newProducts);
    if (currentTenant) {
      localStorage.setItem(`varejou_products_${currentTenant.id}`, JSON.stringify(newProducts));
    }
  };

  const saveClients = (newClients: Client[]) => {
    setClients(newClients);
    if (currentTenant) {
      localStorage.setItem(`varejou_clients_${currentTenant.id}`, JSON.stringify(newClients));
    }
  };

  const saveSales = (newSales: Sale[]) => {
    setSales(newSales);
    if (currentTenant) {
      localStorage.setItem(`varejou_sales_${currentTenant.id}`, JSON.stringify(newSales));
    }
  };

  // Product Actions
  const addProduct = async (data: Omit<Product, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>): Promise<Product> => {
    const cleanImages = (data.images || []).filter(Boolean).slice(0, 2);
    const primaryImage = cleanImages[0] || data.imageUrl;
    const newProduct: Product = {
      ...data,
      images: cleanImages.length > 0 ? cleanImages : (primaryImage ? [primaryImage] : []),
      imageUrl: primaryImage,
      id: `prod-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      tenantId: currentTenant?.id || 'default',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveProducts([newProduct, ...products]);
    return newProduct;
  };

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    const updated = products.map(p => {
      if (p.id !== id) return p;
      const nextImages = updates.images !== undefined
        ? updates.images.filter(Boolean).slice(0, 2)
        : p.images;
      const nextImageUrl = updates.images !== undefined
        ? (nextImages && nextImages[0] ? nextImages[0] : undefined)
        : (updates.imageUrl !== undefined ? updates.imageUrl : p.imageUrl);
      return {
        ...p,
        ...updates,
        images: nextImages,
        imageUrl: nextImageUrl,
        updatedAt: new Date().toISOString(),
      };
    });
    saveProducts(updated);
  };

  const deleteProduct = async (id: string) => {
    const filtered = products.filter(p => p.id !== id);
    saveProducts(filtered);
  };

  const adjustStock = async (id: string, delta: number) => {
    const updated = products.map(p => {
      if (p.id === id) {
        const newStock = Math.max(0, p.currentStock + delta);
        return { ...p, currentStock: newStock, updatedAt: new Date().toISOString() };
      }
      return p;
    });
    saveProducts(updated);
  };

  // Client Actions
  const addClient = async (data: Omit<Client, 'id' | 'tenantId' | 'createdAt'>): Promise<Client> => {
    const nowIso = new Date().toISOString();
    const initialPaid = Math.max(0, Number(data.totalPaid ?? 0) || 0);
    const initialTotalDebt =
      data.totalDebt !== undefined
        ? Math.max(0, Number(data.totalDebt) || 0)
        : Math.max(0, Number(data.currentDebt ?? 0) || 0) + initialPaid;
    const remainingDebt =
      data.totalDebt !== undefined
        ? Math.max(0, initialTotalDebt - initialPaid)
        : Math.max(0, Number(data.currentDebt ?? 0) || 0);

    const autoHistory: ClientCreditTransaction[] = data.creditHistory ? [...data.creditHistory] : [];
    if (!data.creditHistory) {
      if (initialPaid > 0) {
        autoHistory.push({
          id: `tx-${Date.now()}-pay`,
          type: 'payment',
          amount: initialPaid,
          description: 'Baixa / Pagamento registrado no cadastro',
          createdAt: nowIso,
        });
      }
      if (initialTotalDebt > 0) {
        autoHistory.push({
          id: `tx-${Date.now()}-debt`,
          type: 'charge',
          amount: initialTotalDebt,
          description: 'Valor total cadastrado no crediário',
          createdAt: nowIso,
        });
      }
    }

    const newClient: Client = {
      ...data,
      totalDebt: initialTotalDebt,
      totalPaid: initialPaid,
      currentDebt: remainingDebt,
      creditHistory: autoHistory,
      id: `cli-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      tenantId: currentTenant?.id || 'default',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveClients([newClient, ...clients]);
    return newClient;
  };

  const updateClient = async (id: string, updates: Partial<Client>) => {
    const updated = clients.map(c => {
      if (c.id !== id) return c;
      const merged: Client = {
        ...c,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      // Keep remaining currentDebt consistent whenever totalDebt or totalPaid is updated
      if (updates.totalDebt !== undefined || updates.totalPaid !== undefined) {
        const nextTotalDebt = Math.max(0, Number(merged.totalDebt ?? merged.currentDebt) || 0);
        const nextTotalPaid = Math.max(0, Number(merged.totalPaid ?? 0) || 0);
        merged.totalDebt = nextTotalDebt;
        merged.totalPaid = nextTotalPaid;
        merged.currentDebt =
          updates.currentDebt !== undefined && updates.totalDebt === undefined && updates.totalPaid === undefined
            ? Math.max(0, Number(updates.currentDebt) || 0)
            : Math.max(0, nextTotalDebt - nextTotalPaid);
      }
      return merged;
    });
    saveClients(updated);
  };

  const deleteClient = async (id: string) => {
    const filtered = clients.filter(c => c.id !== id);
    saveClients(filtered);
  };

  const recordClientPayment = async (
    clientId: string,
    amount: number,
    options?: { description?: string; paymentMethod?: PaymentMethod }
  ) => {
    const validAmount = Number(amount);
    if (!validAmount || validAmount <= 0) return;

    const updated = clients.map(c => {
      if (c.id !== clientId) return c;
      const fin = getClientFinancials(c);
      const effectivePaid = fin.remainingDebt > 0 ? Math.min(validAmount, fin.remainingDebt) : validAmount;
      const newTotalPaid = Number((fin.totalPaid + effectivePaid).toFixed(2));
      const newRemainingDebt = Math.max(0, Number((fin.totalDebt - newTotalPaid).toFixed(2)));
      const newTx: ClientCreditTransaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        type: 'payment',
        amount: effectivePaid,
        description: options?.description?.trim() || 'Baixa de pagamento recebida',
        paymentMethod: options?.paymentMethod,
        createdAt: new Date().toISOString(),
      };

      return {
        ...c,
        totalDebt: fin.totalDebt,
        totalPaid: newTotalPaid,
        currentDebt: newRemainingDebt,
        creditHistory: [newTx, ...(c.creditHistory || [])],
        updatedAt: new Date().toISOString(),
      };
    });
    saveClients(updated);
  };

  const addClientDebt = async (
    clientId: string,
    amount: number,
    description?: string,
    paymentDueDate?: string
  ) => {
    const validAmount = Number(amount);
    if (!validAmount || validAmount <= 0) return;

    const updated = clients.map(c => {
      if (c.id !== clientId) return c;
      const fin = getClientFinancials(c);
      const newTotalDebt = Number((fin.totalDebt + validAmount).toFixed(2));
      const newRemainingDebt = Math.max(0, Number((newTotalDebt - fin.totalPaid).toFixed(2)));
      const newTx: ClientCreditTransaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        type: 'charge',
        amount: validAmount,
        description: description?.trim() || 'Novo débito lançado no crediário',
        createdAt: new Date().toISOString(),
      };

      return {
        ...c,
        totalDebt: newTotalDebt,
        totalPaid: fin.totalPaid,
        currentDebt: newRemainingDebt,
        paymentDueDate: paymentDueDate !== undefined ? (paymentDueDate || undefined) : c.paymentDueDate,
        creditHistory: [newTx, ...(c.creditHistory || [])],
        updatedAt: new Date().toISOString(),
      };
    });
    saveClients(updated);
  };

  // PDV / Sales Actions
  const createSale = async (data: {
    clientId?: string;
    clientName: string;
    items: SaleItem[];
    discount: number;
    paymentMethod: PaymentMethod;
    paymentDueDate?: string;
    amountPaid?: number;
  }): Promise<{ success: boolean; sale?: Sale; error?: string }> => {
    if (!data.items || data.items.length === 0) {
      return { success: false, error: 'O carrinho de vendas está vazio.' };
    }

    const subtotal = data.items.reduce((acc, item) => acc + item.subtotal, 0);
    const total = Math.max(0, subtotal - (data.discount || 0));

    // Calculate change if cash payment
    const change = data.paymentMethod === 'dinheiro' && data.amountPaid && data.amountPaid > total
      ? data.amountPaid - total
      : 0;

    const newSale: Sale = {
      id: `sale-${Date.now()}`,
      tenantId: currentTenant?.id || 'default',
      code: `VEN-${String(sales.length + 101).padStart(4, '0')}`,
      clientId: data.clientId,
      clientName: data.clientName || 'Consumidor Final',
      sellerName: currentUser?.fullName || 'Vendedor',
      items: data.items,
      subtotal,
      discount: data.discount || 0,
      total,
      paymentMethod: data.paymentMethod,
      paymentDueDate: data.paymentMethod === 'crediario' ? (data.paymentDueDate || undefined) : undefined,
      amountPaid: data.amountPaid,
      change,
      status: 'completed',
      createdAt: new Date().toISOString(),
    };

    // 1. Lower product stock automatically
    const updatedProducts = products.map(product => {
      const soldItem = data.items.find(i => i.productId === product.id);
      if (soldItem) {
        return {
          ...product,
          currentStock: Math.max(0, product.currentStock - soldItem.quantity),
          updatedAt: new Date().toISOString(),
        };
      }
      return product;
    });
    saveProducts(updatedProducts);

    // 2. If crediario (a prazo), add to client totalDebt, currentDebt, due date and history
    if (data.paymentMethod === 'crediario' && data.clientId) {
      const updatedClients = clients.map(client => {
        if (client.id === data.clientId) {
          const fin = getClientFinancials(client);
          const newTotalDebt = Number((fin.totalDebt + total).toFixed(2));
          const newRemaining = Math.max(0, Number((newTotalDebt - fin.totalPaid).toFixed(2)));
          const newTx: ClientCreditTransaction = {
            id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
            type: 'charge',
            amount: total,
            description: `Compra no Crediário (${newSale.code})`,
            saleId: newSale.id,
            createdAt: new Date().toISOString(),
          };
          return {
            ...client,
            totalDebt: newTotalDebt,
            totalPaid: fin.totalPaid,
            currentDebt: newRemaining,
            paymentDueDate: data.paymentDueDate || client.paymentDueDate,
            creditHistory: [newTx, ...(client.creditHistory || [])],
            updatedAt: new Date().toISOString(),
          };
        }
        return client;
      });
      saveClients(updatedClients);
    }

    // 3. Save sale
    saveSales([newSale, ...sales]);

    return { success: true, sale: newSale };
  };

  // Metrics
  const todayStr = new Date().toISOString().split('T')[0];
  const todaySales = sales.filter(s => s.createdAt.startsWith(todayStr) && s.status === 'completed');
  const todayRevenue = todaySales.reduce((acc, s) => acc + s.total, 0);
  const todaySalesCount = todaySales.length;

  const currentMonthStr = todayStr.substring(0, 7);
  const monthSales = sales.filter(s => s.createdAt.startsWith(currentMonthStr) && s.status === 'completed');
  const monthRevenue = monthSales.reduce((acc, s) => acc + s.total, 0);

  const lowStockCount = products.filter(p => p.currentStock <= p.minStock).length;
  const totalReceivables = clients.reduce((acc, c) => acc + c.currentDebt, 0);

  const totalStockCost = products.reduce((acc, p) => acc + (p.costPrice * p.currentStock), 0);
  const totalStockRetail = products.reduce((acc, p) => acc + (p.salePrice * p.currentStock), 0);

  return (
    <RetailDataContext.Provider value={{
      products,
      clients,
      sales,
      isLoading,
      addProduct,
      updateProduct,
      deleteProduct,
      adjustStock,
      addClient,
      updateClient,
      deleteClient,
      recordClientPayment,
      addClientDebt,
      createSale,
      metrics: {
        todaySalesCount,
        todayRevenue,
        monthRevenue,
        lowStockCount,
        totalReceivables,
        totalStockCost,
        totalStockRetail,
      },
    }}>
      {children}
    </RetailDataContext.Provider>
  );
};

export const useRetailData = () => {
  const context = useContext(RetailDataContext);
  if (!context) {
    throw new Error('useRetailData must be used within a RetailDataProvider');
  }
  return context;
};
