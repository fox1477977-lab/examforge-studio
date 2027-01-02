import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { SettingsModal } from './components/SettingsModal';
import { TopNav, type NavTab } from './components/TopNav';
import { UpdateModal } from './components/UpdateModal';
import { ExamRoomPage } from './pages/ExamRoomPage';
import { LibraryPage } from './pages/LibraryPage';
import { MistakesPage } from './pages/MistakesPage';
import { ReportPage } from './pages/ReportPage';
import { RestorePage } from './pages/RestorePage';
import type {
  Attempt,
  CompilerInfo,
  Exam,
  ExamSummaryItem,
  MistakeItem,
  PublicConfig,
} from './types';
import type { UpdateStatus } from './updateTypes';

type ActiveView =
  | { kind: 'tab'; tab: NavTab }
  | { kind: 'exam'; attempt: Attempt; exam: Exam }
  | { kind: 'report'; attempt: Attempt; exam: Exam };

export function App() {
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('examforge-theme');
    return saved ? saved === 'dark' : false;
  });

  const [view, setView] = useState<ActiveView>({ kind: 'tab', tab: 'library' });
  const [exams, setExams] = useState<ExamSummaryItem[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [compiler, setCompiler] = useState<CompilerInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);

  const checkUpdate = useCallback(async (force = false) => {
    setUpdateChecking(true);
    try {
      setUpdateStatus(await api.getUpdateStatus(force));
    } catch (err) {
      console.error('Failed to check update:', err);
    } finally {
      setUpdateChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkUpdate();
  }, [checkUpdate]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('examforge-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, examRes, attRes, misRes] = await Promise.all([
        api.getConfig(),
        api.listExams(),
        api.listAttempts(),
        api.listMistakes(),
      ]);
      setConfig(cfgRes.config);
      setCompiler(cfgRes.compiler);
      setExams(examRes.exams);
      setAttempts(attRes.attempts);
      setMistakes(misRes.mistakes);
    } catch (err) {
      console.error('Failed to load initial data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleStartExam = async (examId: string) => {
    const res = await api.startAttempt(examId);
    setView({ kind: 'exam', attempt: res.attempt, exam: res.exam });
    void refreshAll();
  };

  const handleOpenAttempt = async (attemptId: string) => {
    const res = await api.getAttempt(attemptId);
    if (res.attempt.status === 'graded') {
      setView({ kind: 'report', attempt: res.attempt, exam: res.exam });
    } else {
      setView({ kind: 'exam', attempt: res.attempt, exam: res.exam });
    }
  };

  const unmasteredMistakes = mistakes.filter((m) => !m.mastered).length;

  return (
    <div className="min-h-screen flex flex-col">
      {view.kind !== 'exam' && (
        <TopNav
          activeTab={view.kind === 'tab' ? view.tab : 'library'}
          inExam={view.kind === 'report'}
          mistakeCount={unmasteredMistakes}
          dark={dark}
          config={config}
          compiler={compiler}
          updateStatus={updateStatus}
          onOpenUpdate={() => setUpdateOpen(true)}
          onNavigate={(tab) => {
            setView({ kind: 'tab', tab });
            void refreshAll();
          }}
          onToggleTheme={() => setDark((d) => !d)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      <main className="flex-1">
        {view.kind === 'tab' && view.tab === 'library' && (
          <LibraryPage
            exams={exams}
            attempts={attempts}
            mistakeCount={unmasteredMistakes}
            loading={loading}
            syncRepo={config?.syncRepo}
            onStartExam={handleStartExam}
            onOpenAttempt={handleOpenAttempt}
            onGoRestore={() => setView({ kind: 'tab', tab: 'restore' })}
            onRefresh={() => void refreshAll()}
          />
        )}

        {view.kind === 'tab' && view.tab === 'restore' && (
          <RestorePage
            onExamSaved={async (examId, startImmediately) => {
              await refreshAll();
              if (startImmediately) {
                await handleStartExam(examId);
              } else {
                setView({ kind: 'tab', tab: 'library' });
              }
            }}
          />
        )}

        {view.kind === 'tab' && view.tab === 'mistakes' && (
          <MistakesPage
            mistakes={mistakes}
            onRefresh={() => void refreshAll()}
            onStartVariantExam={async (examId) => {
              await refreshAll();
              await handleStartExam(examId);
            }}
          />
        )}

        {view.kind === 'exam' && (
          <ExamRoomPage
            attempt={view.attempt}
            exam={view.exam}
            dark={dark}
            onToggleTheme={() => setDark((d) => !d)}
            onExit={() => {
              setView({ kind: 'tab', tab: 'library' });
              void refreshAll();
            }}
            onSubmitted={(gradedAttempt, fullExam) => {
              setView({ kind: 'report', attempt: gradedAttempt, exam: fullExam });
              void refreshAll();
            }}
          />
        )}

        {view.kind === 'report' && (
          <ReportPage
            attempt={view.attempt}
            exam={view.exam}
            onBackLibrary={() => {
              setView({ kind: 'tab', tab: 'library' });
              void refreshAll();
            }}
            onGoMistakes={() => {
              setView({ kind: 'tab', tab: 'mistakes' });
              void refreshAll();
            }}
            onRetake={handleStartExam}
            onOpenSettings={() => setSettingsOpen(true)}
            onStartVariantExam={async (examId) => {
              await refreshAll();
              await handleStartExam(examId);
            }}
            onAttemptUpdated={(nextAttempt) => {
              setView({ kind: 'report', attempt: nextAttempt, exam: view.exam });
              void refreshAll();
            }}
          />
        )}
      </main>

      <UpdateModal
        open={updateOpen}
        status={updateStatus}
        checking={updateChecking}
        inExam={view.kind === 'exam'}
        onRecheck={() => void checkUpdate(true)}
        onClose={() => setUpdateOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        config={config}
        compiler={compiler}
        onClose={() => setSettingsOpen(false)}
        onSaved={(nextCfg) => {
          setConfig(nextCfg);
        }}
      />
    </div>
  );
}

export default App;
