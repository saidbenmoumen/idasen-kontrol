import json
import os
import subprocess
import tempfile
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


def write_module(root, name, source):
    path = os.path.join(root, *name.split("."))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".py", "w") as module:
        module.write(source)


class Bindings:
    """A directory that decides, ahead of the installed packages, whether
    each binding can be imported. One that can is an empty stand-in: enough
    for a helper that stops before it uses it."""

    def __init__(self, dbus=True, gi=True):
        self._directory = tempfile.TemporaryDirectory()
        root = self._directory.name
        if dbus:
            write_module(root, "dbus.__init__", "")
            write_module(root, "dbus.mainloop.__init__", "")
            write_module(root, "dbus.mainloop.glib", "")
        else:
            write_module(root, "dbus.__init__", "raise ModuleNotFoundError(name='dbus')\n")
        if gi:
            write_module(root, "gi.__init__", "")
            write_module(root, "gi.repository.__init__", "")
            write_module(root, "gi.repository.GLib", "")
        else:
            write_module(root, "gi.__init__", "raise ModuleNotFoundError(name='gi')\n")
        self.env = {"PYTHONPATH": root}

    def cleanup(self):
        self._directory.cleanup()


class UsageTest(unittest.TestCase):
    def test_no_mode_is_a_usage_error(self):
        code, events, stderr = run_helper()

        self.assertEqual(code, 2)
        self.assertEqual(events, [{"event": "error", "reason": "usage"}])
        self.assertIn("usage:", stderr)

    def test_malformed_arguments_are_usage_errors(self):
        for arguments in (
            ["fly"],
            ["discover", "DE:AC:1F:C5:EE:08"],
            ["serve"],
            ["serve", "DE:AC:1F:C5:EE:08", "DE:AC:1F:C5:EE:09"],
        ):
            with self.subTest(arguments=arguments):
                code, events, stderr = run_helper(*arguments)

                self.assertEqual(code, 2)
                self.assertEqual(events, [{"event": "error", "reason": "usage"}])
                self.assertIn("usage:", stderr)


class MissingBindingTest(unittest.TestCase):
    def bindings(self, **present):
        bindings = Bindings(**present)
        self.addCleanup(bindings.cleanup)
        return bindings.env

    def test_discovery_names_the_package_of_a_missing_dbus_binding(self):
        code, events, _ = run_helper("discover", env=self.bindings(dbus=False))

        self.assertEqual(code, 3)
        self.assertEqual(
            events,
            [{"event": "error", "reason": "missing-binding", "packages": ["python-dbus"]}],
        )

    def test_discovery_names_the_package_of_a_missing_glib_binding(self):
        code, events, _ = run_helper("discover", env=self.bindings(gi=False))

        self.assertEqual(code, 3)
        self.assertEqual(
            events,
            [{"event": "error", "reason": "missing-binding", "packages": ["python-gobject"]}],
        )

    def test_discovery_names_both_packages_in_one_error(self):
        code, events, _ = run_helper("discover", env=self.bindings(dbus=False, gi=False))

        self.assertEqual(code, 3)
        self.assertEqual(
            events,
            [
                {
                    "event": "error",
                    "reason": "missing-binding",
                    "packages": ["python-dbus", "python-gobject"],
                }
            ],
        )

    def test_serve_mode_reports_a_missing_binding_the_same_way(self):
        code, events, _ = run_helper("serve", "DE:AC:1F:C5:EE:08", env=self.bindings(gi=False))

        self.assertEqual(code, 3)
        self.assertEqual(
            events,
            [{"event": "error", "reason": "missing-binding", "packages": ["python-gobject"]}],
        )


class BluetoothUnavailableTest(unittest.TestCase):
    NO_SYSTEM_BUS = {"DBUS_SYSTEM_BUS_ADDRESS": "unix:path=/nonexistent/system_bus_socket"}

    def run_without_a_system_bus(self, *arguments):
        code, events, stderr = run_helper(*arguments, env=self.NO_SYSTEM_BUS)
        if events and events[-1].get("reason") == "missing-binding":
            self.skipTest("needs the D-Bus and GLib bindings")
        return code, events, stderr

    def test_discovery_reports_bluetooth_unavailable(self):
        code, events, _ = self.run_without_a_system_bus("discover")

        self.assertEqual(code, 1)
        self.assertEqual(events, [{"event": "error", "reason": "bluetooth-unavailable"}])

    def test_serve_mode_reports_bluetooth_unavailable(self):
        code, events, _ = self.run_without_a_system_bus("serve", "DE:AC:1F:C5:EE:08")

        self.assertEqual(code, 1)
        self.assertEqual(events, [{"event": "error", "reason": "bluetooth-unavailable"}])


if __name__ == "__main__":
    unittest.main()
