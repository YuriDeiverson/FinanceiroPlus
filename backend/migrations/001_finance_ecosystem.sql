-- Financeiro Plus v2. Apply with the database owner in Supabase SQL Editor.
-- Fresh start as requested: existing legacy tables are not read or imported.
BEGIN;

CREATE TABLE IF NOT EXISTS finance_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100), amount numeric(14,2) NOT NULL CHECK(amount > 0),
  kind text NOT NULL DEFAULT 'regular' CHECK(kind IN ('regular','card')), color text NOT NULL DEFAULT '#7164ed',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100), bank text NOT NULL DEFAULT '',
  credit_limit numeric(14,2) NOT NULL CHECK(credit_limit > 0), closing_day int NOT NULL CHECK(closing_day BETWEEN 1 AND 31),
  due_day int NOT NULL CHECK(due_day BETWEEN 1 AND 31), budget_id uuid REFERENCES finance_budgets(id) ON DELETE RESTRICT,
  color text NOT NULL DEFAULT '#7164ed', active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100), target numeric(14,2) CHECK(target > 0), deadline date,
  saved numeric(14,2) NOT NULL DEFAULT 0 CHECK(saved >= 0), automatic_key text,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(dashboard_id, automatic_key)
);
CREATE TABLE IF NOT EXISTS finance_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100), amount numeric(14,2) NOT NULL CHECK(amount > 0),
  billing_day int NOT NULL CHECK(billing_day BETWEEN 1 AND 31), method text NOT NULL CHECK(method IN ('PIX','credit')),
  card_id uuid REFERENCES finance_cards(id) ON DELETE RESTRICT, budget_id uuid REFERENCES finance_budgets(id) ON DELETE RESTRICT,
  category text NOT NULL DEFAULT 'Assinaturas', start_month date NOT NULL, end_month date, active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(method <> 'credit' OR card_id IS NOT NULL),
  CHECK(end_month IS NULL OR end_month >= start_month)
);
CREATE TABLE IF NOT EXISTS finance_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 255), amount numeric(14,2) NOT NULL CHECK(amount > 0),
  type text NOT NULL CHECK(type IN ('income','expense')), category text NOT NULL DEFAULT 'Outros', date date NOT NULL,
  method text NOT NULL DEFAULT 'PIX' CHECK(method IN ('PIX','debit','credit','cash')),
  card_id uuid REFERENCES finance_cards(id) ON DELETE RESTRICT, budget_id uuid REFERENCES finance_budgets(id) ON DELETE RESTRICT,
  installments int NOT NULL DEFAULT 1 CHECK(installments BETWEEN 1 AND 120), first_due_date date,
  income_available numeric(14,2) NOT NULL DEFAULT 0 CHECK(income_available >= 0 AND income_available <= amount),
  received boolean NOT NULL DEFAULT true, reserve_goal_id uuid REFERENCES finance_goals(id) ON DELETE RESTRICT,
  subscription_id uuid REFERENCES finance_subscriptions(id) ON DELETE RESTRICT, occurrence_month date,
  legacy_id uuid UNIQUE, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(method <> 'credit' OR (card_id IS NOT NULL AND type='expense')),
  UNIQUE(subscription_id, occurrence_month)
);
CREATE TABLE IF NOT EXISTS finance_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  entry_id uuid NOT NULL REFERENCES finance_entries(id) ON DELETE RESTRICT, installment int NOT NULL CHECK(installment > 0),
  due_date date NOT NULL, amount numeric(14,2) NOT NULL CHECK(amount > 0), paid_amount numeric(14,2) NOT NULL DEFAULT 0,
  CHECK(paid_amount BETWEEN 0 AND amount), UNIQUE(entry_id, installment)
);
CREATE TABLE IF NOT EXISTS finance_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  card_id uuid REFERENCES finance_cards(id) ON DELETE RESTRICT, amount numeric(14,2) NOT NULL CHECK(amount > 0),
  paid_on date NOT NULL, kind text NOT NULL CHECK(kind IN ('invoice','expense')), created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_allocations (
  payment_id uuid NOT NULL REFERENCES finance_payments(id) ON DELETE RESTRICT,
  charge_id uuid NOT NULL REFERENCES finance_charges(id) ON DELETE RESTRICT,
  amount numeric(14,2) NOT NULL CHECK(amount > 0), PRIMARY KEY(payment_id,charge_id)
);
CREATE TABLE IF NOT EXISTS finance_commands (
  dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE, request_id uuid NOT NULL,
  actor_id uuid NOT NULL, action text NOT NULL, payload jsonb NOT NULL, result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(dashboard_id, request_id)
);
CREATE TABLE IF NOT EXISTS finance_reserve_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  entry_id uuid REFERENCES finance_entries(id) ON DELETE RESTRICT, goal_id uuid REFERENCES finance_goals(id) ON DELETE RESTRICT,
  amount numeric(14,2) NOT NULL, kind text NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS finance_entries_dashboard ON finance_entries(dashboard_id,date);
