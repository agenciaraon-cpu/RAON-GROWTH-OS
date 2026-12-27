import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Mail,
  Phone,
  MessageSquare,
  ShieldCheck,
  HelpCircle,
} from 'lucide-react';

export const SupportView: React.FC = () => {
  const whatsappMessage = encodeURIComponent('Olá! Preciso de ajuda com o sistema Varejou.');

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
          Central de Ajuda & Suporte
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Precisa de ajuda com sua loja? Fale diretamente com nossa equipe pelos canais oficiais abaixo.
        </p>
      </div>

      {/* Institutional Support Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-linear-to-r from-[#0B1225] via-[#101A38] to-[#0B1225] text-white border border-[#345CF3]/30 shadow-xl space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#38BDF8] bg-[#38BDF8]/15 px-2.5 py-0.5 rounded-full border border-[#38BDF8]/30">
            ATENDIMENTO OFICIAL
          </span>
        </div>
        <h2 className="text-xl font-extrabold text-white">
          Equipe Varejou • RAON
        </h2>
        <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
          O <strong>Varejou</strong> foi criado pela <strong>RAON</strong> para facilitar o dia a dia do comércio varejista brasileiro com agilidade nas vendas, controle de estoque e gestão de clientes em um só lugar.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3">
            <Mail className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <div className="truncate">
              <span className="text-[10px] text-slate-400 block">E-mail de Suporte</span>
              <span className="text-xs font-mono font-bold text-white">agenciaraon@gmail.com</span>
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3">
            <Phone className="w-4 h-4 text-[#17B897] shrink-0" />
            <div className="truncate">
              <span className="text-[10px] text-slate-400 block">WhatsApp Suporte Oficial</span>
              <span className="text-xs font-mono font-bold text-white">(75) 98864-4742</span>
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3">
            <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="truncate">
              <span className="text-[10px] text-slate-400 block">Telefone Comercial</span>
              <span className="text-xs font-mono font-bold text-white">(71) 98303-2979</span>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <a
            href={`https://wa.me/5575988644742?text=${whatsappMessage}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-bold text-xs inline-flex items-center gap-2 transition shadow-lg"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Falar com o Suporte no WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Quick Guide */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#345CF3]" />
          <span>Primeiros Passos na sua Loja</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            'Cadastre seus produtos com fotos, tamanho, cor e preço de venda',
            'Adicione seus clientes e acompanhe aniversários e crediário',
            'Use a Frente de Caixa (PDV) para vendas rápidas no dia a dia',
            'Acompanhe quem precisa pagar na tela de Contas a Receber',
            'Convide sua equipe e defina o papel de cada funcionário',
            'Personalize a logo, o nome e os dados da sua loja em Configurações',
          ].map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800"
            >
              <CheckCircle2 className="w-4 h-4 text-[#17B897] shrink-0" />
              <span className="text-slate-700 dark:text-slate-300">{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Security & Privacy */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#17B897]" />
          <span>Segurança & Privacidade</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            'Os dados da sua loja ficam separados e protegidos',
            'Apenas pessoas autorizadas por você acessam sua equipe',
            'Suas vendas e pagamentos ficam salvos no histórico da loja',
            'Envio seguro de fotos de produtos e clientes',
          ].map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800"
            >
              <CheckCircle2 className="w-4 h-4 text-[#17B897] shrink-0" />
              <span className="text-slate-700 dark:text-slate-300">{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
