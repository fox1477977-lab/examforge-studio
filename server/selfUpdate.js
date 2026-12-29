import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { nanoid } from 'nanoid';
import { ROOT_DIR } from './configStore.js';
import { parseRepoSpec } from './githubSync.js';
import { invalidateUpdateCache } from './updateCheck.js';

const DOWNLOAD_TIMEOUT_MS = 45000;
const CMD_TIMEOUT_MS = 180000;
const MAX_LOGS = 60;

const PROTECTED_EXACT = new Set([
  '.env',
  'data/config.json',
  'data/mistakes.json',
  'package-lock.json',
  'server/package-lock.json',
  'client/package-lock.json',
]);

const PROTECTED_PREFIXES = [
  '.git/',
  '.c-toolchain/',
  'tools/',
  'node_modules/',
  'server/node_modules/',
  'client/node_modules/',
  'client/dist/',
  'data/attempts/',
];

let activeJob = null;

export function getUpdateJob() {
  if (!activeJob) return null;
  return {
    ...activeJob,
    logs: [...activeJob.logs],
  };
}

function appendLog(job, line) {
  if (!job) return;
  const text = String(line || '').trim();
  if (!text) return;
  const time = new Date().toTimeString().slice(0, 8);
  job.logs.push(`[${time}] ${text}`);
  if (job.logs.length > MAX_LOGS) {
    job.logs.splice(0, job.logs.length - MAX_LOGS);
  }
}

function setStep(job, step, progress) {
  if (!job) return;
  job.step = step;
  if (typeof progress === 'number') {
    job.progress = Math.max(0, Math.min(100, progress));
  }
  appendLog(job, step);
}

export function isProtectedRelPath(relPath) {
  const normalized = String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '');
  if (!normalized || normalized.includes('..') || path.isAbsolute(normalized)) {
    return true;
  }
  if (PROTECTED_EXACT.has(normalized)) return true;
  return PROTECTED_PREFIXES.some(
    (prefix) => normalized === prefix.slice(0, -1) || normalized.startsWith(prefix)
  );
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readVersionString(rootDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(rootDir, 'version.json'), 'utf8'));
    return String(raw?.version || '0.0.0').trim();
  } catch {
    return '0.0.0';
  }
}

function execFileAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { windowsHide: true, maxBuffer: 10 * 1024 * 1024, ...options },
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = String(stdout || '');
          err.stderr = String(stderr || '');
          return reject(err);
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      }
    );
  });
}

function resolveNpmCmd() {
  const nodeDir = path.dirname(process.execPath);
  const candidate = path.join(nodeDir, process.platform === 'win32' ? 'npm.cmd' : 'npm');
  if (fs.existsSync(candidate)) return candidate;
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function runNpm(args, rootDir, onLine) {
  return new Promise((resolve, reject) => {
    const npmCmd = resolveNpmCmd();
    const child = spawn(npmCmd, args, {
      cwd: rootDir,
      shell: process.platform === 'win32',
      windowsHide: true,
      env: { ...process.env, FORCE_COLOR: '0' },
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // ignore kill error
      }
      reject(new Error(`npm ${args.join(' ')} 执行超时`));
    }, CMD_TIMEOUT_MS);

    const handleChunk = (chunk, isErr) => {
      const text = chunk.toString('utf8');
      if (isErr) stderr += text;
      else stdout += text;
      for (const rawLine of text.split(/\r?\n/)) {
        const clean = rawLine.trim();
        if (clean && onLine) onLine(clean);
      }
    };

    child.stdout?.on('data', (c) => handleChunk(c, false));
    child.stderr?.on('data', (c) => handleChunk(c, true));

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const detail = (stderr || stdout).trim().split(/\r?\n/).slice(-5).join(' | ');
        reject(new Error(`npm ${args.join(' ')} 失败 (exit ${code})${detail ? `: ${detail}` : ''}`));
      }
    });
  });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DOWNLOAD_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { 'User-Agent': 'ExamForge-Studio', ...(options.headers || {}) },
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`请求超时（>${Math.round(timeoutMs / 1000)}s）`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function walkFiles(baseDir, relPrefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, rel));
    } else if (entry.isFile()) {
      results.push({ full, rel });
    }
  }
  return results;
}

function writeIfChanged(destPath, nextBuf) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (fs.existsSync(destPath)) {
    const prevBuf = fs.readFileSync(destPath);
    if (sha256(prevBuf) === sha256(nextBuf)) {
      return false;
    }
  }
  fs.writeFileSync(destPath, nextBuf);
  return true;
}

