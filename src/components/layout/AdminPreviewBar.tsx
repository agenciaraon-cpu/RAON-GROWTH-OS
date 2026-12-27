import React from 'react';
import { Eye, ArrowLeft, ShieldCheck, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const AdminPreviewBar: React.FC = () => {
  const {
    isAdminPreviewingClient,
    currentTenant,
    userTenants,
    switchTenant,
    exitClientPreview,
  } = useAuth();

  if (!isAdminPreviewingClient) return null;

  return (
    <div
      role="region"
      aria-label="Modo Visão do Cliente do Super Admin"
      className="fixed top-0 left-0 right-0 z-50 h-11 bg-slate-950 text-white border-b border-amber-500/60 px-3 sm:px-5 flex items-center justify-between gap-2 shadow-md"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider shrink-0">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Visão do Cliente</span>
          <span className="sm:hidden">Cliente</span>
        </span>

        {userTenants.length > 0 && (
          <div className="flex items-center gap-1.5 min-w-0 max-w-[210px] sm:max-w-xs">
            <Store className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
            <select
              aria-label="Selecionar loja para visualizar"
              value={currentTenant?.id || ''}
              onChange={e => switchTenant(e.target.value)}
              className="w-full min-w-0 bg-slate-900 border border-slate-700 hover:border-amber-400/60 rounded-lg px-2 py-1 text-[11px] font-semibold text-white outline-hidden cursor-pointer truncate"
            >
              {userTenants.map(t => (
                <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={exitClientPreview}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition whitespace-nowrap shrink-0 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
        <span>Voltar ao Super Admin</span>
      </button>
    </div>
  );
};
