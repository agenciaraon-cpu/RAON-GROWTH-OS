import React, { useMemo, useState } from 'react';
import { Cake, Pencil, Save } from 'lucide-react';
import { ManagedStoreRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { WhatsAppIcon } from '../../components/icons/WhatsAppIcon';
import { MONTH_NAMES_PT } from '../../lib/birthdays';
import {
  buildAdminWhatsAppSummaryUrl,
  categorizeOwnerBirthdays,
} from '../../lib/adminHelpers';

type BirthdayTab = 'today' | 'week' | 'month' | 'all';

interface AdminBirthdaysViewProps {
  onEditClient: (record: ManagedStoreRecord) => void;
}

export const AdminBirthdaysView: React.FC<AdminBirthdaysViewProps> = ({ onEditClient }) => {
  const { managedStores, adminSettings, updateAdminSettings } = useAuth();
  const [tab, setTab] = useState<BirthdayTab>('month');
  const [templateDraft, setTemplateDraft] = useState(adminSettings.birthdayTemplate);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const categorized = useMemo(() => categorizeOwnerBirthdays(managedStores), [managedStores]);
  const currentMonthName = MONTH_NAMES_PT[new Date().getMonth()];

  const activeList = categorized[tab];

  const handleSaveTemplate = () => {
    updateAdminSettings({ birthdayTemplate: templateDraft });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const tabs: { id: BirthdayTab; label: string; count: number }[] = [
    { id: 'today', label: 'Hoje', count: categorized.today.length },
    { id: 'week', label: 'Esta Semana', count: categorized.week.length },
    { id: 'month', label: `Mês (${currentMonthName})`, count: categorized.month.length },
    { id: 'all', label: 'Todos com Data', count: categorized.all.length },
  ];

  const missingRecords = managedStores.filter(r => !r.ownerBirthDate);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Aniversariantes dos Clientes
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Acompanhe o aniversário de cada cliente do aplicativo e envie felicitações pelo WhatsApp.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition cursor-pointer ${
              tab === t.id
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}{' '}
            <span className="font-mono tabular-nums opacity-75 ml-1">{t.count}</span>
          </button>
        ))}
      </div>

      {/* Active Birthday Cards */}
      {activeList.length === 0 ? (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Cake className="w-9 h-9 text-amber-400 mx-auto mb-2.5" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhum aniversariante encontrado neste filtro
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Cadastre a data de nascimento dos seus clientes para receber alertas automáticos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {activeList.map(info => {
            const waUrl = buildAdminWhatsAppSummaryUrl(info.record, 'birthday', templateDraft);
            return (
              <div
                key={info.record.tenant.id}
                className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex flex-col items-center justify-center shrink-0 font-mono">
                    <span className="text-sm font-extrabold leading-none">{String(info.day).padStart(2, '0')}</span>
                    <span className="text-[9px] font-bold uppercase leading-none mt-0.5">
                      {MONTH_NAMES_PT[info.month - 1].slice(0, 3)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {info.record.ownerName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {info.record.tenant.name} • {info.formattedDate}
                    </p>
                    <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                      {info.isToday
                        ? 'Faz aniversário HOJE!'
                        : info.daysUntil === 1
                        ? 'Faz aniversário amanhã'
                        : `Faltam ${info.daysUntil} dias`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditClient(info.record)}
                    title="Editar data"
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                    >
                      <WhatsAppIcon className="w-4 h-4" />
                      <span className="hidden sm:inline">Parabenizar</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Message Template */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Mensagem Padrão de Aniversário (WhatsApp)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Use <code className="font-mono text-amber-600 dark:text-amber-400">{'{nome}'}</code> e{' '}
              <code className="font-mono text-amber-600 dark:text-amber-400">{'{loja}'}</code> para personalizar automaticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savedFeedback ? 'Salvo!' : 'Salvar Modelo'}</span>
          </button>
        </div>
        <textarea
          rows={3}
          value={templateDraft}
          onChange={e => setTemplateDraft(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-hidden focus:border-amber-500 resize-none"
        />
      </div>

      {/* Clients missing birthDate */}
      {missingRecords.length > 0 && (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Clientes sem data de nascimento cadastrada ({missingRecords.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {missingRecords.map(rec => (
              <div key={rec.tenant.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{rec.ownerName}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {rec.tenant.name} • {rec.ownerEmail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEditClient(rec)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  Adicionar Data
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
