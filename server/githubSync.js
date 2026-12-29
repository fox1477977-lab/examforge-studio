import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS_DIR, EXAMS_DIR, ensureStorageDirs } from './dataStore.js';
import { normalizeExam } from './examSchema.js';

const DEFAULT_REPO = 'fox1477977-lab/examforge-studio';
const DEFAULT_BRANCH = 'main';
const FETCH_TIMEOUT_MS = 15000;

export function parseRepoSpec(input) {
  const raw = String(input || DEFAULT_REPO).trim();
  const cleaned = raw
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new Error(`无效的 GitHub 仓库格式：「${raw}」，应为 owner/repo（例如 ${DEFAULT_REPO}）`);
  }
  const owner = parts[0];
  const repo = parts[1];
  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
    throw new Error(`仓库名称包含非法字符：「${owner}/${repo}」`);
  }
  return { owner, repo, fullName: `${owner}/${repo}` };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'ExamForge-Studio',
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`请求超时（>${Math.round(timeoutMs / 1000)}s）：${url}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function isSafeFilename(name) {
  if (!name || typeof name !== 'string') return false;
  if (name !== path.basename(name)) return false;
  if (name.startsWith('.') || name.includes('..') || /[<>:"/\\|?*]/.test(name)) return false;
  return true;
}

async function listViaGitHubApi(owner, repo, branch) {
  const headers = { Accept: 'application/vnd.github+json' };

  const fetchDir = async (dirPath, required) => {
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/${dirPath}?ref=${encodeURIComponent(branch)}`;
    const res = await fetchWithTimeout(url, { headers });
    if (res.status === 404 && !required) return [];
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const msg = data?.message || `HTTP ${res.status}`;
      throw new Error(`GitHub API 读取 ${dirPath} 失败 (${res.status}): ${msg}`);
    }
    const items = await res.json();
    if (!Array.isArray(items)) return [];
    return items
      .filter((item) => item.type === 'file' && item.download_url && isSafeFilename(item.name))
      .map((item) => ({
        name: item.name,
        downloadUrl: item.download_url,
        fallbackUrl: `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${encodeURIComponent(branch)}/${dirPath}/${encodeURIComponent(item.name)}`,
      }));
  };

  const [examFiles, assetFiles] = await Promise.all([
    fetchDir('data/exams', true),
    fetchDir('data/assets', false),
  ]);

  return {
    source: 'github-api',
    examFiles: examFiles.filter((f) => f.name.toLowerCase().endsWith('.json')),
    assetFiles: assetFiles.filter((f) =>
      /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name)
    ),
  };
}

async function listViaJsDelivr(owner, repo, branch) {
  const url = `https://data.jsdelivr.com/v1/package/gh/${owner}/${repo}@${encodeURIComponent(branch)}/flat`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`jsDelivr 镜像索引拉取失败 (HTTP ${res.status})`);
  }
  const data = await res.json();
  const files = Array.isArray(data?.files) ? data.files : [];

  const examFiles = [];
  const assetFiles = [];

  for (const item of files) {
    const filePath = String(item.name || '');
    if (filePath.startsWith('/data/exams/')) {
      const name = filePath.slice('/data/exams/'.length);
      if (!name.includes('/') && isSafeFilename(name) && name.toLowerCase().endsWith('.json')) {
        examFiles.push({
          name,
          downloadUrl: `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${encodeURIComponent(branch)}${filePath}`,
          fallbackUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}${filePath}`,
        });
      }
    } else if (filePath.startsWith('/data/assets/')) {
      const name = filePath.slice('/data/assets/'.length);
      if (
        !name.includes('/') &&
        isSafeFilename(name) &&
        /\.(png|jpe?g|webp|gif|svg)$/i.test(name)
      ) {
        assetFiles.push({
          name,
          downloadUrl: `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${encodeURIComponent(branch)}${filePath}`,
          fallbackUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}${filePath}`,
        });
      }
    }
  }

  return { source: 'jsdelivr-cdn', examFiles, assetFiles };
}

async function downloadBuffer(file) {
  try {
    const res = await fetchWithTimeout(file.downloadUrl);
    if (res.ok) {
      return Buffer.from(await res.arrayBuffer());
    }
  } catch {
    // try fallback below
  }
  if (file.fallbackUrl) {
    const res2 = await fetchWithTimeout(file.fallbackUrl);
    if (res2.ok) {
      return Buffer.from(await res2.arrayBuffer());
    }
    throw new Error(`下载 ${file.name} 失败 (HTTP ${res2.status})`);
  }
  throw new Error(`下载 ${file.name} 失败`);
}

