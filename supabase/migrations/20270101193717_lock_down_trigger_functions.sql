-- Applied to production on Jan 1, 2027, outside the deploy; this file records it.

-- Trigger functions: triggers keep firing without EXECUTE, and nobody should call them over the API.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.normalize_user_settings() FROM PUBLIC, anon, authenticated;
-- The body uses only now(), so an empty search_path is safe.
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';

-- The sandbox copy lives in production's database only.
DO $$
BEGIN
  IF to_regnamespace('dailywins_test') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION dailywins_test.normalize_user_settings() FROM PUBLIC, anon, authenticated;
    ALTER FUNCTION dailywins_test.update_updated_at_column() SET search_path = '';
  END IF;
END
$$;
