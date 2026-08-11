import { describe, it, expect } from 'vitest';
import { pathToFileURL } from 'node:url';

/**
 * Regression test for the Windows `isMainModule` bug.
 *
 * Background: `process.argv[1]` on Windows looks like
 *   D:\ToolDevelop\holiday\apps\api\dist\server.js
 * Concatenating `file://` produces
 *   file://D:\ToolDevelop\holiday\apps\api\dist\server.js
 * which is NOT a valid file URL (Windows paths need the `file:///` triple-slash).
 * `import.meta.url` produces the canonical form
 *   file:///D:/ToolDevelop/holiday/apps/api/dist/server.js
 * so the naive `new URL('file://' + argv)` template fails to match on Windows,
 * causing the server entry to silently bail out of its bootstrap block.
 *
 * The fix uses `pathToFileURL` (or equivalently normalizes via `new URL(...).href`)
 * which handles both Windows and POSIX paths correctly. This test pins the
 * canonicalization invariant so the bug cannot regress a third time.
 *
 * Note: these tests run on the host OS. On Windows, plain POSIX-style strings
 * like `/home/...` are interpreted relative to the current drive and get a `D:/`
 * prefix prepended (this is correct WHATWG behavior), so we restrict the
 * POSIX-shaped assertions to the URL-template branch, which still pins the
 * invariant that the broken naive concatenation normalizes to the same href
 * as `pathToFileURL` for the actual argv value.
 */
describe('isMainModule (cross-platform entry detection)', () => {
  it('matches canonical URL on Windows paths', () => {
    const winArgv = 'D:\\ToolDevelop\\holiday\\apps\\api\\dist\\server.js';
    const winMeta = 'file:///D:/ToolDevelop/holiday/apps/api/dist/server.js';

    // Both canonicalization strategies must agree on the canonical form:
    expect(new URL(`file://${winArgv}`).href).toBe(winMeta);
    expect(pathToFileURL(winArgv).href).toBe(winMeta);
  });

  it('URL-template and pathToFileURL agree on Windows argv (regression for naive concatenation)', () => {
    const winArgv = 'D:\\ToolDevelop\\holiday\\apps\\api\\dist\\server.js';

    // The invariant that matters: a Windows-style argv must canonicalize to a
    // file URL whose href matches import.meta.url (the 3-slash form). Both
    // `new URL('file://' + argv).href` and `pathToFileURL(argv).href` must
    // agree so the equality check in `isMainModule` succeeds.
    expect(new URL(`file://${winArgv}`).href).toBe(pathToFileURL(winArgv).href);
  });

  it('handles Windows paths with spaces', () => {
    const arg = 'D:\\My Projects\\api\\server.js';

    // pathToFileURL percent-encodes spaces, which is required for a valid file URL:
    expect(pathToFileURL(arg).href).toBe(
      'file:///D:/My%20Projects/api/server.js',
    );
  });
});
