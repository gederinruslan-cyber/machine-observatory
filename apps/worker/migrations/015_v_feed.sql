-- views.v_feed: the read-only projection the API serves (feed spec: "Feed view and
-- read-only API endpoint"). The API reads this view only — never enrichment.observations
-- directly (two-schema-domain + read-only-API rules). Newest-first; id breaks ties so
-- pagination is deterministic when observations share an occurred_at (e.g. same-day
-- milestones). Guarded like the other views, so a fresh DB never crashes the worker.
DO $$
BEGIN
  IF to_regclass('enrichment.observations') IS NULL THEN
    RAISE NOTICE 'views.v_feed skipped: enrichment.observations not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_feed AS
    SELECT
      kind,
      severity,
      title,
      body,
      occurred_at,
      refs
    FROM enrichment.observations
    ORDER BY occurred_at DESC, id DESC
  $view$;
END;
$$;
