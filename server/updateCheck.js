import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ROOT_DIR } from './configStore.js';
import { parseRepoSpec } from './githubSync.js';

const CACHE_TTL_MS = 5 * 60 * 1000;
const REMOTE_TIMEOUT_MS = 10000;
let cache = null; // { key, at, value }

export function invalidateUpdateCache() {
  cache = null;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REMOTE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { 'User-Agent': 'ExamForge-Studio', ...(options.headers || {}) },
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`请求超时（>${Math.round(timeoutMs / 1000)}s）`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function readLocalVersion() {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'version.json'), 'utf8'));
    return normalizeVersionInfo(raw);
  } catch {
    return { version: '0.0.0', build: '', changelog: [] };
  }
}

function normalizeVersionInfo(raw) {
  return {
    version: String(raw?.version || '0.0.0').trim(),
    build: String(raw?.build || '').trim(),
    changelog: Array.isArray(raw?.changelog) ? raw.changelog.map(String).slice(0, 20) : [],
  };
}

function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

function hasGitDir() {
  return fs.existsSync(path.join(ROOT_DIR, '.git'));
}

function readLocalCommit() {
  if (!hasGitDir()) return Promise.resolve('');
  return new Promise((resolve) => {
    execFile('git', ['rev-parse', 'HEAD'], { cwd: ROOT_DIR, timeout: 4000, windowsHide: true }, (err, stdout) => {
      resolve(err ? '' : String(stdout).trim());
    });
  });
}

async function fetchRemoteVersion(owner, repo, branch) {
  const enc = encodeURIComponent(branch);
  const attempts = [
    {
      url: `https://api.github.com/repos/${owner}/${repo}/contents/version.json?ref=${enc}`,
      headers: { Accept: 'application/vnd.github.raw+json' },
    },
    { url: `https://raw.githubusercontent.com/${owner}/${repo}/${enc}/version.json` },
    { url: `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${enc}/version.json` },
  ];
  const errors = [];
  for (const attempt of attempts) {
    try {
      const res = await fetchWithTimeout(attempt.url, { headers: attempt.headers }, REMOTE_TIMEOUT_MS);
      if (!res.ok) {
        errors.push(`HTTP ${res.status}`);
        continue;
      }
      return normalizeVersionInfo(JSON.parse(await res.text()));
    } catch (err) {
      errors.push(err.message);
    }
  }
  throw new Error(`无法获取 GitHub 最新版本信息（${errors.join('；')}）`);
}

async function fetchRemoteCommit(owner, repo, branch) {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(branch)}`;
    const res = await fetchWithTimeout(
      url,
      { headers: { Accept: 'application/vnd.github+json' } },
      REMOTE_TIMEOUT_MS
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      sha: String(data.sha || ''),
      message: String(data.commit?.message || '').split('\n')[0],
      date: String(data.commit?.committer?.date || ''),
    };
  } catch {
    return null;
  }
}

function buildInstructions(mode) {
  if (mode === 'git') {
    return [
      '关闭正在运行的 ExamForge 窗口',
      '在项目目录执行 git pull',
      '双击 setup.bat（macOS/Linux 运行 ./setup.sh）重新安装依赖并构建页面',
      '个人数据（API 密钥、作答记录、错题本）位于 data/ 下并已被忽略，更新不会覆盖',
    ];
  }
  return [
    '到 GitHub 仓库页面点击 Code → Download ZIP，解压到新文件夹',
    '把旧文件夹中的 data/config.json、data/attempts/、data/mistakes.json 复制到新文件夹的 data/ 下',
    '在新文件夹双击 setup.bat（macOS/Linux 运行 ./setup.sh）',
    '只想更新题库？在「试卷库」点击「一键同步最新题库」即可，无需更新程序',
  ];
}

export async function getUpdateStatus({ repo, branch, force = false } = {}) {
  const parsed = parseRepoSpec(repo);
  const effectiveBranch = String(branch || 'main').trim() || 'main';
  const key = `${parsed.fullName}@${effectiveBranch}`;
  if (!force && cache && cache.key === key && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.value;
  }

  const local = readLocalVersion();
  const localCommit = await readLocalCommit();
  const updateMode = hasGitDir() ? 'git' : 'zip';

  const base = {
    repo: parsed.fullName,
    branch: effectiveBranch,
    currentVersion: local.version,
    currentBuild: local.build,
    localCommit,
    updateMode,
    instructions: buildInstructions(updateMode),
    checkedAt: new Date().toISOString(),
  };

  let value;
  try {
    const [remote, remoteCommit] = await Promise.all([
      fetchRemoteVersion(parsed.owner, parsed.repo, effectiveBranch),
      fetchRemoteCommit(parsed.owner, parsed.repo, effectiveBranch),
    ]);
    const cmp = compareVersions(remote.version, local.version);
    const hasUpdate = cmp > 0 || (cmp === 0 && remote.build !== '' && remote.build > local.build);
    value = {
      ...base,
      ok: true,
      latestVersion: remote.version,
      latestBuild: remote.build,
      remoteCommit: remoteCommit?.sha || '',
      remoteCommitMessage: remoteCommit?.message || '',
      remoteCommitDate: remoteCommit?.date || '',
      hasUpdate,
      changelog: hasUpdate ? remote.changelog : local.changelog,
      error: '',
    };
  } catch (err) {
    value = {
      ...base,
      ok: false,
      latestVersion: '',
      latestBuild: '',
      remoteCommit: '',
      remoteCommitMessage: '',
      remoteCommitDate: '',
      hasUpdate: false,
      changelog: local.changelog,
      error: err.message,
    };
  }

  // Only cache successful checks so a transient network failure retries next time.
  if (value.ok) cache = { key, at: Date.now(), value };
  return value;
}
