-- ==============================================================================
-- PERBAIKAN ERROR LOGIN: "Database error querying schema" PADA SUPABASE AUTH
-- Jalankan skrip ini di: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================
-- Penyebab:
-- Akun yang sebelumnya dibuat manual lewat `INSERT INTO auth.users` memiliki nilai
-- NULL pada kolom token internal GoTrue (`confirmation_token`, `recovery_token`,
-- `email_change`, `email_change_token_new`, dll.). Supabase Auth (Go) wajib
-- membaca string kosong ('') dan gagal (HTTP 500: "Database error querying schema")
-- apabila kolom-kolom tersebut bernilai NULL.
-- ==============================================================================

DO $$
DECLARE
  col_name TEXT;
  str_cols TEXT[] := ARRAY[
    'confirmation_token',
    'recovery_token',
    'email_change',
    'email_change_token_new',
    'email_change_token_current',
    'phone_change',
    'phone_change_token',
    'reauthentication_token'
  ];
  bool_cols TEXT[] := ARRAY[
    'is_sso_user',
    'is_anonymous'
  ];
  v_user_id UUID;
BEGIN
  -- 1. Ubah seluruh kolom token bertipe string yang NULL menjadi '' pada semua user
  FOREACH col_name IN ARRAY str_cols LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'auth'
        AND table_name = 'users'
        AND column_name = col_name
    ) THEN
      EXECUTE format(
        'UPDATE auth.users SET %I = '''' WHERE %I IS NULL;',
        col_name,
        col_name
      );
    END IF;
  END LOOP;

  -- 2. Ubah kolom boolean internal yang NULL menjadi false
  FOREACH col_name IN ARRAY bool_cols LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'auth'
        AND table_name = 'users'
        AND column_name = col_name
    ) THEN
      EXECUTE format(
        'UPDATE auth.users SET %I = false WHERE %I IS NULL;',
        col_name,
        col_name
      );
    END IF;
  END LOOP;

  -- 3. Pastikan metadata & status konfirmasi akun listati@bukitasam.co.id valid
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE lower(email) = 'listati@bukitasam.co.id'
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    UPDATE auth.users
    SET
      instance_id = COALESCE(instance_id, '00000000-0000-0000-0000-000000000000'),
      aud = 'authenticated',
      role = 'authenticated',
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = COALESCE(raw_app_meta_data, '{"provider":"email","providers":["email"]}'::jsonb),
      raw_user_meta_data = COALESCE(raw_user_meta_data, '{"role":"eksekutif","name":"Listati"}'::jsonb),
      updated_at = now()
    WHERE id = v_user_id;

    -- Pastikan baris auth.identities tersedia dan sinkron
    IF NOT EXISTS (
      SELECT 1 FROM auth.identities
      WHERE user_id = v_user_id AND provider = 'email'
    ) THEN
      INSERT INTO auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
      ) VALUES (
        gen_random_uuid(),
        v_user_id,
        jsonb_build_object(
          'sub', v_user_id::text,
          'email', 'listati@bukitasam.co.id',
          'email_verified', true,
          'phone_verified', false
        ),
        'email',
        v_user_id::text,
        now(),
        now(),
        now()
      );
    END IF;
  END IF;
END $$;
