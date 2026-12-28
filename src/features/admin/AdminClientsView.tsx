import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  RefreshCw,
  CalendarPlus,
  Lock,
  Unlock,
  Pencil,
  Trash2,
  Mail,
  Phone,
  Cake,
  Users,
  Eye,
  Handshake,
  X,
  AlertCircle,
} from 'lucide-react';
import { ManagedStoreRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import {
  buildAdminWhatsAppSummaryUrl,
  DEFAULT_MONTHLY_FEE,
  formatCurrencyBRL,
  formatDateBR,
  getClientHealth,
} from '../../lib/adminHelpers';

type ClientFilter = 'all' | 'active' | 'due_soon' | 'overdue' | 'pending' | 'blocked' | 'exempt';

interface AdminClientsViewProps {
  onOpenNewClient: () => void;
  onEditClient: (record: ManagedStoreRecord) => void;
  onRenewClient: (record: ManagedStoreRecord) => void;
  onGrantDays: (record: ManagedStoreRecord) => void;
  onBlockClient: (record: ManagedStoreRecord) => void;
  onDeleteClient: (record: ManagedStoreRecord) => void;
  onPreviewClient?: (record: ManagedStoreRecord) => void;
}

export const AdminClientsView: React.FC<AdminClientsViewProps> = ({
  onOpenNewClient,
  onEditClient,
  onRenewClient,
  onGrantDays,
  onBlockClient,
  onDeleteClient,
  onPreviewClient,
}) => {
  const { managedStores, partners, toggleStoreBlock, adminSettings, adminUpdateStorePartner } = useAuth();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [partnerEditStore, setPartnerEditStore] = useState<ManagedStoreRecord | null>(null);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>('');
  const [partnerEditReason, setPartnerEditReason] = useState('');
  const [partnerEditError, setPartnerEditError] = useState<string | null>(null);

  const enriched = useMemo(
    () => managedStores.map(rec => ({ rec, health: getClientHealth(rec) })),
    [managedStores]
  );

  const counts = useMemo(() => {
    return {
      all: enriched.length,
      active: enriched.filter(i => i.health.status === 'active').length,
      due_soon: enriched.filter(i => i.health.status === 'due_soon' || i.health.status === 'due_today').length,
      overdue: enriched.filter(i => i.health.status === 'overdue').length,
      pending: enriched.filter(i => i.health.status === 'pending').length,
      blocked: enriched.filter(i => i.health.status === 'blocked').length,
      exempt: enriched.filter(i => i.health.status === 'exempt').length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ rec, health }) => {
      if (filter === 'active' && health.status !== 'active') return false;
      if (filter === 'due_soon' && health.status !== 'due_soon' && health.status !== 'due_today') return false;
      if (filter === 'overdue' && health.status !== 'overdue') return false;
      if (filter === 'pending' && health.status !== 'pending') return false;
      if (filter === 'blocked' && health.status !== 'blocked') return false;
      if (filter === 'exempt' && health.status !== 'exempt') return false;

      if (!q) return true;
      return (
        rec.ownerName.toLowerCase().includes(q) ||
        rec.tenant.name.toLowerCase().includes(q) ||
        rec.ownerEmail.toLowerCase().includes(q) ||
        (rec.ownerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [enriched, filter, search]);

  const filterTabs: { id: ClientFilter; label: string; count: number }[] = [
    { id: 'all', label: 'Todos', count: counts.all },
    { id: 'active', label: 'Em dia', count: counts.active },
    { id: 'due_soon', label: 'A vencer', count: counts.due_soon },
    { id: 'overdue', label: 'Vencidos', count: counts.overdue },
    { id: 'pending', label: 'Pendentes', count: counts.pending },
    { id: 'blocked', label: 'Suspensos', count: counts.blocked },
    { id: 'exempt', label: 'Isentos', count: counts.exempt },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Clientes & Lojas Cadastradas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Controle completo de responsáveis, lojas, status, vencimentos, renovações, dias de acesso e exclusão.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewClient}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer transition"
        >
          <UserPlus className="w-4 h-4" />
          <span>Novo Cliente</span>
        </button>
      </div>

      {/* Search + Status Filter Bar */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nome, loja, e-mail ou celular..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 outline-hidden focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {filterTabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition cursor-pointer ${
                filter === tab.id
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                  : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}{' '}
              <span className="font-mono tabular-nums opacity-75 ml-1">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Users className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhum cliente encontrado
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {search || filter !== 'all'
              ? 'Ajuste os filtros ou a busca para visualizar outros cadastros.'
              : 'Cadastre seu primeiro cliente ou aguarde novos cadastros pelo link do aplicativo.'}
          </p>
          {!search && filter === 'all' && (
            <button
              type="button"
              onClick={onOpenNewClient}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Cadastrar Primeiro Cliente</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden lg:block bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Cliente / Loja</th>
                    <th className="py-3 px-4">Contato</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Vencimento</th>
                    <th className="py-3 px-4 text-right">Mensalidade</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filtered.map(({ rec, health }) => {
                    const waUrl = buildAdminWhatsAppSummaryUrl(rec, 'summary');
                    const fee = rec.isPaymentExempt
                      ? 0
                      : rec.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE;

                    return (
                      <tr
                        key={rec.tenant.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition"
                      >
                        <td className="py-3 px-4 align-top">
                          <p className="font-bold text-slate-900 dark:text-white">{rec.ownerName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{rec.tenant.name}</p>
                          {rec.ownerBirthDate && (
                            <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 flex items-center gap-1 font-mono">
                              <Cake className="w-3 h-3" />
                              <span>Nasc.: {formatDateBR(rec.ownerBirthDate)}</span>
                            </p>
                          )}
                          {rec.partnerCode && (
                            <p className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5 flex items-center gap-1 font-mono">
                              <Handshake className="w-3 h-3" />
                              <span>Ind.: {rec.partnerCode}</span>
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <p className="text-[11px] text-slate-700 dark:text-slate-300">{rec.ownerEmail}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                            {rec.ownerPhone || 'Sem celular'}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${health.badgeClass}`}
                          >
                            {health.shortLabel}
                          </span>
                          <p className="text-[10px] text-slate-400 font-mono mt-1">
                            Desde {formatDateBR(rec.registeredAt)}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300">
                          {rec.isPaymentExempt ? 'Livre' : formatDateBR(health.effectiveDueDate)}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {rec.isPaymentExempt ? 'Isento' : formatCurrencyBRL(fee)}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="flex items-center justify-end gap-1">
                            {onPreviewClient && (
                              <button
                                type="button"
                                onClick={() => onPreviewClient(rec)}
                                title="Visualizar e editar esta loja como cliente"
                                className="p-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-slate-950 transition cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Enviar resumo no WhatsApp (com vencimento)"
                                className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition"
                              >
                                <WhatsAppIcon className="w-4 h-4" />
                              </a>
                            )}
                            {!rec.isPaymentExempt && (
                              <button
                                type="button"
                                onClick={() => onRenewClient(rec)}
                                title="Renovar assinatura"
                                className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onGrantDays(rec)}
                              title="Liberar dias de acesso"
                              className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-600 hover:text-white transition cursor-pointer"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" />
                            </button>
                            {rec.isBlocked ? (
                              <button
                                type="button"
                                onClick={() => toggleStoreBlock(rec.tenant.id, false)}
                                title="Reativar / Liberar acesso"
                                className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onBlockClient(rec)}
                                title="Suspender / Bloquear acesso"
                                className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white transition cursor-pointer"
                              >
                                <Lock className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setPartnerEditStore(rec);
                                setSelectedPartnerId(rec.partnerId || '');
                                setPartnerEditReason('');
                                setPartnerEditError(null);
                              }}
                              title="Vincular / corrigir parceiro indicador (com auditoria)"
                              className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white transition cursor-pointer"
                            >
                              <Handshake className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditClient(rec)}
                              title="Editar cliente"
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteClient(rec)}
                              title="Excluir cliente"
                              className="p-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white transition cursor-pointer"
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
          </div>

          {/* Mobile Card Layout */}
          <div className="lg:hidden space-y-3">
            {filtered.map(({ rec, health }) => {
              const waUrl = buildAdminWhatsAppSummaryUrl(rec, 'summary');
              const fee = rec.isPaymentExempt
                ? 0
                : rec.monthlyFee ?? adminSettings.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE;

              return (
                <div
                  key={rec.tenant.id}
                  className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {rec.ownerName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {rec.tenant.name}
                      </p>
                    </div>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap shrink-0 ${health.badgeClass}`}
                    >
                      {health.shortLabel}
                    </span>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-1.5 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{rec.ownerEmail}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{rec.ownerPhone || 'Sem celular'}</span>
                      </span>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px]"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                    {rec.ownerBirthDate && (
                      <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-mono">
                        <Cake className="w-3.5 h-3.5 shrink-0" />
                        <span>Nasc.: {formatDateBR(rec.ownerBirthDate)}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Vencimento</span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {rec.isPaymentExempt ? 'Acesso Livre' : formatDateBR(health.effectiveDueDate)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Mensalidade</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {rec.isPaymentExempt ? 'Isento' : formatCurrencyBRL(fee)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                    {onPreviewClient && (
                      <button
                        type="button"
                        onClick={() => onPreviewClient(rec)}
                        className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Loja</span>
                      </button>
                    )}
                    {!rec.isPaymentExempt && (
                      <button
                        type="button"
                        onClick={() => onRenewClient(rec)}
                        className="py-2 rounded-xl bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Renovar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onGrantDays(rec)}
                      className="py-2 rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-400 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>+Dias</span>
                    </button>
                    {rec.isBlocked ? (
                      <button
                        type="button"
                        onClick={() => toggleStoreBlock(rec.tenant.id, false)}
                        className="py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Liberar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onBlockClient(rec)}
                        className="py-2 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Suspender</span>
                      </button>
                    )}
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditClient(rec)}
                        className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center cursor-pointer"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClient(rec)}
                        className="flex-1 py-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] font-bold flex items-center justify-center cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Super Admin Partner Link Correction Modal */}
      {partnerEditStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Vínculo de Parceiro Indicador
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {partnerEditStore.tenant.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPartnerEditStore(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                setPartnerEditError(null);
                const res = adminUpdateStorePartner(
                  partnerEditStore.tenant.id,
                  selectedPartnerId || null,
                  partnerEditReason.trim() || undefined
                );
                if (!res.success) {
                  setPartnerEditError(res.error || 'Não foi possível alterar o vínculo.');
                  return;
                }
                setPartnerEditStore(null);
              }}
              className="p-5 space-y-3 text-xs"
            >
              {partnerEditError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{partnerEditError}</span>
                </div>
              )}
              <p className="text-slate-600 dark:text-slate-300">
                Apenas o Super Admin pode corrigir este vínculo. Toda alteração é gravada permanentemente no registro de auditoria.
              </p>
              <div>
                <label className="block font-semibold mb-1">Parceiro Vinculado</label>
                <select
                  value={selectedPartnerId}
                  onChange={e => setSelectedPartnerId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-hidden"
                >
                  <option value="">Sem parceiro indicador</option>
                  {partners.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.referralCode}) — {p.status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Motivo da correção *</label>
                <input
                  type="text"
                  required
                  value={partnerEditReason}
                  onChange={e => setPartnerEditReason(e.target.value)}
                  placeholder="Ex: Cliente esqueceu de usar o link no cadastro"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-hidden"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPartnerEditStore(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                >
                  Salvar Vínculo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
