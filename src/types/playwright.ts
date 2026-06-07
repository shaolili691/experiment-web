export type TestStatus = 'passed' | 'failed' | 'skipped';

export interface TestCaseAttachment {
  name: string;
  path: string;
  contentType: string;
}

export type ErrorCategory =
  | 'Syntactic Correctness'
  | 'API Correctness'
  | 'Selector Validation'
  | 'Assertions Correctness'
  | 'Process Correctness'
  | 'Coverage Completeness';

export interface TestCase {
  id: string;
  title: string;
  file: string;
  scope: string;
  status: TestStatus;
  duration: number;
  errorMessage: string;
  errorCategory: ErrorCategory | null;
  retries: number;
  tags: string[];
  attachments?: TestCaseAttachment[];
  primaryErrorAttachmentPath?: string | null;
  primaryErrorAttachmentName?: string | null;
  primaryErrorAttachmentContentType?: string | null;
  errorDetail?: string | null;
  errorCodeDetail?: string | null;
  errorDetailPath?: string | null;
}

export interface ScopeRow {
  scope: string;
  testcases: number;
  exceptionCases: number;
  normalCases: number;
  skipped: number;
  'Syntactic Correctness': number;
  'API Correctness': number;
  'Selector Validation': number;
  'Assertions Correctness': number;
  'Process Correctness': number;
  'Coverage Completeness': number;
}

export interface ErrorBreakdownItem {
  category: ErrorCategory;
  count: number;
  cases: TestCase[];
}

export interface PlaywrightStats {
  runId?: number | null;
  sourceName?: string | null;
  sourcePath?: string | null;
  importedAt?: string | null;
  generatedAt: string;
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    passRate: number;
    totalDuration: number;
    coveredScopeCount: number;
    totalScopeCount: number;
  };
  globalCategoryScores: Record<ErrorCategory, number>;
  scopeRows: ScopeRow[];
  errorBreakdown: ErrorBreakdownItem[];
  slowestCases: TestCase[];
  uncoveredScopes: string[];
  allCases: TestCase[];
}

export interface PlaywrightRunSummary {
  id: number;
  sourceName: string;
  sourcePath: string;
  importedAt: string;
  stats: PlaywrightStats;
}

export const ERROR_CATEGORY_META: Record<ErrorCategory, { label: string; color: string; darkColor: string }> = {
  'Syntactic Correctness':  { label: 'Syntax Correctness', color: '#185FA5', darkColor: '#85B7EB' },
  'API Correctness':        { label: 'API Correctness', color: '#534AB7', darkColor: '#AFA9EC' },
  'Selector Validation':    { label: 'Selector Validation', color: '#854F0B', darkColor: '#EF9F27' },
  'Assertions Correctness': { label: 'Assertion Correctness', color: '#993C1D', darkColor: '#F09595' },
  'Process Correctness':    { label: 'Process Correctness', color: '#3B6D11', darkColor: '#97C459' },
  'Coverage Completeness':  { label: 'Coverage Completeness', color: '#5F5E5A', darkColor: '#B4B2A9' },
};
