import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { nanoid } from 'nanoid';
import { DATA_DIR, ROOT_DIR } from './configStore.js';

const ZIG_CACHE_DIR = path.join(DATA_DIR, '.zig-cache');
const MAX_OUTPUT_BYTES = 64 * 1024;
let cachedCompiler = null;

function probeCommand(command, args) {
  try {
    const res = spawnSync(command, args, {
      encoding: 'utf8',
      timeout: 8000,
      windowsHide: true,
    });
    if (res.status === 0) {
      const firstLine = `${res.stdout || ''}\n${res.stderr || ''}`
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find(Boolean);
      return { ok: true, version: firstLine || 'ready' };
    }
  } catch {
    // ignore
  }
  return { ok: false, version: '' };
}

export function detectCompiler(forceRefresh = false) {
  if (cachedCompiler && !forceRefresh) {
    return cachedCompiler;
  }

  const portableZigExe = path.join(
    ROOT_DIR,
    'tools',
    'zig',
    process.platform === 'win32' ? 'zig.exe' : 'zig'
  );
  const zigExe = path.join(
    ROOT_DIR,
    '.c-toolchain',
    'Lib',
    'site-packages',
    'ziglang',
    process.platform === 'win32' ? 'zig.exe' : 'zig'
  );
  const venvPython = path.join(
    ROOT_DIR,
    '.c-toolchain',
    process.platform === 'win32' ? 'Scripts' : 'bin',
    process.platform === 'win32' ? 'python.exe' : 'python'
  );

  const candidates = [
    ...(fs.existsSync(portableZigExe)
      ? [{ id: 'portable-zig-cc', name: 'Zig CC (Portable Built-in)', command: portableZigExe, prefixArgs: ['cc'] }]
      : []),
    { id: 'gcc', name: 'GCC', command: 'gcc', prefixArgs: [] },
    { id: 'clang', name: 'Clang', command: 'clang', prefixArgs: [] },
    ...(fs.existsSync(zigExe)
      ? [{ id: 'zig-cc', name: 'Zig CC (Built-in Clang/LLVM)', command: zigExe, prefixArgs: ['cc'] }]
      : []),
    ...(fs.existsSync(venvPython)
      ? [
          {
            id: 'py-zig-cc',
            name: 'Zig CC via Python (Built-in)',
            command: venvPython,
            prefixArgs: ['-m', 'ziglang', 'cc'],
          },
        ]
      : []),
  ];

  for (const cand of candidates) {
    const probe = probeCommand(cand.command, [...cand.prefixArgs, '--version']);
    if (probe.ok) {
      cachedCompiler = {
        available: true,
        id: cand.id,
        name: cand.name,
        command: cand.command,
        prefixArgs: cand.prefixArgs,
        version: probe.version,
      };
      return cachedCompiler;
    }
  }

  cachedCompiler = {
    available: false,
    id: 'none',
    name: '未检测到 C 编译器',
    command: '',
    prefixArgs: [],
    version: '请安装 GCC / Clang 或运行 python -m pip install ziglang',
  };
  return cachedCompiler;
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try {
      child.kill();
    } catch {
      // ignore
    }
  }
}

function runProcess(command, args, { cwd, env, stdinText = '', timeoutMs = 5000 } = {}) {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let truncated = false;
    let timedOut = false;
    let settled = false;

    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdoutBytes < MAX_OUTPUT_BYTES) {
        const remaining = MAX_OUTPUT_BYTES - stdoutBytes;
        const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
        stdout += slice.toString('utf8');
        stdoutBytes += slice.length;
        if (chunk.length > remaining) truncated = true;
      } else {
        truncated = true;
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderrBytes < MAX_OUTPUT_BYTES) {
        const remaining = MAX_OUTPUT_BYTES - stderrBytes;
        const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
        stderr += slice.toString('utf8');
        stderrBytes += slice.length;
        if (chunk.length > remaining) truncated = true;
      } else {
        truncated = true;
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: -1,
        stdout,
        stderr: `${stderr}\n${err.message}`.trim(),
        runtimeMs: Date.now() - start,
        timedOut,
        truncated,
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: code ?? -1,
        stdout,
        stderr,
        runtimeMs: Date.now() - start,
        timedOut,
        truncated,
      });
    });

    try {
      if (stdinText) {
        child.stdin.write(stdinText);
      }
      child.stdin.end();
    } catch {
      // ignore EPIPE if process exits immediately
    }
  });
}

