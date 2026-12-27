import React from 'react';
import { Clock, CheckCircle2 } from 'lucide-react';
import { AppNavigationRoute } from '../../types';

interface UnderConstructionViewProps {
  route: AppNavigationRoute;
  onNavigateOverview: () => void;
}

export const UnderConstructionView: React.FC<UnderConstructionViewProps> = ({
  onNavigateOverview,
}) => {
  return (
    <div className="max-w-2xl mx-auto py-12 px-6">
      <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-app-light text-app-primary flex items-center justify-center mx-auto shadow-sm">
          <Clock className="w-8 h-8" />
        </div>

        <div className="space-y-2 max-w-lg mx-auto">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Recurso em Breve
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Este módulo ainda está sendo preparado para deixar a gestão da sua loja ainda mais completa.
          </p>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-left max-w-sm mx-auto space-y-2">
          <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="w-4 h-4 text-[#17B897] shrink-0" />
            <span>PDV, estoque, clientes e contas a receber já estão ativos.</span>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-center">
          <button
            type="button"
            onClick={onNavigateOverview}
            className="px-6 py-2.5 rounded-xl bg-app-primary hover:bg-app-primary-hover text-white text-xs font-bold transition cursor-pointer"
          >
            Voltar para Visão Geral
          </button>
        </div>
      </div>
    </div>
  );
};
