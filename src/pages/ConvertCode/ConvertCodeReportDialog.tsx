import { useEffect, useMemo, useState, useCallback } from 'react';
import { useDataProvider, useNotify, useListContext } from 'react-admin';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { ChevronDown, ChevronRight } from 'lucide-react';
import * as XLSX from 'xlsx';
import { gherkinService, type GherkinParserResult } from '../../services/gherkinService.ts';

interface GherkinReportRow {
  id: string | number;
  aiMode: string;
  prompt: string;
  featureCount: number;
  backgroundCount: number;
  scenarioCount: number;
  abnormalScenarioCount: number;
  abnormalScenarioCoverage: number;
  stepCount: number;
  setupStepCount: number;
  commentCount: number;
  parseErrorCount: number;
  grammaticalCorrectness: number;
  status: 'Good' | 'Warning' | 'Poor';
  notes: string;
}

interface PlaywrightReportRow {
  id: string | number;
  aiMode: string;
  prompt: string;
  testSuiteCount: number;
  testCaseCount: number;
  abnormalTestCaseCount: number;
  parseSuccessRate: number;
  syntacticCorrectness: number;
  apiCorrectness: number;
  selectorValidation: number;
  assertionsCorrectness: number;
  processCorrectness: number;
  coverageCompleteness: number;
  issues: string;
  suites: PlaywrightSuiteReportRow[];
}

interface PlaywrightSuiteReportRow {
  suiteName: string;
  testCaseCount: number;
  abnormalTestCaseCount: number;
  parseSuccessRate: number;
  syntacticCorrectness: number;
  apiCorrectness: number;
  selectorValidation: number;
  assertionsCorrectness: number;
  processCorrectness: number;
  coverageCompleteness: number;
  issues: string;
}

interface AiModeSummaryRow {
  aiMode: string;
  recordCount: number;
  avgFeatureCount: number;
  avgBackgroundCount: number;
  avgScenarioCount: number;
  avgAbnormalScenarioCount: number;
  avgAbnormalScenarioCoverage: number;
  avgStepCount: number;
  avgSetupStepCount: number;
  avgCommentCount: number;
  avgParseErrorCount: number;
  avgGrammaticalCorrectness: number;
}

interface PlaywrightAiModeSummaryRow {
  aiMode: string;
  recordCount: number;
  avgTestSuiteCount: number;
  avgTestCaseCount: number;
  avgAbnormalTestCaseCount: number;
  avgParseSuccessRate: number;
  avgSyntacticCorrectness: number;
  avgApiCorrectness: number;
  avgSelectorValidation: number;
  avgAssertionsCorrectness: number;
  avgProcessCorrectness: number;
  avgCoverageCompleteness: number;
}

interface ConvertCodeReportDialogProps {
  open: boolean;
  onClose: () => void;
  onLoadingChange?: (loading: boolean) => void;
}

const createEmptyParseResult = (): GherkinParserResult => ({
  featureCount: 0,
  backgroundCount: 0,
  scenarioCount: 0,
  stepCount: 0,
  setupStepCount: 0,
  commentCount: 0,
  parseErrorCount: 0,
  grammaticalCorrectness: 0,
  notes: '',
});

const stripCodeFences = (content: string): string => {
  const trimmed = content.trim();
  const match = trimmed.match(/^```(?:\w+)?\s*([\s\S]*?)\s*```$/);
  return match ? match[1].trim() : trimmed;
};

const abnormalKeywordRegexPlaywright = /\b(abnormal|exception|invalid|insufficient|not\s*enough|missing|fail(?:ed|ure)?|negative|edge\s*case|unexpected|timeout|forbidden|unauthorized|denied|null|empty|reject(?:ed|ion)?|invalid\s*input)\b|异常|错误|失败|无效|缺失|不存在|拒绝/i;

type PlaywrightMetricName =
  | 'Parse Success Rate'
  | 'Syntactic Correctness'
  | 'API Correctness'
  | 'Selector Validation'
  | 'Assertions Correctness'
  | 'Process Correctness'
  | 'Coverage Completeness';

interface PlaywrightIssue {
  metric: PlaywrightMetricName;
  line?: number;
  testTitle?: string;
  message: string;
}

interface PlaywrightTestBlock {
  title: string;
  body: string;
  lineNumber: number;
  startIndex: number;
  endIndex: number;
  parseError?: string;
}

interface PlaywrightDescribeBlock {
  title: string;
  lineNumber: number;
  startIndex: number;
  endIndex: number;
}

interface PlaywrightMetricAnalysis {
  totalTests: number;
  totalExceptions: number;
  parseErrors: number;
  parseSuccessRate: number;
  syntacticCorrectness: number;
  apiCorrectness: number;
  selectorValidation: number;
  assertionsCorrectness: number;
  processCorrectness: number;
  coverageCompleteness: number;
  issues: string[];
}

const IGNORED_PLAYWRIGHT_TEST_SUITE_NAMES = new Set(['User Management – Z Specification Tests']);

const isIgnoredPlaywrightSuiteName = (name: string): boolean =>
  IGNORED_PLAYWRIGHT_TEST_SUITE_NAMES.has(name.trim().replace(/^\((.*)\)$/, '$1').replace(/[-—]/g, '–').trim());

const playwrightPageMethods = new Set([
  'goto',
  'goBack',
  'reload',
  'getByRole',
  'getByText',
  'getByLabel',
  'getByPlaceholder',
  'getByTestId',
  'getByTitle',
  'locator',
  'click',
  'dblclick',
  'fill',
  'check',
  'uncheck',
  'selectOption',
  'press',
  'waitForURL',
  'waitForLoadState',
  'waitForResponse',
  'waitForRequest',
  'screenshot',
  'evaluate',
  'textContent',
  'innerText',
  'isVisible',
  'isHidden',
  'isEnabled',
  'isDisabled',
  'count',
  'allTextContents',
]);

const playwrightRequestMethods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'fetch']);
const playwrightContextMethods = new Set(['newPage', 'close', 'grantPermissions', 'clearCookies', 'storageState']);
const playwrightBrowserMethods = new Set(['newContext', 'newPage', 'close']);
const playwrightKeyboardMethods = new Set(['press', 'type', 'insertText']);

const issueToText = (issue: PlaywrightIssue): string => {
  const location = issue.line ? `line ${issue.line}` : 'record';
  const title = issue.testTitle ? `, "${issue.testTitle}"` : '';
  return `${issue.metric}: ${location}${title} - ${issue.message}`;
};

const getLineNumber = (source: string, index: number): number => source.slice(0, Math.max(0, index)).split(/\r?\n/).length;

const getRelativeLineNumber = (source: string, startLine: number, index: number): number =>
  startLine + source.slice(0, Math.max(0, index)).split(/\r?\n/).length - 1;

const findCallEnd = (source: string, openParenIndex: number): number => {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = openParenIndex; index < source.length; index += 1) {
    const ch = source[index];
    const next = source[index + 1];

    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }

    if (blockComment) {
      if (ch === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }

    if (quote) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
      if (depth < 0) {
        return -1;
      }
    }
  }

  return -1;
};

