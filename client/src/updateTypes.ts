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