export async function syncFromGitHub({
  repo = DEFAULT_REPO,
  branch = DEFAULT_BRANCH,
  examsDir = EXAMS_DIR,
  assetsDir = ASSETS_DIR,
} = {}) {
  ensureStorageDirs();
  fs.mkdirSync(examsDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });

  const parsedRepo = parseRepoSpec(repo);
  const effectiveBranch = String(branch || DEFAULT_BRANCH).trim() || DEFAULT_BRANCH;

  let manifest;
  let primaryError = '';
  try {
    manifest = await listViaGitHubApi(parsedRepo.owner, parsedRepo.repo, effectiveBranch);
  } catch (err) {
    primaryError = err.message;
    try {
      manifest = await listViaJsDelivr(parsedRepo.owner, parsedRepo.repo, effectiveBranch);
    } catch (fallbackErr) {
      throw new Error(
        `无法连接 GitHub 题库（主通道：${primaryError}；备用镜像：${fallbackErr.message}）`
      );
    }
  }

  const addedExams = [];
  const updatedExams = [];
  let unchangedExams = 0;
  const skippedExams = [];

  for (const file of manifest.examFiles) {
    try {
      const buf = await downloadBuffer(file);
      const rawJson = JSON.parse(buf.toString('utf8'));
      if (!Array.isArray(rawJson.questions) || rawJson.questions.length === 0) {
        skippedExams.push({ filename: file.name, reason: '缺少有效题目数组' });
        continue;
      }

      const normalized = normalizeExam(rawJson, { id: rawJson.id || path.parse(file.name).name });
      const targetPath = path.join(examsDir, file.name);
      const nextContent = JSON.stringify(normalized, null, 2);
      const nextBuf = Buffer.from(nextContent, 'utf8');

      if (!fs.existsSync(targetPath)) {
        fs.writeFileSync(targetPath, nextBuf);
        addedExams.push({ id: normalized.id, title: normalized.title, filename: file.name });
      } else {
        const prevBuf = fs.readFileSync(targetPath);
        // Compare normalized JSON content to avoid spurious whitespace diffs
        let same = sha256(prevBuf) === sha256(nextBuf);
        if (!same) {
          try {
            const prevObj = JSON.parse(prevBuf.toString('utf8'));
            const prevCanon = JSON.stringify(normalizeExam(prevObj, { id: prevObj.id || normalized.id }), null, 2);
            const stripUpdated = (s) => s.replace(/"updatedAt":\s*"[^"]*"/g, '"updatedAt":""');
            same = stripUpdated(prevCanon) === stripUpdated(nextContent);
          } catch {
            same = false;
          }
        }
        if (same) {
          unchangedExams += 1;
        } else {
          fs.writeFileSync(targetPath, nextBuf);
          updatedExams.push({ id: normalized.id, title: normalized.title, filename: file.name });
        }
      }
    } catch (err) {
      skippedExams.push({ filename: file.name, reason: err.message });
    }
  }

  const addedAssets = [];
  const updatedAssets = [];
  let unchangedAssets = 0;

  for (const file of manifest.assetFiles) {
    try {
      const buf = await downloadBuffer(file);
      const targetPath = path.join(assetsDir, file.name);
      if (!fs.existsSync(targetPath)) {
        fs.writeFileSync(targetPath, buf);
        addedAssets.push(file.name);
      } else {
        const prevBuf = fs.readFileSync(targetPath);
        if (sha256(prevBuf) === sha256(buf)) {
          unchangedAssets += 1;
        } else {
          fs.writeFileSync(targetPath, buf);
          updatedAssets.push(file.name);
        }
      }
    } catch {
      // keep non-fatal asset download issue out of blocking exam sync
    }
  }

  return {
    ok: true,
    repo: parsedRepo.fullName,
    branch: effectiveBranch,
    source: manifest.source,
    remoteExamCount: manifest.examFiles.length,
    remoteAssetCount: manifest.assetFiles.length,
    addedExams,
    updatedExams,
    unchangedExams,
    skippedExams,
    addedAssets,
    updatedAssets,
    unchangedAssets,
    syncedAt: new Date().toISOString(),
  };
}
