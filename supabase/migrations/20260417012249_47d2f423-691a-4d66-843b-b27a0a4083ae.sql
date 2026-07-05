ALTER TABLE public.productions REPLICA IDENTITY FULL;
ALTER TABLE public.arrets REPLICA IDENTITY FULL;
ALTER TABLE public.nc REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.productions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.arrets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.nc;