CREATE INDEX IF NOT EXISTS finance_charges_dashboard ON finance_charges(dashboard_id,due_date);
CREATE INDEX IF NOT EXISTS finance_payments_dashboard ON finance_payments(dashboard_id,paid_on);
CREATE INDEX IF NOT EXISTS finance_cards_dashboard ON finance_cards(dashboard_id);
CREATE INDEX IF NOT EXISTS finance_subscriptions_dashboard ON finance_subscriptions(dashboard_id);

CREATE OR REPLACE FUNCTION finance_assert_access(p_user uuid, p_dashboard uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM user_dashboards WHERE user_id=p_user AND dashboard_id=p_dashboard)
    AND NOT EXISTS(SELECT 1 FROM dashboards WHERE id=p_dashboard AND created_by=p_user) THEN
    RAISE EXCEPTION 'Você não tem acesso a este painel.' USING ERRCODE='42501';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION finance_day(p_month date,p_day int) RETURNS date
LANGUAGE sql IMMUTABLE AS $$
  SELECT date_trunc('month',p_month)::date + (least(p_day, extract(day FROM (date_trunc('month',p_month)+interval '1 month - 1 day'))::int)-1)
$$;

CREATE OR REPLACE FUNCTION finance_invoice_due(p_purchase date,p_closing int,p_due int) RETURNS date
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE close_date date; result date;
BEGIN
  close_date := finance_day(p_purchase,p_closing);
  IF p_purchase >= close_date THEN close_date := finance_day((date_trunc('month',p_purchase)+interval '1 month')::date,p_closing); END IF;
  result := finance_day(close_date,p_due);
  IF result <= close_date THEN result := finance_day((date_trunc('month',close_date)+interval '1 month')::date,p_due); END IF;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION finance_build_charges(p_entry uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE e finance_entries; i int; first_due date; part numeric; c finance_cards;
BEGIN
  SELECT * INTO STRICT e FROM finance_entries WHERE id=p_entry;
  IF e.type<>'expense' THEN RETURN; END IF;
  first_due := coalesce(e.first_due_date,e.date);
  IF e.method='credit' THEN
    SELECT * INTO STRICT c FROM finance_cards WHERE id=e.card_id AND dashboard_id=e.dashboard_id;
    first_due := finance_invoice_due(e.date,c.closing_day,c.due_day);
  END IF;
  IF round(e.amount*100) < e.installments THEN RAISE EXCEPTION 'O valor não comporta essa quantidade de parcelas.'; END IF;
  UPDATE finance_entries SET first_due_date=first_due WHERE id=e.id;
  part := trunc(e.amount/e.installments,2);
  FOR i IN 1..e.installments LOOP
    INSERT INTO finance_charges(dashboard_id,entry_id,installment,due_date,amount)
    VALUES(e.dashboard_id,e.id,i,finance_day((date_trunc('month',first_due)+(i-1)*interval '1 month')::date,CASE WHEN e.method='credit' THEN c.due_day ELSE extract(day FROM first_due)::int END),
      CASE WHEN i=e.installments THEN e.amount-part*(i-1) ELSE part END)
    ON CONFLICT(entry_id,installment) DO NOTHING;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION finance_sync_subscriptions(p_dashboard uuid,p_actor uuid,p_today date DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s finance_subscriptions; m date; occurrence date; entry_id uuid; chosen_budget uuid;
BEGIN
  FOR s IN SELECT * FROM finance_subscriptions WHERE dashboard_id=p_dashboard AND active LOOP
    FOR m IN SELECT generate_series(date_trunc('month',s.start_month),least(date_trunc('month',p_today),coalesce(date_trunc('month',s.end_month),date_trunc('month',p_today))),interval '1 month')::date LOOP
      occurrence := finance_day(m,s.billing_day);
      chosen_budget:=s.budget_id;
      IF s.method='credit' THEN SELECT coalesce(budget_id,s.budget_id) INTO chosen_budget FROM finance_cards WHERE id=s.card_id; END IF;
      INSERT INTO finance_entries(dashboard_id,description,amount,type,category,date,method,card_id,budget_id,subscription_id,occurrence_month,created_by)
        VALUES(p_dashboard,s.name,s.amount,'expense',s.category,occurrence,s.method,CASE WHEN s.method='credit' THEN s.card_id ELSE null END,chosen_budget,s.id,m,p_actor)
        ON CONFLICT(subscription_id,occurrence_month) DO NOTHING RETURNING id INTO entry_id;
      IF entry_id IS NOT NULL THEN PERFORM finance_build_charges(entry_id); END IF;
    END LOOP;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION finance_snapshot(p_user uuid,p_dashboard uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
  PERFORM finance_assert_access(p_user,p_dashboard);
  PERFORM pg_advisory_xact_lock(hashtext('finance:'||p_dashboard::text));
  PERFORM finance_sync_subscriptions(p_dashboard,p_user);
  SELECT jsonb_build_object(
    'version',2,'today',(now() AT TIME ZONE 'America/Sao_Paulo')::date,
    'cards',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY created_at) FROM finance_cards c WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'budgets',coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY created_at) FROM finance_budgets b WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'goals',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY created_at) FROM finance_goals g WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'entries',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY date DESC,created_at DESC) FROM finance_entries e WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'charges',coalesce((SELECT jsonb_agg(to_jsonb(ch) ORDER BY due_date,installment) FROM finance_charges ch WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'payments',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY paid_on DESC,created_at DESC) FROM finance_payments p WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'allocations',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM finance_allocations a JOIN finance_payments p ON p.id=a.payment_id WHERE p.dashboard_id=p_dashboard),'[]'::jsonb),
    'subscriptions',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY created_at) FROM finance_subscriptions s WHERE dashboard_id=p_dashboard),'[]'::jsonb),
    'legacy','[]'::jsonb
  ) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION finance_execute(p_user uuid,p_dashboard uuid,p_action text,p_payload jsonb,p_request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  prior finance_commands; item_id uuid; card finance_cards; entry finance_entries; charge finance_charges;
  goal finance_goals; sub finance_subscriptions; budget finance_budgets;
  value numeric(14,2); left_to_pay numeric(14,2); allocated numeric(14,2); available numeric(14,2);
  result jsonb; payment_id uuid; chosen_budget uuid; chosen_card uuid; chosen_goal uuid;
  v_method text; category text; entry_type text; entry_date date; paid_date date; month_end date;
  total int; old_row jsonb; first_due date; legacy_uuid uuid; initial_paid numeric(14,2);
  today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM finance_assert_access(p_user,p_dashboard);
  IF p_request IS NULL THEN RAISE EXCEPTION 'Identificador do pedido obrigatório.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('finance:'||p_dashboard::text));
  SELECT * INTO prior FROM finance_commands WHERE dashboard_id=p_dashboard AND request_id=p_request;
  IF FOUND THEN
    IF prior.action<>p_action OR prior.payload<>p_payload OR prior.actor_id<>p_user THEN RAISE EXCEPTION 'Identificador reutilizado com outro conteúdo.'; END IF;
    RETURN prior.result;
  END IF;
  item_id:=nullif(p_payload->>'id','')::uuid;
  chosen_budget:=nullif(p_payload->>'budget_id','')::uuid;
  chosen_card:=nullif(p_payload->>'card_id','')::uuid;
  IF chosen_budget IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance_budgets WHERE id=chosen_budget AND dashboard_id=p_dashboard) THEN RAISE EXCEPTION 'Orçamento inválido para este painel.'; END IF;
  IF chosen_card IS NOT NULL THEN
    SELECT * INTO card FROM finance_cards WHERE id=chosen_card AND dashboard_id=p_dashboard AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cartão inválido para este painel.'; END IF;
  END IF;

  CASE p_action
  WHEN 'save_budget' THEN
    value:=(p_payload->>'amount')::numeric;
    IF item_id IS NOT NULL AND coalesce(p_payload->>'kind','regular')<>'card' AND EXISTS(SELECT 1 FROM finance_cards WHERE budget_id=item_id) THEN RAISE EXCEPTION 'Desvincule os cartões antes de mudar a aplicação deste orçamento.'; END IF;
    IF item_id IS NULL THEN
      INSERT INTO finance_budgets(dashboard_id,name,amount,kind,color) VALUES(p_dashboard,trim(p_payload->>'name'),value,coalesce(p_payload->>'kind','regular'),coalesce(p_payload->>'color','#7164ed')) RETURNING id INTO item_id;
    ELSE
      UPDATE finance_budgets SET name=trim(p_payload->>'name'),amount=value,kind=coalesce(p_payload->>'kind','regular'),color=coalesce(p_payload->>'color','#7164ed') WHERE id=item_id AND dashboard_id=p_dashboard;
      IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado.'; END IF;
    END IF;
  WHEN 'save_card' THEN
    IF chosen_budget IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance_budgets WHERE id=chosen_budget AND kind='card') THEN RAISE EXCEPTION 'Selecione um orçamento para cartões.'; END IF;
    IF item_id IS NULL THEN
      INSERT INTO finance_cards(dashboard_id,name,bank,credit_limit,closing_day,due_day,budget_id,color) VALUES(p_dashboard,trim(p_payload->>'name'),coalesce(p_payload->>'bank',''),(p_payload->>'credit_limit')::numeric,(p_payload->>'closing_day')::int,(p_payload->>'due_day')::int,chosen_budget,coalesce(p_payload->>'color','#7164ed')) RETURNING id INTO item_id;
    ELSE
      UPDATE finance_cards SET name=trim(p_payload->>'name'),bank=coalesce(p_payload->>'bank',''),credit_limit=(p_payload->>'credit_limit')::numeric,closing_day=(p_payload->>'closing_day')::int,due_day=(p_payload->>'due_day')::int,budget_id=chosen_budget,color=coalesce(p_payload->>'color','#7164ed') WHERE id=item_id AND dashboard_id=p_dashboard;
      IF NOT FOUND THEN RAISE EXCEPTION 'Cartão não encontrado.'; END IF;
    END IF;
  WHEN 'save_goal' THEN
    IF item_id IS NULL THEN
      INSERT INTO finance_goals(dashboard_id,name,target,deadline) VALUES(p_dashboard,trim(p_payload->>'name'),nullif(p_payload->>'target','')::numeric,nullif(p_payload->>'deadline','')::date) RETURNING id INTO item_id;
    ELSE
      UPDATE finance_goals SET name=trim(p_payload->>'name'),target=nullif(p_payload->>'target','')::numeric,deadline=nullif(p_payload->>'deadline','')::date WHERE id=item_id AND dashboard_id=p_dashboard;
      IF NOT FOUND THEN RAISE EXCEPTION 'Meta não encontrada.'; END IF;
    END IF;
  WHEN 'goal_move' THEN
    value:=(p_payload->>'amount')::numeric;
    SELECT * INTO goal FROM finance_goals WHERE id=item_id AND dashboard_id=p_dashboard FOR UPDATE;
    IF NOT FOUND OR value IS NULL OR value=0 THEN RAISE EXCEPTION 'Movimentação inválida.'; END IF;
    SELECT coalesce((SELECT sum(income_available) FROM finance_entries WHERE dashboard_id=p_dashboard AND type='income' AND received AND date<=today),0)
      -coalesce((SELECT sum(amount) FROM finance_payments WHERE dashboard_id=p_dashboard AND paid_on<=today),0)
      -coalesce((SELECT sum(saved) FROM finance_goals WHERE dashboard_id=p_dashboard),0) INTO available;
    IF value>available AND value>0 THEN RAISE EXCEPTION 'Saldo disponível insuficiente para reservar esse valor.'; END IF;
    IF goal.saved+value<0 THEN RAISE EXCEPTION 'Resgate maior que os aportes manuais. Libere receitas reservadas pela tela Receitas.'; END IF;
    UPDATE finance_goals SET saved=saved+value WHERE id=item_id;
    INSERT INTO finance_reserve_events(dashboard_id,goal_id,amount,kind,created_by) VALUES(p_dashboard,item_id,value,'goal_transfer',p_user);
  WHEN 'save_subscription' THEN
    v_method:=coalesce(p_payload->>'method','credit');
    IF v_method='credit' AND chosen_card IS NULL THEN RAISE EXCEPTION 'Selecione o cartão da assinatura.'; END IF;
    IF nullif(p_payload->>'start_month','')::date < (date_trunc('month',today)-interval '10 years')::date THEN RAISE EXCEPTION 'Escolha um início dentro dos últimos dez anos.'; END IF;
    IF item_id IS NULL THEN
      INSERT INTO finance_subscriptions(dashboard_id,name,amount,billing_day,method,card_id,budget_id,category,start_month,end_month,active)
      VALUES(p_dashboard,trim(p_payload->>'name'),(p_payload->>'amount')::numeric,(p_payload->>'billing_day')::int,v_method,CASE WHEN v_method='credit' THEN chosen_card ELSE null END,chosen_budget,coalesce(nullif(p_payload->>'category',''),'Assinaturas'),date_trunc('month',(p_payload->>'start_month')::date)::date,nullif(p_payload->>'end_month','')::date,coalesce((p_payload->>'active')::boolean,true)) RETURNING id INTO item_id;
    ELSE
      UPDATE finance_subscriptions SET name=trim(p_payload->>'name'),amount=(p_payload->>'amount')::numeric,billing_day=(p_payload->>'billing_day')::int,method=v_method,card_id=CASE WHEN v_method='credit' THEN chosen_card ELSE null END,budget_id=chosen_budget,category=coalesce(nullif(p_payload->>'category',''),'Assinaturas'),start_month=date_trunc('month',(p_payload->>'start_month')::date)::date,end_month=nullif(p_payload->>'end_month','')::date,active=coalesce((p_payload->>'active')::boolean,true) WHERE id=item_id AND dashboard_id=p_dashboard;
      IF NOT FOUND THEN RAISE EXCEPTION 'Assinatura não encontrada.'; END IF;
      -- Existing occurrences are immutable history. Changes apply to new months.
    END IF;
    PERFORM finance_sync_subscriptions(p_dashboard,p_user,today);
  WHEN 'add_entry' THEN
    entry_type:=p_payload->>'type'; value:=(p_payload->>'amount')::numeric;
    v_method:=coalesce(p_payload->>'method','PIX'); category:=coalesce(nullif(trim(p_payload->>'category'),''),'Outros');
    entry_date:=(p_payload->>'date')::date; total:=coalesce((p_payload->>'installments')::int,1);
    first_due:=coalesce(nullif(p_payload->>'first_due_date','')::date,entry_date);
    IF value IS NULL OR value<=0 OR total NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Informe um valor positivo e entre 1 e 120 parcelas.'; END IF;
    IF entry_type NOT IN ('income','expense') THEN RAISE EXCEPTION 'Tipo de lançamento inválido.'; END IF;
    IF entry_type='income' THEN v_method:='PIX'; total:=1; END IF;
    IF v_method='credit' THEN
      IF chosen_card IS NULL THEN RAISE EXCEPTION 'Selecione o cartão.'; END IF;
      chosen_budget:=coalesce(card.budget_id,chosen_budget);
    ELSE chosen_card:=null; END IF;
    IF chosen_budget IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance_budgets WHERE id=chosen_budget AND dashboard_id=p_dashboard) THEN RAISE EXCEPTION 'Orçamento inválido.'; END IF;
    chosen_goal:=nullif(p_payload->>'reserve_goal_id','')::uuid;
    IF chosen_goal IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance_goals WHERE id=chosen_goal AND dashboard_id=p_dashboard) THEN RAISE EXCEPTION 'Meta inválida.'; END IF;
    IF entry_type='income' AND category='Investimentos' AND chosen_goal IS NULL THEN
      INSERT INTO finance_goals(dashboard_id,name,automatic_key) VALUES(p_dashboard,'Investimentos','investments') ON CONFLICT(dashboard_id,automatic_key) DO NOTHING;
      SELECT id INTO chosen_goal FROM finance_goals WHERE dashboard_id=p_dashboard AND automatic_key='investments';
    END IF;
    legacy_uuid:=null;
    INSERT INTO finance_entries(dashboard_id,description,amount,type,category,date,method,card_id,budget_id,installments,first_due_date,income_available,received,reserve_goal_id,legacy_id,created_by)
      VALUES(p_dashboard,trim(p_payload->>'description'),value,entry_type,category,entry_date,v_method,chosen_card,chosen_budget,total,first_due,
        CASE WHEN entry_type='income' AND category='Salário' THEN value ELSE 0 END,
        coalesce((p_payload->>'received')::boolean,true),chosen_goal,legacy_uuid,p_user) RETURNING id INTO item_id;
    PERFORM finance_build_charges(item_id);
    IF entry_type='expense' AND v_method<>'credit' AND total=1 AND coalesce((p_payload->>'paid')::boolean,false) THEN
      IF entry_date>today THEN RAISE EXCEPTION 'Um lançamento futuro não pode ser marcado como pago hoje.'; END IF;
      INSERT INTO finance_payments(dashboard_id,amount,paid_on,kind,created_by) VALUES(p_dashboard,value,entry_date,'expense',p_user) RETURNING id INTO payment_id;
      UPDATE finance_charges SET paid_amount=amount WHERE entry_id=item_id RETURNING id INTO chosen_goal;
      INSERT INTO finance_allocations(payment_id,charge_id,amount) VALUES(payment_id,chosen_goal,value);
    END IF;
  WHEN 'release_income' THEN
    value:=(p_payload->>'amount')::numeric;
    SELECT * INTO entry FROM finance_entries WHERE id=item_id AND dashboard_id=p_dashboard AND type='income' FOR UPDATE;
    IF NOT FOUND OR NOT entry.received OR entry.date>today OR value IS NULL OR value<=0 OR value>entry.amount-entry.income_available THEN RAISE EXCEPTION 'Valor indisponível para liberação.'; END IF;
    UPDATE finance_entries SET income_available=income_available+value WHERE id=item_id;
    INSERT INTO finance_reserve_events(dashboard_id,entry_id,amount,kind,created_by) VALUES(p_dashboard,item_id,value,'release_income',p_user);
  WHEN 'receive_income' THEN
    UPDATE finance_entries SET received=true WHERE id=item_id AND dashboard_id=p_dashboard AND type='income' AND date<=today;
    IF NOT FOUND THEN RAISE EXCEPTION 'Receita não encontrada ou ainda futura.'; END IF;
  WHEN 'pay_invoice', 'pay_charge' THEN
    value:=(p_payload->>'amount')::numeric; paid_date:=coalesce(nullif(p_payload->>'paid_on','')::date,today);
    IF value IS NULL OR value<=0 OR paid_date>today THEN RAISE EXCEPTION 'Informe um pagamento positivo até a data de hoje.'; END IF;
    IF p_action='pay_invoice' THEN
      IF chosen_card IS NULL THEN RAISE EXCEPTION 'Cartão inválido.'; END IF;
      month_end:=(date_trunc('month',(p_payload->>'invoice_month')::date)+interval '1 month - 1 day')::date;
      IF month_end IS NULL THEN RAISE EXCEPTION 'Mês da fatura obrigatório.'; END IF;
      SELECT coalesce(sum(ch.amount-ch.paid_amount),0) INTO available FROM finance_charges ch JOIN finance_entries e ON e.id=ch.entry_id
        WHERE ch.dashboard_id=p_dashboard AND e.card_id=chosen_card AND e.method='credit' AND ch.due_date<=month_end AND e.date<=paid_date;
    ELSE
      SELECT ch.* INTO charge FROM finance_charges ch JOIN finance_entries e ON e.id=ch.entry_id
        WHERE ch.id=item_id AND ch.dashboard_id=p_dashboard AND e.method<>'credit' AND e.date<=paid_date;
      IF NOT FOUND THEN RAISE EXCEPTION 'Parcela não encontrada. Despesas no cartão são pagas pela fatura.'; END IF;
      available:=charge.amount-charge.paid_amount; chosen_card:=null;
    END IF;
    IF value>available THEN RAISE EXCEPTION 'Pagamento maior que o saldo pendente (%).',available; END IF;
    INSERT INTO finance_payments(dashboard_id,card_id,amount,paid_on,kind,created_by) VALUES(p_dashboard,chosen_card,value,paid_date,CASE WHEN p_action='pay_invoice' THEN 'invoice' ELSE 'expense' END,p_user) RETURNING id INTO payment_id;
    left_to_pay:=value;
    FOR charge IN SELECT ch.* FROM finance_charges ch JOIN finance_entries e ON e.id=ch.entry_id
      WHERE ch.dashboard_id=p_dashboard AND ch.paid_amount<ch.amount AND e.date<=paid_date
        AND ((p_action='pay_invoice' AND e.card_id=chosen_card AND e.method='credit' AND ch.due_date<=month_end) OR (p_action='pay_charge' AND ch.id=item_id))
      ORDER BY ch.due_date,e.date,e.created_at,ch.installment,ch.id FOR UPDATE OF ch LOOP
      EXIT WHEN left_to_pay<=0;
      allocated:=least(left_to_pay,charge.amount-charge.paid_amount);
      UPDATE finance_charges SET paid_amount=paid_amount+allocated WHERE id=charge.id;
      INSERT INTO finance_allocations(payment_id,charge_id,amount) VALUES(payment_id,charge.id,allocated);
      left_to_pay:=left_to_pay-allocated;
    END LOOP;
    IF left_to_pay<>0 THEN RAISE EXCEPTION 'Não foi possível alocar o pagamento integralmente.'; END IF;
    item_id:=payment_id;
  WHEN 'delete_entry' THEN
    SELECT * INTO entry FROM finance_entries WHERE id=item_id AND dashboard_id=p_dashboard;
    IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento não encontrado.'; END IF;
    IF EXISTS(SELECT 1 FROM finance_charges WHERE entry_id=item_id AND paid_amount>0) OR EXISTS(SELECT 1 FROM finance_reserve_events WHERE entry_id=item_id) THEN RAISE EXCEPTION 'Lançamentos com pagamentos ou liberações não podem ser apagados.'; END IF;
    DELETE FROM finance_charges WHERE entry_id=item_id;
    DELETE FROM finance_entries WHERE id=item_id;
  ELSE RAISE EXCEPTION 'Ação não reconhecida.';
  END CASE;
  result:=jsonb_build_object('id',item_id,'action',p_action);
  INSERT INTO finance_commands(dashboard_id,request_id,actor_id,action,payload,result) VALUES(p_dashboard,p_request,p_user,p_action,p_payload,result);
  RETURN result;
END $$;

-- New finance_* tables intentionally start empty. Authentication and dashboards
-- remain available; old financial records never enter the new balances.

DO $$ DECLARE t text; fn record; BEGIN
  FOREACH t IN ARRAY ARRAY['finance_budgets','finance_cards','finance_goals','finance_subscriptions','finance_entries','finance_charges','finance_payments','finance_allocations','finance_commands','finance_reserve_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC',t);
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM anon',t); END IF;
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM authenticated',t); END IF;
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN EXECUTE format('GRANT ALL ON TABLE %I TO service_role',t); END IF;
  END LOOP;
  FOR fn IN SELECT oid::regprocedure AS signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname LIKE 'finance_%' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon',fn.signature); END IF;
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated',fn.signature); END IF;
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',fn.signature); END IF;
  END LOOP;
END $$;
COMMIT;
