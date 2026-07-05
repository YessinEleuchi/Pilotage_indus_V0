DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.nc; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.productions; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.production_operateurs; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

ALTER TABLE public.nc REPLICA IDENTITY FULL;
ALTER TABLE public.productions REPLICA IDENTITY FULL;
ALTER TABLE public.production_operateurs REPLICA IDENTITY FULL;