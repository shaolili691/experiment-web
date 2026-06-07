/**
 * Playwright Result Parser
 * Usage: node parsePlaywrightResults.js [playwright-report.json] [output.json]
 *        node parsePlaywrightResults.js --import [playwright-report.json]
 * Default input:  ./playwright-report.json
 * Default output: stdout
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const zlib = require('zlib');

// ─── Z-Spec Scopes (from userManagement.tex) ───────────────────────────────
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

// ─── Error Category Definitions ────────────────────────────────────────────
const ERROR_CATEGORIES = {
  'Syntactic Correctness': {
    label: '语法正确性',
    description: 'JS/TS 语法错误、变量未定义、类型错误等',
    patterns: [
      /SyntaxError/i,
      /unexpected token/i,
      /is not defined/i,
      /cannot read propert/i,
      /undefined is not/i,
      /null is not/i,
      /ReferenceError/i,
    ],
  },
  'API Correctness': {
    label: 'API 正确性',
    description: 'Playwright API 调用错误、方法不存在、参数错误',
    patterns: [
      /is not a function/i,
      /method.*not.*exist/i,
      /No such method/i,
      /page\.\w+.*is not/i,
      /browser\.\w+.*is not/i,
      /context\.\w+.*is not/i,
    ],
  },
  'Selector Validation': {
    label: '选择器校验',
    description: 'CSS/XPath 选择器无效、元素未找到',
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
      /element.*not found/i,
      /no element.*matches/i,
    ],
  },
  'Assertions Correctness': {
    label: '断言正确性',
    description: '断言失败、期望值与实际值不匹配',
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
    ],
  },
  'Process Correctness': {
    label: '流程正确性',
    description: '超时、网络错误、页面崩溃、导航失败',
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
    ],
  },
  'Coverage Completeness': {
    label: '覆盖完整性',
    description: '用例跳过、未实现、待办',
    patterns: [
      /skip/i,
      /todo/i,
      /fixme/i,
      /not implemented/i,
      /pending/i,
      /wip/i,
    ],
  },
};

// ─── Helpers ───────────────────────────────────────────────────────────────

function inferScope(title = '') {
  const lower = title.toLowerCase();
  for (const scope of SCOPES) {
    if (lower.includes(scope.toLowerCase())) return scope;
  }
  return 'General';
}

function categorizeError(msg = '') {
  if (!msg) return 'Coverage Completeness';
  for (const [cat, cfg] of Object.entries(ERROR_CATEGORIES)) {
    if (cfg.patterns.some((p) => p.test(msg))) return cat;
  }
  return 'Process Correctness';
}

function scoreCategory(cases, cat) {
  if (cat === 'Coverage Completeness') {
    const coveredScopes = new Set(cases.map((c) => c.scope).filter((s) => s !== 'General'));
    const total = SCOPES.length;
    return total === 0 ? 100 : Math.round((coveredScopes.size / total) * 100);
  }
  const relevant = cases.filter((c) => c.status !== 'skipped');
  if (!relevant.length) return 100;
  const failedInCat = relevant.filter(
    (c) => c.status === 'failed' && c.errorCategory === cat
  );
  return Math.round(((relevant.length - failedInCat.length) / relevant.length) * 100);
}

// ─── Parsers ───────────────────────────────────────────────────────────────

function parseJsonReport(data) {
  const cases = [];

  function walkFiles(files = []) {
    for (const fileEntry of files) {
      for (const test of fileEntry.tests || []) {
        const result = (test.results || [])[0] || {};
        const err = result.error || {};
        const errMsg = err.message || err.value || '';
        const scopeSource = [fileEntry.fileName, ...(test.path || []), test.title]
          .filter(Boolean)
          .join(' ');

        let status;
        if (test.ok) {
          status = 'passed';
        } else if (test.outcome === 'skipped') {
          status = 'skipped';
        } else {
          status = 'failed';
        }

        cases.push({
          id: test.testId || `case-${cases.length}`,
          title: test.title || 'Unnamed',
          file: test.location?.file || fileEntry.fileName || '',
          scope: inferScope(scopeSource),
          status,
          duration: test.duration || result.duration || 0,
          errorMessage: errMsg,
          errorCategory: status === 'failed' ? categorizeError(errMsg) : null,
          retries: Math.max((test.results || []).length - 1, 0),
          tags: Array.isArray(test.tags) && test.tags.length ? test.tags : extractTags(test.title),
        });
      }
    }
  }

  function walkSuites(suites = [], parentScope = '') {
    for (const suite of suites) {
      const scopeHint = inferScope(suite.title) !== 'General'
        ? inferScope(suite.title)
        : parentScope;

      for (const spec of suite.specs || []) {
        const test = (spec.tests || [])[0] || {};
        const result = (test.results || [])[0] || {};
        const err = result.error || {};
        const errMsg = err.message || err.value || '';

        let status;
        if (spec.ok) {
          status = 'passed';
        } else if (test.status === 'skipped' || result.status === 'skipped') {
          status = 'skipped';
        } else {
          status = 'failed';
        }

        const scope = inferScope(spec.title) !== 'General'
          ? inferScope(spec.title)
          : scopeHint || 'General';

        cases.push({
          id: spec.id || `case-${cases.length}`,
          title: spec.title || 'Unnamed',
          file: spec.file || suite.file || '',
          scope,
          status,
          duration: result.duration || 0,
          errorMessage: errMsg,
          errorCategory: status === 'failed' ? categorizeError(errMsg) : null,
          retries: (spec.tests || []).length - 1,
          tags: extractTags(spec.title),
        });
      }

      walkSuites(suite.suites || [], scopeHint);
    }
  }

  if (Array.isArray(data.files)) {
    walkFiles(data.files);
  } else if (Array.isArray(data.suites)) {
    walkSuites(data.suites);
  } else if (data.specs) {
    walkSuites([data]);
  }

  if (!cases.length && Array.isArray(data.errors)) {
    data.errors.forEach((error, index) => {
      const message = error?.message || '';
      const stack = error?.stack || '';
      const fileMatch = stack.match(/([A-Za-z]:\\[^:\r\n]+\.(?:ts|tsx|js|jsx))(?::\d+:\d+)?/);

      cases.push({
        id: `error-${index + 1}`,
        title: message ? message.split('\n')[0] : 'Playwright runtime error',
        file: fileMatch ? fileMatch[1] : '',
        scope: 'General',
        status: 'failed',
        duration: 0,
        errorMessage: message || stack,
        errorCategory: categorizeError(message),
        retries: 0,
        tags: [],
      });
    });
  }

  return cases;
}

function extractTags(title = '') {
  const matches = title.match(/@\w+/g);
  return matches || [];
}

function extractEmbeddedReportJsonFromHtml(htmlText) {
  const templateMatch = htmlText.match(
    /<template[^>]*id=["']playwrightReportBase64["'][^>]*>([\s\S]*?)<\/template>/i
  );

  if (!templateMatch) {
    throw new Error('playwrightReportBase64 template not found');
  }

  const payload = templateMatch[1].trim();
  const prefix = 'data:application/zip;base64,';
  const base64 = payload.startsWith(prefix) ? payload.slice(prefix.length) : payload;
  const zipBuffer = Buffer.from(base64.replace(/\s+/g, ''), 'base64');

  return extractFileFromZip(zipBuffer, 'report.json');
}

function extractFileFromZip(zipBuffer, targetFileName) {
  const localFileHeaderSignature = 0x04034b50;
  const centralDirectorySignature = 0x02014b50;
  const endOfCentralDirectorySignature = 0x06054b50;
  const minimumEocdSize = 22;
  const maxCommentSize = 0xffff;

  let endOfCentralDirectoryOffset = -1;
  for (
    let offset = zipBuffer.length - minimumEocdSize;
    offset >= 0 && offset >= zipBuffer.length - (minimumEocdSize + maxCommentSize);
    offset -= 1
  ) {
    if (zipBuffer.readUInt32LE(offset) === endOfCentralDirectorySignature) {
      endOfCentralDirectoryOffset = offset;
      break;
    }
  }

  if (endOfCentralDirectoryOffset < 0) {
    throw new Error('ZIP end of central directory not found');
  }

  const totalEntries = zipBuffer.readUInt16LE(endOfCentralDirectoryOffset + 10);
  const centralDirectoryOffset = zipBuffer.readUInt32LE(endOfCentralDirectoryOffset + 16);

  let offset = centralDirectoryOffset;
  for (let index = 0; index < totalEntries; index += 1) {
    if (zipBuffer.readUInt32LE(offset) !== centralDirectorySignature) {
      throw new Error('ZIP central directory entry not found');
    }

    const compressionMethod = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const fileNameLength = zipBuffer.readUInt16LE(offset + 28);
    const extraFieldLength = zipBuffer.readUInt16LE(offset + 30);
    const commentLength = zipBuffer.readUInt16LE(offset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(offset + 42);
    const fileName = zipBuffer.toString('utf8', offset + 46, offset + 46 + fileNameLength);

    if (fileName === targetFileName || fileName.endsWith(`/${targetFileName}`)) {
      if (zipBuffer.readUInt32LE(localHeaderOffset) !== localFileHeaderSignature) {
        throw new Error('ZIP local file header not found');
      }

      const localFileNameLength = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraFieldLength = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataOffset = localHeaderOffset + 30 + localFileNameLength + localExtraFieldLength;
      const compressedData = zipBuffer.slice(dataOffset, dataOffset + compressedSize);
      let fileBuffer;

      if (compressionMethod === 0) {
        fileBuffer = compressedData;
      } else if (compressionMethod === 8) {
        fileBuffer = zlib.inflateRawSync(compressedData);
      } else {
        throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
      }

      return fileBuffer.toString('utf8');
    }

    offset += 46 + fileNameLength + extraFieldLength + commentLength;
  }

  throw new Error(`File not found in ZIP: ${targetFileName}`);
}

// ─── Analysis Engine ───────────────────────────────────────────────────────

function analyze(cases, report = {}) {
  const total = cases.length;
  const passed = cases.filter((c) => c.status === 'passed').length;
  const failed = cases.filter((c) => c.status === 'failed').length;
  const skipped = cases.filter((c) => c.status === 'skipped').length;
  const passRate = total ? Math.round((passed / total) * 100) : 0;
  const totalDuration = cases.reduce((s, c) => s + (c.duration || 0), 0) || getReportedDuration(report);

  // Per-scope breakdown
  const scopeMap = {};
  for (const c of cases) {
    if (!scopeMap[c.scope]) {
      scopeMap[c.scope] = { scope: c.scope, total: 0, passed: 0, failed: 0, skipped: 0, cases: [] };
    }
    scopeMap[c.scope].total++;
    scopeMap[c.scope][c.status]++;
    scopeMap[c.scope].cases.push(c);
  }

  // Category scores per scope
  const scopeRows = Object.values(scopeMap).map((s) => {
    const catScores = {};
    for (const cat of Object.keys(ERROR_CATEGORIES)) {
      catScores[cat] = scoreCategory(s.cases, cat);
    }
    return {
      scope: s.scope,
      testcases: s.total,
      exceptionCases: s.failed,
      normalCases: s.passed,
      skipped: s.skipped,
      ...catScores,
    };
  });

  // Global category scores
  const globalCatScores = {};
  for (const cat of Object.keys(ERROR_CATEGORIES)) {
    globalCatScores[cat] = scoreCategory(cases, cat);
  }

  // Error category breakdown
  const errorCatMap = {};
  for (const c of cases.filter((x) => x.status === 'failed')) {
    const cat = c.errorCategory || 'Process Correctness';
    if (!errorCatMap[cat]) errorCatMap[cat] = [];
    errorCatMap[cat].push(c);
  }
  const errorBreakdown = Object.entries(errorCatMap)
    .map(([cat, list]) => ({ category: cat, count: list.length, cases: list }))
    .sort((a, b) => b.count - a.count);

  // Slowest cases
  const slowestCases = [...cases]
    .filter((c) => c.duration > 0)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 10);

  // Covered scopes
  const coveredScopes = new Set(cases.map((c) => c.scope).filter((s) => s !== 'General'));
  const uncoveredScopes = SCOPES.filter((s) => !coveredScopes.has(s));

  return {
    generatedAt: new Date().toISOString(),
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
    globalCategoryScores: globalCatScores,
    scopeRows,
    errorBreakdown,
    slowestCases,
    uncoveredScopes,
    allCases: cases,
  };
}

function getReportedDuration(report) {
  return Number(report?.stats?.duration || 0);
}

function parseArgs(argv) {
  const args = {
    inputFile: null,
    outputFile: null,
    importToApi: false,
    apiUrl: process.env.PLAYWRIGHT_STATS_API_URL || 'http://localhost:5180/api/PlaywrightStats/import',
    sourceName: '',
  };

  const positional = [];
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--import') {
      args.importToApi = true;
      continue;
    }

    if (arg.startsWith('--api-url=')) {
      args.apiUrl = arg.slice('--api-url='.length);
      continue;
    }

    if (arg === '--api-url' && argv[index + 1]) {
      args.apiUrl = argv[++index];
      continue;
    }

    if (arg.startsWith('--source-name=')) {
      args.sourceName = arg.slice('--source-name='.length);
      continue;
    }

    if (arg === '--source-name' && argv[index + 1]) {
      args.sourceName = argv[++index];
      continue;
    }

    positional.push(arg);
  }

  args.inputFile = positional[0] || path.join(process.cwd(), 'playwright-report.json');
  args.outputFile = positional[1] || '';
  return args;
}

function resolveInputPath(inputPath) {
  if (fs.existsSync(inputPath) && fs.statSync(inputPath).isFile()) {
    return inputPath;
  }

  if (fs.existsSync(inputPath) && fs.statSync(inputPath).isDirectory()) {
    const candidates = [
      path.join(inputPath, 'index.html'),
      path.join(inputPath, 'playwright-report', 'index.html'),
      path.join(inputPath, 'playwright-report.json'),
      path.join(inputPath, 'playwright-report', 'report.json'),
      path.join(inputPath, 'playwright-report', 'playwright-report.json'),
      path.join(inputPath, 'playwright-report', 'data', 'report.json'),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }

  return inputPath;
}

async function importResult(apiUrl, payload) {
  const response = await axios.post(apiUrl, payload, {
    headers: { 'Content-Type': 'application/json' },
    timeout: 60000,
  });
  return response.data;
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs(process.argv);
  const inputFile = resolveInputPath(args.inputFile);
  const outputFile = args.outputFile;

  if (!fs.existsSync(inputFile)) {
    console.error(`❌ Input file not found: ${inputFile}`);
    console.error('   Run: npx playwright test --reporter=json > playwright-report.json');
    process.exit(1);
  }

  console.log(`📂 Reading: ${inputFile}`);
  const fileBuffer = fs.readFileSync(inputFile);
  let data;
  const stripBom = (text) => text.replace(/^\uFEFF/, '');
  try {
    data = JSON.parse(stripBom(fileBuffer.toString('utf8')));
  } catch (jsonError) {
    try {
      data = JSON.parse(extractEmbeddedReportJsonFromHtml(stripBom(fileBuffer.toString('utf8'))));
    } catch (htmlError) {
      try {
        data = JSON.parse(stripBom(fileBuffer.toString('utf16le')));
      } catch (utf16Error) {
        console.error('❌ Failed to parse JSON:', jsonError.message);
        console.error('❌ Failed to extract embedded HTML report:', htmlError.message);
        console.error('❌ UTF-16 fallback failed:', utf16Error.message);
        process.exit(1);
      }
    }
  }

  const cases = parseJsonReport(data);
  console.log(`✅ Parsed ${cases.length} test cases`);

  const result = analyze(cases, data);

  if (outputFile) {
    const outDir = path.dirname(outputFile);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

    fs.writeFileSync(outputFile, JSON.stringify(result, null, 2), 'utf-8');
    console.log(`📊 Stats written to: ${outputFile}`);
  } else {
    console.log(JSON.stringify(result, null, 2));
  }

  if (args.importToApi) {
    console.log(`\n📥 Importing into API: ${args.apiUrl}`);
    const imported = await importResult(args.apiUrl, {
      reportPath: inputFile,
      sourceName: args.sourceName || path.basename(inputFile),
    });
    console.log(`✅ Imported run #${imported.runId || imported.RunId || 'unknown'}`);
  }

  console.log(`\n📈 Summary:`);
  console.log(`   Total: ${result.summary.total}`);
  console.log(`   Passed: ${result.summary.passed} (${result.summary.passRate}%)`);
  console.log(`   Failed: ${result.summary.failed}`);
  console.log(`   Skipped: ${result.summary.skipped}`);
  console.log(`   Scope Coverage: ${result.summary.coveredScopeCount}/${result.summary.totalScopeCount}`);
}

main().catch((error) => {
  console.error('❌ Playwright report import failed:', error.message);
  process.exit(1);
});
