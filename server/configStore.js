import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const DEFAULT_CONFIG = {
  provider: 'deepseek',
  apiKey: '',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-chat',
  reasonerModel: 'deepseek-reasoner',
  useReasonerForMath: false,
  temperature: 0.2,
  visionApiKey: '',
  visionBaseUrl: '',
  visionModel: '',
  cTimeoutMs: 3000,
  cStd: 'c99',
  syncRepo: 'fox1477977-lab/examforge-studio',
  syncBranch: 'main',
};

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function maskSecret(secret) {
  if (!secret || typeof secret !== 'string') return '';
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 5)}****${trimmed.slice(-4)}`;
}

export function loadConfig() {
  ensureDataDir();
  let fileCfg = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch {
      fileCfg = {};
    }
  }

  return {
    ...DEFAULT_CONFIG,
    apiKey: process.env.DEEPSEEK_API_KEY || '',
    baseUrl: process.env.DEEPSEEK_BASE_URL || DEFAULT_CONFIG.baseUrl,
    model: process.env.DEEPSEEK_MODEL || DEFAULT_CONFIG.model,
    visionApiKey: process.env.VISION_API_KEY || '',
    visionBaseUrl: process.env.VISION_BASE_URL || '',
    visionModel: process.env.VISION_MODEL || '',
    syncRepo: process.env.EXAMFORGE_SYNC_REPO || DEFAULT_CONFIG.syncRepo,
    syncBranch: process.env.EXAMFORGE_SYNC_BRANCH || DEFAULT_CONFIG.syncBranch,
    ...fileCfg,
  };
}

export function getPublicConfig() {
  const cfg = loadConfig();
  return {
    provider: cfg.provider,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    reasonerModel: cfg.reasonerModel,
    useReasonerForMath: Boolean(cfg.useReasonerForMath),
    temperature: Number(cfg.temperature ?? 0.2),
    hasApiKey: Boolean(cfg.apiKey && cfg.apiKey.trim()),
    apiKeyMasked: maskSecret(cfg.apiKey),
    visionBaseUrl: cfg.visionBaseUrl || '',
    visionModel: cfg.visionModel || '',
    hasVisionApiKey: Boolean(cfg.visionApiKey && cfg.visionApiKey.trim()),
    visionApiKeyMasked: maskSecret(cfg.visionApiKey),
    cTimeoutMs: Number(cfg.cTimeoutMs || 3000),
    cStd: cfg.cStd || 'c99',
    syncRepo: cfg.syncRepo || DEFAULT_CONFIG.syncRepo,
    syncBranch: cfg.syncBranch || DEFAULT_CONFIG.syncBranch,
  };
}

export function saveConfig(patch = {}) {
  ensureDataDir();
  const current = loadConfig();
  const next = { ...current };

  const stringFields = [
    'provider',
    'baseUrl',
    'model',
    'reasonerModel',
    'visionBaseUrl',
    'visionModel',
    'cStd',
    'syncRepo',
    'syncBranch',
  ];
  for (const field of stringFields) {
    if (typeof patch[field] === 'string') {
      next[field] = patch[field].trim();
    }
  }

  if (typeof patch.useReasonerForMath === 'boolean') {
    next.useReasonerForMath = patch.useReasonerForMath;
  }
  if (patch.temperature !== undefined && !Number.isNaN(Number(patch.temperature))) {
    next.temperature = Math.min(1.5, Math.max(0, Number(patch.temperature)));
  }
  if (patch.cTimeoutMs !== undefined && !Number.isNaN(Number(patch.cTimeoutMs))) {
    next.cTimeoutMs = Math.min(15000, Math.max(500, Number(patch.cTimeoutMs)));
  }

  if (patch.clearApiKey) {
    next.apiKey = '';
  } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim() && !patch.apiKey.includes('****')) {
    next.apiKey = patch.apiKey.trim();
  }

  if (patch.clearVisionApiKey) {
    next.visionApiKey = '';
  } else if (
    typeof patch.visionApiKey === 'string' &&
    patch.visionApiKey.trim() &&
    !patch.visionApiKey.includes('****')
  ) {
    next.visionApiKey = patch.visionApiKey.trim();
  }

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  return getPublicConfig();
}
