export interface UpdateStatus {
  ok: boolean;
  repo: string;
  branch: string;
  currentVersion: string;
  currentBuild: string;
  latestVersion: string;
  latestBuild: string;
  localCommit: string;
  remoteCommit: string;
  remoteCommitMessage: string;
  remoteCommitDate: string;
  hasUpdate: boolean;
  updateMode: 'git' | 'zip';
  changelog: string[];
  instructions: string[];
  checkedAt: string;
  error: string;
}

export interface UpdateJob {
  id: string;
  status: 'idle' | 'running' | 'success' | 'error';
  mode: 'git' | 'zip';
  repo: string;
  branch: string;
  step: string;
  progress: number;
  logs: string[];
  startedAt: string;
  finishedAt: string | null;
  fromVersion: string;
  toVersion: string;
  fromCommit: string;
  toCommit: string;
  updatedFilesCount: number;
  needsRestart: boolean;
  rebuiltClient: boolean;
  installedDeps: boolean;
  error: string;
}
