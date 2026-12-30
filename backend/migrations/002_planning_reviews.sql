-- Apply after 001_finance_ecosystem.sql. Additive, transactional and rerunnable.
BEGIN;
DO $$ BEGIN
  IF to_regprocedure('public.finance_execute_v2(uuid,uuid,text,jsonb,uuid)') IS NULL THEN ALTER FUNCTION finance_execute(uuid,uuid,text,jsonb,uuid) RENAME TO finance_execute_v2; END IF;
  IF to_regprocedure('public.finance_snapshot_v2(uuid,uuid)') IS NULL THEN ALTER FUNCTION finance_snapshot(uuid,uuid) RENAME TO finance_snapshot_v2; END IF;
END $$;

CREATE TABLE IF NOT EXISTS finance_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),kind text NOT NULL CHECK(kind IN('checking','cash','investment')),
 active boolean NOT NULL DEFAULT true,automatic_key text,opening_date date NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(dashboard_id,automatic_key)
);
CREATE TABLE IF NOT EXISTS finance_settings (
 dashboard_id uuid PRIMARY KEY REFERENCES dashboards(id) ON DELETE CASCADE,default_account uuid REFERENCES finance_accounts(id),
 next_income_date date,buffer numeric(14,2) NOT NULL DEFAULT 0 CHECK(buffer>=0),include_budget_buffer boolean NOT NULL DEFAULT true,
 preserve_goals boolean NOT NULL DEFAULT true,essential_monthly numeric(14,2) CHECK(essential_monthly>0),emergency_months numeric NOT NULL DEFAULT 6 CHECK(emergency_months BETWEEN 1 AND 36),goal_day int NOT NULL DEFAULT 5 CHECK(goal_day BETWEEN 1 AND 31)
);
CREATE TABLE IF NOT EXISTS finance_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES finance_accounts(id),date date NOT NULL,amount numeric(14,2) NOT NULL,
 available_delta numeric(14,2) NOT NULL DEFAULT 0,kind text NOT NULL,description text NOT NULL,reference_id uuid,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(account_id,kind,reference_id)
);
CREATE TABLE IF NOT EXISTS finance_income_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),amount numeric(14,2) NOT NULL CHECK(amount>0),category text NOT NULL DEFAULT 'Salário',
 day int NOT NULL CHECK(day BETWEEN 1 AND 31),start_month date NOT NULL,end_month date,reliable boolean NOT NULL DEFAULT true,active boolean NOT NULL DEFAULT true,
 account_id uuid REFERENCES finance_accounts(id),CHECK(end_month IS NULL OR end_month>=start_month)
);
CREATE TABLE IF NOT EXISTS finance_allocation_profiles (
 dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,category text NOT NULL,
 available_percent numeric NOT NULL CHECK(available_percent BETWEEN 0 AND 100),goals jsonb NOT NULL DEFAULT '[]',PRIMARY KEY(dashboard_id,category)
);
CREATE TABLE IF NOT EXISTS finance_income_allocations (
 entry_id uuid NOT NULL REFERENCES finance_entries(id),goal_id uuid NOT NULL REFERENCES finance_goals(id),amount numeric(14,2) NOT NULL CHECK(amount>=0),
 original_amount numeric(14,2) NOT NULL CHECK(original_amount>=0),PRIMARY KEY(entry_id,goal_id)
);
CREATE TABLE IF NOT EXISTS finance_budget_months (
 budget_id uuid NOT NULL REFERENCES finance_budgets(id),month date NOT NULL,amount numeric(14,2) NOT NULL CHECK(amount>0),PRIMARY KEY(budget_id,month)
);
CREATE TABLE IF NOT EXISTS finance_transfers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
 from_account uuid NOT NULL REFERENCES finance_accounts(id),to_account uuid NOT NULL REFERENCES finance_accounts(id),date date NOT NULL,
 amount numeric(14,2) NOT NULL CHECK(amount>0),kind text NOT NULL CHECK(kind IN('transfer','contribution','redemption')),
 principal numeric(14,2) NOT NULL DEFAULT 0 CHECK(principal>=0),earnings numeric(14,2) NOT NULL DEFAULT 0,
 available_delta numeric(14,2) NOT NULL DEFAULT 0,goal_id uuid REFERENCES finance_goals(id),description text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),CHECK(from_account<>to_account)
);
CREATE TABLE IF NOT EXISTS finance_refunds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,entry_id uuid NOT NULL UNIQUE REFERENCES finance_entries(id),
 amount numeric(14,2) NOT NULL CHECK(amount>0),cash_amount numeric(14,2) NOT NULL DEFAULT 0,card_credit numeric(14,2) NOT NULL DEFAULT 0,
 date date NOT NULL,reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500),created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_reversals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,payment_id uuid NOT NULL UNIQUE REFERENCES finance_payments(id),
 amount numeric(14,2) NOT NULL CHECK(amount>0),date date NOT NULL,reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 3 AND 500),created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_card_credits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,card_id uuid NOT NULL REFERENCES finance_cards(id),
 amount numeric(14,2) NOT NULL CHECK(amount>0),remaining numeric(14,2) NOT NULL CHECK(remaining>=0 AND remaining<=amount),date date NOT NULL,refund_id uuid NOT NULL REFERENCES finance_refunds(id)
);
CREATE TABLE IF NOT EXISTS finance_card_credit_uses (
 credit_id uuid NOT NULL REFERENCES finance_card_credits(id),payment_id uuid NOT NULL REFERENCES finance_payments(id),amount numeric(14,2) NOT NULL CHECK(amount>0),PRIMARY KEY(credit_id,payment_id)
);
CREATE TABLE IF NOT EXISTS finance_reconciliations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,account_id uuid NOT NULL REFERENCES finance_accounts(id),date date NOT NULL,
 expected numeric(14,2) NOT NULL,observed numeric(14,2) NOT NULL,difference numeric(14,2) NOT NULL,adjusted boolean NOT NULL,reason text NOT NULL,created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,kind text NOT NULL CHECK(kind IN('weekly','monthly')),period date NOT NULL,
 checklist jsonb NOT NULL DEFAULT '{}',notes text NOT NULL DEFAULT '',updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(dashboard_id,kind,period)
);
CREATE TABLE IF NOT EXISTS finance_periods (
 dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,month date NOT NULL,closed boolean NOT NULL DEFAULT false,revision int NOT NULL DEFAULT 0,PRIMARY KEY(dashboard_id,month)
);
CREATE TABLE IF NOT EXISTS finance_closures (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,month date NOT NULL,revision int NOT NULL,
 summary jsonb NOT NULL,notes text NOT NULL DEFAULT '',created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(dashboard_id,month,revision)
);
CREATE TABLE IF NOT EXISTS finance_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dashboard_id uuid NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,action text NOT NULL,entity_id uuid,
 reason text NOT NULL DEFAULT '',before_data jsonb,after_data jsonb,created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE finance_budgets ADD COLUMN IF NOT EXISTS essential boolean NOT NULL DEFAULT false;
