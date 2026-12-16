-- ==============================================================================
-- SKRIP PENGERASAN KEAMANAN (RLS HARDENING) SUPABASE - MORA SCD PT BUKIT ASAM
-- Jalankan skrip ini di: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================
-- Tujuan:
-- 1. Mencabut akses baca anonim (anon) agar data internal perusahaan TIDAK BISA
--    diambil menggunakan Supabase Anon Key tanpa login terlebih dahulu.
-- 2. Mengaktifkan RLS pada SEMUA 9 tabel aplikasi MORA SCD.
-- 3. Membatasi SELECT hanya untuk pengguna terautentikasi (TO authenticated).
-- 4. Membatasi INSERT / UPDATE / DELETE hanya untuk pengguna terautentikasi
--    yang BUKAN akun View-Only / Eksekutif.
-- ==============================================================================

-- 1. Cabut izin tabel dari role `anon` (Pengguna yang belum login tidak boleh baca/tulis)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- Pastikan role `authenticated` & `service_role` tetap memiliki hak akses yang diperlukan
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- 2. Aktifkan RLS & pasang kebijakan ketat pada semua tabel MORA SCD
DO $$
DECLARE
  tbl TEXT;
  all_tables TEXT[] := ARRAY[
    'SCD_Report_Programs',
    'SCD_Report_Monthly_Progress',
    'SCD_Report_Sales_Data',
    'SCD_Report_Evidence',
    'SCD_Report_PLTS_Location',
    'SCD_Report_Beneficiaries',
    'SCD_Report_Ring1_UPTE',
    'SCD_Report_Monitoring',
    'SCD_Report_Logbook'
  ];
  writable_tables TEXT[] := ARRAY[
    'SCD_Report_Monthly_Progress',
    'SCD_Report_Sales_Data',
    'SCD_Report_Evidence',
    'SCD_Report_Beneficiaries',
    'SCD_Report_Monitoring',
    'SCD_Report_Logbook'
  ];
  pol RECORD;
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      -- Aktifkan RLS
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      -- Hapus seluruh policy lama agar tidak ada celah `USING (true)` untuk publik/anon
      FOR pol IN
        SELECT policyname FROM pg_policies
        WHERE schemaname = 'public' AND tablename = tbl
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', pol.policyname, tbl);
      END LOOP;

      -- Policy SELECT ketat: HANYA pengguna yang sudah login (authenticated)
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true);',
        'Allow authenticated read on ' || tbl,
        tbl
      );
    END IF;
  END LOOP;

  -- Policy INSERT / UPDATE / DELETE: hanya user login yang BUKAN akun Eksekutif/View-Only
  FOREACH tbl IN ARRAY writable_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format(
        $p$
        CREATE POLICY %I ON public.%I
        FOR INSERT TO authenticated
        WITH CHECK (
          lower(coalesce(auth.jwt() ->> 'email', '')) NOT IN (
            'apurnomo@bukitasam.co.id',
            'santoso.official03@gmail.com',
            'listati@bukitasam.co.id'
          )
          AND lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')) NOT IN ('eksekutif', 'view_only')
        );
        $p$,
        'Allow admin insert on ' || tbl,
        tbl
      );

      EXECUTE format(
        $p$
        CREATE POLICY %I ON public.%I
        FOR UPDATE TO authenticated
        USING (
          lower(coalesce(auth.jwt() ->> 'email', '')) NOT IN (
            'apurnomo@bukitasam.co.id',
            'santoso.official03@gmail.com',
            'listati@bukitasam.co.id'
          )
          AND lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')) NOT IN ('eksekutif', 'view_only')
        )
        WITH CHECK (
          lower(coalesce(auth.jwt() ->> 'email', '')) NOT IN (
            'apurnomo@bukitasam.co.id',
            'santoso.official03@gmail.com',
            'listati@bukitasam.co.id'
          )
          AND lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')) NOT IN ('eksekutif', 'view_only')
        );
        $p$,
        'Allow admin update on ' || tbl,
        tbl
      );

      EXECUTE format(
        $p$
        CREATE POLICY %I ON public.%I
        FOR DELETE TO authenticated
        USING (
          lower(coalesce(auth.jwt() ->> 'email', '')) NOT IN (
            'apurnomo@bukitasam.co.id',
            'santoso.official03@gmail.com',
            'listati@bukitasam.co.id'
          )
          AND lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role', '')) NOT IN ('eksekutif', 'view_only')
        );
        $p$,
        'Allow admin delete on ' || tbl,
        tbl
      );
    END IF;
  END LOOP;
END $$;
