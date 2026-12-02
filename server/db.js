import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(path.join(__dirname, 'lab-scheduler.db'));

db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'editing', -- editing | reviewing | frozen
  review_comment TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS resources (
  id INTEGER PRIMARY KEY,
  plan_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'instrument' -- instrument | station
);
CREATE TABLE IF NOT EXISTS steps (
  id INTEGER PRIMARY KEY,
  plan_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,            -- 前处理 | 孵育 | 离心 | 检测
  start_min INTEGER NOT NULL,    -- 距计划起点的分钟数
  duration_min INTEGER NOT NULL,
  resource_id INTEGER NOT NULL,
  locked INTEGER NOT NULL DEFAULT 0, -- 里程碑锁定
  actual_start_min INTEGER,          -- 实际开始（用于偏差标注）
  actual_duration_min INTEGER
);
CREATE TABLE IF NOT EXISTS deps (
  step_id INTEGER NOT NULL,
  depends_on INTEGER NOT NULL,
  PRIMARY KEY (step_id, depends_on)
);
CREATE TABLE IF NOT EXISTS versions (
  id INTEGER PRIMARY KEY,
  plan_id INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  conflict_count INTEGER NOT NULL DEFAULT 0,
  comment TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS version_steps (
  version_id INTEGER NOT NULL,
  step_id INTEGER NOT NULL,
  name TEXT,
  type TEXT,
  start_min INTEGER,
  duration_min INTEGER,
  resource_id INTEGER,
  locked INTEGER,
  PRIMARY KEY (version_id, step_id)
);
CREATE TABLE IF NOT EXISTS checklist (
  id INTEGER PRIMARY KEY,
  plan_id INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  day INTEGER NOT NULL,
  step_id INTEGER NOT NULL,
  step_name TEXT,
  type TEXT,
  resource_name TEXT,
  start_min INTEGER,
  duration_min INTEGER,
  done INTEGER NOT NULL DEFAULT 0
);
`);

export default db;
