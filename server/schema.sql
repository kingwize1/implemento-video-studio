-- Implemento AI Relational Database Schema (Compatible with SQLite & MySQL 8.4 via Google MCP Toolbox)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'user', -- 'user' | 'admin'
  tier VARCHAR(32) NOT NULL DEFAULT 'guest', -- 'guest' | 'trial1' | 'starter19' | 'expert99' | 'all199'
  company VARCHAR(160) DEFAULT '',
  purchased_slugs TEXT NOT NULL DEFAULT '[]',
  tasks_used INTEGER NOT NULL DEFAULT 0,
  stripe_customer_id VARCHAR(128) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_active_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  email VARCHAR(255) NOT NULL,
  customer_name VARCHAR(160) NOT NULL,
  product_type VARCHAR(64) NOT NULL, -- 'trial1' | 'starter19' | 'expert99' | 'all199' | 'workflow'
  product_name VARCHAR(255) NOT NULL,
  amount_usd REAL NOT NULL,
  billing_cycle VARCHAR(32) NOT NULL DEFAULT 'monthly', -- 'trial' | 'monthly' | 'one_time'
  channel VARCHAR(64) NOT NULL DEFAULT 'direct', -- 'start_funnel' | 'register' | 'marketplace' | 'idea_paywall'
  status VARCHAR(32) NOT NULL DEFAULT 'paid',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS idea_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  session_key VARCHAR(128) DEFAULT '',
  model_id VARCHAR(128) NOT NULL,
  provider VARCHAR(64) NOT NULL,
  prompt_preview VARCHAR(280) NOT NULL,
  attached_workflows TEXT NOT NULL DEFAULT '[]',
  tokens_est INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS funnel_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL,
  company VARCHAR(160) DEFAULT '',
  goal VARCHAR(255) DEFAULT '',
  team_size VARCHAR(64) DEFAULT '',
  weekly_hours_lost VARCHAR(64) DEFAULT '',
  selected_plan VARCHAR(64) DEFAULT 'trial1',
  converted INTEGER NOT NULL DEFAULT 0,
  source VARCHAR(64) NOT NULL DEFAULT 'start_funnel',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
