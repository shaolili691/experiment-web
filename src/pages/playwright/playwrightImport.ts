import JSZip from 'jszip';
import { ErrorCategory, PlaywrightStats, ScopeRow, TestCase, TestCaseAttachment } from '../../types/playwright.ts';

const SCOPES = [
  'CreateUser',
  'UpdateUserBasic',
  'UpdateUserPassword',
  'DeleteUser',
  'BatchDeleteUsers',
  'SetUserStatus',
  'ListUsers',
  'GetUserDetails',
  'InitUserManagement',
];

const ERROR_CATEGORIES: Record<ErrorCategory, { patterns: RegExp[] }> = {
  'Syntactic Correctness': {
    patterns: [
      /SyntaxError/i,
      /unexpected token/i,
      /is not defined/i,
      /cannot read propert/i,
      /undefined is not/i,
      /null is not/i,
      /ReferenceError/i,
      /cannot use import statement/i,
      /unterminated string/i,
      /invalid regular expression/i,
      /parsing error/i,
      /ts\d{4}/i,
    ],
  },
  'API Correctness': {
    patterns: [
      /is not a function/i,
      /method.*not.*exist/i,
      /No such method/i,
      /unknown method/i,
      /page\.[\w$]+.*is not/i,
      /browser\.[\w$]+.*is not/i,
      /context\.[\w$]+.*is not/i,
      /locator\.[\w$]+.*is not/i,
      /expect\.to[A-Za-z]+ is not a function/i,
    ],
  },
  'Selector Validation': {
    patterns: [
      /locator\(/i,
      /css selector/i,
      /xpath/i,
      /getByRole/i,
      /getByText/i,
      /getByLabel/i,
      /getByPlaceholder/i,
      /data-testid/i,
      /nth\(\d+\)/i,
      /aria-/i,
      /waiting for selector/i,
      /strict mode violation/i,
      /element.*not found/i,
      /no element.*matches/i,
      /resolved to 0 elements/i,
      /resolved to \d+ elements/i,
      /selector.*did not match/i,
    ],
  },
  'Assertions Correctness': {
    patterns: [
      /AssertionError/i,
      /expect\(/i,
      /toHaveText/i,
      /toBeVisible/i,
      /toEqual/i,
      /toBe\b/i,
      /toContain/i,
      /toHaveValue/i,
      /toHaveCount/i,
      /Expected.*received/i,
      /expected.*but got/i,
      /expected.*to/i,
      /missing assertion/i,
      /assertion.*missing/i,
      /postcondition/i,
      /should assert/i,
    ],
  },
  'Process Correctness': {
    patterns: [
      /TimeoutError/i,
      /timeout.*exceeded/i,
      /navigation.*failed/i,
      /net::/i,
      /ERR_/i,
      /page.*closed/i,
      /context.*closed/i,
      /Target.*closed/i,
      /connection.*refused/i,
      /ECONNREFUSED/i,
      /did not finish/i,
      /race condition/i,
      /sequence/i,
      /order of steps/i,
      /given[- ]when[- ]then/i,
      /precondition.*not met/i,
    ],
  },
  'Coverage Completeness': {
    patterns: [
      /skip/i,
      /todo/i,
      /fixme/i,
      /not implemented/i,
      /pending/i,
      /wip/i,
      /no tests found/i,
      /no test found/i,
      /did not match any test/i,
      /uncovered/i,
      /missing scenario/i,
      /exception scenario.*missing/i,
      /happy path.*missing/i,
      /coverage.*incomplete/i,
      /precondition.*violation/i,
    ],
  },
};

const nowIso = () => new Date().toISOString();

const extractTags = (title = ''): string[] => title.match(/@\w+/g) || [];

const valueToText = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const message = typeof obj.message === 'string' ? obj.message : '';
    const valueText = typeof obj.value === 'string' ? obj.value : '';
    const stack = typeof obj.stack === 'string' ? obj.stack : '';
    const errors = Array.isArray(obj.errors) ? obj.errors.map((item) => valueToText(item)).filter(Boolean).join('\n') : '';
    return [message, valueText, stack, errors].filter(Boolean).join('\n');
  }
  return '';
};

const normalizePath = (path = ''): string => path.replace(/\\/g, '/').replace(/^\.\//, '');

const attachmentPathCandidates = (path = ''): string[] => {
  const normalized = normalizePath(path);
  const candidates = new Set<string>([normalized]);
  const dataIndex = normalized.indexOf('data/');
  if (dataIndex >= 0) {
    candidates.add(normalized.slice(dataIndex));
  }
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash >= 0) {
    candidates.add(normalized.slice(lastSlash + 1));
  }
  return [...candidates].filter(Boolean);
};

