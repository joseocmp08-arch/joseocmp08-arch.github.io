-- Tablas del CRM de la landing. Los tiempos van en milisegundos (como Date.now()).
CREATE TABLE leads (
  id SERIAL PRIMARY KEY,
  created DOUBLE PRECISION,
  updated DOUBLE PRECISION,
  email TEXT UNIQUE,
  phone TEXT,
  name TEXT DEFAULT '',
  answers TEXT DEFAULT '{}',
  step INTEGER DEFAULT 0,
  completed DOUBLE PRECISION,
  tag TEXT DEFAULT 'Nuevo',
  notes TEXT DEFAULT '',
  followup TEXT DEFAULT '',
  source TEXT DEFAULT '',
  consent_at DOUBLE PRECISION,
  vsl_play INTEGER DEFAULT 0,
  vsl_max DOUBLE PRECISION DEFAULT 0,
  vsl_sec DOUBLE PRECISION DEFAULT 0,
  blocked TEXT DEFAULT ''
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  created DOUBLE PRECISION,
  source TEXT,
  step INTEGER DEFAULT 0,
  completed INTEGER DEFAULT 0,
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  vsl_play INTEGER DEFAULT 0,
  vsl_max DOUBLE PRECISION DEFAULT 0,
  blocked TEXT DEFAULT ''
);
CREATE INDEX sessions_created ON sessions(created);
CREATE TABLE activity (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
  at DOUBLE PRECISION,
  text TEXT
);
CREATE INDEX activity_lead ON activity(lead_id);
CREATE TABLE admin_sessions (hash TEXT PRIMARY KEY, expires DOUBLE PRECISION);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE slots (
  id SERIAL PRIMARY KEY,
  at DOUBLE PRECISION UNIQUE,
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL
);
-- Contadores para limitar intentos (login, formulario, reservas)
CREATE TABLE hits (key TEXT PRIMARY KEY, n INTEGER, until DOUBLE PRECISION);
