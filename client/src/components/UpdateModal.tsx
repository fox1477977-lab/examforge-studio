import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ArrowsClockwise,
  CheckCircle,
  WarningCircle,
  SpinnerGap,
  ArrowSquareOut,
  ShieldCheck,
  Power,
  DownloadSimple,
} from '@phosphor-icons/react';
import { api } from '../api';
import type { UpdateJob, UpdateStatus } from '../updateTypes';

interface UpdateModalProps {
  open: boolean;
  status: UpdateStatus | null;
  checking: boolean;
  inExam?: boolean;
  onRecheck: () => void;
  onClose: () => void;
}

const short = (sha: string) => (sha ? sha.slice(0, 7) : '—');

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  status,
  checking,
  inExam = false,
  onRecheck,
  onClose,
}) => {
  const [job, setJob] = useState<UpdateJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState('');
  const [showManual, setShowManual] = useState(false);
  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const lastDoneJobIdRef = useRef<string>('');

  // Load any running/recent job when modal opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    api
      .getUpdateJob()
      .then((res) => {
        if (active && res.job) {
          setJob(res.job);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  // Poll job while running
  useEffect(() => {
    if (!open || job?.status !== 'running') return;
    const timer = window.setInterval(() => {
      api
        .getUpdateJob()
        .then((res) => {
          if (res.job) {
            setJob(res.job);
            if (res.job.status === 'success' && lastDoneJobIdRef.current !== res.job.id) {
              lastDoneJobIdRef.current = res.job.id;
              onRecheck();
            }
          }
        })
        .catch(() => {});
    }, 800);
    return () => window.clearInterval(timer);
  }, [open, job?.status, onRecheck]);

  // Auto-scroll log output
  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [job?.logs?.length]);

  if (!open) return null;

  const failed = !!status && !status.ok;
  const hasUpdate = !!status?.ok && status.hasUpdate;
  const repoUrl = status ? `https://github.com/${status.repo}` : '';
  const isUpdating = starting || job?.status === 'running';
  const updateSucceeded = job?.status === 'success';
  const updateFailed = job?.status === 'error';

  const handleStartUpdate = async () => {
    setRestartError('');
    setStarting(true);
    try {
      const res = await api.applyUpdate();
      setJob(res.job);
    } catch (err) {
      setJob({
        id: 'local-err',
        status: 'error',
        mode: status?.updateMode || 'git',
        repo: status?.repo || '',
        branch: status?.branch || 'main',
        step: '启动更新失败',
        progress: 0,
        logs: [],
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        fromVersion: status?.currentVersion || '',
        toVersion: '',
        fromCommit: '',
        toCommit: '',
        updatedFilesCount: 0,
        needsRestart: false,
        rebuiltClient: false,
        installedDeps: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setStarting(false);
    }
  };

  const handleRestartAndReload = async () => {
    setRestarting(true);
    setRestartError('');
    try {
      await api.restartServer();
    } catch {
      // connection may close while restarting
    }

    const deadline = Date.now() + 20000;
    const pollHealth = async () => {
      await new Promise((r) => setTimeout(r, 700));
      while (Date.now() < deadline) {
        try {
          const res = await api.checkHealth();
          if (res.ok) {
            window.location.reload();
            return;
          }
        } catch {
          // still restarting
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      setRestarting(false);
      setRestartError('服务尚未响应，请关闭终端窗口后重新双击 start.bat，然后刷新浏览器。');
    };
    void pollHealth();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="程序更新同步状态"
        className="ef-card w-full max-w-lg rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <div>
            <h2 className="font-editorial text-lg font-semibold m-0 text-[var(--fg)]">程序更新</h2>
            <p className="text-xs text-[var(--fg-muted)] m-0 mt-0.5">
              检查 GitHub 最新版本并支持自动安全更新
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={restarting}
            aria-label="关闭"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {!status ? (
            <div className="flex items-center gap-2 text-sm text-[var(--fg-muted)]">
              <SpinnerGap size={15} className="animate-spin" aria-hidden="true" />
              正在检查 GitHub 最新版本...
            </div>
          ) : (
            <>
              {/* Quiet Status Row */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 flex items-start gap-2.5 text-sm">
                <span
                  className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                    failed
                      ? 'bg-[var(--warning)]'
                      : hasUpdate
                        ? 'bg-[var(--seal-dot)]'
                        : 'bg-[var(--accent-run)]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="font-medium text-[var(--fg)]">
                    {failed
                      ? '暂时无法检查更新'
                      : hasUpdate
                        ? `发现新版本 v${status.latestVersion}，支持一键自动更新`
                        : `当前已是最新版本 (v${status.currentVersion})`}
                  </div>
                  {failed && (
                    <div className="mt-1 text-xs text-[var(--fg-muted)] break-words">
                      {status.error}（可稍后重试，不影响正常使用）
                    </div>
                  )}
                </div>
              </div>

              {/* Hairline Metadata List */}
              <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-xs m-0">
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[var(--fg-subtle)]">当前版本</dt>
                  <dd className="m-0 font-mono tabular-nums text-[var(--fg)]">
                    v{status.currentVersion}
                    {status.currentBuild && ` · ${status.currentBuild}`}
                    {status.localCommit && ` · ${short(status.localCommit)}`}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[var(--fg-subtle)]">最新版本</dt>
                  <dd className="m-0 font-mono tabular-nums text-[var(--fg)]">
                    {status.ok
                      ? `v${status.latestVersion}${status.latestBuild ? ` · ${status.latestBuild}` : ''}${
                          status.remoteCommit ? ` · ${short(status.remoteCommit)}` : ''
                        }`
                      : '—'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[var(--fg-subtle)]">同步源</dt>
                  <dd className="m-0 font-mono text-[var(--fg-muted)]">
                    {status.repo}@{status.branch}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[var(--fg-subtle)]">安装方式</dt>
                  <dd className="m-0 text-[var(--fg-muted)]">
                    {status.updateMode === 'git'
                      ? 'Git 克隆（支持快进拉取）'
                      : 'ZIP 下载（免 Git 镜像更新）'}
                  </dd>
                </div>
              </dl>

              {inExam && hasUpdate && !isUpdating && !updateSucceeded && (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--warning)]/35 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
                  <WarningCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>当前正在答题中，建议先保存草稿或交卷后再执行更新。</span>
                </div>
              )}

              {/* One-click auto-update panel */}
              {(hasUpdate || job) && (
                <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                    <ShieldCheck
                      size={14}
                      className="text-[var(--accent-run)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>自动保护个人 API Key、作答记录与错题本</span>
                  </div>

                  {job && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--fg)] flex items-center gap-1.5">
                          {job.status === 'running' && (
                            <SpinnerGap size={13} className="animate-spin" aria-hidden="true" />
                          )}
                          {job.status === 'success' && (
                            <CheckCircle
                              size={13}
                              weight="fill"
                              className="text-[var(--accent-run)]"
                              aria-hidden="true"
                            />
                          )}
                          {job.status === 'error' && (
                            <WarningCircle
                              size={13}
                              weight="fill"
                              className="text-[var(--danger)]"
                              aria-hidden="true"
                            />
                          )}
                          {job.step}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--fg-subtle)]">
                          {job.progress}%
                        </span>
                      </div>

                      <div className="w-full h-1 rounded-full bg-[var(--border)] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            job.status === 'error'
                              ? 'bg-[var(--danger)]'
                              : job.status === 'success'
                                ? 'bg-[var(--accent-run)]'
                                : 'bg-[var(--fg)]'
                          }`}
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>

                      {job.error && (
                        <div className="rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] px-3 py-2 text-xs break-words">
                          {job.error}
                        </div>
                      )}

                      {job.logs.length > 0 && (
                        <div
                          ref={logBoxRef}
                          className="max-h-32 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[11px] leading-relaxed text-[var(--fg-muted)] space-y-0.5"
                        >
                          {job.logs.map((line, i) => (
                            <div key={`${i}-${line}`}>{line}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {restartError && (
                    <div className="rounded-lg bg-[var(--warning-soft)] text-[var(--warning)] px-3 py-2 text-xs">
                      {restartError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {hasUpdate && !updateSucceeded && (
                      <button
                        type="button"
                        onClick={() => void handleStartUpdate()}
                        disabled={isUpdating || restarting}
                        className="ef-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
                      >
                        {isUpdating ? (
                          <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <DownloadSimple size={14} weight="bold" aria-hidden="true" />
                        )}
                        {isUpdating ? '正在更新中...' : `一键更新到 v${status.latestVersion}`}
                      </button>
                    )}

                    {updateSucceeded && job.needsRestart && (
                      <button
                        type="button"
                        onClick={() => void handleRestartAndReload()}
                        disabled={restarting}
                        className="ef-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
                      >
                        {restarting ? (
                          <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Power size={14} weight="bold" aria-hidden="true" />
                        )}
                        {restarting ? '正在重启服务并刷新...' : '重启服务并刷新页面'}
                      </button>
                    )}

                    {updateSucceeded && !job.needsRestart && job.updatedFilesCount > 0 && (
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="ef-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
                      >
                        <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
                        立即刷新页面
                      </button>
                    )}

                    {updateFailed && !hasUpdate && (
                      <button
                        type="button"
                        onClick={() => void handleStartUpdate()}
                        disabled={isUpdating}
                        className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        重试更新
                      </button>
                    )}
                  </div>

                  {updateSucceeded && job.needsRestart && (
                    <p className="m-0 text-[11px] text-[var(--fg-subtle)]">
                      提示：点击上方按钮会自动重启后台服务并刷新页面；也可手动重新双击 start.bat。
                    </p>
                  )}
                </section>
              )}

              {/* Changelog */}
              {status.changelog.length > 0 && (
                <section className="space-y-2">
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--fg-subtle)] m-0">
                    {hasUpdate ? '新版本更新内容' : '当前版本更新内容'}
                  </h3>
                  <ul className="m-0 pl-4 text-xs sm:text-sm text-[var(--fg-muted)] space-y-1.5 list-disc">
                    {status.changelog.map((line) => (
                      <li key={line} className="leading-relaxed">
                        {line}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(hasUpdate || updateFailed) && (
                <section className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowManual((v) => !v)}
                    className="text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)] underline underline-offset-4 cursor-pointer bg-transparent border-0 p-0"
                  >
                    {showManual ? '收起手动更新步骤' : '查看手动更新步骤（备用）'}
                  </button>
                  {(showManual || updateFailed) && (
                    <ol className="m-0 mt-2 pl-5 text-xs text-[var(--fg-muted)] space-y-1 list-decimal">
                      {status.instructions.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ol>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-6 py-3.5 border-t border-[var(--border)] bg-[var(--surface-subtle)]/70">
          <button
            type="button"
            onClick={onRecheck}
            disabled={checking || isUpdating || restarting}
            className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            <ArrowsClockwise
              size={14}
              className={checking ? 'animate-spin' : ''}
              aria-hidden="true"
            />
            重新检查
          </button>
          <div className="flex items-center gap-2">
            {status && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noreferrer"
                className="ef-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium no-underline"
              >
                <ArrowSquareOut size={14} aria-hidden="true" />
                GitHub
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={restarting}
              className="ef-btn-primary px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