const extractErrorDetailsFromMarkdown = (markdown = ''): string => {
  const text = markdown.replace(/\r\n/g, '\n');
  const match = text.match(/# Error details\s*([\s\S]*?)(?:\n# [^\n]+\s*|\s*$)/i);
  return (match ? match[1] : text).trim();
};

const resolveAttachmentText = (
  attachment: any,
  attachmentTextByPath?: Map<string, string>,
): string => {
  const attachmentPath = typeof attachment?.path === 'string' ? attachment.path : '';
  if (!attachmentPath || !attachmentTextByPath) {
    return '';
  }

  for (const candidate of attachmentPathCandidates(attachmentPath)) {
    const text = attachmentTextByPath.get(candidate);
    if (text) {
      return attachment.contentType === 'text/markdown'
        ? extractErrorDetailsFromMarkdown(text)
        : text;
    }
  }

  return '';
};

const resolvePrimaryErrorDetail = (
  attachments: TestCaseAttachment[],
  attachmentTextByPath?: Map<string, string>,
): { errorDetail: string; errorCodeDetail: string; errorDetailPath: string | null } => {
  const primaryAttachment = pickPrimaryErrorAttachment(attachments);
  if (!primaryAttachment) {
    return { errorDetail: '', errorCodeDetail: '', errorDetailPath: null };
  }

  const detail = resolveAttachmentText(primaryAttachment, attachmentTextByPath);
  return {
    errorDetail: detail,
    errorCodeDetail: detail,
    errorDetailPath: primaryAttachment.path || null,
  };
};

const rehydrateCaseErrorDetail = (testCase: TestCase, attachmentTextByPath?: Map<string, string>): TestCase => {
  if ((testCase.errorDetail && String(testCase.errorDetail).trim()) || (testCase.errorCodeDetail && String(testCase.errorCodeDetail).trim())) {
    return testCase;
  }

  const attachments = (testCase.attachments && testCase.attachments.length > 0)
    ? testCase.attachments
    : (testCase.primaryErrorAttachmentPath
      ? [{
        name: testCase.primaryErrorAttachmentName || '',
        path: testCase.primaryErrorAttachmentPath,
        contentType: testCase.primaryErrorAttachmentContentType || '',
      }]
      : []);

  const { errorDetail, errorCodeDetail, errorDetailPath } = resolvePrimaryErrorDetail(attachments, attachmentTextByPath);

  if (!errorDetail && !errorCodeDetail && !errorDetailPath) {
    return testCase;
  }

  return {
    ...testCase,
    errorDetail: errorDetail || testCase.errorDetail || null,
    errorCodeDetail: errorCodeDetail || testCase.errorCodeDetail || null,
    errorDetailPath: errorDetailPath || testCase.errorDetailPath || testCase.primaryErrorAttachmentPath || null,
  };
};

const scoreErrorText = (text: string, title = ''): number => {
  let score = text.length;
  if (/error|assert|timeout|fail|stack|expect|selector|locator|referenceerror|typeerror/i.test(text)) {
    score += 200;
  }
  if (text.includes('\n')) {
    score += 100;
  }
  if (title && text.trim() === title.trim()) {
    score -= 500;
  }
  return score;
};

const normalizeErrorText = (text = ''): string => text.replace(/\r\n/g, '\n').trim();

const collectAttachments = (test: any, results: any[]): TestCaseAttachment[] => {
  const collected: TestCaseAttachment[] = [];

  const pushAttachment = (attachment: any) => {
    const path = typeof attachment?.path === 'string' ? normalizePath(attachment.path) : '';
    if (!path) return;
    const name = typeof attachment?.name === 'string' ? attachment.name : '';
    const contentType = typeof attachment?.contentType === 'string' ? attachment.contentType : '';

    if (!collected.some((item) => item.path === path && item.name === name)) {
      collected.push({ name, path, contentType });
    }
  };

  for (const result of results) {
    if (Array.isArray(result?.attachments)) {
      for (const attachment of result.attachments) {
        pushAttachment(attachment);
      }
    }
  }

  if (Array.isArray(test?.attachments)) {
    for (const attachment of test.attachments) {
      pushAttachment(attachment);
    }
  }

  return collected;
};

const pickPrimaryErrorAttachment = (attachments: TestCaseAttachment[]): TestCaseAttachment | null => {
  if (!attachments.length) return null;

  return attachments.find((item) => /error-context/i.test(item.name))
    || attachments.find((item) => /markdown|text\/plain/i.test(item.contentType))
    || attachments.find((item) => /\.md$/i.test(item.path))
    || attachments[0];
};

const fallbackErrorText = (test: any, title = ''): string => {
  const titleText = normalizeErrorText(title || test?.title || test?.name || '');
  const pathText = normalizeErrorText(Array.isArray(test?.path) ? test.path.join(' ') : valueToText(test?.path));
  const fileText = normalizeErrorText(valueToText(test?.file));
  const scopeText = normalizeErrorText(valueToText(test?.scope));
  return [titleText, pathText, fileText, scopeText].filter(Boolean).join('\n');
};

const extractErrorMessage = (test: any, results: any[], title = '', attachmentTextByPath?: Map<string, string>): string => {
  const candidates: string[] = [];

  for (const result of results) {
    candidates.push(
      valueToText(result?.error),
      valueToText(result?.errors),
      valueToText(result?.stack),
      valueToText(result?.output),
      valueToText(result?.stdout),
      valueToText(result?.stderr),
    );

    if (Array.isArray(result?.attachments)) {
      for (const attachment of result.attachments) {
        const attachmentText = resolveAttachmentText(attachment, attachmentTextByPath);
        if (attachmentText) {
          candidates.push(attachmentText);
        }
      }
    }
  }

  candidates.push(
    valueToText(test?.error),
    valueToText(test?.errors),
    valueToText(test?.errorMessage),
    valueToText(test?.stack),
    valueToText(test?.stdout),
    valueToText(test?.stderr),
  );

  const filtered = candidates
    .map((item) => normalizeErrorText(item))
    .filter((item) => Boolean(item) && item !== title.trim())
    .sort((left, right) => scoreErrorText(right, title) - scoreErrorText(left, title));

  return filtered[0] || normalizeErrorText(valueToText(test?.errorMessage)) || fallbackErrorText(test, title);
};

// Sort longest-first so "BatchDeleteUsers" is checked before the shorter "DeleteUser"
// that it contains as a substring.
const SCOPES_BY_LENGTH = [...SCOPES].sort((a, b) => b.length - a.length);

const inferScope = (title = ''): string => {
  const lower = title.toLowerCase();
  for (const scope of SCOPES_BY_LENGTH) {
    if (lower.includes(scope.toLowerCase())) {
      return scope;
    }
  }
  return 'General';
};

const categorizeError = (message = ''): ErrorCategory => {
  if (!message) return 'Coverage Completeness';
  if (/^Error: No tests found/i.test(message) || /did not match any test/i.test(message)) {
    return 'Coverage Completeness';
  }
  for (const [category, config] of Object.entries(ERROR_CATEGORIES) as Array<[ErrorCategory, { patterns: RegExp[] }]>) {
    if (config.patterns.some((pattern) => pattern.test(message))) return category;
  }
  return 'Process Correctness';
};

const classifyFailedCase = (testCase: TestCase): ErrorCategory => {
  const message = [testCase.errorMessage, testCase.title, testCase.file, testCase.scope].filter(Boolean).join('\n');
  const category = categorizeError(message);
  if (category !== 'Coverage Completeness') {
    return category;
  }

  const title = testCase.title.toLowerCase();
  const titleHints = ['create', 'update', 'delete', 'password', 'status', 'list', 'details', 'user'];
  if (titleHints.some((hint) => title.includes(hint))) {
    return 'Process Correctness';
  }

  return category;
};

const scoreCategory = (cases: TestCase[], category: ErrorCategory): number => {
  if (category === 'Coverage Completeness') {
    const coveredScopes = new Set(cases.map((item) => item.scope).filter((scope) => scope !== 'General'));
    return SCOPES.length === 0 ? 100 : Math.round((coveredScopes.size / SCOPES.length) * 100);
  }

  const relevant = cases.filter((item) => item.status !== 'skipped');
  if (!relevant.length) return 0;

  const failedInCategory = relevant.filter((item) => item.status === 'failed' && item.errorCategory === category);
  return Math.round(((relevant.length - failedInCategory.length) / relevant.length) * 100);
};

const getReportedDuration = (report: any): number => Number(report?.stats?.duration || 0);

const parseFilesReport = (report: any, attachmentTextByPath?: Map<string, string>, stepDataByTestId?: Map<string, string>): TestCase[] => {
  const cases: TestCase[] = [];
  const files = Array.isArray(report?.files) ? report.files : [];

  for (const fileEntry of files) {
    const fileName = fileEntry.fileName || fileEntry.file || fileEntry.path || '';
    const tests = Array.isArray(fileEntry.tests) ? fileEntry.tests : [];

    for (const test of tests) {
      const results = Array.isArray(test.results) ? test.results : [];
      const firstResult = results[0] || {};
      const errorMessage = extractErrorMessage(test, results, test.title || '', attachmentTextByPath);
      const attachments = collectAttachments(test, results);
      const primaryAttachment = pickPrimaryErrorAttachment(attachments);
      const { errorDetail, errorCodeDetail, errorDetailPath } = resolvePrimaryErrorDetail(attachments, attachmentTextByPath);
      const scopeSource = [fileName, ...(Array.isArray(test.path) ? test.path : []), test.title].filter(Boolean).join(' ');
      const status = test.ok
        ? 'passed'
        : test.outcome === 'skipped'
          ? 'skipped'
          : firstResult.status === 'skipped'
            ? 'skipped'
            : 'failed';
      const testId = String(test.testId || `case-${cases.length}`);
      const stepDetail = stepDataByTestId?.get(testId) ?? null;

      cases.push({
        id: testId,
        title: test.title || 'Unnamed',
        file: test.location?.file || fileName || '',
        scope: inferScope(scopeSource),
        status,
        duration: Number(test.duration || firstResult.duration || 0),
        errorMessage,
        errorCategory: status === 'failed' ? classifyFailedCase({
          id: String(test.testId || `case-${cases.length}`),
          title: test.title || 'Unnamed',
          file: test.location?.file || fileName || '',
          scope: inferScope(scopeSource),
          status,
          duration: Number(test.duration || firstResult.duration || 0),
          errorMessage,
          errorCategory: null,
          retries: Math.max(results.length - 1, 0),
          tags: Array.isArray(test.tags) && test.tags.length ? test.tags : extractTags(test.title),
        }) : null,
        retries: Math.max(results.length - 1, 0),
        tags: Array.isArray(test.tags) && test.tags.length ? test.tags : extractTags(test.title),
        attachments,
        primaryErrorAttachmentPath: primaryAttachment?.path || null,
        primaryErrorAttachmentName: primaryAttachment?.name || null,
        primaryErrorAttachmentContentType: primaryAttachment?.contentType || null,
        errorDetail,
        errorCodeDetail: stepDetail || errorCodeDetail,
        errorDetailPath,
      });
    }
  }

  return cases;
};

const parseSuitesReport = (report: any, attachmentTextByPath?: Map<string, string>): TestCase[] => {
  const cases: TestCase[] = [];

  const walkSuites = (suites: any[] = [], parentScope = '') => {
    for (const suite of suites) {
      const suiteTitle = suite.title || '';
      const inferredScope = inferScope(suiteTitle);
      const scopeHint = inferredScope !== 'General' ? inferredScope : parentScope;

      const specs = Array.isArray(suite.specs) ? suite.specs : [];
      for (const spec of specs) {
        const tests = Array.isArray(spec.tests) ? spec.tests : [];
        const test = tests[0] || {};
        const results = Array.isArray(test.results) ? test.results : [];
        const result = results[0] || {};
        const errorMessage = extractErrorMessage(test, results, spec.title || test.title || '', attachmentTextByPath);
        const attachments = collectAttachments(test, results);
        const primaryAttachment = pickPrimaryErrorAttachment(attachments);
        const { errorDetail, errorCodeDetail, errorDetailPath } = resolvePrimaryErrorDetail(attachments, attachmentTextByPath);

        const status = spec.ok
          ? 'passed'
          : test.status === 'skipped' || result.status === 'skipped'
            ? 'skipped'
            : 'failed';

        const scope = inferScope(spec.title) !== 'General'
          ? inferScope(spec.title)
          : scopeHint || 'General';

        cases.push({
          id: String(spec.id || `case-${cases.length}`),
          title: spec.title || 'Unnamed',
          file: spec.file || suite.file || '',
          scope,
          status,
          duration: Number(result.duration || 0),
          errorMessage,
          errorCategory: status === 'failed' ? classifyFailedCase({
            id: String(spec.id || `case-${cases.length}`),
            title: spec.title || 'Unnamed',
            file: spec.file || suite.file || '',
            scope,
            status,
            duration: Number(result.duration || 0),
            errorMessage,
            errorCategory: null,
            retries: Math.max(tests.length - 1, 0),
            tags: extractTags(spec.title),
          }) : null,
          retries: Math.max(tests.length - 1, 0),
          tags: extractTags(spec.title),
          attachments,
          primaryErrorAttachmentPath: primaryAttachment?.path || null,
          primaryErrorAttachmentName: primaryAttachment?.name || null,
          primaryErrorAttachmentContentType: primaryAttachment?.contentType || null,
          errorDetail,
          errorCodeDetail,
          errorDetailPath,
        });
      }

      walkSuites(Array.isArray(suite.suites) ? suite.suites : [], scopeHint);
    }
  };

  if (Array.isArray(report?.suites)) {
    walkSuites(report.suites);
  } else if (report?.specs) {
    walkSuites([report]);
  }

  return cases;
};

const parseTopLevelErrors = (report: any): TestCase[] => {
  const cases: TestCase[] = [];
  const errors = Array.isArray(report?.errors) ? report.errors : [];

  errors.forEach((error: any, index: number) => {
    const message = valueToText(error);
    const stack = valueToText(error?.stack);
    const fileMatch = stack.match(/([A-Za-z]:\\[^:\r\n]+\.(?:ts|tsx|js|jsx))(?::\d+:\d+)?/);

    cases.push({
      id: `error-${index + 1}`,
      title: message ? message.split('\n')[0] : 'Playwright runtime error',
      file: fileMatch ? fileMatch[1] : '',
      scope: 'General',
      status: 'failed',
      duration: 0,
      errorMessage: message || stack,
      errorCategory: classifyFailedCase({
        id: `error-${index + 1}`,
        title: message ? message.split('\n')[0] : 'Playwright runtime error',
        file: fileMatch ? fileMatch[1] : '',
        scope: 'General',
        status: 'failed',
        duration: 0,
        errorMessage: message || stack,
        errorCategory: null,
        retries: 0,
        tags: [],
      }),
      retries: 0,
      tags: [],
      attachments: [],
      primaryErrorAttachmentPath: null,
      primaryErrorAttachmentName: null,
      primaryErrorAttachmentContentType: null,
      errorDetail: null,
      errorCodeDetail: null,
      errorDetailPath: null,
    });
  });

  return cases;
};

export const buildStatsFromCases = (cases: TestCase[], report: any = {}): PlaywrightStats => {
  const total = cases.length;
  const passed = cases.filter((item) => item.status === 'passed').length;
  const failed = cases.filter((item) => item.status === 'failed').length;
  const skipped = cases.filter((item) => item.status === 'skipped').length;
  const passRate = total ? Math.round((passed / total) * 100) : 0;
  const totalDuration = cases.reduce((sum, item) => sum + (item.duration || 0), 0) || getReportedDuration(report);

  const scopeMap = new Map<string, TestCase[]>();
  for (const testCase of cases) {
    if (!scopeMap.has(testCase.scope)) {
      scopeMap.set(testCase.scope, []);
    }
    scopeMap.get(testCase.scope)!.push(testCase);
  }

  const scopeRows: ScopeRow[] = Array.from(scopeMap.entries()).map(([scope, scopeCases]) => ({
    scope,
    testcases: scopeCases.length,
    exceptionCases: scopeCases.filter((item) => item.status === 'failed').length,
    normalCases: scopeCases.filter((item) => item.status === 'passed').length,
    skipped: scopeCases.filter((item) => item.status === 'skipped').length,
    'Syntactic Correctness': scoreCategory(scopeCases, 'Syntactic Correctness'),
    'API Correctness': scoreCategory(scopeCases, 'API Correctness'),
    'Selector Validation': scoreCategory(scopeCases, 'Selector Validation'),
    'Assertions Correctness': scoreCategory(scopeCases, 'Assertions Correctness'),
    'Process Correctness': scoreCategory(scopeCases, 'Process Correctness'),
    'Coverage Completeness': scoreCategory(scopeCases, 'Coverage Completeness'),
  }));

  const globalCategoryScores = {
    'Syntactic Correctness': scoreCategory(cases, 'Syntactic Correctness'),
    'API Correctness': scoreCategory(cases, 'API Correctness'),
    'Selector Validation': scoreCategory(cases, 'Selector Validation'),
    'Assertions Correctness': scoreCategory(cases, 'Assertions Correctness'),
    'Process Correctness': scoreCategory(cases, 'Process Correctness'),
    'Coverage Completeness': scoreCategory(cases, 'Coverage Completeness'),
  };

  const errorBreakdownMap = cases
    .filter((item) => item.status === 'failed')
    .reduce<Record<string, TestCase[]>>((accumulator, item) => {
      const category = item.errorCategory || 'Process Correctness';
      if (!accumulator[category]) {
        accumulator[category] = [];
      }
      accumulator[category].push(item);
      return accumulator;
    }, {});

  const errorBreakdown = Object.entries(errorBreakdownMap)
    .map(([category, items]) => ({ category: category as ErrorCategory, count: items.length, cases: items }))
    .sort((a, b) => b.count - a.count);

  const slowestCases = [...cases]
    .filter((item) => item.duration > 0)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 10);

  const coveredScopes = new Set(cases.map((item) => item.scope).filter((scope) => scope !== 'General'));
  const uncoveredScopes = SCOPES.filter((scope) => !coveredScopes.has(scope));

  return {
    runId: null,
    sourceName: report?.sourceName || null,
    sourcePath: report?.sourcePath || null,
    importedAt: report?.importedAt || nowIso(),
    generatedAt: report?.generatedAt || nowIso(),
    summary: {
      total,
      passed,
      failed,
      skipped,
      passRate,
      totalDuration,
      coveredScopeCount: coveredScopes.size,
      totalScopeCount: SCOPES.length,
    },
    globalCategoryScores,
    scopeRows,
    errorBreakdown,
    slowestCases,
    uncoveredScopes,
    allCases: cases,
  };
};

