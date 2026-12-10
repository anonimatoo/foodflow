GRANT CONNECT ON DATABASE neondb TO foodflow_homolog_runtime;
GRANT USAGE ON SCHEMA public TO foodflow_homolog_runtime;
GRANT SELECT, INSERT ON
  public.catalog_import_batches, public.billing_accounts, public.billing_plans, public.checkout_coupons, public.coupon_redemptions,
  public.financial_audit, public.ingredient_movements, public.ingredients, public.login_limits, public.memberships,
  public.menu_assets, public.menu_categories, public.message_budgets, public.message_reservations, public.meta_conversations,
  public.order_ingredient_usage, public.order_items, public.order_payments, public.order_sequences, public.orders,
  public.payment_integrations, public.payment_oauth_states, public.platform_operating_costs, public.pricing_recommendations,
  public.print_devices, public.print_jobs, public.products, public.recipe_ingredients, public.recipes,
  public.sessions, public.tenant_settings, public.tenants, public.users
TO foodflow_homolog_runtime;
GRANT UPDATE ON
  public.catalog_import_batches, public.billing_accounts, public.billing_plans, public.checkout_coupons, public.ingredients, public.login_limits,
  public.memberships, public.menu_categories, public.message_budgets, public.message_reservations, public.meta_conversations,
  public.order_ingredient_usage, public.order_payments, public.order_sequences, public.orders, public.payment_integrations,
  public.payment_oauth_states, public.print_devices, public.print_jobs, public.products, public.recipe_ingredients,
  public.recipes, public.tenant_settings
TO foodflow_homolog_runtime;
GRANT DELETE ON public.ingredient_movements, public.memberships, public.menu_assets, public.payment_integrations,
  public.payment_oauth_states, public.recipe_ingredients, public.sessions TO foodflow_homolog_runtime;
GRANT SELECT, INSERT ON public.consumers, public.consumer_sessions, public.consumer_addresses,
  public.consumer_favorites, public.consumer_orders TO foodflow_homolog_runtime;
GRANT UPDATE ON public.consumers, public.consumer_addresses TO foodflow_homolog_runtime;
GRANT DELETE ON public.consumers, public.consumer_sessions, public.consumer_addresses,
  public.consumer_favorites TO foodflow_homolog_runtime;
