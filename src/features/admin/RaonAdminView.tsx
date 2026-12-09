import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert, Building2, CheckCircle2, Clock, Database,
  Search, Phone, Mail, Lock, Unlock, ExternalLink, RefreshCw,
  MessageCircle, ShieldCheck, Store, UserCheck, Ban
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isSupabaseConfigured } from '../../lib/supabase';
import { AppNavigationRoute, ManagedStoreRecord } from '../../types';

interface RaonAdminViewProps {
  onNavigate?: (route: AppNavigationRoute) => void;
}

type StoreFilterTab = 'all' | 'active' | 'pending' | 'blocked';

export const RaonAdminView: React.FC<RaonAdminViewProps> = ({ onNavigate }) => {
  const {
    isPlatformAdmin,
    managedStores,
    currentUser,
    currentTenant,
    switchTenant,
    toggleStoreBlock,
    refreshManagedStores,
  } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StoreFilterTab>('all');

  useEffect(() => {
    if (isPlatformAdmin) {
      refreshManagedStores();
    }
  }, [isPlatformAdmin, refreshManagedStores]);

  if (!isPlatformAdmin) {
    return (
      <div className="p-8 sm:p-12 text-center max-w-md mx-auto bg-white dark:bg-[#0E172E] rounded-3xl border border-red-500/20 shadow-xl space-y-3">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Acesso Restrito ao Gestor Máximo Varejou
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Esta área é restrita ao administrador geral da plataforma Varejou.
        </p>
      </div>
    );
  }

  const totalStores = managedStores.length;
  const blockedStoresCount = managedStores.filter(s => s.isBlocked).length;
  const pendingPaymentCount = managedStores.filter(
    s => !s.isBlocked && !s.isPaymentExempt && s.paymentStatus !== 'confirmed'
  ).length;
  const activeStoresCount = managedStores.filter(
    s => !s.isBlocked && (s.paymentStatus === 'confirmed' || s.isPaymentExempt)
  ).length;

  const sandraStores = managedStores.filter(
    s => s.ownerEmail.toLowerCase() === 'sandradanila@hotmail.com'
  );

  const filteredStores = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const digitsQ = searchTerm.replace(/\D/g, '');

    return managedStores.filter(rec => {
      if (statusFilter === 'blocked' && !rec.isBlocked) return false;
      if (
        statusFilter === 'pending' &&
        (rec.isBlocked || rec.isPaymentExempt || rec.paymentStatus === 'confirmed')
      ) {
        return false;
      }
      if (
        statusFilter === 'active' &&
        (rec.isBlocked || (!rec.isPaymentExempt && rec.paymentStatus !== 'confirmed'))
      ) {
        return false;
      }

      if (!q) return true;
      const phoneDigits = (rec.ownerPhone || rec.tenant.phone || '').replace(/\D/g, '');
      return (
        rec.tenant.name.toLowerCase().includes(q) ||
        rec.ownerName.toLowerCase().includes(q) ||
        rec.ownerEmail.toLowerCase().includes(q) ||
        (rec.ownerPhone || '').toLowerCase().includes(q) ||
        (digitsQ.length >= 3 && phoneDigits.includes(digitsQ))
      );
    });
  }, [managedStores, searchTerm, statusFilter]);

  const handleAccessStore = (rec: ManagedStoreRecord) => {
    switchTenant(rec.tenant.id);
    if (onNavigate) {
      onNavigate('overview');
    }
  };

  const renderStatusBadge = (rec: ManagedStoreRecord) => {
    if (rec.isBlocked) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
          <Lock className="w-3 h-3" />
          Bloqueada
        </span>
      );
    }
    if (rec.isPaymentExempt) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
          <ShieldCheck className="w-3 h-3" />
          Acesso Livre (Isento)
        </span>
      );
    }
    if (rec.paymentStatus === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-3 h-3" />
          Ativa (Paga)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
        <Clock className="w-3 h-3" />
        Aguardando Pix
      </span>
    );
  };

  const getWhatsAppHref = (phone?: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length < 10) return null;
    const withCountry = digits.startsWith('55') ? digits : `55${digits}`;
    return `https://wa.me/${withCountry}`;
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Superadmin Header */}
      <div className="p-5 sm:p-7 rounded-3xl bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 text-white border border-amber-500/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400 bg-amber-500/20 px-2.5 py-0.5 rounded-full border border-amber-500/30">
              GESTOR MÁXIMO — SUPERADMIN VAREJOU
            </span>
            <span className="text-xs text-slate-400">
              Controle Global de Lojas
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-2">
            Painel de Controle — Todas as Lojas
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl mt-1">
            Visualize todas as lojas cadastradas, nome, celular/WhatsApp, situação de pagamento e gerencie o acesso (entrar na loja ou bloquear/liberar).
          </p>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto">
          <button
            type="button"
            onClick={refreshManagedStores}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border border-white/15"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar Lojas</span>
          </button>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs text-right">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Gestor Ativo</span>
            <span className="text-xs font-bold text-amber-400">{currentUser?.fullName}</span>
          </div>
        </div>
      </div>

      {/* Global KPIs (2 cols on mobile, 4 on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lojas Cadastradas</span>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 font-mono">
            {totalStores}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            Acesso total liberado p/ você
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ativas / Liberadas</span>
          <div className="text-2xl font-extrabold text-[#17B897] mt-1 font-mono">
            {activeStoresCount}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Pagas ou isentas em operação
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Aguardando Pix</span>
          <div className="text-2xl font-extrabold text-amber-500 mt-1 font-mono">
            {pendingPaymentCount}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Pendentes de confirmação
          </span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lojas Bloqueadas</span>
          <div className="text-2xl font-extrabold text-red-500 mt-1 font-mono">
            {blockedStoresCount}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Suspensas por inadimplência
          </span>
        </div>
      </div>

      {/* Special Free-Access Client Reminder Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                Cliente com Acesso Livre Garantido (Sem Pagamento)
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                ISENTA ATIVA
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              E-mail: <strong className="font-mono">sandradanila@hotmail.com</strong> • Acesso liberado como Cliente para cadastrar e operar a loja sem cobrança.
            </p>
            {sandraStores.length > 0 ? (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
                Loja cadastrada: {sandraStores.map(s => `${s.tenant.name} (${s.ownerPhone || 'sem celular'})`).join(' • ')}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Aguardando a cliente fazer login e concluir o cadastro da loja no sistema.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <Database className="w-3.5 h-3.5 text-[#345CF3]" />
          <span>{isSupabaseConfigured ? 'Supabase Conectado' : 'Banco Local Sincronizado'}</span>
        </div>
      </div>

      {/* Stores Directory + Search & Filters */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-app-primary" />
              <span>Todas as Lojas Cadastradas ({filteredStores.length})</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Clique em <strong>Acessar Loja</strong> para entrar no painel dela ou em <strong>Bloquear Acesso</strong> caso falte pagamento.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Buscar loja, celular ou e-mail..."
                className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-app-primary outline-hidden"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {([
                { id: 'all', label: `Todas (${totalStores})` },
                { id: 'active', label: `Ativas (${activeStoresCount})` },
                { id: 'pending', label: `Pendentes (${pendingPaymentCount})` },
                { id: 'blocked', label: `Bloqueadas (${blockedStoresCount})` },
              ] as { id: StoreFilterTab; label: string }[]).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-app-primary text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredStores.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Nenhuma loja encontrada com os filtros atuais.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {filteredStores.map(rec => {
                const phone = rec.ownerPhone || rec.tenant.phone || '';
                const waHref = getWhatsAppHref(phone);
                const isCurrent = currentTenant?.id === rec.tenant.id;
                const isSelfAdminMain =
                  rec.ownerEmail.toLowerCase() === 'agenciaraon@gmail.com' &&
                  rec.tenant.id === 'tenant-loja-1';

                return (
                  <div
                    key={rec.tenant.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      rec.isBlocked
                        ? 'bg-red-500/5 border-red-500/30'
                        : isCurrent
                        ? 'bg-app-light/40 border-app-primary/40'
                        : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Store className="w-4 h-4 text-app-primary shrink-0" />
                          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {rec.tenant.name}
                          </h3>
                        </div>
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {rec.tenant.segment}
                        </span>
                      </div>
                      {renderStatusBadge(rec)}
                    </div>

                    <div className="space-y-1.5 text-xs bg-white dark:bg-[#080B14] p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-emerald-500" />
                          Celular:
                        </span>
                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 underline"
                          >
                            <span>{phone}</span>
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <span className="font-mono text-slate-500">{phone || 'Não informado'}</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Responsável:</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {rec.ownerName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5" />
                          E-mail:
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 truncate">{rec.ownerEmail}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleAccessStore(rec)}
                        className="py-2.5 px-3 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isCurrent ? 'Loja Aberta' : 'Acessar Loja'}</span>
                      </button>

                      {!isSelfAdminMain ? (
                        <button
                          type="button"
                          onClick={() => toggleStoreBlock(rec.tenant.id, !rec.isBlocked)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            rec.isBlocked
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-red-500/15 hover:bg-red-500/25 text-red-600 dark:text-red-400 border border-red-500/30'
                          }`}
                        >
                          {rec.isBlocked ? (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Liberar Acesso</span>
                            </>
                          ) : (
                            <>
                              <Ban className="w-3.5 h-3.5" />
                              <span>Bloquear Acesso</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <div className="py-2.5 px-3 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-500 text-[11px] font-bold flex items-center justify-center">
                          Loja Principal Admin
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-3">Nome da Loja</th>
                    <th className="py-3 px-3">Celular / WhatsApp</th>
                    <th className="py-3 px-3">Responsável / E-mail</th>
                    <th className="py-3 px-3">Status & Pagamento</th>
                    <th className="py-3 px-3 text-right">Ações do Gestor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredStores.map(rec => {
                    const phone = rec.ownerPhone || rec.tenant.phone || '';
                    const waHref = getWhatsAppHref(phone);
                    const isCurrent = currentTenant?.id === rec.tenant.id;
                    const isSelfAdminMain =
                      rec.ownerEmail.toLowerCase() === 'agenciaraon@gmail.com' &&
                      rec.tenant.id === 'tenant-loja-1';

                    return (
                      <tr
                        key={rec.tenant.id}
                        className={`transition ${
                          rec.isBlocked
                            ? 'bg-red-500/5'
                            : isCurrent
                            ? 'bg-app-light/30'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/30'
                        }`}
                      >
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-app-light text-app-primary flex items-center justify-center shrink-0">
                              <Store className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span>{rec.tenant.name}</span>
                                {isCurrent && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-app-primary text-white font-bold">
                                    EM USO
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400">{rec.tenant.segment}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          {phone ? (
                            waHref ? (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold hover:bg-emerald-500/20 transition"
                                title="Abrir WhatsApp da loja"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{phone}</span>
                              </a>
                            ) : (
                              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                                {phone}
                              </span>
                            )
                          ) : (
                            <span className="text-slate-400">Não informado</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{rec.ownerName}</div>
                          <div className="text-[11px] text-slate-400">{rec.ownerEmail}</div>
                        </td>

                        <td className="py-3.5 px-3">
                          {renderStatusBadge(rec)}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleAccessStore(rec)}
                              className="px-3 py-1.5 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{isCurrent ? 'Acessando' : 'Acessar Loja'}</span>
                            </button>

                            {!isSelfAdminMain && (
                              <button
                                type="button"
                                onClick={() => toggleStoreBlock(rec.tenant.id, !rec.isBlocked)}
                                className={`px-3 py-1.5 rounded-xl font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer ${
                                  rec.isBlocked
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
                                }`}
                              >
                                {rec.isBlocked ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" />
                                    <span>Liberar Acesso</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Bloquear Acesso</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
