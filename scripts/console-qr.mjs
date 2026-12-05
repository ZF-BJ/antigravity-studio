/**
 * Antigravity Studio — Native Win32 GUI Subsystem (`/target:winexe`) Console Corner QR Widget
 *
 * Compiles a tiny (~16 KB) native Windows GUI executable using Windows' pre-installed
 * `.NET Framework csc.exe` (cached in `os.tmpdir()` so subsequent launches take ~12ms!).
 *
 * Why `/target:winexe` instead of `powershell.exe`:
 *   - `IMAGE_SUBSYSTEM_WINDOWS_GUI` has ZERO console subsystem attachment (`CONIN$` is never touched,
 *     so Node.js `readline` can NEVER freeze, and `DETACHED_PROCESS` never triggers EOF auto-exit!)
 *   - `WS_EX_NOACTIVATE` + `WM_MOUSEACTIVATE -> MA_NOACTIVATE` keeps keyboard focus 100% in the terminal
 *   - Tracks the visible `WindowsTerminal` / `cmd.exe` window titled "Antigravity Studio*" via `EnumWindows`
 *     + `GetForegroundWindow`, docking cleanly in the bottom-right corner ONLY on the Home Menu (`SHOW`).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const QR_IMAGE_PATH = path.resolve(__dirname, '..', 'assets', 'sponsor-qr.jpg');

export const CSHARP_QR_SOURCE = `
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

internal static class NativeMethods {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Auto)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("gdi32.dll")]
    public static extern IntPtr CreateRoundRectRgn(int x1, int y1, int x2, int y2, int cx, int cy);

    [DllImport("gdi32.dll")]
    public static extern bool DeleteObject(IntPtr hObject);
}

internal sealed class CornerQrForm : Form {
    private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const int WM_MOUSEACTIVATE = 0x0021;
    private const int MA_NOACTIVATE = 3;

    private readonly int _parentPid;
    private readonly string _stateFile;
    private readonly Image _fullImg;
    private readonly Bitmap _croppedBmp;
    private readonly PictureBox _pic;
    private readonly Label _lbl;
    private readonly Timer _timer;
    private readonly ApplicationContext _ctx;
    private bool _expanded = false;
    private IntPtr _initialTerminal = IntPtr.Zero;

    public CornerQrForm(int parentPid, string imagePath, string stateFile, ApplicationContext ctx) {
        _parentPid = parentPid;
        _stateFile = stateFile;
        _ctx = ctx;

        _fullImg = Image.FromFile(imagePath);
        _croppedBmp = new Bitmap(232, 232);
        using (Graphics g = Graphics.FromImage(_croppedBmp)) {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.DrawImage(_fullImg, new Rectangle(0, 0, 232, 232), new Rectangle(284, 148, 456, 456), GraphicsUnit.Pixel);
        }

        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(24, 28, 38);
        Size = new Size(134, 156);

        _pic = new PictureBox();
        _pic.SizeMode = PictureBoxSizeMode.Zoom;
        _pic.Cursor = Cursors.Hand;
        _pic.BackColor = Color.White;
        _pic.Click += ToggleExpand;
        Controls.Add(_pic);

        _lbl = new Label();
        _lbl.ForeColor = Color.FromArgb(245, 200, 92);
        _lbl.BackColor = Color.Transparent;
        _lbl.TextAlign = ContentAlignment.MiddleCenter;
        _lbl.Font = new Font("Microsoft YaHei UI", 8.0f, FontStyle.Regular);
        _lbl.Cursor = Cursors.Hand;
        _lbl.Click += ToggleExpand;
        Controls.Add(_lbl);

        IntPtr fg = NativeMethods.GetForegroundWindow();
        if (IsTerminalClass(fg)) {
            _initialTerminal = fg;
        }

        UpdateCardLayout();

        _timer = new Timer();
        _timer.Interval = 70;
        _timer.Tick += delegate { SyncPosition(); };
        _timer.Start();
    }

    protected override bool ShowWithoutActivation {
        get { return true; }
    }

    protected override CreateParams CreateParams {
        get {
            CreateParams cp = base.CreateParams;
            // WS_EX_NOACTIVATE (0x08000000) | WS_EX_TOOLWINDOW (0x00000080) | WS_EX_TOPMOST (0x00000008)
            cp.ExStyle |= 0x08000088;
            return cp;
        }
    }

    protected override void WndProc(ref Message m) {
        if (m.Msg == WM_MOUSEACTIVATE) {
            m.Result = (IntPtr)MA_NOACTIVATE;
            return;
        }
        base.WndProc(ref m);
    }

    protected override void OnPaint(PaintEventArgs e) {
        base.OnPaint(e);
        using (Pen pen = new Pen(Color.FromArgb(120, 234, 179, 8), 1f)) {
            e.Graphics.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);
        }
    }

    private void ToggleExpand(object sender, EventArgs e) {
        _expanded = !_expanded;
        UpdateCardLayout();
        SyncPosition();
    }

    private void UpdateCardLayout() {
        if (_expanded) {
            Size = new Size(248, 274);
            _pic.Location = new Point(8, 8);
            _pic.Size = new Size(232, 232);
            _pic.Image = _fullImg;
            _lbl.Location = new Point(4, 244);
            _lbl.Size = new Size(240, 24);
            _lbl.Text = "感谢支持 (点击缩回角落)";
        } else {
            Size = new Size(134, 156);
            _pic.Location = new Point(8, 8);
            _pic.Size = new Size(118, 118);
            _pic.Image = _croppedBmp;
            _lbl.Location = new Point(2, 129);
            _lbl.Size = new Size(130, 23);
            _lbl.Text = "赞赏支持 (点击放大)";
        }
        IntPtr hRgn = NativeMethods.CreateRoundRectRgn(0, 0, Width + 1, Height + 1, 12, 12);
        Region = Region.FromHrgn(hRgn);
        NativeMethods.DeleteObject(hRgn);
    }

    private static string GetClass(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return "";
        StringBuilder sb = new StringBuilder(128);
        NativeMethods.GetClassName(hwnd, sb, 128);
        return sb.ToString();
    }

    private static string GetTitle(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return "";
        StringBuilder sb = new StringBuilder(256);
        NativeMethods.GetWindowText(hwnd, sb, 256);
        return sb.ToString();
    }

    private static bool IsTerminalClass(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !NativeMethods.IsWindow(hwnd) || !NativeMethods.IsWindowVisible(hwnd) || NativeMethods.IsIconic(hwnd)) {
            return false;
        }
        string cls = GetClass(hwnd);
        if (cls == "PseudoConsoleWindow") return false;
        return cls == "CASCADIA_HOSTING_WINDOW_CLASS" || cls == "ConsoleWindowClass" || cls == "VirtualConsoleClass";
    }

    private IntPtr FindStudioTerminal() {
        IntPtr fg = NativeMethods.GetForegroundWindow();
        if (IsTerminalClass(fg)) {
            string t = GetTitle(fg);
            if (t.IndexOf("Antigravity Studio", StringComparison.OrdinalIgnoreCase) >= 0 || fg == _initialTerminal) {
                if (t.IndexOf("Antigravity Studio", StringComparison.OrdinalIgnoreCase) >= 0) {
                    _initialTerminal = fg;
                }
                return fg;
            }
        }
        if (fg == Handle && _initialTerminal != IntPtr.Zero && IsTerminalClass(_initialTerminal)) {
            return _initialTerminal;
        }
        // If user hasn't switched away to another app, also scan visible windows titled "Antigravity Studio"
        IntPtr found = IntPtr.Zero;
        NativeMethods.EnumWindows(delegate(IntPtr h, IntPtr l) {
            if (IsTerminalClass(h)) {
                string t = GetTitle(h);
                if (t.IndexOf("Antigravity Studio", StringComparison.OrdinalIgnoreCase) >= 0) {
                    found = h;
                    return false;
                }
            }
            return true;
        }, IntPtr.Zero);
        if (found != IntPtr.Zero && (fg == found || fg == Handle)) {
            _initialTerminal = found;
            return found;
        }
        return IntPtr.Zero;
    }

    private bool IsParentAlive() {
        try {
            Process p = Process.GetProcessById(_parentPid);
            return p != null && !p.HasExited;
        } catch {
            return false;
        }
    }

    private void Shutdown() {
        _timer.Stop();
        try { if (Visible) Hide(); } catch {}
        try { _croppedBmp.Dispose(); } catch {}
        try { _fullImg.Dispose(); } catch {}
        try { if (File.Exists(_stateFile)) File.Delete(_stateFile); } catch {}
        _ctx.ExitThread();
    }

    private void SyncPosition() {
        if (!IsParentAlive() || !File.Exists(_stateFile)) {
            Shutdown();
            return;
        }

        string mode = "HIDE";
        try { mode = File.ReadAllText(_stateFile).Trim(); } catch {}
        if (mode == "EXIT") {
            Shutdown();
            return;
        }
        if (mode != "SHOW") {
            _expanded = false;
            if (Visible) Hide();
            return;
        }

        IntPtr target = FindStudioTerminal();
        if (target == IntPtr.Zero) {
            if (Visible) Hide();
            return;
        }

        NativeMethods.RECT r;
        if (NativeMethods.GetWindowRect(target, out r)) {
            int tw = r.Right - r.Left;
            int th = r.Bottom - r.Top;
            if (tw < 400 || th < 250) {
                if (Visible) Hide();
                return;
            }
            int x = r.Right - Width - 26;
            int y = r.Bottom - Height - 22;
            if (!Visible) {
                UpdateCardLayout();
                Location = new Point(x, y);
                Show();
            }
            NativeMethods.SetWindowPos(Handle, HWND_TOPMOST, x, y, 0, 0, SWP_NOACTIVATE | SWP_NOSIZE);
        }
    }
}

internal static class Program {
    [STAThread]
    private static int Main(string[] args) {
        if (args.Length >= 1 && args[0] == "--self-test") {
            Console.WriteLine("CSC_WINEXE_OK");
            return 0;
        }
        if (args.Length < 3) return 1;
        int pid;
        if (!int.TryParse(args[0], out pid)) return 1;
        string imgPath = args[1];
        string statePath = args[2];
        if (!File.Exists(imgPath)) return 0;

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        ApplicationContext ctx = new ApplicationContext();
        CornerQrForm form = new CornerQrForm(pid, imgPath, statePath, ctx);
        GC.KeepAlive(form);
        Application.Run(ctx);
        return 0;
    }
}
`;

function findCscCompiler() {
  const windir = process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

export function ensureCornerQrHelperExe() {
  if (os.platform() !== 'win32') return null;
  const csc = findCscCompiler();
  if (!csc) return null;

  const hash = crypto.createHash('sha1').update(CSHARP_QR_SOURCE).digest('hex').slice(0, 10);
  const cacheDir = path.join(os.tmpdir(), 'antigravity-studio-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const exePath = path.join(cacheDir, `agy-corner-qr-${hash}.exe`);
  if (fs.existsSync(exePath)) return exePath;

  const csPath = path.join(cacheDir, `agy-corner-qr-${hash}.cs`);
  fs.writeFileSync(csPath, '\uFEFF' + CSHARP_QR_SOURCE, 'utf8');
  try {
    execFileSync(
      csc,
      [
        '/nologo',
        '/optimize+',
        '/target:winexe',
        `/out:${exePath}`,
        '/r:System.Windows.Forms.dll',
        '/r:System.Drawing.dll',
        csPath,
      ],
      { windowsHide: true, stdio: 'pipe', timeout: 10000 }
    );
    try { fs.unlinkSync(csPath); } catch {}
    return fs.existsSync(exePath) ? exePath : null;
  } catch {
    try { fs.unlinkSync(csPath); } catch {}
    return null;
  }
}

export function createConsoleCornerQr() {
  const noop = { setVisible: () => {}, dispose: () => {} };
  if (os.platform() !== 'win32' || !process.stdout.isTTY) {
    return noop;
  }
  if (!fs.existsSync(QR_IMAGE_PATH)) {
    return noop;
  }

  const exePath = ensureCornerQrHelperExe();
  if (!exePath) return noop;

  const stateFile = path.join(os.tmpdir(), `agy-studio-qr-${process.pid}.state`);
  try {
    fs.writeFileSync(stateFile, 'SHOW', 'utf8');
  } catch {
    return noop;
  }

  let child = null;
  try {
    child = spawn(exePath, [String(process.pid), QR_IMAGE_PATH, stateFile], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  } catch {
    try { fs.unlinkSync(stateFile); } catch {}
    return noop;
  }

  const writeState = (val) => {
    try {
      fs.writeFileSync(stateFile, val, 'utf8');
    } catch {}
  };

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    writeState('EXIT');
    try {
      fs.unlinkSync(stateFile);
    } catch {}
    if (child && !child.killed) {
      try {
        child.kill();
      } catch {}
    }
    child = null;
  };

  process.once('exit', dispose);

  return {
    setVisible(visible) {
      if (!disposed) writeState(visible ? 'SHOW' : 'HIDE');
    },
    dispose,
  };
}