const analyzeDelimiterBalance = (source: string): string[] => {
  const counters: Record<string, number> = {
    parentheses: 0,
    braces: 0,
    brackets: 0,
  };
  let quote: string | null = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = 0; index < source.length; index += 1) {
    const ch = source[index];
    const next = source[index + 1];

    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }

    if (blockComment) {
      if (ch === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }

    if (quote) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(') counters.parentheses += 1;
    if (ch === ')') counters.parentheses -= 1;
    if (ch === '{') counters.braces += 1;
    if (ch === '}') counters.braces -= 1;
    if (ch === '[') counters.brackets += 1;
    if (ch === ']') counters.brackets -= 1;
  }

  return Object.entries(counters)
    .filter(([, value]) => value !== 0)
    .map(([name, value]) => `${name} balance is ${value}`);
};

const extractPlaywrightTests = (content: string): PlaywrightTestBlock[] => {
  const src = stripCodeFences(content);
  const testRe = /\btest(?:\.(?:only|skip|fixme))?\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1\s*,/g;
  const tests: PlaywrightTestBlock[] = [];
  let match: RegExpExecArray | null;

  while ((match = testRe.exec(src)) !== null) {
    const openParenIndex = src.indexOf('(', match.index);
    const endIndex = openParenIndex >= 0 ? findCallEnd(src, openParenIndex) : -1;
    const title = match[2] || `test#${tests.length + 1}`;
    const body = endIndex >= 0 ? src.slice(match.index, endIndex) : src.slice(match.index);

    tests.push({
      title,
      body,
      lineNumber: getLineNumber(src, match.index),
      startIndex: match.index,
      endIndex,
      parseError: endIndex >= 0 ? undefined : 'test call is not closed',
    });
  }

  return tests;
};

const extractPlaywrightDescribeBlocks = (content: string): PlaywrightDescribeBlock[] => {
  const src = stripCodeFences(content);
  const describeRe = /\btest\.describe(?:\.(?:only|skip))?\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1\s*,/g;
  const describes: PlaywrightDescribeBlock[] = [];
  let match: RegExpExecArray | null;

  while ((match = describeRe.exec(src)) !== null) {
    const openParenIndex = src.indexOf('(', match.index);
    const endIndex = openParenIndex >= 0 ? findCallEnd(src, openParenIndex) : -1;
    describes.push({
      title: match[2] || `suite#${describes.length + 1}`,
      lineNumber: getLineNumber(src, match.index),
      startIndex: match.index,
      endIndex,
    });
  }

  return describes;
};

const getSuiteNameForPlaywrightTest = (testBlock: PlaywrightTestBlock, describes: PlaywrightDescribeBlock[]): string => {
  const containingSuites = describes
    .filter((suite) => suite.startIndex < testBlock.startIndex && (suite.endIndex < 0 || suite.endIndex >= testBlock.endIndex))
    .sort((a, b) => b.startIndex - a.startIndex);

  const nearestVisibleSuite = containingSuites.find((suite) => !isIgnoredPlaywrightSuiteName(suite.title));
  return nearestVisibleSuite?.title || 'Root';
};

const countPlaywrightSuites = (content: string, testCount: number): number => {
  const describes = extractPlaywrightDescribeBlocks(content).filter((suite) => !isIgnoredPlaywrightSuiteName(suite.title));
  if (describes.length > 0) {
    return describes.length;
  }
  return testCount > 0 ? 1 : 0;
};

const getAsyncFunctionNames = (content: string): Set<string> => {
  const names = new Set<string>();
  const src = stripCodeFences(content);
  let match: RegExpExecArray | null;
  const declarationRe = /\basync\s+function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  const assignedRe = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*async\b/g;

  while ((match = declarationRe.exec(src)) !== null) {
    names.add(match[1]);
  }
  while ((match = assignedRe.exec(src)) !== null) {
    names.add(match[1]);
  }

  return names;
};

