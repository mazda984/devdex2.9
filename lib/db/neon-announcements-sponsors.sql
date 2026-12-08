-- Neon SQL Editor'e yapıştırıp çalıştırabilirsin (güvenli: IF NOT EXISTS).
-- Not: Sunucu açılırken bu tablolar zaten otomatik oluşturuluyor.

CREATE TABLE IF NOT EXISTS announcements (
  id serial PRIMARY KEY,
  message text NOT NULL,
  link_url text,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_by integer REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sponsors (
  id serial PRIMARY KEY,
  name text NOT NULL,
  tagline text,
  image_url text,
  link_url text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
