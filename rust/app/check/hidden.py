"""Starts a program where nobody can see it: on a Windows desktop of its own that is never switched to.

    python hidden.py [--desktop tp-NAME] [--seconds N] [--offline-while FILE] program [arguments]

Every test of the finished window goes through this file. A window on that desktop can't appear on the user's
screen, take the focus or show in the taskbar. The program and everything it starts, WebView2 included, end with
this script. As a second lock it watches the user's desktop: if a window of the program ever shows up there, all of
it is ended at once and the exit code is 99. It only looks, and never uses the mouse, the keyboard or the clipboard.

While FILE exists, the program and its WebView2 can send next to nothing, as if the network were down. Other programs
aren't touched. The exit code after the time limit is 98.
"""
import argparse, ctypes as c, os, subprocess, sys, time
from ctypes import wintypes as w

k, u = c.WinDLL('kernel32', use_last_error=True), c.WinDLL('user32', use_last_error=True)
SEEN, TOO_LONG = 99, 98


class Startup(c.Structure):
    _fields_ = [('cb', w.DWORD), ('reserved', w.LPWSTR), ('desktop', w.LPWSTR), ('title', w.LPWSTR),
                *[(n, w.DWORD) for n in ('x', 'y', 'cx', 'cy', 'cols', 'rows', 'fill', 'flags')],
                ('show', w.WORD), ('cb2', w.WORD), ('reserved2', c.c_void_p),
                ('stdin', w.HANDLE), ('stdout', w.HANDLE), ('stderr', w.HANDLE)]


class Process(c.Structure):
    _fields_ = [('process', w.HANDLE), ('thread', w.HANDLE), ('pid', w.DWORD), ('tid', w.DWORD)]


class Limits(c.Structure):  # JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    _fields_ = [('process_time', c.c_int64), ('job_time', c.c_int64), ('flags', w.DWORD), ('min_set', c.c_size_t),
                ('max_set', c.c_size_t), ('active', w.DWORD), ('affinity', c.c_size_t), ('priority', w.DWORD),
                ('scheduling', w.DWORD), ('io', c.c_uint64 * 6), ('memory', c.c_size_t * 4)]


class Pids(c.Structure):  # JOBOBJECT_BASIC_PROCESS_ID_LIST
    _fields_ = [('assigned', w.DWORD), ('listed', w.DWORD), ('ids', c.c_size_t * 256)]


class Network(c.Structure):  # JOBOBJECT_NET_RATE_CONTROL_INFORMATION
    _fields_ = [('bytes_per_second', c.c_uint64), ('flags', w.DWORD), ('dscp', c.c_ubyte)]


ENUM = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
u.CreateDesktopW.restype = w.HANDLE
u.CreateDesktopW.argtypes = [w.LPCWSTR, w.LPCWSTR, c.c_void_p, w.DWORD, w.DWORD, c.c_void_p]
u.GetForegroundWindow.restype = w.HWND
u.GetWindowThreadProcessId.argtypes = [w.HWND, c.POINTER(w.DWORD)]
u.IsWindowVisible.argtypes = [w.HWND]
u.EnumWindows.argtypes = [ENUM, w.LPARAM]
k.CreateJobObjectW.restype = k.GetStdHandle.restype = w.HANDLE
k.CreateJobObjectW.argtypes = [c.c_void_p, w.LPCWSTR]
k.SetInformationJobObject.argtypes = [w.HANDLE, c.c_int, c.c_void_p, w.DWORD]
k.QueryInformationJobObject.argtypes = [w.HANDLE, c.c_int, c.c_void_p, w.DWORD, c.c_void_p]
k.AssignProcessToJobObject.argtypes = [w.HANDLE, w.HANDLE]
k.TerminateJobObject.argtypes = [w.HANDLE, w.UINT]
k.TerminateProcess.argtypes = [w.HANDLE, w.UINT]
k.ResumeThread.argtypes = [w.HANDLE]
k.WaitForSingleObject.argtypes = [w.HANDLE, w.DWORD]
k.GetExitCodeProcess.argtypes = [w.HANDLE, c.POINTER(w.DWORD)]
k.CreateProcessW.argtypes = [w.LPCWSTR, w.LPWSTR, c.c_void_p, c.c_void_p, w.BOOL, w.DWORD, c.c_void_p, w.LPCWSTR,
                             c.POINTER(Startup), c.POINTER(Process)]


