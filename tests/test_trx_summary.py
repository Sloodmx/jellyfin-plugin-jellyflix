import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import trx_summary  # noqa: E402


TRX_TEMPLATE = """<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <Results>
    {results}
  </Results>
  <ResultSummary outcome="{summary_outcome}">
    <Counters total="{total}" executed="{executed}" passed="{passed}" failed="{failed}" error="{error}" timeout="{timeout}" aborted="{aborted}" notExecuted="{not_executed}" />
  </ResultSummary>
</TestRun>
"""


def result(name, outcome, message=None):
    msg = ""
    if message is not None:
        msg = f'<Output><ErrorInfo><Message>{message}</Message></ErrorInfo></Output>'
    return f'<UnitTestResult testName="{name}" outcome="{outcome}">{msg}</UnitTestResult>'


class TrxSummaryTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def write_trx(self, results, counters, name="test.trx", summary_outcome="Completed"):
        total = counters.get("total", 0)
        executed = counters.get("executed", 0)
        path = self.root / name
        path.write_text(
            TRX_TEMPLATE.format(
                results="".join(results),
                summary_outcome=summary_outcome,
                total=total,
                executed=executed,
                passed=counters.get("passed", 0),
                failed=counters.get("failed", 0),
                error=counters.get("error", 0),
                timeout=counters.get("timeout", 0),
                aborted=counters.get("aborted", 0),
                not_executed=counters.get("not_executed", 0),
            ),
            encoding="utf-8",
        )
        return path

    def test_empty_and_whitespace_messages_do_not_crash(self):
        path = self.write_trx(
            [
                result("EmptyMessage", "Failed", ""),
                result("WhitespaceMessage", "Failed", "   \n\t  \n "),
                result("MultilineMessage", "Failed", "\n  first line  \nsecond line"),
            ],
            {"total": 3, "executed": 3, "failed": 3},
        )
        summary = trx_summary.summarize([str(path)])
        self.assertIn("- Total: 3, passed: 0, failed: 3, skipped: 0", summary)
        self.assertIn("- `EmptyMessage`", summary)
        self.assertIn("- `WhitespaceMessage`", summary)
        self.assertIn("- `MultilineMessage`: first line", summary)
        self.assertNotIn("second line", summary)

    def test_timeout_aborted_and_error_outcomes_count_as_failures(self):
        # The summary counter reports failed=1 only, but the results include
        # timeout and aborted outcomes which must still be listed/counted.
        path = self.write_trx(
            [
                result("Passing", "Passed"),
                result("Skipped", "NotExecuted"),
                result("FailedCase", "Failed", "assertion failed"),
                result("TimedOut", "Timeout", "test exceeded timeout"),
                result("AbortedCase", "Aborted"),
                result("Errored", "Error", ""),
            ],
            {"total": 6, "executed": 4, "passed": 1, "failed": 1, "not_executed": 1},
        )
        summary = trx_summary.summarize([str(path)])
        self.assertIn("Total: 6, passed: 1, failed: 4, skipped: 1", summary)
        self.assertIn("- `FailedCase`: assertion failed", summary)
        self.assertIn("- `TimedOut`: test exceeded timeout", summary)
        self.assertIn("- `AbortedCase`", summary)
        self.assertIn("- `Errored`", summary)
        self.assertNotIn("- `Passing`", summary)
        self.assertNotIn("- `Skipped`", summary)

    def test_counters_and_multiple_trx_files(self):
        path1 = self.write_trx(
            [result("A", "Failed", "boom")],
            {"total": 1, "executed": 1, "failed": 1},
            name="a.trx",
        )
        path2 = self.write_trx(
            [result("B", "Error", "crash")],
            {"total": 2, "executed": 2, "passed": 1, "error": 1},
            name="b.trx",
        )
        summary = trx_summary.summarize([str(path1), str(path2), str(self.root / "missing.trx")])
        self.assertIn("Total: 3, passed: 1, failed: 2, skipped: 0", summary)
        self.assertIn("`A`: boom", summary)
        self.assertIn("`B`: crash", summary)

    def test_no_files_and_invalid_xml(self):
        self.assertIn("No TRX files found.", trx_summary.summarize([]))
        bad = self.root / "bad.trx"
        bad.write_text("<not xml", encoding="utf-8")
        summary = trx_summary.summarize([str(bad)])
        self.assertIn("could not parse", summary)

    def test_cli_outputs_markdown(self):
        path = self.write_trx(
            [result("A", "Passed")],
            {"total": 1, "executed": 1, "passed": 1},
        )
        proc = subprocess.run(
            [sys.executable, str(REPO_ROOT / "scripts" / "trx_summary.py"), str(path)],
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn("## .NET test results", proc.stdout)
        self.assertIn("Total: 1, passed: 1, failed: 0, skipped: 0", proc.stdout)


if __name__ == "__main__":
    unittest.main()
