using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class AgentWindows {
    public delegate bool Visitor(IntPtr window, IntPtr context);
    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32")] static extern bool EnumWindows(Visitor callback, IntPtr context);
    [DllImport("user32", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int count);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32")] public static extern bool IsWindow(IntPtr window);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32")] static extern IntPtr GetWindow(IntPtr window, uint command);
    [DllImport("user32")] static extern IntPtr GetShellWindow();
    [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32")] static extern IntPtr GetDesktopWindow();
    [DllImport("user32")] static extern int SetThreadDpiHostingBehavior(int behavior);
    [DllImport("user32")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);
    [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32")] static extern bool AreDpiAwarenessContextsEqual(IntPtr first, IntPtr second);
    [DllImport("user32", SetLastError=true)] static extern IntPtr SetParent(IntPtr child, IntPtr parent);
    [DllImport("user32", EntryPoint="GetWindowLongW")] static extern int GetStyle(IntPtr window, int index);
    [DllImport("user32", EntryPoint="SetWindowLongW", SetLastError=true)] static extern int SetStyle(IntPtr window, int index, int style);
    [DllImport("kernel32")] static extern void SetLastError(uint error);
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32")] static extern bool IsZoomed(IntPtr window);
    [DllImport("user32")] static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);
    [DllImport("user32")] public static extern bool SetForegroundWindow(IntPtr window);
    public sealed class Entry {
        public IntPtr Handle;
        public uint ProcessId;
        public string Title;
        public override string ToString() { return Title; }
    }
    public static Entry[] List() {
        var entries = new List<Entry>();
        EnumWindows(delegate(IntPtr h, IntPtr unused) {
            uint pid;
            GetWindowThreadProcessId(h, out pid);
            if (pid == Process.GetCurrentProcess().Id || !IsWindowVisible(h) || h == GetShellWindow() || GetWindow(h,4) != IntPtr.Zero) return true;
            var title = new StringBuilder(512);
            if (GetWindowText(h,title,title.Capacity) > 0)
                entries.Add(new Entry { Handle=h, ProcessId=pid, Title=title.ToString() });
            return true;
        }, IntPtr.Zero);
        return entries.ToArray();
    }
    public static int EnableMixedDpiHosting() {
        return SetThreadDpiHostingBehavior(1);
    }
    public static void RestoreDpiHosting(int previous) {
        if (previous >= 0) SetThreadDpiHostingBehavior(previous);
    }
    public static IntPtr UseWindowDpi(IntPtr window) {
        IntPtr context = GetWindowDpiAwarenessContext(window);
        return context == IntPtr.Zero ? IntPtr.Zero : SetThreadDpiAwarenessContext(context);
    }
    public static void RestoreThreadDpi(IntPtr previous) {
        if (previous != IntPtr.Zero) SetThreadDpiAwarenessContext(previous);
    }
    public sealed class Dock {
        Entry app;
        Rect rect;
        int style;
        bool zoomed;
        public bool Alive { get { uint pid; GetWindowThreadProcessId(app.Handle, out pid); return IsWindow(app.Handle) && pid == app.ProcessId; } }
        public Dock(Entry entry, IntPtr host) {
            app=entry;
            if (!Alive) throw new InvalidOperationException("Window closed");
            zoomed=IsZoomed(app.Handle);
            ShowWindow(app.Handle,9);
            style=GetStyle(app.Handle,-16);
            GetWindowRect(app.Handle,out rect);
            try {
                ChangeStyle((style & ~unchecked((int)0x80C40000)) | 0x40000000);
                Parent(host);
            } catch {
                SetStyle(app.Handle,-16,style);
                RestoreBounds();
                throw;
            }
        }
        void ChangeStyle(int value) {
            SetLastError(0);
            int previous = SetStyle(app.Handle,-16,value);
            int error = Marshal.GetLastWin32Error();
            if (previous == 0 && error != 0)
                throw WindowError("SetWindowLongW", error);
        }
        void Parent(IntPtr host) {
            SetLastError(0);
            SetParent(app.Handle,host);
            int error = Marshal.GetLastWin32Error();
            // SetParent can return NULL on success for a formerly top-level window.
            // Check the resulting parent instead of interpreting a leftover last error.
            IntPtr actual = GetAncestor(app.Handle, 1);
            bool changed = host == IntPtr.Zero
                ? actual == IntPtr.Zero || actual == GetDesktopWindow()
                : actual == host;
            if (!changed) {
                bool sameDpi = host == IntPtr.Zero || AreDpiAwarenessContextsEqual(
                    GetWindowDpiAwarenessContext(app.Handle), GetWindowDpiAwarenessContext(host));
                throw WindowError("SetParent (matching DPI: " + sameDpi + ")", error);
            }
        }
        static Exception WindowError(string operation, int error) {
            var cause = new System.ComponentModel.Win32Exception(error);
            return new InvalidOperationException(operation + " (" + error + "): " + cause.Message);
        }
        public void Fit(int w,int h) {
            if (Alive) SetWindowPos(app.Handle,IntPtr.Zero,0,0,w,h,0x34);
        }
        void RestoreBounds() {
            SetWindowPos(app.Handle,IntPtr.Zero,rect.Left,rect.Top,rect.Right-rect.Left,rect.Bottom-rect.Top,0x34);
            if (zoomed) ShowWindow(app.Handle,3);
        }
        public void Release() {
            if (!Alive) return;
            Parent(IntPtr.Zero);
            ChangeStyle(style);
            RestoreBounds();
        }
    }
}