def must(ok, what):
    if not ok:
        raise SystemExit(f'{what} failed: {c.WinError(c.get_last_error())}')
    return ok


def owner(window):
    pid = w.DWORD()
    u.GetWindowThreadProcessId(window, c.byref(pid))
    return pid.value


def on_the_users_desktop(pids):
    """Windows of `pids` that the user could see. EnumWindows lists the desktop this script runs on."""
    seen = []

    def one(window, _):
        if owner(window) in pids and u.IsWindowVisible(window):
            seen.append(window)
        return True
    u.EnumWindows(ENUM(one), 0)
    front = u.GetForegroundWindow()
    return seen + ([front] if front and owner(front) in pids else [])


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--desktop', default=f'tp-test-{os.getpid()}')
    a.add_argument('--seconds', type=float, default=90)
    a.add_argument('--offline-while')
    a.add_argument('command', nargs=argparse.REMAINDER)
    a = a.parse_args()
    if not a.command or not a.desktop.startswith('tp-'):  # never the user's own desktop, which is called Default
        raise SystemExit('give a program, and a desktop name that starts with tp-')

    must(u.CreateDesktopW(a.desktop, None, None, 0, 0x10000000, None), 'CreateDesktop')  # GENERIC_ALL
    job = must(k.CreateJobObjectW(None, None), 'CreateJobObject')
    limits = Limits(flags=0x2000)  # everything in the job ends when this script does
    must(k.SetInformationJobObject(job, 9, c.byref(limits), c.sizeof(limits)), 'SetInformationJobObject')

    start = Startup(desktop=f'WinSta0\\{a.desktop}', flags=0x100)
    start.cb = c.sizeof(start)
    start.stdin, start.stdout, start.stderr = (k.GetStdHandle(n) for n in (-10 & 0xFFFFFFFF, -11 & 0xFFFFFFFF, -12 & 0xFFFFFFFF))
    made = Process()
    line = c.create_unicode_buffer(subprocess.list2cmdline(a.command))
    # CREATE_SUSPENDED | CREATE_NO_WINDOW: it joins the job before it runs a single line.
    must(k.CreateProcessW(None, line, None, None, True, 0x4 | 0x08000000, None, None, c.byref(start), c.byref(made)), 'CreateProcess')
    if not k.AssignProcessToJobObject(job, made.process):
        k.TerminateProcess(made.process, 1)
        must(False, 'AssignProcessToJobObject')
    if k.ResumeThread(made.thread) != 1:
        k.TerminateJobObject(job, 1)
        must(False, 'ResumeThread')

    end = time.monotonic() + a.seconds
    code, offline = 0, False
    while True:
        wanted = bool(a.offline_while) and os.path.exists(a.offline_while)
        if wanted != offline:
            net = Network(1, 3, 0) if wanted else Network(0, 0, 0)
            must(k.SetInformationJobObject(job, 32, c.byref(net), c.sizeof(net)), 'limiting the network')
            offline = wanted
        done = k.WaitForSingleObject(made.process, 40) == 0
        pids = Pids()
        must(k.QueryInformationJobObject(job, 3, c.byref(pids), c.sizeof(pids), None), 'listing the processes')
        if on_the_users_desktop(set(pids.ids[:pids.listed])):
            code = SEEN
            print('STOPPED: a window reached the user\'s desktop', file=sys.stderr, flush=True)
            break
        if done:
            left = w.DWORD()
            k.GetExitCodeProcess(made.process, c.byref(left))
            code = left.value
            break
        if time.monotonic() > end:
            code = TOO_LONG
            break
    k.TerminateJobObject(job, 0)
    sys.exit(code)


main()