const hasPageObjectOrHelperUsage = (body: string, asyncFunctionNames: Set<string>): boolean => {
  if (/\bnew\s+[A-Z][A-Za-z0-9_]*Page\s*\(\s*page\s*\)/.test(body)) {
    return true;
  }
  if (/\b[A-Za-z0-9_]*[Rr]ow\s*\(\s*page\b/.test(body)) {
    return true;
  }
  return Array.from(asyncFunctionNames).some((name) => new RegExp(`\\b${name}\\s*\\(`).test(body));
};

const getPlaywrightApiIssues = (testBlock: PlaywrightTestBlock): PlaywrightIssue[] => {
  const issues: PlaywrightIssue[] = [];
  const apiCallRe = /\b(page|request|context|browser|keyboard)\.([A-Za-z_$][\w$]*)\s*\(/g;
  let match: RegExpExecArray | null;

  while ((match = apiCallRe.exec(testBlock.body)) !== null) {
    const objectName = match[1];
    const methodName = match[2];
    const valid =
      (objectName === 'page' && playwrightPageMethods.has(methodName)) ||
      (objectName === 'request' && playwrightRequestMethods.has(methodName)) ||
      (objectName === 'context' && playwrightContextMethods.has(methodName)) ||
      (objectName === 'browser' && playwrightBrowserMethods.has(methodName)) ||
      (objectName === 'keyboard' && playwrightKeyboardMethods.has(methodName));

    if (!valid) {
      issues.push({
        metric: 'API Correctness',
        line: getRelativeLineNumber(testBlock.body, testBlock.lineNumber, match.index),
        testTitle: testBlock.title,
        message: `unknown Playwright API call "${objectName}.${methodName}()"`,
      });
    }
  }

  return issues;
};

const getSelectorValidationIssues = (testBlock: PlaywrightTestBlock): PlaywrightIssue[] => {
  const issues: PlaywrightIssue[] = [];
  const selectorCallRe =
    /\b(?:page|locator)\.(locator|click|dblclick|fill|check|uncheck|selectOption|getByRole|getByText|getByLabel|getByPlaceholder|getByTestId|getByTitle)\s*\(([^)]*)\)/g;
  let match: RegExpExecArray | null;

  while ((match = selectorCallRe.exec(testBlock.body)) !== null) {
    const args = (match[2] || '').trim();
    const firstArg = args.split(',')[0]?.trim() || '';
    const isEmptyQuotedSelector = /^(['"`])\s*\1$/.test(firstArg);
    const isMissingSelector = firstArg.length === 0;

    if (isMissingSelector || isEmptyQuotedSelector) {
      issues.push({
        metric: 'Selector Validation',
        line: getRelativeLineNumber(testBlock.body, testBlock.lineNumber, match.index),
        testTitle: testBlock.title,
        message: `empty selector argument in "${match[1]}()"`,
      });
    }
  }

  return issues;
};

const getProcessIssues = (testBlock: PlaywrightTestBlock, asyncFunctionNames: Set<string>): PlaywrightIssue[] => {
  const issues: PlaywrightIssue[] = [];
  const asyncActionRe =
    /\b(?:page|request|context|browser|keyboard)\.(?:goto|goBack|reload|click|dblclick|fill|check|uncheck|selectOption|press|screenshot|waitForURL|waitForLoadState|waitForResponse|waitForRequest|get|post|put|patch|delete|fetch)\s*\(|\.(?:click|dblclick|fill|check|uncheck|selectOption|press)\s*\(/;
  const lines = testBlock.body.split(/\r?\n/);

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || /\bawait\b/.test(trimmed) || /^return\b/.test(trimmed)) {
      return;
    }

    if (asyncActionRe.test(trimmed)) {
      issues.push({
        metric: 'Process Correctness',
        line: testBlock.lineNumber + index,
        testTitle: testBlock.title,
        message: 'async Playwright action is not awaited',
      });
      return;
    }

    const missingAwaitAsyncHelper = Array.from(asyncFunctionNames).find((name) => {
      if (new RegExp(`\\basync\\s+function\\s+${name}\\b`).test(trimmed)) return false;
      return new RegExp(`\\b${name}\\s*\\(`).test(trimmed);
    });

    if (missingAwaitAsyncHelper) {
      issues.push({
        metric: 'Process Correctness',
        line: testBlock.lineNumber + index,
        testTitle: testBlock.title,
        message: `async helper "${missingAwaitAsyncHelper}()" is not awaited`,
      });
    }
  });

  return issues;
};

const analyzePlaywrightTests = (tests: PlaywrightTestBlock[], asyncFunctionNames: Set<string>): PlaywrightMetricAnalysis => {
  const issues: PlaywrightIssue[] = [];
  const failingByMetric: Record<PlaywrightMetricName, Set<number>> = {
    'Parse Success Rate': new Set<number>(),
    'Syntactic Correctness': new Set<number>(),
    'API Correctness': new Set<number>(),
    'Selector Validation': new Set<number>(),
    'Assertions Correctness': new Set<number>(),
    'Process Correctness': new Set<number>(),
    'Coverage Completeness': new Set<number>(),
  };

  if (tests.length === 0) {
    (Object.keys(failingByMetric) as PlaywrightMetricName[]).forEach((metric) => {
      issues.push({
        metric,
        message: 'no Playwright test(...) cases were found',
      });
    });

    return {
      totalTests: 0,
      totalExceptions: 0,
      parseErrors: 0,
      parseSuccessRate: 0,
      syntacticCorrectness: 0,
      apiCorrectness: 0,
      selectorValidation: 0,
      assertionsCorrectness: 0,
      processCorrectness: 0,
      coverageCompleteness: 0,
      issues: issues.map(issueToText),
    };
  }

  tests.forEach((testBlock, index) => {
    if (testBlock.parseError) {
      failingByMetric['Parse Success Rate'].add(index);
      failingByMetric['Syntactic Correctness'].add(index);
      issues.push({
        metric: 'Parse Success Rate',
        line: testBlock.lineNumber,
        testTitle: testBlock.title,
        message: testBlock.parseError,
      });
      issues.push({
        metric: 'Syntactic Correctness',
        line: testBlock.lineNumber,
        testTitle: testBlock.title,
        message: testBlock.parseError,
      });
    }

    const delimiterIssues = analyzeDelimiterBalance(testBlock.body);
    if (delimiterIssues.length > 0) {
      failingByMetric['Syntactic Correctness'].add(index);
      issues.push({
        metric: 'Syntactic Correctness',
        line: testBlock.lineNumber,
        testTitle: testBlock.title,
        message: delimiterIssues.join(', '),
      });
    }

    const apiIssues = getPlaywrightApiIssues(testBlock);
    if (apiIssues.length > 0) {
      failingByMetric['API Correctness'].add(index);
      issues.push(...apiIssues);
    }

    const selectorIssues = getSelectorValidationIssues(testBlock);
    if (selectorIssues.length > 0) {
      failingByMetric['Selector Validation'].add(index);
      issues.push(...selectorIssues);
    }

    const hasAssertion = /\bexpect(?:\.soft)?\s*\(/.test(testBlock.body);
    if (!hasAssertion) {
      failingByMetric['Assertions Correctness'].add(index);
      issues.push({
        metric: 'Assertions Correctness',
        line: testBlock.lineNumber,
        testTitle: testBlock.title,
        message: 'no expect(...) assertion was found in this test case',
      });
    }

    const processIssues = getProcessIssues(testBlock, asyncFunctionNames);
    if (processIssues.length > 0) {
      failingByMetric['Process Correctness'].add(index);
      issues.push(...processIssues);
    }

    const hasExerciseStep =
      /\b(?:page|request|context|browser)\./.test(testBlock.body) || hasPageObjectOrHelperUsage(testBlock.body, asyncFunctionNames);
    const hasMeaningfulTitle = testBlock.title.replace(/\[[^\]]+\]/g, '').trim().length >= 8;
    if (!hasMeaningfulTitle || !hasAssertion || !hasExerciseStep) {
      failingByMetric['Coverage Completeness'].add(index);
      const coverageReasons: string[] = [];
      if (!hasMeaningfulTitle) coverageReasons.push('test title is too short to identify covered behavior');
      if (!hasAssertion) coverageReasons.push('missing assertion');
      if (!hasExerciseStep) coverageReasons.push('no direct Playwright action or page-object/helper usage found');
      issues.push({
        metric: 'Coverage Completeness',
        line: testBlock.lineNumber,
        testTitle: testBlock.title,
        message: coverageReasons.join('; '),
      });
    }
  });

  const scoreFor = (metric: PlaywrightMetricName) => round2(((tests.length - failingByMetric[metric].size) / tests.length) * 100);

  return {
    totalTests: tests.length,
    totalExceptions: tests.filter((testBlock) => abnormalKeywordRegexPlaywright.test(testBlock.title)).length,
    parseErrors: failingByMetric['Parse Success Rate'].size,
    parseSuccessRate: scoreFor('Parse Success Rate'),
    syntacticCorrectness: scoreFor('Syntactic Correctness'),
    apiCorrectness: scoreFor('API Correctness'),
    selectorValidation: scoreFor('Selector Validation'),
    assertionsCorrectness: scoreFor('Assertions Correctness'),
    processCorrectness: scoreFor('Process Correctness'),
    coverageCompleteness: scoreFor('Coverage Completeness'),
    issues: issues.map(issueToText),
  };
};

const buildPlaywrightSuiteRows = (
  tests: PlaywrightTestBlock[],
  describes: PlaywrightDescribeBlock[],
  asyncFunctionNames: Set<string>
): PlaywrightSuiteReportRow[] => {
  const grouped = new Map<string, PlaywrightTestBlock[]>();

  tests.forEach((testBlock) => {
    const suiteName = getSuiteNameForPlaywrightTest(testBlock, describes);
    if (!grouped.has(suiteName)) {
      grouped.set(suiteName, []);
    }
    grouped.get(suiteName)!.push(testBlock);
  });

  return Array.from(grouped.entries())
    .map(([suiteName, suiteTests]) => {
      const analysis = analyzePlaywrightTests(suiteTests, asyncFunctionNames);
      return {
        suiteName,
        testCaseCount: analysis.totalTests,
        abnormalTestCaseCount: analysis.totalExceptions,
        parseSuccessRate: analysis.parseSuccessRate,
        syntacticCorrectness: analysis.syntacticCorrectness,
        apiCorrectness: analysis.apiCorrectness,
        selectorValidation: analysis.selectorValidation,
        assertionsCorrectness: analysis.assertionsCorrectness,
        processCorrectness: analysis.processCorrectness,
        coverageCompleteness: analysis.coverageCompleteness,
        issues: analysis.issues.length > 0 ? analysis.issues.join(' | ') : '-',
      };
    })
    .sort((a, b) => a.suiteName.localeCompare(b.suiteName));
};

const parsePlaywrightContent = (content: string) => {
  const tests = extractPlaywrightTests(content);
  const describes = extractPlaywrightDescribeBlocks(content);
  const asyncFunctionNames = getAsyncFunctionNames(content);
  const analysis = analyzePlaywrightTests(tests, asyncFunctionNames);
  const suites = buildPlaywrightSuiteRows(tests, describes, asyncFunctionNames);

  return {
    ...analysis,
    testSuiteCount: suites.length > 0 ? suites.length : countPlaywrightSuites(content, tests.length),
    suites,
  };
};

const splitIntoFeatureSections = (content: string): string[] => {
  const lines = content.split(/\r?\n/);
  const sections: string[] = [];
  let currentSection: string[] = [];
  let featureStarted = false;

  for (const line of lines) {
    const isFeatureLine = /^\s*Feature\s*:/i.test(line);

    if (isFeatureLine && featureStarted && currentSection.length > 0) {
      sections.push(currentSection.join('\n').trim());
      currentSection = [line];
      continue;
    }

    currentSection.push(line);

    if (isFeatureLine) {
      featureStarted = true;
    }
  }

  if (currentSection.length > 0) {
    sections.push(currentSection.join('\n').trim());
  }

  const cleanedSections = sections.filter((section) => section.length > 0);
  const featureSectionCount = cleanedSections.filter((section) => /^\s*Feature\s*:/im.test(section)).length;

  return featureSectionCount > 1 ? cleanedSections : [content.trim()];
};

const parseMultiFeatureContent = async (content: string): Promise<GherkinParserResult> => {
  const normalizedContent = stripCodeFences(content);
  const sections = splitIntoFeatureSections(normalizedContent);
  const sectionResults = await Promise.all(sections.map((section) => gherkinService.parseGherkinWithParser(section)));
  const parsedSections = sectionResults.map((result) => result.data ?? createEmptyParseResult());

  const summary = parsedSections.reduce(
    (accumulator, parsed) => ({
      featureCount: accumulator.featureCount + parsed.featureCount,
      backgroundCount: accumulator.backgroundCount + parsed.backgroundCount,
      scenarioCount: accumulator.scenarioCount + parsed.scenarioCount,
      stepCount: accumulator.stepCount + parsed.stepCount,
      setupStepCount: accumulator.setupStepCount + parsed.setupStepCount,
      commentCount: accumulator.commentCount + parsed.commentCount,
      parseErrorCount: accumulator.parseErrorCount + parsed.parseErrorCount,
      grammaticalCorrectness: accumulator.grammaticalCorrectness,
      notes: accumulator.notes,
    }),
    createEmptyParseResult()
  );

  const grammaticalCorrectness = summary.parseErrorCount === 0 ? 100 : Math.max(0, 100 - summary.parseErrorCount * 25);

  if (summary.parseErrorCount > 0) {
    const messages = parsedSections
      .filter((parsed) => parsed.parseErrorCount > 0 && parsed.notes)
      .map((parsed) => parsed.notes)
      .slice(0, 3);

    return {
      ...summary,
      grammaticalCorrectness,
      notes: `Parse errors (${summary.parseErrorCount}): ${messages.join(' | ')}`,
    };
  }

  const noteParts: string[] = ['Parsed successfully.'];

  if (sections.length > 1) {
    noteParts.push(`Split into ${sections.length} feature blocks.`);
  }

  if (summary.commentCount > 0) {
    noteParts.push(`Comments ignored: ${summary.commentCount}.`);
  }

  if (summary.backgroundCount > 0) {
    noteParts.push(`Background treated as setup: ${summary.backgroundCount} block(s), ${summary.setupStepCount} step(s).`);
  }

  if (summary.scenarioCount === 0) {
    noteParts.push('No scenario blocks found.');
  }

  return {
    ...summary,
    grammaticalCorrectness,
    notes: noteParts.join(' '),
  };
};

const round2 = (value: number) => Math.round(value * 100) / 100;

const isPlaywrightCodeType = (record: any): boolean => {
  const rawCodeType = record?.codeType ?? record?.CodeType ?? 1;
  return Number(rawCodeType) === 2;
};

const countAbnormalScenarios = (content: string): number => {
  const normalizedContent = stripCodeFences(content);
  const scenarioTitleRegex = /^\s*Scenario(?:\s+Outline)?\s*:\s*(.+)$/gim;

  // Match abnormal semantics from scenario NAME only.
  const abnormalKeywordRegex =
    /\b(abnormal|exception|invalid|insufficient|insufficiency|not\s*enough|lack\s*of|missing|fail(?:ed|ure)?|negative|edge\s*case|unexpected|timeout|forbidden|unauthorized|denied|exceptional|boundary|out\s*of\s*range|not\s*found|null|empty|reject(?:ed|ion)?|invalid\s*input|invalid\s*data|not\s*in|no\s+data|no\s+permission)\b|异常|错误|失败|无效|不足|缺失|缺少|不存在|未找到|为空|拒绝|非法|边界|超时/i;

  // Negation keywords requested by user; applied to title only.
  const negationPatternRegex = /\b(no|not|never|none|without|cannot|can't|won't|isn't|aren't|doesn't|don't|didn't|not\s+in)\b|无|不|未|非|没/i;

  // Positive phrases should not be counted as abnormal even if they include "no/not".
  const normalWhitelistRegex =
    /\b(no\s+error|without\s+error|not\s+fail(?:ed|ure)?|no\s+exception|success(?:ful|fully)?|valid\s+input|happy\s+path|normal\s+flow|smoke\s+test)\b|无错误|成功|正常流程|通过/i;

  let abnormalCount = 0;
  let match: RegExpExecArray | null = scenarioTitleRegex.exec(normalizedContent);

  while (match) {
    const scenarioTitle = (match[1] || '').trim();
    if (!normalWhitelistRegex.test(scenarioTitle) && (abnormalKeywordRegex.test(scenarioTitle) || negationPatternRegex.test(scenarioTitle))) {
      abnormalCount += 1;
    }
    match = scenarioTitleRegex.exec(normalizedContent);
  }

  return abnormalCount;
};

const ConvertCodeReportDialog = ({ open, onClose, onLoadingChange }: ConvertCodeReportDialogProps) => {
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const listContext = useListContext?.();
  const filterValues = useMemo(() => (listContext && (listContext as any).filterValues) || {}, [listContext]);
  const [gherkinRows, setGherkinRows] = useState<GherkinReportRow[]>([]);
  const [playwrightRows, setPlaywrightRows] = useState<PlaywrightReportRow[]>([]);
  const [expandedPlaywrightRowIds, setExpandedPlaywrightRowIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [allowMultipleFeatures, setAllowMultipleFeatures] = useState(false);

  const aiModeSummaryRows = useMemo<AiModeSummaryRow[]>(() => {
    const grouped = new Map<string, GherkinReportRow[]>();
    gherkinRows.forEach((row) => {
      const key = row.aiMode || '(Empty)';
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(row);
    });

    return Array.from(grouped.entries())
      .map(([aiMode, items]) => {
        const count = items.length;
        const sum = items.reduce(
          (acc, item) => ({
            featureCount: acc.featureCount + item.featureCount,
            backgroundCount: acc.backgroundCount + item.backgroundCount,
            scenarioCount: acc.scenarioCount + item.scenarioCount,
            abnormalScenarioCount: acc.abnormalScenarioCount + item.abnormalScenarioCount,
            abnormalScenarioCoverage: acc.abnormalScenarioCoverage + item.abnormalScenarioCoverage,
            stepCount: acc.stepCount + item.stepCount,
            setupStepCount: acc.setupStepCount + item.setupStepCount,
            commentCount: acc.commentCount + item.commentCount,
            parseErrorCount: acc.parseErrorCount + item.parseErrorCount,
            grammaticalCorrectness: acc.grammaticalCorrectness + item.grammaticalCorrectness,
          }),
          {
            featureCount: 0,
            backgroundCount: 0,
            scenarioCount: 0,
            abnormalScenarioCount: 0,
            abnormalScenarioCoverage: 0,
            stepCount: 0,
            setupStepCount: 0,
            commentCount: 0,
            parseErrorCount: 0,
            grammaticalCorrectness: 0,
          }
        );

        return {
          aiMode,
          recordCount: count,
          avgFeatureCount: round2(sum.featureCount / count),
          avgBackgroundCount: round2(sum.backgroundCount / count),
          avgScenarioCount: round2(sum.scenarioCount / count),
          avgAbnormalScenarioCount: round2(sum.abnormalScenarioCount / count),
          avgAbnormalScenarioCoverage: round2(sum.abnormalScenarioCoverage / count),
          avgStepCount: round2(sum.stepCount / count),
          avgSetupStepCount: round2(sum.setupStepCount / count),
          avgCommentCount: round2(sum.commentCount / count),
          avgParseErrorCount: round2(sum.parseErrorCount / count),
          avgGrammaticalCorrectness: round2(sum.grammaticalCorrectness / count),
        };
      })
      .sort((a, b) => b.recordCount - a.recordCount);
  }, [gherkinRows]);

  const playwrightAiModeSummaryRows = useMemo<PlaywrightAiModeSummaryRow[]>(() => {
    const grouped = new Map<string, PlaywrightReportRow[]>();
    playwrightRows.forEach((row) => {
      const key = row.aiMode || '(Empty)';
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(row);
    });

    return Array.from(grouped.entries())
      .map(([aiMode, items]) => {
        const count = items.length;
        const sum = items.reduce(
          (acc, item) => ({
            testSuiteCount: acc.testSuiteCount + item.testSuiteCount,
            testCaseCount: acc.testCaseCount + item.testCaseCount,
            abnormalTestCaseCount: acc.abnormalTestCaseCount + item.abnormalTestCaseCount,
            parseSuccessRate: acc.parseSuccessRate + item.parseSuccessRate,
            syntacticCorrectness: acc.syntacticCorrectness + item.syntacticCorrectness,
            apiCorrectness: acc.apiCorrectness + item.apiCorrectness,
            selectorValidation: acc.selectorValidation + item.selectorValidation,
            assertionsCorrectness: acc.assertionsCorrectness + item.assertionsCorrectness,
            processCorrectness: acc.processCorrectness + item.processCorrectness,
            coverageCompleteness: acc.coverageCompleteness + item.coverageCompleteness,
          }),
          {
            testSuiteCount: 0,
            testCaseCount: 0,
            abnormalTestCaseCount: 0,
            parseSuccessRate: 0,
            syntacticCorrectness: 0,
            apiCorrectness: 0,
            selectorValidation: 0,
            assertionsCorrectness: 0,
            processCorrectness: 0,
            coverageCompleteness: 0,
          }
        );

        return {
          aiMode,
          recordCount: count,
          avgTestSuiteCount: round2(sum.testSuiteCount / count),
          avgTestCaseCount: round2(sum.testCaseCount / count),
          avgAbnormalTestCaseCount: round2(sum.abnormalTestCaseCount / count),
          avgParseSuccessRate: round2(sum.parseSuccessRate / count),
          avgSyntacticCorrectness: round2(sum.syntacticCorrectness / count),
          avgApiCorrectness: round2(sum.apiCorrectness / count),
          avgSelectorValidation: round2(sum.selectorValidation / count),
          avgAssertionsCorrectness: round2(sum.assertionsCorrectness / count),
          avgProcessCorrectness: round2(sum.processCorrectness / count),
          avgCoverageCompleteness: round2(sum.coverageCompleteness / count),
        };
      })
      .sort((a, b) => b.recordCount - a.recordCount);
  }, [playwrightRows]);

  const generateReport = useCallback(async (useAllowMultipleFeatures: boolean = allowMultipleFeatures) => {
    setLoading(true);
    setError('');

    try {
      const pageSize = 200;
      let page = 1;
      const allRecords: any[] = [];

      while (true) {
        const response = await dataProvider.getList('ConvertCode', {
          pagination: { page, perPage: pageSize },
          sort: { field: 'id', order: 'DESC' },
          filter: filterValues || {},
        });

        const currentRows = response.data || [];
        allRecords.push(...currentRows);

        if (currentRows.length < pageSize) {
          break;
        }

        page += 1;
        if (page > 20) {
          break;
        }
      }

      const reportResults: ({ type: 'gherkin'; row: GherkinReportRow } | { type: 'playwright'; row: PlaywrightReportRow })[] = await Promise.all(
        allRecords.map(async (record: any) => {
          const code = (record?.gherkinCode || record?.convertedCode || '').trim();

          if (isPlaywrightCodeType(record)) {
            const agg = parsePlaywrightContent(code);

            return {
              type: 'playwright',
              row: {
                id: record?.id || '-',
                aiMode: record?.aiMode || '-',
                prompt: record?.prompt || '-',
                testSuiteCount: agg.testSuiteCount,
                testCaseCount: agg.totalTests,
                abnormalTestCaseCount: agg.totalExceptions,
                parseSuccessRate: agg.parseSuccessRate,
                syntacticCorrectness: agg.syntacticCorrectness,
                apiCorrectness: agg.apiCorrectness,
                selectorValidation: agg.selectorValidation,
                assertionsCorrectness: agg.assertionsCorrectness,
                processCorrectness: agg.processCorrectness,
                coverageCompleteness: agg.coverageCompleteness,
                issues: agg.issues.length > 0 ? agg.issues.join(' | ') : '-',
                suites: agg.suites,
              },
            };
          }

          // Gherkin analysis branch (existing behavior)
          const parsed = useAllowMultipleFeatures
            ? await parseMultiFeatureContent(code)
            : (await gherkinService.parseGherkinWithParser(code)).data || createEmptyParseResult();
          const abnormalScenarioCount = countAbnormalScenarios(code);
          const abnormalScenarioCoverage = parsed.scenarioCount > 0
            ? round2((abnormalScenarioCount / parsed.scenarioCount) * 100)
            : 0;

          let status: 'Good' | 'Warning' | 'Poor' = 'Good';
          if (parsed.parseErrorCount > 0) {
            status = 'Poor';
          }

          return {
            type: 'gherkin',
            row: {
              id: record?.id || '-',
              aiMode: record?.aiMode || '-',
              prompt: record?.prompt || '-',
              ...parsed,
              abnormalScenarioCount,
              abnormalScenarioCoverage,
              status,
            },
          };
        })
      );

      const nextGherkinRows = reportResults
        .filter((result): result is { type: 'gherkin'; row: GherkinReportRow } => result.type === 'gherkin')
        .map((result) => result.row);
      const nextPlaywrightRows = reportResults
        .filter((result): result is { type: 'playwright'; row: PlaywrightReportRow } => result.type === 'playwright')
        .map((result) => result.row);

      setGherkinRows(nextGherkinRows);
      setPlaywrightRows(nextPlaywrightRows);
      setExpandedPlaywrightRowIds(new Set());
      notify(`Report generated: ${reportResults.length} records parsed (${nextGherkinRows.length} Gherkin, ${nextPlaywrightRows.length} Playwright)`, { type: 'success' });
    } catch (loadError) {
      console.error('Failed to generate gherkin report:', loadError);
      setGherkinRows([]);
      setPlaywrightRows([]);
      setExpandedPlaywrightRowIds(new Set());
      setError('Failed to generate report. Please try again later.');
      notify('Failed to generate report', { type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [dataProvider, filterValues, allowMultipleFeatures, notify]);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    if (open) {
      void generateReport();
    }
  }, [open, generateReport]);

  const handleAllowMultipleFeaturesToggle = (checked: boolean) => {
    setAllowMultipleFeatures(checked);
    if (open) {
      void generateReport(checked);
    }
  };

  const getPlaywrightRowKey = (row: PlaywrightReportRow) => String(row.id);

  const togglePlaywrightRow = (row: PlaywrightReportRow) => {
    const rowKey = getPlaywrightRowKey(row);
    setExpandedPlaywrightRowIds((previous) => {
      const next = new Set(previous);
      if (next.has(rowKey)) {
        next.delete(rowKey);
      } else {
        next.add(rowKey);
      }
      return next;
    });
  };

  const handleDownloadReport = () => {
    if (gherkinRows.length === 0 && playwrightRows.length === 0) {
      notify('No report data to export yet', { type: 'warning' });
      return;
    }

    const worksheetData = gherkinRows.map((row) => ({
      ID: row.id,
      'AI Mode': row.aiMode,
      Prompt: row.prompt,
      Feature: row.featureCount,
      Background: row.backgroundCount,
      Scenario: row.scenarioCount,
      'Abnormal Scenario': row.abnormalScenarioCount,
      'Abnormal Scenario Coverage (%)': row.abnormalScenarioCoverage,
      Steps: row.stepCount,
      'Setup Steps': row.setupStepCount,
      Comments: row.commentCount,
      'Parse Errors': row.parseErrorCount,
      'Grammatical Correctness': row.grammaticalCorrectness,
      Status: row.status,
      Notes: row.notes,
    }));

    const playwrightWorksheetData = playwrightRows.map((row) => ({
      ID: row.id,
      'AI Mode': row.aiMode,
      Prompt: row.prompt,
      'Test Suit': row.testSuiteCount,
      'Test Cases': row.testCaseCount,
      'Abnormal Test Cases': row.abnormalTestCaseCount,
      'Parse Success Rate (%)': row.parseSuccessRate,
      'Syntactic Correctness (%)': row.syntacticCorrectness,
      'API Correctness (%)': row.apiCorrectness,
      'Selector Validation (%)': row.selectorValidation,
      'Assertions Correctness (%)': row.assertionsCorrectness,
      'Process Correctness (%)': row.processCorrectness,
      'Coverage Completeness (%)': row.coverageCompleteness,
      Issues: row.issues,
    }));

    const playwrightSuiteWorksheetData = playwrightRows.flatMap((row) =>
      row.suites.map((suite) => ({
        ID: row.id,
        'AI Mode': row.aiMode,
        Prompt: row.prompt,
        'Test Suit Name': suite.suiteName,
        'Test Cases': suite.testCaseCount,
        'Abnormal Test Cases': suite.abnormalTestCaseCount,
        'Parse Success Rate (%)': suite.parseSuccessRate,
        'Syntactic Correctness (%)': suite.syntacticCorrectness,
        'API Correctness (%)': suite.apiCorrectness,
        'Selector Validation (%)': suite.selectorValidation,
        'Assertions Correctness (%)': suite.assertionsCorrectness,
        'Process Correctness (%)': suite.processCorrectness,
        'Coverage Completeness (%)': suite.coverageCompleteness,
        Issues: suite.issues,
      }))
    );

    const aiModeSummarySheetData = aiModeSummaryRows.map((row) => ({
      'AI Mode': row.aiMode,
      'Record Count': row.recordCount,
      'Avg Feature': row.avgFeatureCount,
      'Avg Background': row.avgBackgroundCount,
      'Avg Scenario': row.avgScenarioCount,
      'Avg Abnormal Scenario': row.avgAbnormalScenarioCount,
      'Avg Abnormal Scenario Coverage (%)': row.avgAbnormalScenarioCoverage,
      'Avg Steps': row.avgStepCount,
      'Avg Setup Steps': row.avgSetupStepCount,
      'Avg Comments': row.avgCommentCount,
      'Avg Parse Errors': row.avgParseErrorCount,
      'Avg Grammatical Correctness': row.avgGrammaticalCorrectness,
    }));

    const playwrightAiModeSummarySheetData = playwrightAiModeSummaryRows.map((row) => ({
      'AI Mode': row.aiMode,
      'Record Count': row.recordCount,
      'Avg Test Suit': row.avgTestSuiteCount,
      'Avg Test Cases': row.avgTestCaseCount,
      'Avg Abnormal Test Cases': row.avgAbnormalTestCaseCount,
      'Avg Parse Success Rate (%)': row.avgParseSuccessRate,
      'Avg Syntactic Correctness (%)': row.avgSyntacticCorrectness,
      'Avg API Correctness (%)': row.avgApiCorrectness,
      'Avg Selector Validation (%)': row.avgSelectorValidation,
      'Avg Assertions Correctness (%)': row.avgAssertionsCorrectness,
      'Avg Process Correctness (%)': row.avgProcessCorrectness,
      'Avg Coverage Completeness (%)': row.avgCoverageCompleteness,
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Gherkin Report');

    const summarySheet = XLSX.utils.json_to_sheet([
      { Metric: 'Total Records', Value: gherkinRows.length },
      { Metric: 'Total Scenarios', Value: gherkinRows.reduce((sum, row) => sum + row.scenarioCount, 0) },
      { Metric: 'Total Abnormal Scenarios', Value: gherkinRows.reduce((sum, row) => sum + row.abnormalScenarioCount, 0) },
      {
        Metric: 'Abnormal Scenario Coverage (%)',
        Value:
          gherkinRows.reduce((sum, row) => sum + row.scenarioCount, 0) > 0
            ? round2(
                (gherkinRows.reduce((sum, row) => sum + row.abnormalScenarioCount, 0) /
                  gherkinRows.reduce((sum, row) => sum + row.scenarioCount, 0)) *
                  100
              )
            : 0,
      },
      { Metric: 'Parsed Successfully', Value: gherkinRows.filter((row) => row.parseErrorCount === 0).length },
      { Metric: 'Records With Parse Errors', Value: gherkinRows.filter((row) => row.parseErrorCount > 0).length },
      { Metric: 'Background Blocks', Value: gherkinRows.reduce((sum, row) => sum + row.backgroundCount, 0) },
      { Metric: 'Comment Lines', Value: gherkinRows.reduce((sum, row) => sum + row.commentCount, 0) },
      {
        Metric: 'Average Correctness',
        Value: gherkinRows.length > 0 ? Math.round(gherkinRows.reduce((sum, row) => sum + row.grammaticalCorrectness, 0) / gherkinRows.length) : 0,
      },
    ]);
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

    const aiModeSummarySheet = XLSX.utils.json_to_sheet(aiModeSummarySheetData);
    XLSX.utils.book_append_sheet(workbook, aiModeSummarySheet, 'AI Mode Summary');

    const playwrightWorksheet = XLSX.utils.json_to_sheet(playwrightWorksheetData);
    XLSX.utils.book_append_sheet(workbook, playwrightWorksheet, 'Playwright Report');

    const playwrightSuiteWorksheet = XLSX.utils.json_to_sheet(playwrightSuiteWorksheetData);
    XLSX.utils.book_append_sheet(workbook, playwrightSuiteWorksheet, 'Playwright Suites');

    const playwrightSummarySheet = XLSX.utils.json_to_sheet([
      { Metric: 'Total Records', Value: playwrightRows.length },
      { Metric: 'Total Test Suits', Value: playwrightRows.reduce((sum, row) => sum + row.testSuiteCount, 0) },
      { Metric: 'Total Test Cases', Value: playwrightRows.reduce((sum, row) => sum + row.testCaseCount, 0) },
      { Metric: 'Total Abnormal Test Cases', Value: playwrightRows.reduce((sum, row) => sum + row.abnormalTestCaseCount, 0) },
      {
        Metric: 'Average Parse Success Rate (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.parseSuccessRate, 0) / playwrightRows.length) : 0,
      },
      {
        Metric: 'Average Syntactic Correctness (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.syntacticCorrectness, 0) / playwrightRows.length) : 0,
      },
      {
        Metric: 'Average API Correctness (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.apiCorrectness, 0) / playwrightRows.length) : 0,
      },
      {
        Metric: 'Average Selector Validation (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.selectorValidation, 0) / playwrightRows.length) : 0,
      },
      {
        Metric: 'Average Assertions Correctness (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.assertionsCorrectness, 0) / playwrightRows.length) : 0,
      },
      {
        Metric: 'Average Process Correctness (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.processCorrectness, 0) / playwrightRows.length) : 0,
      },
      {
        Metric: 'Average Coverage Completeness (%)',
        Value: playwrightRows.length > 0 ? round2(playwrightRows.reduce((sum, row) => sum + row.coverageCompleteness, 0) / playwrightRows.length) : 0,
      },
    ]);
    XLSX.utils.book_append_sheet(workbook, playwrightSummarySheet, 'Playwright Summary');

    const playwrightAiModeSummarySheet = XLSX.utils.json_to_sheet(playwrightAiModeSummarySheetData);
    XLSX.utils.book_append_sheet(workbook, playwrightAiModeSummarySheet, 'Playwright AI Summary');

    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `convert-code-correctness-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Excel report downloaded', { type: 'info' });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xl" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Typography variant="h6" component="span">
            Gherkin code Report
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={allowMultipleFeatures}
                  disabled={loading}
                  onChange={(event) => handleAllowMultipleFeaturesToggle(event.target.checked)}
                />
              }
              label="Allow multiple features"
              sx={{ mr: 1 }}
            />
            <Button variant="outlined" size="small" onClick={onClose} sx={{ textTransform: 'capitalize' }}>
              Exit
            </Button>
            <Button
              variant="outlined"
              size="small"
              onClick={handleDownloadReport}
              disabled={(gherkinRows.length === 0 && playwrightRows.length === 0) || loading}
            >
              Download Excel
            </Button>
          </Box>
        </Box>
      </DialogTitle>
      <DialogContent>
        {loading ? (
          <Box sx={{ py: 5, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {!error && (
              <Paper sx={{ mb: 2, p: 1.5 }}>
                <Typography variant="body2" color="text.secondary">
                  Total records: {gherkinRows.length}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Abnormal scenarios: {gherkinRows.reduce((sum, row) => sum + row.abnormalScenarioCount, 0)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Abnormal scenario coverage: {
                    gherkinRows.reduce((sum, row) => sum + row.scenarioCount, 0) > 0
                      ? round2(
                          (gherkinRows.reduce((sum, row) => sum + row.abnormalScenarioCount, 0) /
                            gherkinRows.reduce((sum, row) => sum + row.scenarioCount, 0)) *
                            100
                        )
                      : 0
                  }%
                </Typography>
              </Paper>
            )}

            <TableContainer sx={{ maxHeight: 560 }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>ID</TableCell>
                    <TableCell>AI Mode</TableCell>
                    <TableCell>Prompt</TableCell>
                    <TableCell align="right">Feature</TableCell>
                    <TableCell align="right">Background</TableCell>
                    <TableCell align="right">Scenario</TableCell>
                    <TableCell align="right">Abnormal Scenario</TableCell>
                    <TableCell align="right">Abnormal Coverage</TableCell>
                    <TableCell align="right">Steps</TableCell>
                    <TableCell align="right">Setup Steps</TableCell>
                    <TableCell align="right">Comments</TableCell>
                    <TableCell align="right">Parse Errors</TableCell>
                    <TableCell align="right">Grammatical Correctness</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Notes</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {aiModeSummaryRows.map((summary) => {
                    const groupRows = gherkinRows.filter((row) => (row.aiMode || '(Empty)') === summary.aiMode);
                    return [
                      // Regular data rows for this AIMode
                      ...groupRows.map((row) => (
                        <TableRow key={String(row.id)} hover>
                          <TableCell>#{row.id}</TableCell>
                          <TableCell>{row.aiMode}</TableCell>
                          <TableCell sx={{ maxWidth: 260 }}>
                            <Typography variant="body2" noWrap title={row.prompt}>
                              {row.prompt}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">{row.featureCount}</TableCell>
                          <TableCell align="right">{row.backgroundCount}</TableCell>
                          <TableCell align="right">{row.scenarioCount}</TableCell>
                          <TableCell align="right">{row.abnormalScenarioCount}</TableCell>
                          <TableCell align="right">{row.abnormalScenarioCoverage}%</TableCell>
                          <TableCell align="right">{row.stepCount}</TableCell>
                          <TableCell align="right">{row.setupStepCount}</TableCell>
                          <TableCell align="right">{row.commentCount}</TableCell>
                          <TableCell align="right">{row.parseErrorCount}</TableCell>
                          <TableCell align="right">{row.grammaticalCorrectness}%</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={row.status}
                              color={row.status === 'Good' ? 'success' : row.status === 'Warning' ? 'warning' : 'error'}
                            />
                          </TableCell>
                          <TableCell sx={{ maxWidth: 320 }}>
                            <Typography variant="body2" noWrap title={row.notes}>
                              {row.notes}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      )),
                      // Average row for this AIMode
                      <TableRow key={`avg-${summary.aiMode}`} sx={{ backgroundColor: '#f5f5f5', fontWeight: 'bold' }}>
                        <TableCell>-</TableCell>
                        <TableCell sx={{ fontWeight: 'bold' }}>[ {summary.aiMode} AVG ({summary.recordCount} records) ]</TableCell>
                        <TableCell>-</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgFeatureCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgBackgroundCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgScenarioCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgAbnormalScenarioCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgAbnormalScenarioCoverage}%</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgStepCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgSetupStepCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgCommentCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgParseErrorCount}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgGrammaticalCorrectness}%</TableCell>
                        <TableCell>-</TableCell>
                        <TableCell>-</TableCell>
                      </TableRow>,
                    ];
                  })}
                </TableBody>
              </Table>
            </TableContainer>

            {playwrightRows.length > 0 && (
              <Box sx={{ mt: 3 }}>
                <Typography variant="h6" sx={{ mb: 1 }}>
                  Playwright Code Report
                </Typography>
                <Paper sx={{ mb: 2, p: 1.5 }}>
                  <Typography variant="body2" color="text.secondary">
                    Total records: {playwrightRows.length}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Test suits: {playwrightRows.reduce((sum, row) => sum + row.testSuiteCount, 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Test cases: {playwrightRows.reduce((sum, row) => sum + row.testCaseCount, 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Abnormal test cases: {playwrightRows.reduce((sum, row) => sum + row.abnormalTestCaseCount, 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Parse success rate: {
                      playwrightRows.length > 0
                        ? round2(playwrightRows.reduce((sum, row) => sum + row.parseSuccessRate, 0) / playwrightRows.length)
                        : 0
                    }%
                  </Typography>
                </Paper>

                <TableContainer sx={{ maxHeight: 560 }}>
                  <Table stickyHeader size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell />
                        <TableCell>ID</TableCell>
                        <TableCell>AI Mode</TableCell>
                        <TableCell>Prompt</TableCell>
                        <TableCell align="right">Test Suit</TableCell>
                        <TableCell align="right">Test Cases</TableCell>
                        <TableCell align="right">Abnormal Test Cases</TableCell>
                        <TableCell align="right">Parse Success Rate</TableCell>
                        <TableCell align="right">Syntactic Correctness</TableCell>
                        <TableCell align="right">API Correctness</TableCell>
                        <TableCell align="right">Selector Validation</TableCell>
                        <TableCell align="right">Assertions Correctness</TableCell>
                        <TableCell align="right">Process Correctness</TableCell>
                        <TableCell align="right">Coverage Completeness</TableCell>
                        <TableCell>Issues</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {playwrightAiModeSummaryRows.map((summary) => {
                        const groupRows = playwrightRows.filter((row) => (row.aiMode || '(Empty)') === summary.aiMode);
                        return [
                          ...groupRows.flatMap((row) => {
                            const rowKey = getPlaywrightRowKey(row);
                            const expanded = expandedPlaywrightRowIds.has(rowKey);
                            return [
                              <TableRow key={`playwright-${rowKey}`} hover>
                                <TableCell padding="checkbox">
                                  <IconButton
                                    size="small"
                                    onClick={() => togglePlaywrightRow(row)}
                                    aria-label={expanded ? 'Collapse test suits' : 'Expand test suits'}
                                    disabled={row.suites.length === 0}
                                  >
                                    {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                  </IconButton>
                                </TableCell>
                                <TableCell>#{row.id}</TableCell>
                                <TableCell>{row.aiMode}</TableCell>
                                <TableCell sx={{ maxWidth: 260 }}>
                                  <Typography variant="body2" noWrap title={row.prompt}>
                                    {row.prompt}
                                  </Typography>
                                </TableCell>
                                <TableCell align="right">{row.testSuiteCount}</TableCell>
                                <TableCell align="right">{row.testCaseCount}</TableCell>
                                <TableCell align="right">{row.abnormalTestCaseCount}</TableCell>
                                <TableCell align="right">{row.parseSuccessRate}%</TableCell>
                                <TableCell align="right">{row.syntacticCorrectness}%</TableCell>
                                <TableCell align="right">{row.apiCorrectness}%</TableCell>
                                <TableCell align="right">{row.selectorValidation}%</TableCell>
                                <TableCell align="right">{row.assertionsCorrectness}%</TableCell>
                                <TableCell align="right">{row.processCorrectness}%</TableCell>
                                <TableCell align="right">{row.coverageCompleteness}%</TableCell>
                                <TableCell sx={{ maxWidth: 420 }}>
                                  <Typography variant="body2" noWrap title={row.issues}>
                                    {row.issues}
                                  </Typography>
                                </TableCell>
                              </TableRow>,
                              <TableRow key={`playwright-detail-${rowKey}`}>
                                <TableCell sx={{ py: 0, borderBottom: 0 }} colSpan={15}>
                                  <Collapse in={expanded} timeout="auto" unmountOnExit>
                                    <Box sx={{ py: 1.5, pl: 5 }}>
                                      <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                                        Test Suit Metrics
                                      </Typography>
                                      <Table size="small">
                                        <TableHead>
                                          <TableRow>
                                            <TableCell>Test Suit Name</TableCell>
                                            <TableCell align="right">Test Cases</TableCell>
                                            <TableCell align="right">Abnormal Test Cases</TableCell>
                                            <TableCell align="right">Parse Success Rate</TableCell>
                                            <TableCell align="right">Syntactic Correctness</TableCell>
                                            <TableCell align="right">API Correctness</TableCell>
                                            <TableCell align="right">Selector Validation</TableCell>
                                            <TableCell align="right">Assertions Correctness</TableCell>
                                            <TableCell align="right">Process Correctness</TableCell>
                                            <TableCell align="right">Coverage Completeness</TableCell>
                                            <TableCell>Issues</TableCell>
                                          </TableRow>
                                        </TableHead>
                                        <TableBody>
                                          {row.suites.map((suite) => (
                                            <TableRow key={`${rowKey}-${suite.suiteName}`} hover>
                                              <TableCell sx={{ minWidth: 220 }}>{suite.suiteName}</TableCell>
                                              <TableCell align="right">{suite.testCaseCount}</TableCell>
                                              <TableCell align="right">{suite.abnormalTestCaseCount}</TableCell>
                                              <TableCell align="right">{suite.parseSuccessRate}%</TableCell>
                                              <TableCell align="right">{suite.syntacticCorrectness}%</TableCell>
                                              <TableCell align="right">{suite.apiCorrectness}%</TableCell>
                                              <TableCell align="right">{suite.selectorValidation}%</TableCell>
                                              <TableCell align="right">{suite.assertionsCorrectness}%</TableCell>
                                              <TableCell align="right">{suite.processCorrectness}%</TableCell>
                                              <TableCell align="right">{suite.coverageCompleteness}%</TableCell>
                                              <TableCell sx={{ maxWidth: 420 }}>
                                                <Typography variant="body2" noWrap title={suite.issues}>
                                                  {suite.issues}
                                                </Typography>
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                    </Box>
                                  </Collapse>
                                </TableCell>
                              </TableRow>,
                            ];
                          }),
                          <TableRow key={`playwright-avg-${summary.aiMode}`} sx={{ backgroundColor: '#f5f5f5', fontWeight: 'bold' }}>
                            <TableCell>-</TableCell>
                            <TableCell>-</TableCell>
                            <TableCell sx={{ fontWeight: 'bold' }}>[ {summary.aiMode} AVG ({summary.recordCount} records) ]</TableCell>
                            <TableCell>-</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgTestSuiteCount}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgTestCaseCount}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgAbnormalTestCaseCount}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgParseSuccessRate}%</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgSyntacticCorrectness}%</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgApiCorrectness}%</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgSelectorValidation}%</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgAssertionsCorrectness}%</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgProcessCorrectness}%</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>{summary.avgCoverageCompleteness}%</TableCell>
                            <TableCell>-</TableCell>
                          </TableRow>,
                        ];
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ConvertCodeReportDialog;
