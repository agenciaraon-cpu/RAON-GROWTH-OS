import React, { useState } from 'react';
import { Lock, ShieldAlert, MessageCircle, RefreshCw, LogOut, Store, Phone, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const BlockedAccessView: React.FC = () => {
  const { currentUser, currentTenant, blockedReason, userTenants, switchTenant, refreshManagedStores, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  const unblockedStores = userTenants.filter(t => !t.isBlocked && t.status !== 'suspended');

  const handleCheckRelease = () => {
    setChecking(true);
    refreshManagedStores();
    setTimeout(() => setChecking(false), 500);
  };

  const whatsappText = encodeURIComponent(
    `Olá! Sou da loja "${currentTenant?.name || currentUser?.storeName || ''}" (${currentUser?.email || ''}). Gostaria de regularizar o pagamento para liberar o acesso ao Varejou.`
  );

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-[#F3F6FB] dark:bg-[#0B1225] text-slate-800 dark:text-slate-100">
      <div className="w-full max-w-md bg-white dark:bg-[#0E172E] border-2 border-red-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
        <div className="w-18 h-18 rounded-3xl bg-red-500/15 text-red-500 flex items-center justify-center mx-auto border border-red-500/30">
          <Lock className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] font-extrabold uppercase tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5" />
            Acesso Suspenso
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Acesso à Loja Bloqueado
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {blockedReason ||
              'O gestor do Varejou bloqueou temporariamente o acesso desta loja por falta de confirmação de pagamento da mensalidade (R$ 29,90/mês).'}
          </p>
        </div>

        {/* Store Details Card */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-left space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5" />
              Loja:
            </span>
            <strong className="text-slate-900 dark:text-white font-bold truncate">
              {currentTenant?.name || currentUser?.storeName || 'Loja Cadastrada'}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" />
              E-mail:
            </span>
            <strong className="text-slate-700 dark:text-slate-300 font-medium truncate">
              {currentUser?.email}
            </strong>
          </div>
          {(currentTenant?.phone || currentUser?.phone) && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                Celular:
              </span>
              <strong className="text-slate-700 dark:text-slate-300 font-mono">
                {currentTenant?.phone || currentUser?.phone}
              </strong>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          <a
            href={`https://wa.me/5575988644742?text=${whatsappText}`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm transition shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Falar com o Gestor no WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCheckRelease}
            className="w-full py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Verificando status...' : 'Já paguei — Verificar Liberação'}</span>
          </button>

          {unblockedStores.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-400 block">
                Ou acesse outra loja sua liberada:
              </span>
              {unblockedStores.map(store => (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => switchTenant(store.id)}
                  className="w-full py-2.5 px-3 rounded-xl bg-app-light text-app-primary font-bold text-xs hover:opacity-90 transition cursor-pointer"
                >
                  Entrar em {store.name}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => logout()}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair da Conta</span>
          </button>
        </div>
      </div>
    </div>
  );
};