async function updateViaGit({ rootDir, branch, job }) {
  setStep(job, '检查 Git 工作区状态...', 12);

  try {
    await execFileAsync('git', ['--version'], { cwd: rootDir, timeout: 5000 });
  } catch {
    appendLog(job, '未检测到系统 git 命令，将改用压缩包/镜像通道更新');
    return null; // signal caller to fall back to archive/CDN mode
  }

  const { stdout: curBranchRaw } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: rootDir,
    timeout: 5000,
  });
  const curBranch = curBranchRaw.trim();
  if (curBranch !== branch) {
    throw new Error(
      `当前 Git 分支为「${curBranch}」，与目标分支「${branch}」不一致；为避免覆盖你的分支，请先手动切换后再更新。`
    );
  }

  const { stdout: dirtyRaw } = await execFileAsync(
    'git',
    ['status', '--porcelain', '--untracked-files=no'],
    { cwd: rootDir, timeout: 8000 }
  );
  const dirtyLines = dirtyRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (dirtyLines.length > 0) {
    const preview = dirtyLines.slice(0, 5).join('、');
    const more = dirtyLines.length > 5 ? ` 等 ${dirtyLines.length} 个文件` : '';
    throw new Error(
      `检测到本地存在未提交的代码修改（${preview}${more}），为防止丢失改动已取消自动更新。请先提交或还原修改后再重试。`
    );
  }

  const { stdout: beforeShaRaw } = await execFileAsync('git', ['rev-parse', 'HEAD'], {
    cwd: rootDir,
    timeout: 5000,
  });
  const beforeCommit = beforeShaRaw.trim();
  if (job) job.fromCommit = beforeCommit;

  setStep(job, `正在从 origin/${branch} 拉取最新提交...`, 28);
  try {
    await execFileAsync('git', ['fetch', 'origin', branch], { cwd: rootDir, timeout: 45000 });
  } catch (err) {
    const msg = (err.stderr || err.message || '').trim();
    throw new Error(`git fetch 失败，请检查网络或代理：${msg}`);
  }

  const { stdout: fetchHeadRaw } = await execFileAsync('git', ['rev-parse', 'FETCH_HEAD'], {
    cwd: rootDir,
    timeout: 5000,
  });
  const fetchHead = fetchHeadRaw.trim();

  if (fetchHead === beforeCommit) {
    appendLog(job, `本地已是最新提交 (${beforeCommit.slice(0, 7)})`);
    return {
      mode: 'git',
      beforeCommit,
      afterCommit: beforeCommit,
      changedFiles: [],
    };
  }

  setStep(job, '正在应用快进合并（ff-only）...', 45);
  try {
    await execFileAsync('git', ['merge', '--ff-only', 'FETCH_HEAD'], { cwd: rootDir, timeout: 30000 });
  } catch (err) {
    const msg = (err.stderr || err.message || '').trim();
    throw new Error(`本地与远端提交存在分叉，无法自动快进合并，请手动处理：${msg}`);
  }

  const { stdout: diffRaw } = await execFileAsync(
    'git',
    ['diff', '--name-only', `${beforeCommit}..${fetchHead}`],
    { cwd: rootDir, timeout: 10000 }
  );
  const changedFiles = diffRaw
    .split(/\r?\n/)
    .map((s) => s.trim().replace(/\\/g, '/'))
    .filter(Boolean);

  appendLog(job, `已同步 ${changedFiles.length} 个变更文件 (${beforeCommit.slice(0, 7)} → ${fetchHead.slice(0, 7)})`);

  return {
    mode: 'git',
    beforeCommit,
    afterCommit: fetchHead,
    changedFiles,
  };
}