ALTER TABLE finance_goals ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'general' CHECK(kind IN('general','sinking','emergency'));
ALTER TABLE finance_goals ADD COLUMN IF NOT EXISTS monthly_contribution numeric(14,2) NOT NULL DEFAULT 0 CHECK(monthly_contribution>=0);
ALTER TABLE finance_entries ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES finance_accounts(id);
ALTER TABLE finance_entries ADD COLUMN IF NOT EXISTS received_on date;
ALTER TABLE finance_entries ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;
ALTER TABLE finance_entries ADD COLUMN IF NOT EXISTS income_plan_id uuid REFERENCES finance_income_plans(id);
ALTER TABLE finance_entries ADD COLUMN IF NOT EXISTS plan_date date;
ALTER TABLE finance_entries ADD COLUMN IF NOT EXISTS linked_transfer_id uuid REFERENCES finance_transfers(id);
ALTER TABLE finance_charges ADD COLUMN IF NOT EXISTS original_amount numeric(14,2);
UPDATE finance_charges SET original_amount=amount WHERE original_amount IS NULL;
ALTER TABLE finance_charges DROP CONSTRAINT IF EXISTS finance_charges_amount_check;
ALTER TABLE finance_charges ADD CONSTRAINT finance_charges_amount_check CHECK(amount>=0);
ALTER TABLE finance_payments ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES finance_accounts(id);
ALTER TABLE finance_payments DROP CONSTRAINT IF EXISTS finance_payments_kind_check;
ALTER TABLE finance_payments ADD CONSTRAINT finance_payments_kind_check CHECK(kind IN('invoice','expense','card_credit'));
CREATE UNIQUE INDEX IF NOT EXISTS finance_plan_occurrence ON finance_entries(income_plan_id,plan_date) WHERE income_plan_id IS NOT NULL AND NOT cancelled;
CREATE INDEX IF NOT EXISTS finance_movement_account_date ON finance_movements(dashboard_id,account_id,date);
CREATE INDEX IF NOT EXISTS finance_audit_dashboard_date ON finance_audit(dashboard_id,created_at DESC);

