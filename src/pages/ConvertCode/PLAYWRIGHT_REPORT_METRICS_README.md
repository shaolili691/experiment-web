# Playwright Report Metrics README

This document describes the metrics used by `ConvertCodeReportDialog.tsx` when `codeType === 2` (Playwright Code).
Gherkin code (`codeType === 1`) keeps the existing parser and report logic.

## Columns

- `ID`, `AI Mode`, `Prompt`: copied from the ConvertCode record.
- `Test Suit`: number of visible test suite groups in the Playwright row. The top-level suite named `User Management – Z Specification Tests` is ignored. If there is no visible `test.describe(...)` but there are `test(...)` cases, the report counts one root suite.
- `Test Cases`: number of `test(...)`, `test.only(...)`, `test.skip(...)`, and `test.fixme(...)` cases.
- `Abnormal Test Cases`: test cases whose title contains abnormal/negative keywords such as `exception`, `invalid`, `missing`, `fail`, `negative`, `timeout`, `unauthorized`, or matching Chinese abnormal keywords.

## Test Suite Details

Each Playwright report row can be expanded in the UI. The expanded table lists metrics for every visible test suite name.

Suite grouping rules:

- A test case is assigned to the innermost containing `test.describe(...)`.
- The suite named `User Management – Z Specification Tests` is ignored, so nested suites such as `InitUserManagement` become the visible suite rows.
- If a test case is not inside a visible suite, it is grouped under `Root`.
- The Excel export also includes a `Playwright Suites` sheet with one row per visible suite.

Example:

```text
test.describe('User Management – Z Specification Tests', () => {
  test.describe('InitUserManagement', () => {
    test('system initialises ...', async ({ page }) => {});
  });
});
```

The expanded report shows `InitUserManagement`, not `User Management – Z Specification Tests`.

## Percentage Metrics

All percentage metrics are calculated as:

```text
passing test cases / total test cases * 100
```

If no Playwright test cases are found, all percentage metrics are `0%` and the `Issues` column explains that no `test(...)` cases were found.

### Parse Success Rate

A test case passes when the report can find the closing parenthesis for the whole `test(...)` call.

Failure example:

```text
Parse Success Rate: line 42, "creates a user" - test call is not closed
```

### Syntactic Correctness

A test case passes when delimiters are balanced inside the extracted test block:

- parentheses `()`
- braces `{}`
- brackets `[]`

Strings and comments are ignored while counting delimiters.

Failure example:

```text
Syntactic Correctness: line 42, "creates a user" - braces balance is 1
```

### API Correctness

A test case passes when direct Playwright API calls use methods in the local whitelist for:

- `page`
- `request`
- `context`
- `browser`
- `keyboard`

Page Object calls are not treated as failures. For example, `new LoginPage(page).login(...)` will not reduce the API score because the report cannot inspect imported Page Object internals from the stored code string.

Failure example:

```text
API Correctness: line 87, "opens profile" - unknown Playwright API call "page.gotTo()"
```

### Selector Validation

A test case passes unless a direct selector-style call contains a missing or empty first selector argument.

Checked direct calls include:

- `page.locator(...)`
- `page.click(...)`
- `page.fill(...)`
- `page.getByRole(...)`
- `page.getByText(...)`
- `page.getByLabel(...)`
- similar direct selector calls

Selectors hidden inside Page Object classes cannot be validated by this report. No direct selector calls means "no selector issue found", not "selector coverage is complete".

Failure example:

```text
Selector Validation: line 101, "submits form" - empty selector argument in "locator()"
```

### Assertions Correctness

A test case passes when it contains at least one `expect(...)` or `expect.soft(...)`.

Failure example:

```text
Assertions Correctness: line 118, "navigates to users" - no expect(...) assertion was found in this test case
```

### Process Correctness

A test case passes when obvious async Playwright actions and async helper calls declared in the same code block are awaited.

The report checks direct actions such as:

- `page.goto(...)`
- `page.click(...)`
- `page.fill(...)`
- `request.post(...)`
- locator action chains like `.click(...)` and `.fill(...)`
- async helper functions declared in the same stored code, such as `async function login(...)`

Failure example:

```text
Process Correctness: line 132, "deletes user" - async Playwright action is not awaited
```

### Coverage Completeness

This is only a heuristic. A test case passes when all of these are true:

- the test title is meaningful after removing bracket tags such as `[normal]` or `[exception]`
- the test has at least one assertion
- the test exercises behavior through a direct Playwright API call, a Page Object, a row/helper wrapper, or an async helper declared in the same stored code

This metric does not prove real requirement or Z-spec coverage. True coverage would require mapping tests back to the source specification or labeled requirements.

Failure example:

```text
Coverage Completeness: line 149, "works" - test title is too short to identify covered behavior; missing assertion
```

## Issues Column

When any Playwright percentage metric is below `100%`, the row's `Issues` column lists the source of the detected problem:

```text
Metric: line number, "test title" - reason
```

The same `Issues` text is exported in the `Playwright Report` Excel sheet.

## Known Limitations

- The report uses static string analysis. It does not run Playwright tests.
- It does not use a full TypeScript AST parser.
- It cannot inspect imported Page Object files, so selector/API checks inside Page Objects are outside the scope of this dialog.
- `Coverage Completeness` is a structural heuristic, not real requirement coverage.
- API method whitelists may need to be extended if your generated tests use additional valid Playwright APIs.
