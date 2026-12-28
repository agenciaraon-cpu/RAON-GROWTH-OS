// ==============================================================================
// RAON System — Script SQL Completo de Migrations (Etapa 1)
// Copiável com 1 clique para executar no Supabase SQL Editor
// ==============================================================================

export const RAON_INITIAL_SCHEMA_SQL = `-- ==============================================================================
-- RAON System — Migration Inicial (Etapa 1)
-- Versão: 20250101000000_raon_system_initial_schema.sql
-- Descrição: Tabelas multi-tenant com RLS, perfis, convites, papéis e auditoria
-- Desenvolvedora: RAON — Marketing, IA & Tecnologia
-- ==============================================================================

-- 1. Extensões necessárias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Tabela: profiles (vinculado a auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    avatar_path TEXT,
    phone TEXT,
    is_platform_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 3. Tabela: tenants (Empresas no sistema multi-tenant)
CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    legal_name TEXT,
    document_number TEXT,
    email TEXT,
    phone TEXT,
    segment TEXT DEFAULT 'Outros',
    logo_path TEXT,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended', 'trial')),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 4. Tabela: roles (Papéis padronizados de sistema)
CREATE TABLE IF NOT EXISTS public.roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 5. Tabela: permissions (Permissões granulares)
CREATE TABLE IF NOT EXISTS public.permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    description TEXT,
    module TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 6. Tabela: role_permissions (Vínculo N:N)
CREATE TABLE IF NOT EXISTS public.role_permissions (
    role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- 7. Tabela: tenant_members (Associação de usuários a tenants com papel)
CREATE TABLE IF NOT EXISTS public.tenant_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'invited', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_tenant_user UNIQUE(tenant_id, user_id)
);

-- 8. Tabela: tenant_settings (Preferências da empresa)
CREATE TABLE IF NOT EXISTS public.tenant_settings (
    tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    theme TEXT DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
    accent_color TEXT DEFAULT '#345CF3',
    timezone TEXT DEFAULT 'America/Bahia' NOT NULL,
    currency TEXT DEFAULT 'BRL' NOT NULL,
    business_settings JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 9. Tabela: tenant_invitations (Convites de funcionários por e-mail)
CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
    token_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 10. Tabela: plans (Planos SaaS do RAON System)
CREATE TABLE IF NOT EXISTS public.plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    billing_interval TEXT DEFAULT 'monthly' CHECK (billing_interval IN ('monthly', 'yearly')),
    limits JSONB DEFAULT '{"max_users": 5, "max_products": 500}'::jsonb,
    features JSONB DEFAULT '["pdv", "estoque", "vendas"]'::jsonb,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 11. Tabela: subscriptions (Assinaturas dos lojistas)
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
    status TEXT DEFAULT 'trial' CHECK (status IN ('trial', 'active', 'past_due', 'canceled', 'paused')),
    trial_ends_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '14 days'),
    current_period_end TIMESTAMPTZ,
    external_customer_id TEXT,
    external_subscription_id TEXT,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 12. Tabela: audit_logs (Registros seguros e imutáveis de auditoria)
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 13. Índices de performance
CREATE INDEX IF NOT EXISTS idx_tenant_members_user ON public.tenant_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant ON public.tenant_members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant ON public.audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON public.tenant_invitations(email);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant ON public.tenant_invitations(tenant_id);

-- 14. Funções de suporte e segurança
CREATE OR REPLACE FUNCTION public.is_tenant_member(_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = _tenant_id
      AND user_id = auth.uid()
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(_tenant_id UUID, _role_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenant_members tm
    JOIN public.roles r ON tm.role_id = r.id
    WHERE tm.tenant_id = _tenant_id
      AND tm.user_id = auth.uid()
      AND tm.status = 'active'
      AND r.code = _role_code
  );
$$;

CREATE OR REPLACE FUNCTION public.create_tenant_with_owner(
    _name TEXT,
    _slug TEXT,
    _segment TEXT,
    _phone TEXT,
    _document_number TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    _new_tenant_id UUID;
    _owner_role_id UUID;
    _starter_plan_id UUID;
    _user_id UUID := auth.uid();
BEGIN
    IF _user_id IS NULL THEN
        RAISE EXCEPTION 'Apenas usuários autenticados podem cadastrar empresas.';
    END IF;

    SELECT id INTO _owner_role_id FROM public.roles WHERE code = 'owner';
    IF _owner_role_id IS NULL THEN
        RAISE EXCEPTION 'Papel de proprietário não encontrado no sistema.';
    END IF;

    INSERT INTO public.tenants (name, slug, segment, phone, document_number, status)
    VALUES (_name, _slug, _segment, _phone, _document_number, 'active')
    RETURNING id INTO _new_tenant_id;

    INSERT INTO public.tenant_members (tenant_id, user_id, role_id, status)
    VALUES (_new_tenant_id, _user_id, _owner_role_id, 'active');

    INSERT INTO public.tenant_settings (tenant_id, timezone, currency)
    VALUES (_new_tenant_id, 'America/Bahia', 'BRL');

    SELECT id INTO _starter_plan_id FROM public.plans WHERE slug = 'starter' LIMIT 1;
    IF _starter_plan_id IS NOT NULL THEN
        INSERT INTO public.subscriptions (tenant_id, plan_id, status, trial_ends_at)
        VALUES (_new_tenant_id, _starter_plan_id, 'trial', NOW() + INTERVAL '14 days');
    END IF;

    INSERT INTO public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
    VALUES (_new_tenant_id, _user_id, 'create_tenant', 'tenant', _new_tenant_id::text, jsonb_build_object('name', _name, 'slug', _slug));

    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', _new_tenant_id
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, phone)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data->>'phone'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 15. Habilitar Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuários podem ver seu próprio perfil" ON public.profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "Usuários podem atualizar seu próprio perfil" ON public.profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "Membros ativos podem visualizar seus tenants" ON public.tenants FOR SELECT USING (public.is_tenant_member(id));
CREATE POLICY "Apenas Proprietários ou Gerentes podem atualizar tenants" ON public.tenants FOR UPDATE USING (public.has_role(id, 'owner') OR public.has_role(id, 'manager')) WITH CHECK (public.has_role(id, 'owner') OR public.has_role(id, 'manager'));

CREATE POLICY "Membros podem ver outros membros do mesmo tenant" ON public.tenant_members FOR SELECT USING (public.is_tenant_member(tenant_id));
CREATE POLICY "Apenas Proprietários e Gerentes podem gerenciar membros" ON public.tenant_members FOR ALL USING (public.has_role(tenant_id, 'owner') OR public.has_role(tenant_id, 'manager'));

CREATE POLICY "Membros podem ver configurações do tenant" ON public.tenant_settings FOR SELECT USING (public.is_tenant_member(tenant_id));
CREATE POLICY "Apenas Proprietários ou Gerentes podem editar configurações" ON public.tenant_settings FOR UPDATE USING (public.has_role(tenant_id, 'owner') OR public.has_role(tenant_id, 'manager'));

CREATE POLICY "Proprietários podem ler auditoria do tenant" ON public.audit_logs FOR SELECT USING (public.has_role(tenant_id, 'owner'));

CREATE POLICY "Roles visíveis para autenticados" ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Permissions visíveis para autenticados" ON public.permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "RolePermissions visíveis para autenticados" ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Planos visíveis para todos" ON public.plans FOR SELECT USING (active = true);

-- 16. Dados Iniciais
INSERT INTO public.roles (code, name, description) VALUES
    ('owner', 'Proprietário', 'Acesso irrestrito a todas as funções, financeiro e equipe da empresa.'),
    ('admin', 'Administrador', 'Acesso quase total à loja (abaixo do Proprietário), sem exclusão da loja ou transferência de propriedade.'),
    ('manager', 'Gerente', 'Gestão operacional, supervisão de vendas, estoque, caixas e equipe.'),
    ('cashier', 'Operador de Caixa', 'Acesso ao PDV, abertura/fechamento do próprio caixa e registro de recebimentos.'),
    ('sales', 'Vendedor', 'Acesso a vendas, abertura/fechamento do próprio caixa, catálogo de produtos e clientes.'),
    ('stock', 'Estoquista', 'Gestão de entradas, saídas, conferência e inventário físico.'),
    ('financial', 'Financeiro', 'Contas a pagar, contas a receber, fluxo de caixa e relatórios fiscais.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.plans (slug, name, price, billing_interval, limits, features, active) VALUES
    ('plano_fixo_varejou', 'Plano Varejou Mensal', 29.90, 'monthly', '{"max_users": 999, "max_products": 99999}', '["pdv", "estoque", "vendas", "crediario", "financeiro", "catalogo", "equipe", "todas_as_features"]', true)
ON CONFLICT (slug) DO UPDATE SET price = 29.90, name = 'Plano Varejou Mensal';

-- ==============================================================================
-- 17. Módulo de Caixa, Cancelamento/Devolução, Troca com Crédito e Auditoria
-- (Migration aditiva e idempotente — não apaga dados existentes)
-- ==============================================================================

-- 17.1 Colunas novas em clientes e vendas (caso as tabelas já existam no Supabase)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'clients') THEN
    ALTER TABLE public.clients
      ADD COLUMN IF NOT EXISTS store_credit_balance NUMERIC(12,2) NOT NULL DEFAULT 0;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'sales') THEN
    ALTER TABLE public.sales
      ADD COLUMN IF NOT EXISTS cash_register_id UUID NULL,
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed',
      ADD COLUMN IF NOT EXISTS cancel_reason TEXT NULL,
      ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ NULL,
      ADD COLUMN IF NOT EXISTS canceled_by UUID NULL,
      ADD COLUMN IF NOT EXISTS store_credit_used NUMERIC(12,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS returned_total NUMERIC(12,2) NOT NULL DEFAULT 0;
  END IF;
END $$;

-- 17.2 Tabela: cash_registers (Aberturas e fechamentos de caixa por loja)
CREATE TABLE IF NOT EXISTS public.cash_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  opened_by_user_id UUID NOT NULL,
  opened_by_name TEXT NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  initial_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_by_user_id UUID NULL,
  closed_by_name TEXT NULL,
  closed_at TIMESTAMPTZ NULL,
  expected_cash NUMERIC(12,2) NULL,
  counted_amount NUMERIC(12,2) NULL,
  difference NUMERIC(12,2) NULL,
  closing_notes TEXT NULL,
  totals_by_payment JSONB NOT NULL DEFAULT '{}'::jsonb,
  reopened_by_name TEXT NULL,
  reopened_at TIMESTAMPTZ NULL,
  reopen_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_registers_tenant_status
  ON public.cash_registers(tenant_id, status, opened_at DESC);

-- 17.3 Tabela: cash_movements (Abertura, vendas dinheiro, suprimento, sangria, estorno/ajuste)
CREATE TABLE IF NOT EXISTS public.cash_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cash_register_id UUID NOT NULL REFERENCES public.cash_registers(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('opening', 'sale_cash', 'suprimento', 'sangria', 'refund_cash', 'adjustment_refund', 'closing', 'reopen')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  sale_id TEXT NULL,
  sale_code TEXT NULL,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_movements_register
  ON public.cash_movements(cash_register_id, created_at DESC);

-- 17.4 Tabela: sale_returns (Cancelamentos, devoluções e trocas)
CREATE TABLE IF NOT EXISTS public.sale_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id TEXT NOT NULL,
  sale_code TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('return', 'exchange_credit', 'cancel')),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  refund_method TEXT NOT NULL CHECK (refund_method IN ('dinheiro', 'credito_cliente', 'abatimento_crediario', 'estorno_outro')),
  cash_register_id UUID NULL REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  adjusted_on_open_register BOOLEAN NOT NULL DEFAULT false,
  client_id TEXT NULL,
  user_id UUID NULL,
  user_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sale_returns_tenant
  ON public.sale_returns(tenant_id, created_at DESC);

-- 17.5 Tabela: client_credits (Extrato de crédito de troca dos clientes)
CREATE TABLE IF NOT EXISTS public.client_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('issue', 'use')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL,
  sale_id TEXT NULL,
  return_id UUID NULL REFERENCES public.sale_returns(id) ON DELETE SET NULL,
  user_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_credits_tenant_client
  ON public.client_credits(tenant_id, client_id, created_at DESC);

-- 17.6 RLS por loja (tenant_id)
ALTER TABLE public.cash_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_credits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Leitura de caixas por permissão" ON public.cash_registers;
CREATE POLICY "Leitura de caixas por permissão" ON public.cash_registers FOR SELECT USING (
  public.is_tenant_member(tenant_id) AND (
    opened_by_user_id = auth.uid()
    OR public.has_role(tenant_id, 'owner')
    OR public.has_role(tenant_id, 'admin')
    OR public.has_role(tenant_id, 'manager')
  )
);

DROP POLICY IF EXISTS "Abertura de caixa por membro ativo" ON public.cash_registers;
CREATE POLICY "Abertura de caixa por membro ativo" ON public.cash_registers FOR INSERT
  WITH CHECK (public.is_tenant_member(tenant_id) AND opened_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Fechamento ou reabertura de caixa" ON public.cash_registers;
CREATE POLICY "Fechamento ou reabertura de caixa" ON public.cash_registers FOR UPDATE USING (
  public.is_tenant_member(tenant_id) AND (
    (status = 'open' AND opened_by_user_id = auth.uid())
    OR public.has_role(tenant_id, 'owner')
    OR public.has_role(tenant_id, 'admin')
    OR public.has_role(tenant_id, 'manager')
  )
);

DROP POLICY IF EXISTS "Membros podem ver movimentações de caixa permitidas" ON public.cash_movements;
CREATE POLICY "Membros podem ver movimentações de caixa permitidas" ON public.cash_movements FOR SELECT USING (
  public.is_tenant_member(tenant_id) AND (
    user_id = auth.uid()
    OR public.has_role(tenant_id, 'owner')
    OR public.has_role(tenant_id, 'admin')
    OR public.has_role(tenant_id, 'manager')
  )
);

DROP POLICY IF EXISTS "Membros podem inserir movimentações no próprio caixa ou gerência" ON public.cash_movements;
CREATE POLICY "Membros podem inserir movimentações no próprio caixa ou gerência" ON public.cash_movements FOR INSERT
  WITH CHECK (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Membros podem ver devoluções da loja" ON public.sale_returns;
CREATE POLICY "Membros podem ver devoluções da loja" ON public.sale_returns FOR SELECT
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Membros podem registrar devoluções na loja" ON public.sale_returns;
CREATE POLICY "Membros podem registrar devoluções na loja" ON public.sale_returns FOR INSERT
  WITH CHECK (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Membros podem ver créditos de cliente da loja" ON public.client_credits;
CREATE POLICY "Membros podem ver créditos de cliente da loja" ON public.client_credits FOR SELECT
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Membros podem lançar créditos de cliente da loja" ON public.client_credits;
CREATE POLICY "Membros podem lançar créditos de cliente da loja" ON public.client_credits FOR INSERT
  WITH CHECK (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Proprietários podem ler auditoria do tenant" ON public.audit_logs;
CREATE POLICY "Gestores podem ler auditoria do tenant" ON public.audit_logs FOR SELECT USING (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'admin')
  OR public.has_role(tenant_id, 'manager')
);

DROP POLICY IF EXISTS "Membros podem gravar auditoria do tenant" ON public.audit_logs;
CREATE POLICY "Membros podem gravar auditoria do tenant" ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_tenant_member(tenant_id));

-- ==============================================================================
-- 18. MÓDULO FINANCEIRO (ADITIVO / IDEMPOTENTE — NÃO APAGA DADOS EXISTENTES)
-- Contas a Pagar, Categorias Editáveis, Recebíveis Manuais, Taxas Cartão/Pix
-- ==============================================================================

-- 18.1 Colunas de taxas e liquidação prevista em vendas
ALTER TABLE IF EXISTS public.sales
  ADD COLUMN IF NOT EXISTS installments integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS fee_percent numeric(6,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_amount numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS expected_settlement_date date;

-- 18.2 Categorias editáveis de Contas a Pagar
CREATE TABLE IF NOT EXISTS public.payable_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

-- 18.3 Contas a Pagar (Despesas)
CREATE TABLE IF NOT EXISTS public.accounts_payable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  description text NOT NULL,
  category text NOT NULL,
  supplier text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  due_date date NOT NULL,
  recurrence text NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'monthly')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  paid_date date,
  paid_at timestamptz,
  paid_method text,
  notes text,
  created_by_user_id uuid REFERENCES auth.users(id),
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_accounts_payable_tenant_due ON public.accounts_payable(tenant_id, due_date);
CREATE INDEX IF NOT EXISTS idx_accounts_payable_tenant_status ON public.accounts_payable(tenant_id, status);

-- 18.4 Recebíveis Manuais (ex.: venda fora do PDV)
CREATE TABLE IF NOT EXISTS public.manual_receivables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  description text NOT NULL,
  origin text NOT NULL DEFAULT 'Venda fora do PDV',
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  received_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  created_by_user_id uuid REFERENCES auth.users(id),
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manual_receivables_tenant_due ON public.manual_receivables(tenant_id, due_date);

CREATE TABLE IF NOT EXISTS public.manual_receivable_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  receivable_id uuid NOT NULL REFERENCES public.manual_receivables(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  paid_date date NOT NULL DEFAULT CURRENT_DATE,
  method text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 18.5 Taxas de Cartão / Pix e Prazo de Recebimento por Loja
CREATE TABLE IF NOT EXISTS public.payment_fee_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  rule_id text NOT NULL CHECK (rule_id IN ('debito', 'credito_vista', 'credito_parcelado', 'pix')),
  label text NOT NULL,
  fee_percent numeric(6,2) NOT NULL DEFAULT 0 CHECK (fee_percent >= 0),
  settlement_days integer NOT NULL DEFAULT 0 CHECK (settlement_days >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, rule_id)
);

-- 18.6 RLS por loja — Financeiro restrito a owner, manager e financial
ALTER TABLE public.payable_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts_payable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_receivables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_receivable_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_fee_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso financeiro categorias" ON public.payable_categories;
CREATE POLICY "Acesso financeiro categorias" ON public.payable_categories FOR ALL USING (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
) WITH CHECK (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
);

DROP POLICY IF EXISTS "Acesso financeiro contas a pagar" ON public.accounts_payable;
CREATE POLICY "Acesso financeiro contas a pagar" ON public.accounts_payable FOR ALL USING (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
) WITH CHECK (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
);

DROP POLICY IF EXISTS "Acesso financeiro recebíveis manuais" ON public.manual_receivables;
CREATE POLICY "Acesso financeiro recebíveis manuais" ON public.manual_receivables FOR ALL USING (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
) WITH CHECK (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
);

DROP POLICY IF EXISTS "Acesso financeiro baixas recebíveis manuais" ON public.manual_receivable_payments;
CREATE POLICY "Acesso financeiro baixas recebíveis manuais" ON public.manual_receivable_payments FOR ALL USING (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
) WITH CHECK (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
);

DROP POLICY IF EXISTS "Leitura taxas por membros da loja" ON public.payment_fee_settings;
CREATE POLICY "Leitura taxas por membros da loja" ON public.payment_fee_settings FOR SELECT
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Gestão taxas por financeiro" ON public.payment_fee_settings;
CREATE POLICY "Gestão taxas por financeiro" ON public.payment_fee_settings FOR ALL USING (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
) WITH CHECK (
  public.has_role(tenant_id, 'owner')
  OR public.has_role(tenant_id, 'manager')
  OR public.has_role(tenant_id, 'financial')
);
`;
