const fs = require('fs-extra');
const path = require('path');
const dayjs = require('dayjs');

const STORE_DIR = '.mm';
const MEETINGS_FILE = 'meetings.json';
const TASKS_FILE = 'tasks.json';
const CONFIG_FILE = 'config.json';

function storePath(workDir) {
  return path.join(workDir || process.cwd(), STORE_DIR);
}

function ensureStore(workDir) {
  const sp = storePath(workDir);
  fs.ensureDirSync(sp);
  const mp = path.join(sp, MEETINGS_FILE);
  const tp = path.join(sp, TASKS_FILE);
  const cp = path.join(sp, CONFIG_FILE);
  if (!fs.existsSync(mp)) fs.writeJsonSync(mp, [], { spaces: 2 });
  if (!fs.existsSync(tp)) fs.writeJsonSync(tp, [], { spaces: 2 });
  if (!fs.existsSync(cp)) fs.writeJsonSync(cp, { project: '', createdAt: dayjs().format('YYYY-MM-DD') }, { spaces: 2 });
  return sp;
}

function loadMeetings(workDir) {
  const mp = path.join(storePath(workDir), MEETINGS_FILE);
  if (!fs.existsSync(mp)) return [];
  return fs.readJsonSync(mp);
}

function saveMeetings(meetings, workDir) {
  const mp = path.join(storePath(workDir), MEETINGS_FILE);
  fs.writeJsonSync(mp, meetings, { spaces: 2 });
}

function loadTasks(workDir) {
  const tp = path.join(storePath(workDir), TASKS_FILE);
  if (!fs.existsSync(tp)) return [];
  return fs.readJsonSync(tp);
}

function saveTasks(tasks, workDir) {
  const tp = path.join(storePath(workDir), TASKS_FILE);
  fs.writeJsonSync(tp, tasks, { spaces: 2 });
}

function loadConfig(workDir) {
  const cp = path.join(storePath(workDir), CONFIG_FILE);
  if (!fs.existsSync(cp)) return {};
  return fs.readJsonSync(cp);
}

function saveConfig(config, workDir) {
  const cp = path.join(storePath(workDir), CONFIG_FILE);
  fs.writeJsonSync(cp, config, { spaces: 2 });
}

function generateId() {
  return dayjs().format('YYYYMMDDHHmmss') + '-' + Math.random().toString(36).slice(2, 8);
}

function isStoreInitialized(workDir) {
  return fs.existsSync(storePath(workDir));
}

module.exports = {
  STORE_DIR,
  storePath,
  ensureStore,
  loadMeetings,
  saveMeetings,
  loadTasks,
  saveTasks,
  loadConfig,
  saveConfig,
  generateId,
  isStoreInitialized,
};
