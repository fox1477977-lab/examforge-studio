export type SubjectType = 'math' | 'c' | 'mixed';
export type QuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'fill_blank'
  | 'math_subjective'
  | 'c_code';

export interface QuestionImage {
  url: string;
  caption?: string;
}

export interface QuestionOption {
  key: string;
  text: string;
}

export interface RubricItem {
  id: string;
  criterion: string;
  points: number;
}

export interface CTestCase {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
  hidden?: boolean;
  floatTolerance?: number;
}

export interface Question {
  id: string;
  number: number;
  section: string;
  type: QuestionType;
  subject: 'math' | 'c';
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  stem: string;
  images: QuestionImage[];
  options: QuestionOption[];
  acceptableAnswers?: string[];
  starterCode?: string;
  testCases: CTestCase[];
  hiddenTestCount?: number;
  // Stripped during exam take mode
  answer?: string;
  referenceCode?: string;
  rubric?: RubricItem[];
  solution?: string;
}

export interface Exam {
  id: string;
  title: string;
  subtitle?: string;
  subject: SubjectType;
  sourceType: 'restored' | 'variant' | 'custom';
  sourceNote?: string;
  durationMinutes: number;
  totalPoints: number;
  tags: string[];
  createdAt: string;
  updatedAt?: string;
  questions: Question[];
}

export interface ExamSummaryItem {
  id: string;
  title: string;
  subtitle: string;
  subject: SubjectType;
  sourceType: 'restored' | 'variant' | 'custom';
  sourceNote: string;
  durationMinutes: number;
  totalPoints: number;
  questionCount: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  attemptCount: number;
  latestAttemptId: string | null;
  latestAttemptStatus: 'in_progress' | 'graded' | null;
  bestScore: number | null;
}

export interface CompilerInfo {
  available: boolean;
  id: string;
  name: string;
  version: string;
}

export interface PublicConfig {
  provider: string;
  baseUrl: string;
  model: string;
  reasonerModel: string;
  useReasonerForMath: boolean;
  temperature: number;
  hasApiKey: boolean;
  apiKeyMasked: string;
  visionBaseUrl: string;
  visionModel: string;
  hasVisionApiKey: boolean;
  visionApiKeyMasked: string;
  cTimeoutMs: number;
  cStd: string;
  syncRepo: string;
  syncBranch: string;
}

export interface GitHubSyncResult {
  ok: boolean;
  repo: string;
  branch: string;
  source: string;
  remoteExamCount: number;
  remoteAssetCount: number;
  addedExams: { id: string; title: string; filename: string }[];
  updatedExams: { id: string; title: string; filename: string }[];
  unchangedExams: number;
  skippedExams: { filename: string; reason: string }[];
  addedAssets: string[];
  updatedAssets: string[];
  unchangedAssets: number;
  syncedAt: string;
  exams: ExamSummaryItem[];
}

export interface CRunResult {
  compiled: boolean;
  compiler?: CompilerInfo;
  compileError: string;
  compileWarnings: string;
  compileTimeMs: number;
  status: 'OK' | 'CE' | 'TLE' | 'RE';
  stdout: string;
  stderr: string;
  exitCode: number;
  runtimeMs: number;
  truncated?: boolean;
}

export interface CTestCaseResult {
  id: string;
  name: string;
  hidden: boolean;
  status: 'AC' | 'WA' | 'TLE' | 'RE' | 'CE';
  input: string;
  expectedOutput: string;
  actualOutput: string;
  stderr: string;
  runtimeMs: number;
}

export interface CJudgeResult {
  compiled: boolean;
  compileError: string;
  compileWarnings: string;
  compileTimeMs: number;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  results: CTestCaseResult[];
}

export interface RubricBreakdownItem {
  id: string;
  criterion: string;
  maxPoints: number;
  earnedPoints: number;
  comment: string;
}

export interface GradedQuestion {
  questionId: string;
  number: number;
  section: string;
  type: QuestionType;
  subject: 'math' | 'c';
  tags: string[];
  maxPoints: number;
  earnedPoints: number;
  userAnswer: string;
  cJudgeResult: CJudgeResult | null;
  rubricBreakdown: RubricBreakdownItem[];
  feedback: string;
  errorCategory: string;
  detailedSolution: string;
  improvementTips: string;
  gradedBy: string;
  aiModel?: string;
}

export interface WeakPointItem {
  topic: string;
  severity: 'high' | 'medium' | 'low';
  reason: string;
  suggestion: string;
}

export interface ExamDiagnosisSummary {
  summary: string;
  strengths: string[];
  weakPoints: WeakPointItem[];
  nextStepAdvice: string;
  generatedBy?: string;
}

export interface Attempt {
  id: string;
  examId: string;
  examTitle: string;
  subject: SubjectType;
  status: 'in_progress' | 'graded';
  startedAt: string;
  submittedAt: string | null;
  durationSeconds: number;
  remainingSeconds: number;
  elapsedSeconds?: number;
  answers: Record<string, string>;
  flagged: string[];
  totalPoints: number;
  earnedPoints: number;
  gradedQuestions: GradedQuestion[];
  summary: ExamDiagnosisSummary | null;
  aiWarnings?: string[];
  addedMistakeIds?: string[];
}

export interface MistakeItem {
  id: string;
  examId: string;
  examTitle: string;
  attemptId: string;
  questionId: string;
  question: Question;
  userAnswer: string;
  earnedPoints: number;
  maxPoints: number;
  errorCategory: string;
  feedback: string;
  detailedSolution: string;
  rubricBreakdown: RubricBreakdownItem[];
  cJudgeResult: CJudgeResult | null;
  note: string;
  mastered: boolean;
  wrongCount: number;
  createdAt: string;
  updatedAt: string;
}