export async function compileCSource(code, { std = 'c99' } = {}) {
  const compiler = detectCompiler();
  if (!compiler.available) {
    return {
      ok: false,
      compiler,
      compileError: '未找到可用的 C 语言编译器（GCC / Clang / 内置 Zig CC）。',
      compileWarnings: '',
      compileTimeMs: 0,
      workDir: null,
      exePath: null,
    };
  }

  fs.mkdirSync(ZIG_CACHE_DIR, { recursive: true });
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `examforge-c-${nanoid(6)}-`));
  const sourcePath = path.join(workDir, 'main.c');
  const exePath = path.join(workDir, process.platform === 'win32' ? 'main.exe' : 'main');
  fs.writeFileSync(sourcePath, String(code || ''), 'utf8');

  const flags = [
    ...compiler.prefixArgs,
    `-std=${std}`,
    '-Wall',
    '-Wextra',
    '-O0',
    sourcePath,
    '-o',
    exePath,
    '-lm',
  ];

  const res = await runProcess(compiler.command, flags, {
    cwd: workDir,
    env: {
      ZIG_GLOBAL_CACHE_DIR: ZIG_CACHE_DIR,
      ZIG_LOCAL_CACHE_DIR: ZIG_CACHE_DIR,
    },
    timeoutMs: 30000,
  });

  const cleanDiagnostic = (text) =>
    String(text || '')
      .replaceAll(sourcePath, 'main.c')
      .replaceAll(sourcePath.replaceAll('\\', '/'), 'main.c')
      .trim();

  if (res.timedOut) {
    cleanupWorkDir(workDir);
    return {
      ok: false,
      compiler,
      compileError: '编译超时（超过 30 秒）。',
      compileWarnings: '',
      compileTimeMs: res.runtimeMs,
      workDir: null,
      exePath: null,
    };
  }

  if (res.exitCode !== 0 || !fs.existsSync(exePath)) {
    cleanupWorkDir(workDir);
    return {
      ok: false,
      compiler,
      compileError: cleanDiagnostic(res.stderr || res.stdout || '编译失败'),
      compileWarnings: '',
      compileTimeMs: res.runtimeMs,
      workDir: null,
      exePath: null,
    };
  }

  return {
    ok: true,
    compiler,
    compileError: '',
    compileWarnings: cleanDiagnostic(res.stderr),
    compileTimeMs: res.runtimeMs,
    workDir,
    exePath,
  };
}

export function cleanupWorkDir(workDir) {
  if (!workDir) return;
  try {
    fs.rmSync(workDir, { recursive: true, force: true });
  } catch {
    // ignore Windows file lock briefly
  }
}

export function normalizeOutput(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

export function outputsMatch(actualRaw, expectedRaw, floatTolerance) {
  const actual = normalizeOutput(actualRaw);
  const expected = normalizeOutput(expectedRaw);
  if (actual === expected) return true;
  if (!floatTolerance) return false;

  const actualTokens = actual.split(/\s+/).filter(Boolean);
  const expectedTokens = expected.split(/\s+/).filter(Boolean);
  if (actualTokens.length !== expectedTokens.length) return false;

  for (let i = 0; i < actualTokens.length; i += 1) {
    if (actualTokens[i] === expectedTokens[i]) continue;
    const a = Number(actualTokens[i]);
    const b = Number(expectedTokens[i]);
    if (Number.isNaN(a) || Number.isNaN(b) || Math.abs(a - b) > floatTolerance) {
      return false;
    }
  }
  return true;
}

export async function compileAndRunC(code, stdinText = '', { std = 'c99', timeoutMs = 3000 } = {}) {
  const compiled = await compileCSource(code, { std });
  if (!compiled.ok) {
    return {
      compiled: false,
      compiler: compiled.compiler,
      compileError: compiled.compileError,
      compileWarnings: '',
      compileTimeMs: compiled.compileTimeMs,
      status: 'CE',
      stdout: '',
      stderr: '',
      exitCode: -1,
      runtimeMs: 0,
      truncated: false,
    };
  }

  try {
    const run = await runProcess(compiled.exePath, [], {
      cwd: compiled.workDir,
      stdinText,
      timeoutMs,
    });

    let status = 'OK';
    if (run.timedOut) status = 'TLE';
    else if (run.exitCode !== 0) status = 'RE';

    return {
      compiled: true,
      compiler: compiled.compiler,
      compileError: '',
      compileWarnings: compiled.compileWarnings,
      compileTimeMs: compiled.compileTimeMs,
      status,
      stdout: run.stdout,
      stderr: run.stderr,
      exitCode: run.exitCode,
      runtimeMs: run.runtimeMs,
      truncated: run.truncated,
    };
  } finally {
    cleanupWorkDir(compiled.workDir);
  }
}

export async function judgeCTestCases(code, testCases = [], { std = 'c99', timeoutMs = 3000 } = {}) {
  const compiled = await compileCSource(code, { std });
  if (!compiled.ok) {
    return {
      compiled: false,
      compiler: compiled.compiler,
      compileError: compiled.compileError,
      compileWarnings: '',
      compileTimeMs: compiled.compileTimeMs,
      passedCount: 0,
      totalCount: testCases.length,
      allPassed: false,
      results: testCases.map((tc) => ({
        id: tc.id,
        name: tc.name,
        hidden: Boolean(tc.hidden),
        status: 'CE',
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: '',
        stderr: '',
        runtimeMs: 0,
      })),
    };
  }

  const results = [];
  try {
    for (const tc of testCases) {
      const run = await runProcess(compiled.exePath, [], {
        cwd: compiled.workDir,
        stdinText: tc.input || '',
        timeoutMs,
      });

      let status = 'WA';
      if (run.timedOut) {
        status = 'TLE';
      } else if (run.exitCode !== 0) {
        status = 'RE';
      } else if (outputsMatch(run.stdout, tc.expectedOutput, tc.floatTolerance)) {
        status = 'AC';
      }

      results.push({
        id: tc.id,
        name: tc.name,
        hidden: Boolean(tc.hidden),
        status,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: run.stdout,
        stderr: run.stderr,
        exitCode: run.exitCode,
        runtimeMs: run.runtimeMs,
        truncated: run.truncated,
      });
    }
  } finally {
    cleanupWorkDir(compiled.workDir);
  }

  const passedCount = results.filter((r) => r.status === 'AC').length;
  return {
    compiled: true,
    compiler: compiled.compiler,
    compileError: '',
    compileWarnings: compiled.compileWarnings,
    compileTimeMs: compiled.compileTimeMs,
    passedCount,
    totalCount: results.length,
    allPassed: results.length > 0 && passedCount === results.length,
    results,
  };
}
