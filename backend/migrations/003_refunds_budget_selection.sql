BEGIN;
-- Preserve existing tables, receipts, audit records and RPC permissions.
DO $$
DECLARE source text;old_guard text:='IF NOT FOUND OR v_date>today OR v_date<(CASE WHEN e.type=''income'' AND e.received THEN coalesce(e.received_on,e.date) ELSE e.date END) OR length(reason)<3 THEN RAISE EXCEPTION ''Lançamento, data ou motivo inválido para estorno.'';END IF;';
new_guard text:='IF NOT FOUND THEN RAISE EXCEPTION ''Lançamento não encontrado ou já anulado.'';END IF;
  IF v_date IS NULL OR v_date>today THEN RAISE EXCEPTION ''Escolha uma data de correção até hoje.'';END IF;
  IF length(reason)<3 THEN RAISE EXCEPTION ''Informe um motivo com pelo menos três caracteres.'';END IF;
  IF (e.type=''expense'' OR e.received) AND v_date<(CASE WHEN e.type=''income'' THEN coalesce(e.received_on,e.date) ELSE e.date END) THEN RAISE EXCEPTION ''A correção não pode ocorrer antes do lançamento recebido ou pago.'';END IF;';
BEGIN
 source:=pg_get_functiondef('public.finance_execute(uuid,uuid,text,jsonb,uuid)'::regprocedure);
 IF position(old_guard IN source)>0 THEN EXECUTE replace(source,old_guard,new_guard);
 ELSIF position('Lançamento não encontrado ou já anulado.' IN source)=0 THEN RAISE EXCEPTION 'Versão inesperada de finance_execute. Revise a migração antes de aplicar.';END IF;
 source:=pg_get_functiondef('public.finance_execute_v2(uuid,uuid,text,jsonb,uuid)'::regprocedure);
 IF position('chosen_budget:=coalesce(card.budget_id,chosen_budget);' IN source)>0 THEN EXECUTE replace(source,'chosen_budget:=coalesce(card.budget_id,chosen_budget);','chosen_budget:=coalesce(chosen_budget,card.budget_id);');
 ELSIF position('chosen_budget:=coalesce(chosen_budget,card.budget_id);' IN source)=0 THEN RAISE EXCEPTION 'Versão inesperada de finance_execute_v2.';END IF;
END $$;
COMMIT;
