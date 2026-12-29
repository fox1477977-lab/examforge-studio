import React from 'react';
import {
  Exam,
  Scan,
  Notebook,
  GearSix,
  Sun,
  Moon,
  Cpu,
  Sparkle,
  CloudCheck,
  CloudArrowDown,
  CloudSlash,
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
  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'library', label: '试卷库', icon: <Exam size={17} aria-hidden="true" /> },
    { id: 'restore', label: '原题还原', icon: <Scan size={17} aria-hidden="true" /> },
    {
      id: 'mistakes',
      label: '错题本',
      icon: <Notebook size={17} aria-hidden="true" />,
      badge: mistakeCount,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <div className="w-8 h-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center font-mono font-bold text-sm shadow-xs">
            EF
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight leading-tight">ExamForge Studio</div>
            <div className="text-[11px] text-[var(--fg-subtle)] leading-tight hidden sm:block">
              数学 &amp; C 语言原题交互考场
            </div>
          </div>
        </button>

        {/* Nav Tabs */}
        <nav aria-label="主导航" className="flex items-center gap-1">
          {navItems.map((item) => {
            const active = !inExam && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[11px] font-mono bg-[var(--danger-soft)] text-[var(--danger)] font-semibold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Status Pills & Controls */}
        <div className="flex items-center gap-2">
          <div
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border border-[var(--border)] bg-[var(--surface-subtle)] whitespace-nowrap shrink-0"
            title={compiler?.version || '本地 C 语言编译器状态'}
          >
            <Cpu
              size={13}
              className={
                !compiler
                  ? 'text-[var(--fg-subtle)]'
                  : compiler.available
                    ? 'text-[var(--accent-run)]'
                    : 'text-[var(--danger)]'
              }
              aria-hidden="true"
            />
            <span className="text-[var(--fg-muted)]">
              {!compiler ? '检测 C 编译器...' : compiler.available ? 'C 编译器就绪' : '无 C 编译器'}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenUpdate}
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              updateStatus?.ok && updateStatus.hasUpdate
                ? 'border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)]'
                : updateStatus && !updateStatus.ok
                  ? 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg-subtle)]'
                  : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg-muted)]'
            }`}
            title="查看程序版本与 GitHub 更新同步状态"
          >
            {updateStatus?.ok && updateStatus.hasUpdate ? (
              <CloudArrowDown size={13} weight="fill" aria-hidden="true" />
            ) : updateStatus && !updateStatus.ok ? (
              <CloudSlash size={13} aria-hidden="true" />
            ) : (
              <CloudCheck size={13} aria-hidden="true" />
            )}
            <span className="font-mono">
              {!updateStatus
                ? '检查更新...'
                : updateStatus.ok && updateStatus.hasUpdate
                  ? `新版本 v${updateStatus.latestVersion}`
                  : updateStatus.ok
                    ? `v${updateStatus.currentVersion} 已最新`
                    : `v${updateStatus.currentVersion} 检查失败`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              config?.hasApiKey
                ? 'border-[var(--accent-run)]/30 bg-[var(--accent-run-soft)] text-[var(--accent-run)]'
                : 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)]'
            }`}
            title="点击配置 DeepSeek API Key"
          >
            <Sparkle size={13} weight="fill" aria-hidden="true" />
            <span>{config?.hasApiKey ? `DeepSeek · ${config.model}` : '配置 DeepSeek API'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
            className="p-2 rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="打开设置"
            className="p-2 rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
          >
            <GearSix size={18} />
          </button>
        </div>
      </div>
    </header>
  );
};
