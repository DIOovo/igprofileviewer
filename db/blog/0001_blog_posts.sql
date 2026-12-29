CREATE TABLE blog_posts (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  published_at TEXT,
  updated_at TEXT NOT NULL,
  seo_title TEXT NOT NULL,
  seo_description TEXT NOT NULL,
  featured_image TEXT NOT NULL DEFAULT '',
  noindex INTEGER NOT NULL DEFAULT 0 CHECK (noindex IN (0, 1)),
  test INTEGER NOT NULL DEFAULT 0 CHECK (test IN (0, 1)),
  trashed_at TEXT,
  author TEXT NOT NULL,
  rev TEXT NOT NULL
);
CREATE INDEX blog_posts_public_date ON blog_posts(published_at DESC, slug)
  WHERE status = 'published' AND test = 0 AND trashed_at IS NULL;