const caseKey = (testCase: TestCase): string => [testCase.scope, testCase.file, testCase.title, testCase.status].join('|||');

const scoreTextQuality = (text = ''): number => {
  let score = text.trim().length;
  if (/error|assert|timeout|fail|stack|expect|selector|locator|referenceerror|typeerror/i.test(text)) {
    score += 100;
  }
  if (text.includes('\n')) {
    score += 50;
  }
  return score;
};

const mergeTestCase = (existing: TestCase, incoming: TestCase): TestCase => {
  const existingScore = scoreTextQuality(existing.errorMessage);
  const incomingScore = scoreTextQuality(incoming.errorMessage);

  return {
    ...existing,
    ...incoming,
    errorMessage: incomingScore >= existingScore ? incoming.errorMessage : existing.errorMessage,
    errorCategory: incoming.errorCategory ?? existing.errorCategory,
    retries: Math.max(existing.retries, incoming.retries),
    tags: Array.from(new Set([...(existing.tags || []), ...(incoming.tags || [])])),
    attachments: (incoming.attachments && incoming.attachments.length > 0)
      ? incoming.attachments
      : (existing.attachments || []),
    primaryErrorAttachmentPath: incoming.primaryErrorAttachmentPath || existing.primaryErrorAttachmentPath || null,
    primaryErrorAttachmentName: incoming.primaryErrorAttachmentName || existing.primaryErrorAttachmentName || null,
    primaryErrorAttachmentContentType: incoming.primaryErrorAttachmentContentType || existing.primaryErrorAttachmentContentType || null,
    errorDetail: incoming.errorDetail || existing.errorDetail || null,
    errorCodeDetail: incoming.errorCodeDetail || existing.errorCodeDetail || null,
    errorDetailPath: incoming.errorDetailPath || existing.errorDetailPath || null,
  };
};

