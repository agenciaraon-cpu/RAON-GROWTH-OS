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

export const RetailDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentTenant, currentUser } = useAuth();
  const tenantId = currentTenant?.id || 'default-tenant';

  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load tenant-isolated data from localStorage (always empty for new stores)
  useEffect(() => {
    if (!currentTenant) {
      setProducts([]);
      setClients([]);
      setSales([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);

    const productsKey = `varejou_products_${currentTenant.id}`;
    const clientsKey = `varejou_clients_${currentTenant.id}`;
    const salesKey = `varejou_sales_${currentTenant.id}`;

    // Products
    const savedProducts = localStorage.getItem(productsKey);
    if (savedProducts) {
      try {
        const parsed = JSON.parse(savedProducts);
        setProducts(Array.isArray(parsed) ? parsed : []);
      } catch {
        setProducts([]);
        localStorage.setItem(productsKey, JSON.stringify([]));
      }
    } else {
      setProducts([]);
      localStorage.setItem(productsKey, JSON.stringify([]));
    }

    // Clients
    const savedClients = localStorage.getItem(clientsKey);
    if (savedClients) {
      try {
        const parsed = JSON.parse(savedClients);
        setClients(Array.isArray(parsed) ? parsed : []);
      } catch {
        setClients([]);
        localStorage.setItem(clientsKey, JSON.stringify([]));
      }
    } else {
      setClients([]);
      localStorage.setItem(clientsKey, JSON.stringify([]));
    }

    // Sales
    const savedSales = localStorage.getItem(salesKey);
    if (savedSales) {
      try {
        const parsed = JSON.parse(savedSales);
        setSales(Array.isArray(parsed) ? parsed : []);
      } catch {
        setSales([]);
        localStorage.setItem(salesKey, JSON.stringify([]));
      }
    } else {
      setSales([]);
      localStorage.setItem(salesKey, JSON.stringify([]));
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
