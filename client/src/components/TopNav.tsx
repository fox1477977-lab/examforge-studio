import React, { useEffect, useState } from 'react';
import {
  Exam,
  Scan,
  Notebook,
  GearSix,
  Sun,
  Moon,
  ArrowUpRight,
} from '@phosphor-icons/react';
import type { CompilerInfo, PublicConfig } from '../types';
import type { UpdateStatus } from '../updateTypes';

export type NavTab = 'library' | 'restore' | 'mistakes';

interface TopNavProps {
  activeTab: NavTab;
  inExam: boolean;
  mistakeCount: number;
  dark: boolean;
  config: PublicConfig | null;
  compiler: CompilerInfo | null;
  updateStatus: UpdateStatus | null;
  onOpenUpdate: () => void;
  onNavigate: (tab: NavTab) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  inExam,
  mistakeCount,
  dark,
  config,
  compiler,
  updateStatus,
  onOpenUpdate,
  onNavigate,
  onToggleTheme,
  onOpenSettings,
}) => {
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    const onScroll = () => setDocked(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'library', label: '试卷库', icon: <Exam size={15} aria-hidden="true" /> },
    { id: 'restore', label: '原题还原', icon: <Scan size={15} aria-hidden="true" /> },
    {
      id: 'mistakes',
      label: '错题本',
      icon: <Notebook size={15} aria-hidden="true" />,
      badge: mistakeCount,
    },
  ];

  const hasUpdate = Boolean(updateStatus?.ok && updateStatus.hasUpdate);
  const updateFailed = Boolean(updateStatus && !updateStatus.ok);
  const compilerReady = Boolean(compiler?.available);

  const statusTooltip = [
    updateStatus?.ok
      ? hasUpdate
        ? `发现新版本 v${updateStatus.latestVersion}`
        : `程序 v${updateStatus.currentVersion} 已最新`
      : '点击查看程序更新状态',
    compiler
      ? compilerReady
        ? `C 编译器就绪 (${compiler.name})`
        : '未检测到本地 C 编译器'
      : '正在检测 C 编译器',
  ].join(' · ');

  return (
    <header
      className={`sticky top-0 z-30 transition-all duration-200 ${
        docked ? 'pt-2.5 px-4 sm:px-6 pointer-events-none' : ''
      }`}
    >
      <div
        style={docked ? { boxShadow: 'var(--dock-shadow)' } : undefined}
        className={`pointer-events-auto mx-auto flex items-center justify-between gap-4 transition-all duration-200 backdrop-blur-xl ${
          docked
            ? 'max-w-5xl h-13 px-4 sm:px-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/90'
            : 'max-w-6xl h-15 px-5 sm:px-8 border-b border-[var(--border)] bg-[var(--bg)]/88'
        }`}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
        >
          <img
            src="/ef-mark.svg"
            alt="EF"
            className="w-7 h-7 rounded-[7px] transition-transform duration-150 group-hover:scale-[1.03]"
          />
          <div className="flex items-baseline gap-2">
            <span className="font-editorial text-[16px] font-semibold text-[var(--fg)] leading-none">
              ExamForge
            </span>
            <span className="hidden lg:inline font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--fg-subtle)]">
              Studio
            </span>
          </div>
        </button>

        {/* Center Minimal Tabs */}
        <nav aria-label="主导航" className="flex items-center gap-1">
          {navItems.map((item) => {
            const active = !inExam && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--surface-subtle)] text-[var(--fg)] font-semibold'
                    : 'text-[var(--fg-muted)] font-medium hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)]/60'
                }`}
              >
                <span className={active ? 'opacity-90' : 'opacity-60'}>{item.icon}</span>
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="ml-0.5 text-[11px] font-mono tabular-nums text-[var(--fg-subtle)]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenUpdate}
            title={statusTooltip}
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono tabular-nums border cursor-pointer transition-colors whitespace-nowrap ${
              hasUpdate
                ? 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)]'
                : 'border-transparent hover:border-[var(--border)] hover:bg-[var(--surface-subtle)] text-[var(--fg-subtle)] hover:text-[var(--fg-muted)]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                hasUpdate
                  ? 'bg-[var(--seal-dot)]'
                  : updateFailed
                    ? 'bg-[var(--warning)]'
                    : compilerReady
                      ? 'bg-[var(--accent-run)]'
                      : 'bg-[var(--fg-subtle)]'
              }`}
              aria-hidden="true"
            />
            <span>
              {!updateStatus
                ? 'v—'
                : hasUpdate
                  ? `更新 v${updateStatus.latestVersion}`
                  : `v${updateStatus.currentVersion}`}
            </span>
            {hasUpdate && <ArrowUpRight size={11} aria-hidden="true" />}
          </button>

          {config && !config.hasApiKey && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] cursor-pointer transition-colors whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--warning)]" aria-hidden="true" />
              配置 AI
            </button>
          )}

          <div className="w-px h-4 bg-[var(--border)] mx-0.5 hidden sm:block" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? '切换到纸墨浅色模式' : '切换到幽墨深色模式'}
            title={dark ? '切换到纸墨浅色模式' : '切换到幽墨深色模式'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="打开设置"
            title={
              config?.hasApiKey
                ? `设置 · AI 已就绪 (${config.model})`
                : '设置 · 点击配置 AI 接口'
            }
            className="relative w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
          >
            <GearSix size={16} />
            {config?.hasApiKey && (
              <span
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent-run)]"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