export const mergePlaywrightStats = (base: PlaywrightStats, enhancement: PlaywrightStats): PlaywrightStats => {
  const mergedCases = new Map<string, TestCase>();

  for (const testCase of base.allCases) {
    mergedCases.set(caseKey(testCase), testCase);
  }

  for (const testCase of enhancement.allCases) {
    const key = caseKey(testCase);
    const existing = mergedCases.get(key);
    mergedCases.set(key, existing ? mergeTestCase(existing, testCase) : testCase);
  }

  const merged = buildStatsFromCases(Array.from(mergedCases.values()), enhancement);
  merged.runId = enhancement.runId ?? base.runId ?? null;
  merged.sourceName = enhancement.sourceName ?? base.sourceName ?? null;
  merged.sourcePath = enhancement.sourcePath ?? base.sourcePath ?? null;
  merged.importedAt = enhancement.importedAt ?? base.importedAt ?? null;
  merged.generatedAt = enhancement.generatedAt ?? base.generatedAt;
  return merged;
};

const stripAnsi = (text: string): string => text.replace(/\[[0-9;]*m/g, '');

type CompactStep = {
  title: string;
  duration?: number;
  error?: string | null;
  snippet?: string | null;
  location?: { file?: string; line?: number } | null;
  skipped?: boolean;
  steps?: CompactStep[];
};


const compactSteps = (steps: any[]): CompactStep[] => {
  if (!Array.isArray(steps) || steps.length === 0) return [];
  return steps.map((step) => {
    // step.error is a plain string in Playwright's {fileId}.json (with ANSI codes)
    const rawErr = step.error
      ? (typeof step.error === 'string' ? step.error : (step.error?.message || step.error?.value || ''))
      : null;
    const errorStr = rawErr ? stripAnsi(rawErr).trim() || null : null;

    // step.snippet is a direct field on every step that has a source location (Playwright embeds it)
    const snippet = typeof step.snippet === 'string' ? stripAnsi(step.snippet).trim() || null : null;

    const loc = step.location;
    const compact: CompactStep = { title: String(step.title || '') };
    if (typeof step.duration === 'number') compact.duration = step.duration;
    if (errorStr) compact.error = errorStr;
    if (snippet) compact.snippet = snippet;
    if (loc?.file) compact.location = { file: String(loc.file).replace(/\\/g, '/').split('/').pop(), line: typeof loc.line === 'number' ? loc.line : undefined };
    if (step.skipped) compact.skipped = true;
    if (Array.isArray(step.steps) && step.steps.length > 0) compact.steps = compactSteps(step.steps);
    return compact;
  });
};

const extractFromHtmlZip = async (htmlText: string): Promise<{
  reportJson: string;
  internalAttachmentMap: Map<string, string>;
  stepDataByTestId: Map<string, string>;
}> => {
  const templateMatch = htmlText.match(/<template[^>]*id=["']playwrightReportBase64["'][^>]*>([\s\S]*?)<\/template>/i);
  if (!templateMatch) {
    throw new Error('playwrightReportBase64 template not found');
  }

  const payload = templateMatch[1].trim();
  const prefix = 'data:application/zip;base64,';
  const base64 = payload.startsWith(prefix) ? payload.slice(prefix.length) : payload;
  const zip = await JSZip.loadAsync(base64.replace(/\s+/g, ''), { base64: true });

  const reportFile = zip.file(/(^|\/)report\.json$/i)[0];
  if (!reportFile) {
    throw new Error('report.json not found inside Playwright HTML zip');
  }
  const reportJson = await reportFile.async('string');

  // Parse {fileId}.json detail files from the ZIP.
  // - internalAttachmentMap: attachment-path → ANSI-stripped error text (errorMessage fallback)
  // - stepDataByTestId:      testId → compact step JSON (errorCodeDetail)
  const internalAttachmentMap = new Map<string, string>();
  const stepDataByTestId = new Map<string, string>();
  const detailFiles = zip.file(/^[0-9a-f]+\.json$/i);

  await Promise.all(detailFiles.map(async (detailFile) => {
    try {
      const jsonText = await detailFile.async('string');
      const fileData = JSON.parse(jsonText) as Record<string, unknown>;
      const tests = Array.isArray(fileData?.tests) ? fileData.tests as any[] : [];

      for (const test of tests) {
        const results = Array.isArray(test.results) ? test.results : [];
        const result = results[0];
        if (!result) continue;

        // Build step tree for errorCodeDetail (stored as compact JSON for interactive rendering)
        const compacted = compactSteps(Array.isArray(result.steps) ? result.steps : []);
        if (compacted.length > 0 && typeof test.testId === 'string') {
          stepDataByTestId.set(test.testId, JSON.stringify(compacted));
        }

        // Build errorMessage fallback from errors[]
        const attachments: any[] = Array.isArray(result.attachments) ? result.attachments : [];
        const primaryAttachment = attachments.find((a) => /error-context/i.test(a?.name || '')) || attachments[0];
        if (!primaryAttachment?.path) continue;

        const errors: any[] = Array.isArray(result.errors) ? result.errors : [];
        const errorTexts = errors
          .map((e) => stripAnsi(typeof e?.message === 'string' ? e.message : '').trim())
          .filter(Boolean);

        if (!errorTexts.length) continue;

        const errorContent = errorTexts.join('\n\n');
        for (const candidate of attachmentPathCandidates(primaryAttachment.path)) {
          if (!internalAttachmentMap.has(candidate)) {
            internalAttachmentMap.set(candidate, errorContent);
          }
        }
      }
    } catch {
      // unparseable detail file — skip silently
    }
  }));

  return { reportJson, internalAttachmentMap, stepDataByTestId };
};

const extractEmbeddedReportJsonFromHtml = async (htmlText: string): Promise<string> => {
  const { reportJson } = await extractFromHtmlZip(htmlText);
  return reportJson;
};

const isNormalizedStats = (payload: any): payload is PlaywrightStats => Boolean(
  payload
  && typeof payload === 'object'
  && payload.summary
  && payload.globalCategoryScores
  && Array.isArray(payload.scopeRows)
  && Array.isArray(payload.errorBreakdown)
  && Array.isArray(payload.slowestCases)
  && Array.isArray(payload.uncoveredScopes)
  && Array.isArray(payload.allCases)
);

const parseRawReportJson = (report: any, sourceName: string, attachmentTextByPath?: Map<string, string>, stepDataByTestId?: Map<string, string>): PlaywrightStats => {
  let cases = parseFilesReport(report, attachmentTextByPath, stepDataByTestId);
  if (cases.length === 0) cases = parseSuitesReport(report, attachmentTextByPath);
  if (cases.length === 0) cases = parseTopLevelErrors(report);

  const stats = buildStatsFromCases(cases, report);
  return {
    ...stats,
    sourceName,
    sourcePath: sourceName,
  };
};

export const extractImportedPlaywrightReportJson = async (file: File, fileText?: string): Promise<string> => {
  const rawText = fileText ?? await file.text();
  const trimmed = rawText.trim().replace(/^\uFEFF/, '');
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.html') || lowerName.endsWith('.htm') || trimmed.includes('playwrightReportBase64')) {
    return extractEmbeddedReportJsonFromHtml(rawText);
  }

  return trimmed;
};

export const parseImportedPlaywrightFile = async (
  file: File,
  fileText?: string,
  attachmentTextByPath?: Map<string, string>,
): Promise<PlaywrightStats> => {
  const rawText = fileText ?? await file.text();
  const lowerName = file.name.toLowerCase();
  const trimmed = rawText.trim().replace(/^﻿/, '');

  // HTML report: extract ZIP, build internal fallback map from {fileId}.json, then merge
  // with any external .md files the user dropped alongside the HTML.
  if (lowerName.endsWith('.html') || lowerName.endsWith('.htm') || trimmed.includes('playwrightReportBase64')) {
    const { reportJson, internalAttachmentMap, stepDataByTestId } = await extractFromHtmlZip(rawText);

    // External .md files (if user selected the whole folder) override the internal fallback
    const mergedMap = new Map<string, string>(internalAttachmentMap);
    if (attachmentTextByPath) {
      for (const [key, value] of attachmentTextByPath) {
        mergedMap.set(key, value);
      }
    }

    const payload = JSON.parse(reportJson);

    if (isNormalizedStats(payload)) {
      const fixedCases = Array.isArray(payload.allCases)
        ? payload.allCases.map((item: TestCase) => {
          const rehydrated = rehydrateCaseErrorDetail({
            ...item,
            errorCategory: item.status === 'failed'
              ? (item.errorCategory || classifyFailedCase(item) || categorizeError(item.errorMessage || ''))
              : null,
          }, mergedMap);
          const stepDetail = stepDataByTestId.get(item.id) ?? null;
          return stepDetail ? { ...rehydrated, errorCodeDetail: stepDetail } : rehydrated;
        })
        : [];
      const repairedStats = buildStatsFromCases(fixedCases, payload);
      return {
        ...repairedStats,
        runId: null,
        sourceName: file.name,
        sourcePath: file.name,
        importedAt: nowIso(),
        generatedAt: payload.generatedAt || nowIso(),
      };
    }

    return parseRawReportJson(payload, file.name, mergedMap, stepDataByTestId);
  }

  // JSON / pre-normalised stats file
  const rawJson = await extractImportedPlaywrightReportJson(file, rawText);
  const payload = JSON.parse(rawJson);

  if (isNormalizedStats(payload)) {
    const fixedCases = Array.isArray(payload.allCases)
      ? payload.allCases.map((item: TestCase) => rehydrateCaseErrorDetail({
        ...item,
        errorCategory: item.status === 'failed'
          ? (item.errorCategory || classifyFailedCase(item) || categorizeError(item.errorMessage || ''))
          : null,
      }, attachmentTextByPath))
      : [];

    const repairedStats = buildStatsFromCases(fixedCases, payload);
    return {
      ...repairedStats,
      runId: null,
      sourceName: file.name,
      sourcePath: file.name,
      importedAt: nowIso(),
      generatedAt: payload.generatedAt || nowIso(),
    };
  }

  return parseRawReportJson(payload, file.name, attachmentTextByPath);
};