async function applyArchiveFromTarball({ owner, repo, branch, rootDir, job }) {
  const encBranch = encodeURIComponent(branch);
  const urls = [
    `https://codeload.github.com/${owner}/${repo}/tar.gz/refs/heads/${encBranch}`,
    `https://api.github.com/repos/${owner}/${repo}/tarball/${encBranch}`,
  ];

  let tarBuf = null;
  const errors = [];
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, {}, DOWNLOAD_TIMEOUT_MS);
      if (!res.ok) {
        errors.push(`HTTP ${res.status}`);
        continue;
      }
      tarBuf = Buffer.from(await res.arrayBuffer());
      break;
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (!tarBuf) {
    throw new Error(`下载源码压缩包失败（${errors.join('；')}）`);
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'examforge-upd-'));
  try {
    const archivePath = path.join(tmpRoot, 'repo.tar.gz');
    const extractDir = path.join(tmpRoot, 'extract');
    fs.writeFileSync(archivePath, tarBuf);
    fs.mkdirSync(extractDir, { recursive: true });

    setStep(job, '正在解压更新包并比对变更文件...', 35);
    await execFileAsync('tar', ['-xzf', archivePath, '-C', extractDir], { timeout: 30000 });

    const topEntries = fs
      .readdirSync(extractDir, { withFileTypes: true })
      .filter((e) => e.isDirectory());
    if (topEntries.length === 0) {
      throw new Error('解压后的源码包为空');
    }
    const sourceDir = path.join(extractDir, topEntries[0].name);
    const files = walkFiles(sourceDir);
    const changedFiles = [];

    for (const file of files) {
      const rel = file.rel.replace(/\\/g, '/');
      if (isProtectedRelPath(rel)) continue;
      const buf = fs.readFileSync(file.full);
      const dest = path.join(rootDir, ...rel.split('/'));
      if (writeIfChanged(dest, buf)) {
        changedFiles.push(rel);
      }
    }

    appendLog(job, `通过源码压缩包更新完成，共变更 ${changedFiles.length} 个文件（个人数据已自动保护）`);
    return changedFiles;
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

async function applyArchiveFromJsDelivr({ owner, repo, branch, rootDir, job }) {
  const encBranch = encodeURIComponent(branch);
  setStep(job, '正在通过 jsDelivr 镜像同步代码文件...', 32);
  const manifestUrl = `https://data.jsdelivr.com/v1/package/gh/${owner}/${repo}@${encBranch}/flat`;
  const res = await fetchWithTimeout(manifestUrl, {}, DOWNLOAD_TIMEOUT_MS);
  if (!res.ok) {
    throw new Error(`jsDelivr 镜像索引拉取失败 (HTTP ${res.status})`);
  }
  const data = await res.json();
  const entries = (Array.isArray(data?.files) ? data.files : [])
    .map((f) => String(f.name || '').replace(/^\/+/, ''))
    .filter((rel) => rel && !isProtectedRelPath(rel));

  const changedFiles = [];
  const concurrency = 6;
  let index = 0;

  async function worker() {
    while (index < entries.length) {
      const current = entries[index];
      index += 1;
      const cdnUrl = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${encBranch}/${current
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encBranch}/${current
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;

      let buf = null;
      try {
        const r1 = await fetchWithTimeout(cdnUrl, {}, 20000);
        if (r1.ok) buf = Buffer.from(await r1.arrayBuffer());
      } catch {
        // fallback below
      }
      if (!buf) {
        const r2 = await fetchWithTimeout(rawUrl, {}, 20000);
        if (!r2.ok) {
          throw new Error(`下载 ${current} 失败 (HTTP ${r2.status})`);
        }
        buf = Buffer.from(await r2.arrayBuffer());
      }

      const dest = path.join(rootDir, ...current.split('/'));
      if (writeIfChanged(dest, buf)) {
        changedFiles.push(current);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, entries.length)) }, () => worker()));
  appendLog(job, `通过 jsDelivr 镜像更新完成，共变更 ${changedFiles.length} 个文件（个人数据已自动保护）`);
  return changedFiles;
}

async function updateViaArchive({ owner, repo, branch, rootDir, job }) {
  setStep(job, `正在从 ${owner}/${repo}@${branch} 下载最新代码...`, 20);
  let primaryError = '';
  try {
    const changedFiles = await applyArchiveFromTarball({ owner, repo, branch, rootDir, job });
    return { mode: 'zip', beforeCommit: '', afterCommit: '', changedFiles };
  } catch (err) {
    primaryError = err.message;
    appendLog(job, `GitHub 压缩包通道不可用（${primaryError}），尝试备用镜像通道...`);
  }

  try {
    const changedFiles = await applyArchiveFromJsDelivr({ owner, repo, branch, rootDir, job });
    return { mode: 'zip', beforeCommit: '', afterCommit: '', changedFiles };
  } catch (fallbackErr) {
    throw new Error(
      `无法下载最新代码（主通道：${primaryError}；备用镜像：${fallbackErr.message}）`
    );
  }
}

