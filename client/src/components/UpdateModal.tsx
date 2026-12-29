import React from 'react';
import {
  X,
  ArrowsClockwise,
  CheckCircle,
  WarningCircle,
  CloudArrowDown,
  SpinnerGap,
  ArrowSquareOut,
} from '@phosphor-icons/react';
import type { UpdateStatus } from '../updateTypes';

interface UpdateModalProps {
  open: boolean;
  status: UpdateStatus | null;
  checking: boolean;
  onRecheck: () => void;
  onClose: () => void;
}

const short = (sha: string) => (sha ? sha.slice(0, 7) : '—');

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  status,
  checking,
  onRecheck,
  onClose,
}) => {
  if (!open) return null;

  const failed = !!status && !status.ok;
  const hasUpdate = !!status?.ok && status.hasUpdate;
  const repoUrl = status ? `https://github.com/${status.repo}` : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="程序更新同步状态"
        className="ef-card w-full max-w-lg rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <CloudArrowDown size={20} className="text-[var(--primary)]" aria-hidden="true" />
            <h2 className="text-base font-semibold m-0">程序更新同步状态</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {!status ? (
            <div className="flex items-center gap-2 text-sm text-[var(--fg-muted)]">
              <SpinnerGap size={16} className="animate-spin" aria-hidden="true" />
              正在检查 GitHub 最新版本...
            </div>
          ) : (
            <>
              <div
                className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ${
                  failed
                    ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                    : hasUpdate
                      ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                      : 'bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                }`}
              >
                {failed ? (
                  <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                ) : hasUpdate ? (
                  <CloudArrowDown size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <div className="font-medium">
                  {failed
                    ? '暂时无法检查更新'
                    : hasUpdate
                      ? `发现新版本 v${status.latestVersion}，建议更新`
                      : '已是最新版本'}
                  {failed && (
                    <div className="mt-1 text-xs font-normal opacity-90 break-words">
                      {status.error}（可稍后重试，或检查网络 / 代理；不影响正常使用）
                    </div>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm m-0">
                <dt className="text-[var(--fg-muted)]">当前版本</dt>
                <dd className="m-0 font-mono">
                  v{status.currentVersion}
                  {status.currentBuild && ` · ${status.currentBuild}`}
                  {status.localCommit && ` · ${short(status.localCommit)}`}
                </dd>
                <dt className="text-[var(--fg-muted)]">最新版本</dt>
                <dd className="m-0 font-mono">
                  {status.ok
                    ? `v${status.latestVersion}${status.latestBuild ? ` · ${status.latestBuild}` : ''}${
                        status.remoteCommit ? ` · ${short(status.remoteCommit)}` : ''
                      }`
                    : '—'}
                </dd>
                <dt className="text-[var(--fg-muted)]">同步源</dt>
                <dd className="m-0 font-mono">
                  {status.repo}@{status.branch}
                </dd>
                <dt className="text-[var(--fg-muted)]">安装方式</dt>
                <dd className="m-0">{status.updateMode === 'git' ? 'git 克隆' : 'ZIP 下载'}</dd>
              </dl>

              {status.changelog.length > 0 && (
                <section>
                  <h3 className="text-sm font-semibold m-0 mb-1.5">
                    {hasUpdate ? '新版本更新内容' : '当前版本更新内容'}
                  </h3>
                  <ul className="m-0 pl-5 text-sm text-[var(--fg-muted)] space-y-1 list-disc">
                    {status.changelog.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              )}

              {hasUpdate && (
                <section>
                  <h3 className="text-sm font-semibold m-0 mb-1.5">如何更新</h3>
                  <ol className="m-0 pl-5 text-sm text-[var(--fg-muted)] space-y-1 list-decimal">
                    {status.instructions.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-6 py-3 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={onRecheck}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <ArrowsClockwise size={15} className={checking ? 'animate-spin' : ''} aria-hidden="true" />
            重新检查
          </button>
          <div className="flex items-center gap-2">
            {status && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-[var(--primary)] hover:bg-[var(--primary-soft)]"
              >
                <ArrowSquareOut size={15} aria-hidden="true" />
                打开 GitHub
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-sm font-medium bg-[var(--primary)] text-white cursor-pointer"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
