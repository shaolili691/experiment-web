import { PlaywrightStats } from '../types/playwright';

const demoStats: PlaywrightStats = {
  generatedAt: new Date().toISOString(),
  summary: {
    total: 27,
    passed: 17,
    failed: 8,
    skipped: 2,
    passRate: 63,
    totalDuration: 14820,
    coveredScopeCount: 8,
    totalScopeCount: 9,
  },
  globalCategoryScores: {
    'Syntactic Correctness': 88,
    'API Correctness': 75,
    'Selector Validation': 62,
    'Assertions Correctness': 70,
    'Process Correctness': 80,
    'Coverage Completeness': 89,
  },
  scopeRows: [
    { scope: 'CreateUser', testcases: 4, exceptionCases: 1, normalCases: 3, skipped: 0, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 75, 'Assertions Correctness': 100, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'UpdateUserBasic', testcases: 4, exceptionCases: 2, normalCases: 2, skipped: 0, 'Syntactic Correctness': 100, 'API Correctness': 50, 'Selector Validation': 50, 'Assertions Correctness': 100, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'UpdateUserPassword', testcases: 2, exceptionCases: 0, normalCases: 2, skipped: 0, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 100, 'Assertions Correctness': 100, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'DeleteUser', testcases: 3, exceptionCases: 1, normalCases: 2, skipped: 0, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 100, 'Assertions Correctness': 100, 'Process Correctness': 67, 'Coverage Completeness': 100 },
    { scope: 'BatchDeleteUsers', testcases: 3, exceptionCases: 2, normalCases: 1, skipped: 0, 'Syntactic Correctness': 67, 'API Correctness': 100, 'Selector Validation': 100, 'Assertions Correctness': 67, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'SetUserStatus', testcases: 3, exceptionCases: 1, normalCases: 1, skipped: 1, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 100, 'Assertions Correctness': 50, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'ListUsers', testcases: 3, exceptionCases: 0, normalCases: 3, skipped: 0, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 100, 'Assertions Correctness': 100, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'GetUserDetails', testcases: 3, exceptionCases: 1, normalCases: 1, skipped: 1, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 50, 'Assertions Correctness': 100, 'Process Correctness': 100, 'Coverage Completeness': 100 },
    { scope: 'General', testcases: 2, exceptionCases: 0, normalCases: 2, skipped: 0, 'Syntactic Correctness': 100, 'API Correctness': 100, 'Selector Validation': 100, 'Assertions Correctness': 100, 'Process Correctness': 100, 'Coverage Completeness': 100 },
  ],
  errorBreakdown: [
    {
      category: 'Selector Validation',
      count: 3,
      cases: [
        { id: '1', title: 'UpdateUserBasic - update role dropdown', file: 'tests/userManagement.spec.ts', scope: 'UpdateUserBasic', status: 'failed', duration: 5200, errorMessage: "Error: locator('.role-select') strict mode violation", errorCategory: 'Selector Validation', retries: 1, tags: [] },
        { id: '2', title: 'GetUserDetails - click detail button', file: 'tests/userManagement.spec.ts', scope: 'GetUserDetails', status: 'failed', duration: 3100, errorMessage: "Error: getByRole('button', {name:'Details'}) not found", errorCategory: 'Selector Validation', retries: 0, tags: [] },
        { id: '3', title: 'CreateUser - submit form', file: 'tests/userManagement.spec.ts', scope: 'CreateUser', status: 'failed', duration: 4800, errorMessage: 'Error: waiting for selector #submit-btn exceeded 5000ms', errorCategory: 'Selector Validation', retries: 2, tags: [] },
      ],
    },
    {
      category: 'API Correctness',
      count: 2,
      cases: [
        { id: '4', title: 'UpdateUserBasic - invalid role rejected', file: 'tests/userManagement.spec.ts', scope: 'UpdateUserBasic', status: 'failed', duration: 880, errorMessage: "TypeError: page.selectOption is not a function", errorCategory: 'API Correctness', retries: 0, tags: [] },
        { id: '5', title: 'BatchDeleteUsers - select all checkbox', file: 'tests/userManagement.spec.ts', scope: 'BatchDeleteUsers', status: 'failed', duration: 1200, errorMessage: "TypeError: page.check is not a function", errorCategory: 'API Correctness', retries: 0, tags: [] },
      ],
    },
    {
      category: 'Assertions Correctness',
      count: 2,
      cases: [
        { id: '6', title: 'SetUserStatus - verify status badge', file: 'tests/userManagement.spec.ts', scope: 'SetUserStatus', status: 'failed', duration: 650, errorMessage: "AssertionError: toHaveText expected 'active' but received 'enabled'", errorCategory: 'Assertions Correctness', retries: 0, tags: [] },
        { id: '7', title: 'BatchDeleteUsers - verify count after delete', file: 'tests/userManagement.spec.ts', scope: 'BatchDeleteUsers', status: 'failed', duration: 900, errorMessage: "Expected: 3\nReceived: 5\nat toEqual", errorCategory: 'Assertions Correctness', retries: 0, tags: [] },
      ],
    },
    {
      category: 'Process Correctness',
      count: 1,
      cases: [
        { id: '8', title: 'DeleteUser - confirm dialog timeout', file: 'tests/userManagement.spec.ts', scope: 'DeleteUser', status: 'failed', duration: 10000, errorMessage: "TimeoutError: Waiting for #confirm-delete exceeded 5000ms", errorCategory: 'Process Correctness', retries: 2, tags: [] },
      ],
    },
  ],
  slowestCases: [
    { id: '8', title: 'DeleteUser - confirm dialog timeout', file: 'tests/userManagement.spec.ts', scope: 'DeleteUser', status: 'failed', duration: 10000, errorMessage: 'TimeoutError', errorCategory: 'Process Correctness', retries: 2, tags: [] },
    { id: '3', title: 'CreateUser - submit form', file: 'tests/userManagement.spec.ts', scope: 'CreateUser', status: 'failed', duration: 4800, errorMessage: '', errorCategory: null, retries: 0, tags: [] },
    { id: '1', title: 'UpdateUserBasic - update role dropdown', file: 'tests/userManagement.spec.ts', scope: 'UpdateUserBasic', status: 'failed', duration: 3100, errorMessage: '', errorCategory: null, retries: 0, tags: [] },
  ],
  uncoveredScopes: ['InitUserManagement'],
  allCases: [],
};

export default demoStats;