export async function runSelfUpdate({
  repo,
  branch = 'main',
  rootDir = ROOT_DIR,
  skipBuild = false,
  job = null,
} = {}) {
  const parsed = parseRepoSpec(repo);
  const effectiveBranch = String(branch || 'main').trim() || 'main';
  const hasGit = fs.existsSync(path.join(rootDir, '.git'));

  let pullResult = null;
  if (hasGit) {
    pullResult = await updateViaGit({ rootDir, branch: effectiveBranch, job });
  }
  if (!pullResult) {
    if (job) job.mode = 'zip';
    pullResult = await updateViaArchive({
      owner: parsed.owner,
      repo: parsed.repo,
      branch: effectiveBranch,
      rootDir,
      job,
    });
  }

  const changedFiles = pullResult.changedFiles || [];
  const serverChanged = changedFiles.some((f) => f.startsWith('server/'));
  const clientChanged = changedFiles.some((f) => f.startsWith('client/'));
  const serverPkgChanged = changedFiles.includes('server/package.json');
  const clientPkgChanged = changedFiles.includes('client/package.json');

  let installedDeps = false;
  let rebuiltClient = false;

  if (!skipBuild) {
    const needServerInstall =
      serverPkgChanged || !fs.existsSync(path.join(rootDir, 'server', 'node_modules'));
    if (needServerInstall) {
      setStep(job, '正在同步后端依赖（npm install）...', 60);
      await runNpm(['--prefix', 'server', 'install', '--no-audit', '--no-fund'], rootDir);
      installedDeps = true;
    }

    const needClientInstall =
      clientPkgChanged || !fs.existsSync(path.join(rootDir, 'client', 'node_modules'));
    if (needClientInstall) {
      setStep(job, '正在同步前端依赖（npm install）...', 72);
      await runNpm(['--prefix', 'client', 'install', '--no-audit', '--no-fund'], rootDir);
      installedDeps = true;
    }

    const needClientBuild =
      clientChanged || !fs.existsSync(path.join(rootDir, 'client', 'dist', 'index.html'));
    if (needClientBuild) {
      setStep(job, '正在重新构建前端页面...', 84);
      await runNpm(['--prefix', 'client', 'run', 'build'], rootDir, (line) => {
        if (line.includes('built in') || line.includes('error')) {
          appendLog(job, line);
        }
      });
      rebuiltClient = true;
    }
  }

  if (rootDir === ROOT_DIR) {
    invalidateUpdateCache();
  }

  const toVersion = readVersionString(rootDir);
  const needsRestart = serverChanged || serverPkgChanged;

  return {
    mode: pullResult.mode,
    fromCommit: pullResult.beforeCommit,
    toCommit: pullResult.afterCommit,
    toVersion,
    changedFiles,
    updatedFilesCount: changedFiles.length,
    installedDeps,
    rebuiltClient,
    needsRestart,
  };
}

export function startSelfUpdate({ repo, branch = 'main', rootDir = ROOT_DIR } = {}) {
  if (activeJob && activeJob.status === 'running') {
    return { alreadyRunning: true, job: getUpdateJob() };
  }

  const parsed = parseRepoSpec(repo);
  const effectiveBranch = String(branch || 'main').trim() || 'main';
  const mode = fs.existsSync(path.join(rootDir, '.git')) ? 'git' : 'zip';

  const job = {
    id: `upd-${nanoid(8)}`,
    status: 'running',
    mode,
    repo: parsed.fullName,
    branch: effectiveBranch,
    step: '准备开始更新...',
    progress: 5,
    logs: [],
    startedAt: new Date().toISOString(),
    finishedAt: null,
    fromVersion: readVersionString(rootDir),
    toVersion: '',
    fromCommit: '',
    toCommit: '',
    updatedFilesCount: 0,
    needsRestart: false,
    rebuiltClient: false,
    installedDeps: false,
    error: '',
  };
  appendLog(job, `开始更新任务（模式：${mode === 'git' ? 'Git 快进拉取' : '源码包/镜像同步'}）`);
  activeJob = job;

  runSelfUpdate({ repo: parsed.fullName, branch: effectiveBranch, rootDir, job })
    .then((result) => {
      job.mode = result.mode;
      job.fromCommit = result.fromCommit;
      job.toCommit = result.toCommit;
      job.toVersion = result.toVersion;
      job.updatedFilesCount = result.updatedFilesCount;
      job.installedDeps = result.installedDeps;
      job.rebuiltClient = result.rebuiltClient;
      job.needsRestart = result.needsRestart;
      job.status = 'success';
      job.progress = 100;
      job.finishedAt = new Date().toISOString();
      job.step = result.needsRestart
        ? '更新完成，需要重启本地服务以生效'
        : result.updatedFilesCount > 0
          ? '更新完成，刷新页面即可生效'
          : '代码已是最新，无需更新';
      appendLog(job, job.step);
    })
    .catch((err) => {
      job.status = 'error';
      job.error = err?.message || String(err);
      job.step = '更新未完成';
      job.finishedAt = new Date().toISOString();
      appendLog(job, `错误：${job.error}`);
    });

  return { alreadyRunning: false, job: getUpdateJob() };
}