CREATE OR REPLACE FUNCTION finance_default_account(p_dashboard uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result uuid;
BEGIN
 INSERT INTO finance_accounts(dashboard_id,name,kind,automatic_key,opening_date) VALUES(p_dashboard,'Conta principal','checking','default',(now() AT TIME ZONE 'America/Sao_Paulo')::date) ON CONFLICT(dashboard_id,automatic_key) DO NOTHING;
 SELECT id INTO result FROM finance_accounts WHERE dashboard_id=p_dashboard AND automatic_key='default';
 INSERT INTO finance_settings(dashboard_id,default_account) VALUES(p_dashboard,result) ON CONFLICT(dashboard_id) DO NOTHING;
 SELECT coalesce(default_account,result) INTO result FROM finance_settings WHERE dashboard_id=p_dashboard;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION finance_account_balance(p_account uuid,p_date date DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$ SELECT coalesce(sum(amount),0) FROM finance_movements WHERE account_id=p_account AND date<=p_date $$;

CREATE OR REPLACE FUNCTION finance_cash_account(p_dashboard uuid,p_account uuid DEFAULT null) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result uuid;
BEGIN
 result:=coalesce(p_account,nullif(current_setting('finance.account',true),'')::uuid,finance_default_account(p_dashboard));
 IF NOT EXISTS(SELECT 1 FROM finance_accounts WHERE id=result AND dashboard_id=p_dashboard AND kind<>'investment' AND active) THEN RAISE EXCEPTION 'Selecione uma conta corrente ou dinheiro deste painel. Investimentos usam aportes e resgates.'; END IF;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION finance_track_entry() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.account_id IS NULL THEN NEW.account_id:=finance_cash_account(NEW.dashboard_id); END IF;
 NEW.linked_transfer_id:=coalesce(NEW.linked_transfer_id,nullif(current_setting('finance.transfer',true),'')::uuid);
 UPDATE finance_accounts SET opening_date=least(opening_date,NEW.date) WHERE id=NEW.account_id AND automatic_key='default';
 IF NEW.type='income' AND NEW.received THEN
   NEW.received_on:=coalesce(NEW.received_on,CASE WHEN TG_OP='UPDATE' THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date ELSE NEW.date END);
   IF NEW.linked_transfer_id IS NULL THEN
    INSERT INTO finance_movements(dashboard_id,account_id,date,amount,kind,description,reference_id) VALUES(NEW.dashboard_id,NEW.account_id,NEW.received_on,NEW.amount,'income',NEW.description,NEW.id) ON CONFLICT(account_id,kind,reference_id) DO NOTHING;
   END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS finance_entry_ledger ON finance_entries;
CREATE TRIGGER finance_entry_ledger BEFORE INSERT OR UPDATE OF received,received_on ON finance_entries FOR EACH ROW EXECUTE FUNCTION finance_track_entry();

CREATE OR REPLACE FUNCTION finance_track_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.kind<>'card_credit' THEN
  NEW.account_id:=finance_cash_account(NEW.dashboard_id,NEW.account_id);
  INSERT INTO finance_movements(dashboard_id,account_id,date,amount,kind,description,reference_id) VALUES(NEW.dashboard_id,NEW.account_id,NEW.paid_on,-NEW.amount,NEW.kind,CASE WHEN NEW.kind='invoice' THEN 'Pagamento de fatura' ELSE 'Pagamento de despesa' END,NEW.id) ON CONFLICT(account_id,kind,reference_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS finance_payment_ledger ON finance_payments;
CREATE TRIGGER finance_payment_ledger BEFORE INSERT ON finance_payments FOR EACH ROW EXECUTE FUNCTION finance_track_payment();

-- Backfill bookkeeping once; no legacy financial tables are consulted.
UPDATE finance_entries SET account_id=finance_default_account(dashboard_id) WHERE account_id IS NULL;
UPDATE finance_entries SET received_on=date WHERE type='income' AND received AND received_on IS NULL;
INSERT INTO finance_movements(dashboard_id,account_id,date,amount,kind,description,reference_id)
SELECT dashboard_id,account_id,coalesce(received_on,date),amount,'income',description,id FROM finance_entries WHERE type='income' AND received AND linked_transfer_id IS NULL ON CONFLICT(account_id,kind,reference_id) DO NOTHING;
UPDATE finance_payments SET account_id=finance_default_account(dashboard_id) WHERE account_id IS NULL AND kind<>'card_credit';
INSERT INTO finance_movements(dashboard_id,account_id,date,amount,kind,description,reference_id)
SELECT dashboard_id,account_id,paid_on,-amount,kind,'Pagamento registrado',id FROM finance_payments WHERE kind<>'card_credit' ON CONFLICT(account_id,kind,reference_id) DO NOTHING;

CREATE OR REPLACE FUNCTION finance_balances(p_dashboard uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE available numeric;reserved numeric;investment numeric;today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 SELECT coalesce(sum(m.amount),0) INTO investment FROM finance_movements m JOIN finance_accounts a ON a.id=m.account_id WHERE m.dashboard_id=p_dashboard AND a.kind='investment' AND m.date<=today;
 -- Investment account balances are kept reserved. Income is always booked to a
 -- liquid account; principal transfers never become a second income or expense.
 SELECT coalesce(sum(income_available),0) INTO available FROM finance_entries WHERE dashboard_id=p_dashboard AND type='income' AND received AND NOT cancelled AND coalesce(received_on,date)<=today;
 SELECT available-coalesce(sum(amount),0) INTO available FROM finance_payments WHERE dashboard_id=p_dashboard AND kind<>'card_credit' AND paid_on<=today;
 SELECT available-coalesce(sum(saved),0) INTO available FROM finance_goals WHERE dashboard_id=p_dashboard;
 SELECT available+coalesce(sum(available_delta),0) INTO available FROM finance_movements WHERE dashboard_id=p_dashboard AND date<=today;
 SELECT coalesce(sum(amount-income_available),0) INTO reserved FROM finance_entries WHERE dashboard_id=p_dashboard AND type='income' AND received AND NOT cancelled AND coalesce(received_on,date)<=today;
 SELECT reserved+coalesce(sum(saved),0)+investment INTO reserved FROM finance_goals WHERE dashboard_id=p_dashboard;
 RETURN jsonb_build_object('available',available,'reserved',reserved,'investment_reserved',investment,'account_total',coalesce((SELECT sum(amount) FROM finance_movements WHERE dashboard_id=p_dashboard AND date<=today),0));
END $$;

CREATE OR REPLACE FUNCTION finance_assert_open(p_dashboard uuid,p_date date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM finance_periods WHERE dashboard_id=p_dashboard AND month=date_trunc('month',p_date)::date AND closed) THEN RAISE EXCEPTION 'Este mês está fechado. Reabra-o na revisão mensal, informando o motivo da correção.'; END IF;
END $$;

CREATE OR REPLACE FUNCTION finance_distribute(p_dashboard uuid,p_entry uuid,p_available numeric,p_goals jsonb,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE e finance_entries;part jsonb;total numeric:=0;goal_id uuid;part_amount numeric;old_available numeric;
BEGIN
 SELECT * INTO e FROM finance_entries WHERE id=p_entry AND dashboard_id=p_dashboard AND type='income' AND NOT cancelled FOR UPDATE;
 IF NOT FOUND OR p_available IS NULL OR p_available<0 OR p_available>e.amount OR jsonb_typeof(p_goals)<>'array' THEN RAISE EXCEPTION 'Distribuição inválida para esta receita.'; END IF;
 IF jsonb_array_length(p_goals)>30 THEN RAISE EXCEPTION 'Distribuição com metas demais.'; END IF;
 FOR part IN SELECT * FROM jsonb_array_elements(p_goals) LOOP
  goal_id:=(part->>'goal_id')::uuid;part_amount:=(part->>'amount')::numeric;
  IF part_amount IS NULL OR part_amount<0 OR NOT EXISTS(SELECT 1 FROM finance_goals WHERE id=goal_id AND dashboard_id=p_dashboard) THEN RAISE EXCEPTION 'Meta ou valor inválido na distribuição.'; END IF;
  total:=total+round(part_amount,2);
 END LOOP;
 IF total+p_available>e.amount THEN RAISE EXCEPTION 'A distribuição ultrapassa o valor da receita.'; END IF;
 IF e.received AND coalesce(e.received_on,e.date)<=(now() AT TIME ZONE 'America/Sao_Paulo')::date AND p_available<e.income_available AND (finance_balances(p_dashboard)->>'available')::numeric<e.income_available-p_available THEN RAISE EXCEPTION 'O saldo disponível não comporta essa nova reserva.'; END IF;
 old_available:=e.income_available;
 DELETE FROM finance_income_allocations WHERE entry_id=e.id;
 FOR part IN SELECT * FROM jsonb_array_elements(p_goals) LOOP
  part_amount:=round((part->>'amount')::numeric,2);
  IF part_amount>0 THEN INSERT INTO finance_income_allocations(entry_id,goal_id,amount,original_amount) VALUES(e.id,(part->>'goal_id')::uuid,part_amount,part_amount); END IF;
 END LOOP;
 UPDATE finance_entries SET income_available=p_available,reserve_goal_id=null WHERE id=e.id;
 INSERT INTO finance_reserve_events(dashboard_id,entry_id,amount,kind,created_by) VALUES(p_dashboard,e.id,p_available-old_available,'income_distribution',p_actor);
END $$;

CREATE OR REPLACE FUNCTION finance_release(p_dashboard uuid,p_entry uuid,p_amount numeric,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE e finance_entries;a finance_income_allocations;remaining numeric;free numeric;delta numeric;
BEGIN
 SELECT * INTO e FROM finance_entries WHERE id=p_entry AND dashboard_id=p_dashboard AND type='income' AND NOT cancelled FOR UPDATE;
 IF NOT FOUND OR NOT e.received OR coalesce(e.received_on,e.date)>(now() AT TIME ZONE 'America/Sao_Paulo')::date OR p_amount IS NULL OR p_amount<=0 OR p_amount>e.amount-e.income_available THEN RAISE EXCEPTION 'Valor indisponível para liberação.'; END IF;
 SELECT e.amount-e.income_available-coalesce(sum(amount),0) INTO free FROM finance_income_allocations WHERE entry_id=e.id;
 remaining:=greatest(0,p_amount-free);
 FOR a IN SELECT * FROM finance_income_allocations WHERE entry_id=e.id ORDER BY goal_id FOR UPDATE LOOP
  EXIT WHEN remaining<=0;delta:=least(remaining,a.amount);UPDATE finance_income_allocations SET amount=amount-delta WHERE entry_id=e.id AND goal_id=a.goal_id;remaining:=remaining-delta;
 END LOOP;
 UPDATE finance_entries SET income_available=income_available+p_amount WHERE id=e.id;
 INSERT INTO finance_reserve_events(dashboard_id,entry_id,amount,kind,created_by) VALUES(p_dashboard,e.id,p_amount,'release_income',p_actor);
END $$;

CREATE OR REPLACE FUNCTION finance_apply_credits(p_dashboard uuid,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE credit finance_card_credits;ch record;pid uuid;remaining numeric;used numeric;piece numeric;
BEGIN
 FOR credit IN SELECT c.* FROM finance_card_credits c WHERE c.dashboard_id=p_dashboard AND c.remaining>0 ORDER BY c.date,c.id FOR UPDATE LOOP
  remaining:=credit.remaining;pid:=null;used:=0;
  FOR ch IN SELECT c.* FROM finance_charges c JOIN finance_entries e ON e.id=c.entry_id WHERE c.dashboard_id=p_dashboard AND e.card_id=credit.card_id AND e.method='credit' AND NOT e.cancelled AND e.date<=(now() AT TIME ZONE 'America/Sao_Paulo')::date AND c.paid_amount<c.amount ORDER BY c.due_date,c.installment,c.id FOR UPDATE OF c LOOP
   EXIT WHEN remaining<=0;
   piece:=least(remaining,ch.amount-ch.paid_amount);
   IF pid IS NULL THEN INSERT INTO finance_payments(dashboard_id,card_id,amount,paid_on,kind,created_by) VALUES(p_dashboard,credit.card_id,piece,(now() AT TIME ZONE 'America/Sao_Paulo')::date,'card_credit',p_actor) RETURNING id INTO pid;ELSE UPDATE finance_payments SET amount=amount+piece WHERE id=pid; END IF;
   UPDATE finance_charges SET paid_amount=paid_amount+piece WHERE id=ch.id;
   INSERT INTO finance_allocations(payment_id,charge_id,amount) VALUES(pid,ch.id,piece);
   used:=used+piece;remaining:=remaining-piece;
  END LOOP;
  IF pid IS NOT NULL THEN INSERT INTO finance_card_credit_uses(credit_id,payment_id,amount) VALUES(credit.id,pid,used);UPDATE finance_card_credits c SET remaining=c.remaining-used WHERE c.id=credit.id;END IF;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION finance_original_charge() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.original_amount:=coalesce(NEW.original_amount,NEW.amount);RETURN NEW;END $$;
DROP TRIGGER IF EXISTS finance_original_charge_trigger ON finance_charges;
CREATE TRIGGER finance_original_charge_trigger BEFORE INSERT ON finance_charges FOR EACH ROW EXECUTE FUNCTION finance_original_charge();

CREATE OR REPLACE FUNCTION finance_month_summary(p_dashboard uuid,p_month date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE finish date:=least((date_trunc('month',p_month)+interval '1 month - 1 day')::date,(now() AT TIME ZONE 'America/Sao_Paulo')::date);start_date date:=date_trunc('month',p_month)::date;income numeric;expense numeric;paid numeric;pending numeric;refund numeric;
BEGIN
 SELECT coalesce(sum(e.amount),0) INTO income FROM finance_entries e WHERE e.dashboard_id=p_dashboard AND e.type='income' AND e.received AND coalesce(e.received_on,e.date) BETWEEN start_date AND finish AND NOT EXISTS(SELECT 1 FROM finance_refunds r WHERE r.entry_id=e.id AND r.date<=finish);
 SELECT coalesce(sum(coalesce(ch.original_amount,ch.amount)),0) INTO expense FROM finance_charges ch JOIN finance_entries e ON e.id=ch.entry_id WHERE ch.dashboard_id=p_dashboard AND ch.due_date BETWEEN start_date AND (date_trunc('month',p_month)+interval '1 month - 1 day')::date AND NOT EXISTS(SELECT 1 FROM finance_refunds r WHERE r.entry_id=e.id AND r.date<=finish);
 SELECT coalesce(sum(amount),0) INTO paid FROM finance_payments WHERE dashboard_id=p_dashboard AND kind<>'card_credit' AND paid_on BETWEEN start_date AND finish;
 SELECT coalesce(sum(amount),0) INTO refund FROM finance_movements WHERE dashboard_id=p_dashboard AND date BETWEEN start_date AND finish AND kind IN('refund','payment_reversal','income_cancellation');
 SELECT coalesce(sum(greatest(0,coalesce(ch.original_amount,ch.amount)-coalesce((SELECT sum(a.amount) FROM finance_allocations a JOIN finance_payments p ON p.id=a.payment_id WHERE a.charge_id=ch.id AND p.paid_on<=finish AND NOT EXISTS(SELECT 1 FROM finance_reversals rev WHERE rev.payment_id=p.id AND rev.date<=finish)),0))),0) INTO pending
 FROM finance_charges ch JOIN finance_entries e ON e.id=ch.entry_id WHERE ch.dashboard_id=p_dashboard AND ch.due_date<=finish AND NOT EXISTS(SELECT 1 FROM finance_refunds r WHERE r.entry_id=e.id AND r.date<=finish);
 RETURN jsonb_build_object('month',start_date,'as_of',finish,'income',income,'expenses',expense,'cash_paid',paid,'cash_refunds_and_reversals',refund,'pending_as_of',pending,
 'accounts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'balance',finance_account_balance(a.id,finish))) FROM finance_accounts a WHERE a.dashboard_id=p_dashboard),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION finance_snapshot(p_user uuid,p_dashboard uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 PERFORM finance_assert_access(p_user,p_dashboard);PERFORM pg_advisory_xact_lock(hashtext('finance:'||p_dashboard::text));PERFORM finance_default_account(p_dashboard);
 PERFORM finance_sync_subscriptions(p_dashboard,p_user);PERFORM finance_apply_credits(p_dashboard,p_user);
 result:=finance_snapshot_v2(p_user,p_dashboard);
 RETURN result||jsonb_build_object('version',3,'balances',finance_balances(p_dashboard),
  'settings',(SELECT to_jsonb(s) FROM finance_settings s WHERE dashboard_id=p_dashboard),
  'accounts',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY created_at) FROM finance_accounts a WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'movements',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY date,created_at) FROM finance_movements m WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'income_plans',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM finance_income_plans p WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'income_allocations',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM finance_income_allocations a JOIN finance_entries e ON e.id=a.entry_id WHERE e.dashboard_id=p_dashboard),'[]'::jsonb),
  'allocation_profiles',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM finance_allocation_profiles p WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'budget_months',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM finance_budget_months m JOIN finance_budgets b ON b.id=m.budget_id WHERE b.dashboard_id=p_dashboard),'[]'::jsonb),
  'transfers',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY date DESC,created_at DESC) FROM finance_transfers t WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'refunds',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY created_at DESC) FROM finance_refunds r WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'reversals',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY created_at DESC) FROM finance_reversals r WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'card_credits',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM finance_card_credits c WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'audit',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY created_at DESC) FROM (SELECT * FROM finance_audit WHERE dashboard_id=p_dashboard ORDER BY created_at DESC LIMIT 500) a),'[]'::jsonb),
  'reconciliations',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY created_at DESC) FROM finance_reconciliations r WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'reviews',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM finance_reviews r WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'closures',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY created_at DESC) FROM finance_closures c WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'periods',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM finance_periods p WHERE dashboard_id=p_dashboard),'[]'::jsonb),
  'reserve_events',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM finance_reserve_events r WHERE dashboard_id=p_dashboard),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION finance_execute(p_user uuid,p_dashboard uuid,p_action text,p_payload jsonb,p_request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
#variable_conflict use_column
<<finance_execute>>
DECLARE prior finance_commands;v_payload jsonb:=p_payload;result jsonb;item_id uuid;account_id uuid;goal_id uuid;entry_id uuid;event_id uuid;target_id uuid;
 e finance_entries;pay finance_payments;plan finance_income_plans;g finance_goals;b finance_budgets;src finance_accounts;dst finance_accounts;
 v_date date;period date;first_due date;today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;value numeric;total numeric;available numeric;principal numeric;earnings numeric;remaining numeric;delta numeric;part jsonb;parts jsonb;profile finance_allocation_profiles;
 v_kind text;reason text;before_data jsonb;after_data jsonb;checklist jsonb;revision int;delegated boolean:=false;actual_date date;
BEGIN
 PERFORM finance_assert_access(p_user,p_dashboard);
 IF p_request IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('finance:'||p_dashboard::text));
 SELECT * INTO prior FROM finance_commands WHERE dashboard_id=p_dashboard AND request_id=p_request;
 IF FOUND THEN IF prior.actor_id<>p_user OR prior.action<>p_action OR prior.payload<>p_payload THEN RAISE EXCEPTION 'Identificador reutilizado com outro conteúdo.';END IF;RETURN prior.result;END IF;
 PERFORM finance_default_account(p_dashboard);
 PERFORM set_config('finance.account',coalesce(p_payload->>'account_id',''),true);PERFORM set_config('finance.transfer','',true);
 item_id:=nullif(p_payload->>'id','')::uuid;v_date:=coalesce(nullif(p_payload->>'date','')::date,nullif(p_payload->>'paid_on','')::date,today);reason:=coalesce(trim(p_payload->>'reason'),'');
 IF length(reason)>500 THEN RAISE EXCEPTION 'Use um motivo com até 500 caracteres.';END IF;
 SELECT coalesce((SELECT to_jsonb(x) FROM finance_entries x WHERE id=item_id AND dashboard_id=p_dashboard),(SELECT to_jsonb(x) FROM finance_payments x WHERE id=item_id AND dashboard_id=p_dashboard),(SELECT to_jsonb(x) FROM finance_goals x WHERE id=item_id AND dashboard_id=p_dashboard)) INTO before_data;

 CASE p_action
 WHEN 'save_settings' THEN
  account_id:=finance_cash_account(p_dashboard,nullif(p_payload->>'default_account','')::uuid);
  UPDATE finance_settings SET default_account=account_id,next_income_date=nullif(p_payload->>'next_income_date','')::date,buffer=coalesce((p_payload->>'buffer')::numeric,0),include_budget_buffer=coalesce((p_payload->>'include_budget_buffer')::boolean,true),preserve_goals=coalesce((p_payload->>'preserve_goals')::boolean,true),essential_monthly=nullif(p_payload->>'essential_monthly','')::numeric,emergency_months=coalesce((p_payload->>'emergency_months')::numeric,6),goal_day=coalesce((p_payload->>'goal_day')::int,5) WHERE dashboard_id=p_dashboard;
  item_id:=p_dashboard;
 WHEN 'save_account' THEN
  IF item_id IS NULL THEN
   IF v_date>today THEN RAISE EXCEPTION 'O saldo inicial não pode ser futuro.';END IF;PERFORM finance_assert_open(p_dashboard,v_date);
   value:=coalesce((p_payload->>'opening_balance')::numeric,0);v_kind:=coalesce(p_payload->>'kind','checking');
   IF v_kind='investment' AND value<0 THEN RAISE EXCEPTION 'Saldo de investimento não pode ser negativo.';END IF;
   INSERT INTO finance_accounts(dashboard_id,name,kind,opening_date) VALUES(p_dashboard,trim(p_payload->>'name'),v_kind,v_date) RETURNING id INTO item_id;
   INSERT INTO finance_movements(dashboard_id,account_id,date,amount,available_delta,kind,description,reference_id) VALUES(p_dashboard,item_id,v_date,value,CASE WHEN v_kind='investment' THEN 0 ELSE value END,'initial','Saldo inicial',item_id);
  ELSE UPDATE finance_accounts SET name=trim(p_payload->>'name') WHERE id=item_id AND dashboard_id=p_dashboard;IF NOT FOUND THEN RAISE EXCEPTION 'Conta não encontrada.';END IF;END IF;
 WHEN 'save_income_plan' THEN
  account_id:=finance_cash_account(p_dashboard,nullif(p_payload->>'account_id','')::uuid);
  IF item_id IS NULL THEN
   INSERT INTO finance_income_plans(dashboard_id,name,amount,category,day,start_month,end_month,reliable,active,account_id) VALUES(p_dashboard,trim(p_payload->>'name'),(p_payload->>'amount')::numeric,coalesce(p_payload->>'category','Salário'),(p_payload->>'day')::int,date_trunc('month',(p_payload->>'start_month')::date)::date,nullif(p_payload->>'end_month','')::date,coalesce((p_payload->>'reliable')::boolean,true),coalesce((p_payload->>'active')::boolean,true),account_id) RETURNING id INTO item_id;
  ELSE UPDATE finance_income_plans SET name=trim(p_payload->>'name'),amount=(p_payload->>'amount')::numeric,category=coalesce(p_payload->>'category','Salário'),day=(p_payload->>'day')::int,start_month=date_trunc('month',(p_payload->>'start_month')::date)::date,end_month=nullif(p_payload->>'end_month','')::date,reliable=coalesce((p_payload->>'reliable')::boolean,true),active=coalesce((p_payload->>'active')::boolean,true),account_id=finance_execute.account_id WHERE id=item_id AND dashboard_id=p_dashboard;IF NOT FOUND THEN RAISE EXCEPTION 'Receita prevista não encontrada.';END IF;END IF;
 WHEN 'save_allocation_profile' THEN
  available:=(p_payload->>'available_percent')::numeric;parts:=coalesce(p_payload->'goals','[]'::jsonb);total:=available;
  IF available IS NULL OR available<0 OR available>100 OR jsonb_typeof(parts)<>'array' OR jsonb_array_length(parts)>30 THEN RAISE EXCEPTION 'Percentuais inválidos.';END IF;
  FOR part IN SELECT * FROM jsonb_array_elements(parts) LOOP
   value:=(part->>'percent')::numeric;
   IF value IS NULL OR value<0 OR NOT EXISTS(SELECT 1 FROM finance_goals WHERE id=(part->>'goal_id')::uuid AND dashboard_id=p_dashboard) THEN RAISE EXCEPTION 'Meta ou percentual inválido.';END IF;total:=total+value;
  END LOOP;
  IF total>100 THEN RAISE EXCEPTION 'A distribuição ultrapassa cem por cento.';END IF;
  INSERT INTO finance_allocation_profiles(dashboard_id,category,available_percent,goals) VALUES(p_dashboard,p_payload->>'category',available,parts) ON CONFLICT(dashboard_id,category) DO UPDATE SET available_percent=excluded.available_percent,goals=excluded.goals;
 WHEN 'allocate_income' THEN
  PERFORM finance_distribute(p_dashboard,item_id,(p_payload->>'available')::numeric,coalesce(p_payload->'goals','[]'::jsonb),p_user);
 WHEN 'release_income' THEN PERFORM finance_release(p_dashboard,item_id,(p_payload->>'amount')::numeric,p_user);
 WHEN 'goal_move' THEN
  value:=(p_payload->>'amount')::numeric;SELECT * INTO g FROM finance_goals WHERE id=item_id AND dashboard_id=p_dashboard FOR UPDATE;
  IF NOT FOUND OR value IS NULL OR value=0 OR g.saved+value<0 THEN RAISE EXCEPTION 'Movimentação inválida. Resgates de receitas vinculadas são feitos em Receitas.';END IF;
  IF value>0 AND (finance_balances(p_dashboard)->>'available')::numeric<value THEN RAISE EXCEPTION 'Saldo disponível insuficiente.';END IF;
  UPDATE finance_goals SET saved=saved+value WHERE id=item_id;
  INSERT INTO finance_reserve_events(dashboard_id,goal_id,amount,kind,created_by) VALUES(p_dashboard,item_id,value,'goal_transfer',p_user);
 WHEN 'receive_income' THEN
  SELECT * INTO e FROM finance_entries WHERE id=item_id AND dashboard_id=p_dashboard AND type='income' AND NOT cancelled AND NOT received;
  IF NOT FOUND OR v_date>today THEN RAISE EXCEPTION 'Receita não encontrada, já recebida ou data futura.';END IF;PERFORM finance_assert_open(p_dashboard,v_date);
  UPDATE finance_entries SET received=true,received_on=v_date WHERE id=item_id;
 WHEN 'receive_plan' THEN
  SELECT * INTO plan FROM finance_income_plans WHERE id=(p_payload->>'plan_id')::uuid AND dashboard_id=p_dashboard AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Previsão não encontrada.';END IF;
  period:=(p_payload->>'occurrence')::date;
  IF finance_day(period,plan.day)<>period OR date_trunc('month',period)::date<date_trunc('month',plan.start_month)::date OR (plan.end_month IS NOT NULL AND period>(date_trunc('month',plan.end_month)+interval '1 month - 1 day')::date) OR v_date>today THEN RAISE EXCEPTION 'Data inválida para esta previsão.';END IF;
  PERFORM finance_assert_open(p_dashboard,v_date);
  IF EXISTS(SELECT 1 FROM finance_entries WHERE income_plan_id=plan.id AND plan_date=period AND NOT cancelled) THEN RAISE EXCEPTION 'Este recebimento já foi confirmado.';END IF;
  PERFORM set_config('finance.account',coalesce(plan.account_id,finance_default_account(p_dashboard))::text,true);
  result:=finance_execute_v2(p_user,p_dashboard,'add_entry',jsonb_build_object('type','income','description',plan.name,'amount',coalesce((p_payload->>'amount')::numeric,plan.amount),'category',plan.category,'date',v_date,'received',true),gen_random_uuid());
  item_id:=(result->>'id')::uuid;UPDATE finance_entries SET income_plan_id=plan.id,plan_date=period WHERE id=item_id;
 WHEN 'transfer' THEN
  SELECT * INTO src FROM finance_accounts WHERE id=(p_payload->>'from_account')::uuid AND dashboard_id=p_dashboard AND active;
  SELECT * INTO dst FROM finance_accounts WHERE id=(p_payload->>'to_account')::uuid AND dashboard_id=p_dashboard AND active;
  IF src.id IS NULL OR dst.id IS NULL OR src.id=dst.id OR v_date>today THEN RAISE EXCEPTION 'Contas ou data inválidas.';END IF;
  PERFORM finance_assert_open(p_dashboard,v_date);value:=(p_payload->>'amount')::numeric;
  IF value IS NULL OR value<=0 THEN RAISE EXCEPTION 'Informe um valor positivo.';END IF;
  v_kind:=CASE WHEN src.kind<>'investment' AND dst.kind='investment' THEN 'contribution' WHEN src.kind='investment' AND dst.kind<>'investment' THEN 'redemption' ELSE 'transfer' END;
  principal:=0;earnings:=0;available:=0;
  IF v_kind='contribution' THEN
   IF p_payload->>'funding_type'='income' THEN PERFORM finance_release(p_dashboard,(p_payload->>'funding_id')::uuid,value,p_user);
   ELSIF p_payload->>'funding_type'='goal' THEN
    UPDATE finance_goals SET saved=saved-value WHERE id=(p_payload->>'funding_id')::uuid AND dashboard_id=p_dashboard AND saved>=value;
    IF NOT FOUND THEN RAISE EXCEPTION 'Aportes manuais insuficientes nesta meta.';END IF;
    INSERT INTO finance_reserve_events(dashboard_id,goal_id,amount,kind,created_by) VALUES(p_dashboard,(p_payload->>'funding_id')::uuid,-value,'goal_transfer',p_user);
   END IF;
   IF (finance_balances(p_dashboard)->>'available')::numeric<value THEN RAISE EXCEPTION 'Saldo livre insuficiente para o aporte. Escolha uma reserva como origem.';END IF;available:=-value;
  ELSIF v_kind='redemption' THEN
   principal:=(p_payload->>'principal')::numeric;remaining:=(p_payload->>'remaining_balance')::numeric;
   IF principal IS NULL OR principal<0 OR remaining IS NULL OR remaining<0 THEN RAISE EXCEPTION 'Informe o principal e o saldo do investimento após o resgate.';END IF;
   earnings:=value-principal;delta:=remaining+value-finance_account_balance(src.id,v_date);
   INSERT INTO finance_movements(dashboard_id,account_id,date,amount,kind,description) VALUES(p_dashboard,src.id,v_date,delta,'valuation','Atualização de valor no resgate');available:=value-greatest(0,earnings);
  END IF;
  IF finance_account_balance(src.id,v_date)<value THEN RAISE EXCEPTION 'Saldo registrado insuficiente na conta de origem. Confira a conciliação.';END IF;
  INSERT INTO finance_transfers(dashboard_id,from_account,to_account,date,amount,kind,principal,earnings,available_delta,description) VALUES(p_dashboard,src.id,dst.id,v_date,value,v_kind,principal,earnings,available,coalesce(nullif(trim(p_payload->>'description'),''),'Movimentação entre contas')) RETURNING id INTO item_id;
  INSERT INTO finance_movements(dashboard_id,account_id,date,amount,available_delta,kind,description,reference_id) VALUES(p_dashboard,src.id,v_date,-value,available,'transfer_out',v_kind,item_id),(p_dashboard,dst.id,v_date,value,0,'transfer_in',v_kind,item_id);
  IF v_kind IN('contribution','redemption') THEN
   INSERT INTO finance_goals(dashboard_id,name,automatic_key) VALUES(p_dashboard,'Investimentos','investments') ON CONFLICT(dashboard_id,automatic_key) DO NOTHING;
   SELECT id INTO goal_id FROM finance_goals WHERE dashboard_id=p_dashboard AND automatic_key='investments';UPDATE finance_transfers SET goal_id=finance_execute.goal_id WHERE id=item_id;
  END IF;
  IF v_kind='redemption' THEN
   IF NOT coalesce((p_payload->>'release_principal')::boolean,false) AND available>0 THEN
    UPDATE finance_goals SET saved=saved+available WHERE id=goal_id;
    INSERT INTO finance_reserve_events(dashboard_id,goal_id,amount,kind,created_by) VALUES(p_dashboard,goal_id,available,'goal_transfer',p_user);
   END IF;
   IF earnings>0 THEN
    PERFORM set_config('finance.account',dst.id::text,true);PERFORM set_config('finance.transfer',item_id::text,true);
    result:=finance_execute_v2(p_user,p_dashboard,'add_entry',jsonb_build_object('type','income','description','Rendimento do resgate · '||src.name,'amount',earnings,'category','Rendimentos','date',v_date,'received',true),gen_random_uuid());
    entry_id:=(result->>'id')::uuid;UPDATE finance_entries SET reserve_goal_id=goal_id WHERE id=entry_id;PERFORM set_config('finance.transfer','',true);
    SELECT * INTO profile FROM finance_allocation_profiles WHERE dashboard_id=p_dashboard AND category='Rendimentos';
    IF FOUND THEN
     parts:='[]'::jsonb;
     FOR part IN SELECT * FROM jsonb_array_elements(profile.goals) LOOP parts:=parts||jsonb_build_array(jsonb_build_object('goal_id',part->>'goal_id','amount',trunc(earnings*(part->>'percent')::numeric/100,2)));END LOOP;
     PERFORM finance_distribute(p_dashboard,entry_id,trunc(earnings*profile.available_percent/100,2),parts,p_user);
    END IF;
   END IF;
  END IF;
 WHEN 'reconcile' THEN
  SELECT * INTO src FROM finance_accounts WHERE id=(p_payload->>'account_id')::uuid AND dashboard_id=p_dashboard;
  IF NOT FOUND OR v_date>today OR v_date<src.opening_date OR length(reason)<3 THEN RAISE EXCEPTION 'Confira conta, data e motivo da conferência.';END IF;PERFORM finance_assert_open(p_dashboard,v_date);
  available:=finance_account_balance(src.id,v_date);value:=(p_payload->>'observed')::numeric;
  IF value IS NULL OR (src.kind='investment' AND value<0) THEN RAISE EXCEPTION 'Saldo informado inválido.';END IF;
  delta:=value-available;
  INSERT INTO finance_reconciliations(dashboard_id,account_id,date,expected,observed,difference,adjusted,reason,created_by) VALUES(p_dashboard,src.id,v_date,available,value,delta,coalesce((p_payload->>'adjust')::boolean,false),reason,p_user) RETURNING id INTO item_id;
  IF coalesce((p_payload->>'adjust')::boolean,false) AND delta<>0 THEN INSERT INTO finance_movements(dashboard_id,account_id,date,amount,available_delta,kind,description,reference_id) VALUES(p_dashboard,src.id,v_date,delta,CASE WHEN src.kind='investment' THEN 0 ELSE delta END,'adjustment',reason,item_id);END IF;
 WHEN 'refund_entry' THEN
  SELECT * INTO e FROM finance_entries WHERE id=item_id AND dashboard_id=p_dashboard AND NOT cancelled FOR UPDATE;
  IF NOT FOUND OR v_date>today OR v_date<(CASE WHEN e.type='income' AND e.received THEN coalesce(e.received_on,e.date) ELSE e.date END) OR length(reason)<3 THEN RAISE EXCEPTION 'Lançamento, data ou motivo inválido para estorno.';END IF;
  IF e.linked_transfer_id IS NOT NULL THEN RAISE EXCEPTION 'Este rendimento pertence a um resgate. Confira e corrija os saldos em Contas e movimentos para preservar o principal e o rendimento.';END IF;
  PERFORM finance_assert_open(p_dashboard,v_date);
  total:=0;available:=0;
  IF e.type='expense' THEN SELECT coalesce(sum(paid_amount),0) INTO total FROM finance_charges WHERE entry_id=e.id;IF e.method='credit' THEN available:=total;ELSE available:=0;END IF;
  ELSE IF e.received THEN total:=-e.amount;END IF;END IF;
  INSERT INTO finance_refunds(dashboard_id,entry_id,amount,cash_amount,card_credit,date,reason,created_by) VALUES(p_dashboard,e.id,e.amount,CASE WHEN e.method='credit' THEN 0 ELSE total END,available,v_date,reason,p_user) RETURNING id INTO event_id;
  UPDATE finance_entries SET cancelled=true WHERE id=e.id;UPDATE finance_charges SET original_amount=coalesce(original_amount,amount),amount=paid_amount WHERE entry_id=e.id;
  IF e.method='credit' AND available>0 THEN INSERT INTO finance_card_credits(dashboard_id,card_id,amount,remaining,date,refund_id) VALUES(p_dashboard,e.card_id,available,available,v_date,event_id);
  ELSIF total<>0 THEN
   account_id:=finance_cash_account(p_dashboard,coalesce(nullif(p_payload->>'account_id','')::uuid,e.account_id));
   INSERT INTO finance_movements(dashboard_id,account_id,date,amount,available_delta,kind,description,reference_id) VALUES(p_dashboard,account_id,v_date,total,CASE WHEN e.type='income' THEN 0 ELSE total END,CASE WHEN e.type='income' THEN 'income_cancellation' ELSE 'refund' END,reason,event_id);
  END IF;
  item_id:=event_id;
 WHEN 'reverse_payment' THEN
  SELECT * INTO pay FROM finance_payments WHERE id=item_id AND dashboard_id=p_dashboard AND kind<>'card_credit' FOR UPDATE;
  IF NOT FOUND OR v_date>today OR v_date<pay.paid_on OR length(reason)<3 OR EXISTS(SELECT 1 FROM finance_reversals WHERE payment_id=item_id) THEN RAISE EXCEPTION 'Pagamento, data ou motivo inválido. Confira se já foi estornado.';END IF;
  IF EXISTS(SELECT 1 FROM finance_allocations a JOIN finance_charges ch ON ch.id=a.charge_id JOIN finance_entries en ON en.id=ch.entry_id WHERE a.payment_id=pay.id AND en.cancelled) THEN RAISE EXCEPTION 'Este pagamento está ligado a uma compra já estornada. O crédito foi registrado no estorno da compra.';END IF;
  PERFORM finance_assert_open(p_dashboard,v_date);
  FOR part IN SELECT to_jsonb(a) FROM finance_allocations a WHERE payment_id=pay.id LOOP UPDATE finance_charges SET paid_amount=paid_amount-(part->>'amount')::numeric WHERE id=(part->>'charge_id')::uuid;END LOOP;
  INSERT INTO finance_reversals(dashboard_id,payment_id,amount,date,reason,created_by) VALUES(p_dashboard,pay.id,pay.amount,v_date,reason,p_user) RETURNING id INTO item_id;
  INSERT INTO finance_movements(dashboard_id,account_id,date,amount,available_delta,kind,description,reference_id) VALUES(p_dashboard,pay.account_id,v_date,pay.amount,pay.amount,'payment_reversal',reason,item_id);
 WHEN 'save_review','close_month','reopen_month' THEN
  period:=date_trunc('month',coalesce(nullif(p_payload->>'month','')::date,v_date))::date;checklist:=coalesce(p_payload->'checklist','{}'::jsonb);
  IF length(coalesce(p_payload->>'notes',''))>2000 THEN RAISE EXCEPTION 'Use notas com até 2.000 caracteres.';END IF;
  IF p_action='save_review' THEN
   v_kind:=coalesce(p_payload->>'kind','weekly');IF v_kind='weekly' THEN period:=v_date-(extract(isodow FROM v_date)::int-1);END IF;
   INSERT INTO finance_reviews(dashboard_id,kind,period,checklist,notes) VALUES(p_dashboard,v_kind,period,checklist,coalesce(p_payload->>'notes','')) ON CONFLICT(dashboard_id,kind,period) DO UPDATE SET checklist=excluded.checklist,notes=excluded.notes,updated_at=now() RETURNING id INTO item_id;
  ELSIF p_action='close_month' THEN
   IF period>date_trunc('month',today)::date OR (period=date_trunc('month',today)::date AND NOT coalesce((p_payload->>'allow_current')::boolean,false)) THEN RAISE EXCEPTION 'Escolha um mês encerrado ou confirme o fechamento antecipado do mês atual.';END IF;
   IF NOT (coalesce((checklist->>'transactions')::boolean,false) AND coalesce((checklist->>'accounts')::boolean,false) AND coalesce((checklist->>'payments')::boolean,false) AND coalesce((checklist->>'reserves')::boolean,false) AND coalesce((checklist->>'reviewed')::boolean,false)) THEN RAISE EXCEPTION 'Conclua as cinco etapas antes de fechar o mês.';END IF;
   INSERT INTO finance_periods(dashboard_id,month) VALUES(p_dashboard,period) ON CONFLICT DO NOTHING;
   IF EXISTS(SELECT 1 FROM finance_periods WHERE dashboard_id=p_dashboard AND month=period AND closed) THEN RAISE EXCEPTION 'Este mês já está fechado.';END IF;
   UPDATE finance_periods SET closed=true,revision=finance_periods.revision+1 WHERE dashboard_id=p_dashboard AND month=period RETURNING finance_periods.revision INTO revision;
   INSERT INTO finance_closures(dashboard_id,month,revision,summary,notes,created_by) VALUES(p_dashboard,period,revision,finance_month_summary(p_dashboard,period),coalesce(p_payload->>'notes',''),p_user) RETURNING id INTO item_id;
  ELSE
   IF length(reason)<3 THEN RAISE EXCEPTION 'Informe o motivo da reabertura.';END IF;
   UPDATE finance_periods SET closed=false WHERE dashboard_id=p_dashboard AND month=period AND closed;
   IF NOT FOUND THEN RAISE EXCEPTION 'Este mês não está fechado.';END IF;
   SELECT id INTO item_id FROM finance_closures WHERE dashboard_id=p_dashboard AND month=period ORDER BY revision DESC LIMIT 1;
  END IF;
 WHEN 'delete_entry' THEN RAISE EXCEPTION 'Use estorno com motivo para preservar o histórico.';
 ELSE
  IF p_action='add_entry' THEN
   PERFORM finance_assert_open(p_dashboard,v_date);
   IF p_payload->>'type'='income' AND v_date>today THEN v_payload:=v_payload||jsonb_build_object('received',false);END IF;
   IF p_payload->>'type'='expense' THEN
    first_due:=coalesce(nullif(p_payload->>'first_due_date','')::date,v_date);
    IF p_payload->>'method'='credit' THEN SELECT finance_invoice_due(v_date,closing_day,due_day) INTO first_due FROM finance_cards WHERE id=(p_payload->>'card_id')::uuid AND dashboard_id=p_dashboard;END IF;
    FOR revision IN 0..coalesce((p_payload->>'installments')::int,1)-1 LOOP PERFORM finance_assert_open(p_dashboard,(first_due+revision*interval '1 month')::date);END LOOP;
   END IF;
  ELSIF p_action IN('pay_invoice','pay_charge') THEN PERFORM finance_assert_open(p_dashboard,v_date);
  ELSIF p_action='save_subscription' AND coalesce((p_payload->>'active')::boolean,true) THEN
   FOR period IN SELECT generate_series(date_trunc('month',(p_payload->>'start_month')::date),least(date_trunc('month',today),coalesce(date_trunc('month',nullif(p_payload->>'end_month','')::date),date_trunc('month',today))),interval '1 month')::date LOOP
    IF NOT EXISTS(SELECT 1 FROM finance_entries WHERE subscription_id=item_id AND occurrence_month=period) THEN PERFORM finance_assert_open(p_dashboard,period);END IF;
   END LOOP;
  ELSIF p_action='save_budget' THEN
   period:=date_trunc('month',coalesce(nullif(p_payload->>'month','')::date,today))::date;PERFORM finance_assert_open(p_dashboard,period);
   SELECT * INTO b FROM finance_budgets WHERE id=item_id AND dashboard_id=p_dashboard;
   IF FOUND AND NOT EXISTS(SELECT 1 FROM finance_budget_months WHERE budget_id=b.id) THEN INSERT INTO finance_budget_months(budget_id,month,amount) VALUES(b.id,date_trunc('month',b.created_at)::date,b.amount);END IF;
  END IF;
  result:=finance_execute_v2(p_user,p_dashboard,p_action,v_payload,p_request);item_id:=(result->>'id')::uuid;delegated:=true;
  IF p_action='save_goal' THEN
   v_kind:=coalesce(p_payload->>'kind','general');
   IF v_kind='sinking' AND (nullif(p_payload->>'target','')::numeric IS NULL OR nullif(p_payload->>'deadline','')::date IS NULL) THEN RAISE EXCEPTION 'Reservas previsíveis precisam de valor-alvo e prazo.';END IF;
   UPDATE finance_goals SET kind=v_kind,monthly_contribution=coalesce((p_payload->>'monthly_contribution')::numeric,0) WHERE id=item_id;
  ELSIF p_action='save_budget' THEN
   UPDATE finance_budgets SET essential=coalesce((p_payload->>'essential')::boolean,essential) WHERE id=item_id;
   INSERT INTO finance_budget_months(budget_id,month,amount) VALUES(item_id,period,(p_payload->>'amount')::numeric) ON CONFLICT(budget_id,month) DO UPDATE SET amount=excluded.amount;
  ELSIF p_action='add_entry' AND p_payload->>'type'='income' AND nullif(p_payload->>'income_plan_id','') IS NOT NULL THEN
   SELECT * INTO plan FROM finance_income_plans WHERE id=(p_payload->>'income_plan_id')::uuid AND dashboard_id=p_dashboard;
   IF NOT FOUND OR NOT plan.active OR plan.category<>p_payload->>'category' OR date_trunc('month',coalesce(nullif(p_payload->>'plan_date','')::date,v_date))<date_trunc('month',plan.start_month) OR (plan.end_month IS NOT NULL AND date_trunc('month',coalesce(nullif(p_payload->>'plan_date','')::date,v_date))>date_trunc('month',plan.end_month)) THEN RAISE EXCEPTION 'Previsão inválida.';END IF;
   UPDATE finance_entries SET income_plan_id=plan.id,plan_date=finance_day(coalesce(nullif(p_payload->>'plan_date','')::date,v_date),plan.day) WHERE id=item_id;
  END IF;
 END CASE;

 -- Default distributions apply to newly received/planned income, never to old
 -- records when a profile is edited. Explicit per-receipt allocations win.
 IF p_action IN('add_entry','receive_plan') THEN
  SELECT * INTO e FROM finance_entries WHERE id=item_id AND dashboard_id=p_dashboard AND type='income';
  IF FOUND THEN
   SELECT * INTO profile FROM finance_allocation_profiles WHERE dashboard_id=p_dashboard AND category=e.category;
   IF p_payload ? 'distribution' THEN PERFORM finance_distribute(p_dashboard,e.id,(p_payload->'distribution'->>'available')::numeric,coalesce(p_payload->'distribution'->'goals','[]'::jsonb),p_user);
   ELSIF profile.category IS NOT NULL THEN
    parts:='[]'::jsonb;
    FOR part IN SELECT * FROM jsonb_array_elements(profile.goals) LOOP parts:=parts||jsonb_build_array(jsonb_build_object('goal_id',part->>'goal_id','amount',trunc(e.amount*(part->>'percent')::numeric/100,2)));END LOOP;
    PERFORM finance_distribute(p_dashboard,e.id,trunc(e.amount*profile.available_percent/100,2),parts,p_user);
   END IF;
  END IF;
 END IF;
 PERFORM finance_apply_credits(p_dashboard,p_user);
 result:=jsonb_build_object('id',item_id,'action',p_action);
 IF delegated THEN UPDATE finance_commands SET action=p_action,payload=p_payload,result=finance_execute.result WHERE dashboard_id=p_dashboard AND request_id=p_request;
 ELSE INSERT INTO finance_commands(dashboard_id,request_id,actor_id,action,payload,result) VALUES(p_dashboard,p_request,p_user,p_action,p_payload,result);END IF;
 SELECT coalesce((SELECT to_jsonb(x) FROM finance_entries x WHERE id=item_id AND dashboard_id=p_dashboard),(SELECT to_jsonb(x) FROM finance_payments x WHERE id=item_id AND dashboard_id=p_dashboard),(SELECT to_jsonb(x) FROM finance_goals x WHERE id=item_id AND dashboard_id=p_dashboard),p_payload) INTO after_data;
 INSERT INTO finance_audit(dashboard_id,action,entity_id,reason,before_data,after_data,created_by) VALUES(p_dashboard,p_action,item_id,reason,before_data,after_data,p_user);
 RETURN result;
END $$;

-- Lock down all added tables and RPCs; only the authenticated backend's service
-- role may call them. Every public RPC verifies dashboard membership itself.
DO $$ DECLARE t text;fn record;BEGIN
 FOREACH t IN ARRAY ARRAY['finance_accounts','finance_settings','finance_movements','finance_income_plans','finance_allocation_profiles','finance_income_allocations','finance_budget_months','finance_transfers','finance_refunds','finance_reversals','finance_card_credits','finance_card_credit_uses','finance_reconciliations','finance_reviews','finance_periods','finance_closures','finance_audit'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC',t);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM anon',t);END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON TABLE %I FROM authenticated',t);END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN EXECUTE format('GRANT ALL ON TABLE %I TO service_role',t);END IF;
 END LOOP;
 FOR fn IN SELECT oid::regprocedure AS signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname LIKE 'finance_%' LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon',fn.signature);END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated',fn.signature);END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',fn.signature);END IF;
 END LOOP;
END $$;
COMMIT;
