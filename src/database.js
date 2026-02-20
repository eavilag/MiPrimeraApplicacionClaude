const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', 'data', 'amigo-invisible.db');
let db;

function getDb() {
  if (!db) {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDatabase() {
  const database = getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      admin_code TEXT NOT NULL UNIQUE,
      budget TEXT,
      event_date TEXT,
      draw_completed INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      name TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      assigned_to_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_to_id) REFERENCES participants(id)
    );

    CREATE TABLE IF NOT EXISTS wishes (
      id TEXT PRIMARY KEY,
      participant_id TEXT NOT NULL,
      description TEXT NOT NULL,
      url TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_participant_group_name
      ON participants(group_id, name);
  `);
}

function createGroup(id, name, adminCode, budget, eventDate) {
  return getDb().prepare(
    'INSERT INTO groups (id, name, admin_code, budget, event_date) VALUES (?, ?, ?, ?, ?)'
  ).run(id, name, adminCode, budget, eventDate);
}

function getGroupByCode(code) {
  return getDb().prepare('SELECT * FROM groups WHERE id = ?').get(code);
}

function getGroupByAdminCode(adminCode) {
  return getDb().prepare('SELECT * FROM groups WHERE admin_code = ?').get(adminCode);
}

function addParticipant(id, groupId, name, pinHash) {
  return getDb().prepare(
    'INSERT INTO participants (id, group_id, name, pin_hash) VALUES (?, ?, ?, ?)'
  ).run(id, groupId, name, pinHash);
}

function getParticipant(id) {
  return getDb().prepare('SELECT * FROM participants WHERE id = ?').get(id);
}

function getParticipantByNameAndGroup(name, groupId) {
  return getDb().prepare(
    'SELECT * FROM participants WHERE LOWER(name) = LOWER(?) AND group_id = ?'
  ).get(name, groupId);
}

function getParticipantsByGroup(groupId) {
  return getDb().prepare(
    'SELECT * FROM participants WHERE group_id = ? ORDER BY created_at'
  ).all(groupId);
}

function setAssignment(participantId, assignedToId) {
  return getDb().prepare(
    'UPDATE participants SET assigned_to_id = ? WHERE id = ?'
  ).run(assignedToId, participantId);
}

function markDrawCompleted(groupId) {
  return getDb().prepare(
    'UPDATE groups SET draw_completed = 1 WHERE id = ?'
  ).run(groupId);
}

function addWish(id, participantId, description, url) {
  return getDb().prepare(
    'INSERT INTO wishes (id, participant_id, description, url) VALUES (?, ?, ?, ?)'
  ).run(id, participantId, description, url);
}

function getWishesByParticipant(participantId) {
  return getDb().prepare(
    'SELECT * FROM wishes WHERE participant_id = ? ORDER BY created_at'
  ).all(participantId);
}

function deleteWish(id, participantId) {
  return getDb().prepare(
    'DELETE FROM wishes WHERE id = ? AND participant_id = ?'
  ).run(id, participantId);
}

module.exports = {
  getDb,
  initDatabase,
  createGroup,
  getGroupByCode,
  getGroupByAdminCode,
  addParticipant,
  getParticipant,
  getParticipantByNameAndGroup,
  getParticipantsByGroup,
  setAssignment,
  markDrawCompleted,
  addWish,
  getWishesByParticipant,
  deleteWish
};
