CREATE FUNCTION foodflow_guard_order_values() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(OLD.id, OLD.tenant_id, OLD.number, OLD.idempotency_key, OLD.request_hash,
         OLD.subtotal_cents, OLD.discount_cents, OLD.delivery_fee_cents, OLD.total_cents, OLD.created_at, OLD.expires_at)
     IS DISTINCT FROM
     ROW(NEW.id, NEW.tenant_id, NEW.number, NEW.idempotency_key, NEW.request_hash,
         NEW.subtotal_cents, NEW.discount_cents, NEW.delivery_fee_cents, NEW.total_cents, NEW.created_at, NEW.expires_at)
  THEN
    RAISE EXCEPTION 'Os valores do pedido são imutáveis' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER foodflow_order_values_immutable
BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION foodflow_guard_order_values();
--> statement-breakpoint
CREATE FUNCTION foodflow_guard_order_items() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Os itens registrados do pedido são imutáveis' USING ERRCODE = 'check_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER foodflow_order_items_immutable
BEFORE UPDATE ON order_items FOR EACH ROW EXECUTE FUNCTION foodflow_guard_order_items();
