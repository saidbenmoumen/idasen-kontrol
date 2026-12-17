import json
import os
import subprocess
import unittest

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HELPER = os.path.join(REPO_ROOT, "helper", "desk_helper.py")


def run_helper(*arguments, env=None):
    """Run the helper as the shell does; returns (exit code, events, stderr)."""
    environment = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    environment.update(env or {})
    done = subprocess.run(
        [HELPER, *arguments],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        timeout=20,
        env=environment,
    )
    return done.returncode, [json.loads(line) for line in done.stdout.splitlines()], done.stderr


class UsageTest(unittest.TestCase):
    def test_no_mode_is_a_usage_error(self):
        code, events, stderr = run_helper()

        self.assertEqual(code, 2)
        self.assertEqual(events, [{"event": "error", "reason": "usage"}])
        self.assertIn("usage:", stderr)


if __name__ == "__main__":
    unittest.main()
