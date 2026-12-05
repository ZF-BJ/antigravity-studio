/**
 * Antigravity Studio — Zero-Lock, Detached STA Console Corner QR Widget
 *
 * Key safety guarantees on Windows 10 & Windows 11 (conhost & WindowsTerminal):
 *   1. Spawns with `detached: true, stdio: 'ignore'` (DETACHED_PROCESS) — ZERO shared CONIN$ handle,
 *      so it can NEVER interfere with Node.js `readline` or freeze console keyboard input!
 *   2. Runs PowerShell in `-STA` mode and NEVER calls cross-process `SetWindowLongPtr(GWL_HWNDPARENT)`,
 *      preventing Win32 thread-input queue deadlocks on Windows 11 WindowsTerminal!
 *   3. Explicitly ignores Windows 11's hidden `PseudoConsoleWindow` and tracks the actual visible
 *      foreground `CASCADIA_HOSTING_WINDOW_CLASS` / `ConsoleWindowClass` window titled "Antigravity Studio*".
 *   4. Uses `WS_EX_NOACTIVATE` + `WM_MOUSEACTIVATE -> MA_NOACTIVATE` so even clicking the QR to zoom
 *      never steals keyboard focus from the command prompt!
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const QR_IMAGE_PATH = path.resolve(__dirname, '..', 'assets', 'sponsor-qr.jpg');

export const PS_CORNER_QR_SCRIPT = `
param(
  [int]$ParentPid,
  [string]$ImagePath,
  [string]$StateFile,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $ImagePath)) { exit 0 }

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$csharp = @'
using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public static class AgyQrWin32 {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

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

public class NoActivateForm : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get {
            CreateParams cp = base.CreateParams;
            // WS_EX_NOACTIVATE (0x08000000) | WS_EX_TOOLWINDOW (0x00000080) | WS_EX_TOPMOST (0x00000008)
            cp.ExStyle |= 0x08000088;
            return cp;
        }
    }
    protected override void WndProc(ref Message m) {
        // WM_MOUSEACTIVATE = 0x0021 -> MA_NOACTIVATE = 3 (clicking QR never steals focus from terminal!)
        if (m.Msg == 0x0021) {
            m.Result = (IntPtr)3;
            return;
        }
        base.WndProc(ref m);
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$fullImg = [System.Drawing.Image]::FromFile($ImagePath)

# Crop white QR core so compact 116x116 corner view has crisp, easily scannable WeChat radial spokes
$cropRect = New-Object System.Drawing.Rectangle(284, 148, 456, 456)
$croppedBmp = New-Object System.Drawing.Bitmap(232, 232)
$g = [System.Drawing.Graphics]::FromImage($croppedBmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.DrawImage($fullImg, (New-Object System.Drawing.Rectangle(0, 0, 232, 232)), $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()

if ($DryRun) {
    Write-Output "DRYRUN_OK:$($croppedBmp.Width)x$($croppedBmp.Height)"
    $croppedBmp.Dispose()
    $fullImg.Dispose()
    exit 0
}

$script:expanded = $false
$script:lastTrackedHwnd = [IntPtr]::Zero
$HWND_TOPMOST = [IntPtr](-1)
$appCtx = New-Object System.Windows.Forms.ApplicationContext

# Capture initial foreground terminal at launch in case user disabled showTerminalTitleInTitlebar in Windows Terminal
$script:initialTermHwnd = [IntPtr]::Zero
$initFg = [AgyQrWin32]::GetForegroundWindow()
if ($initFg -ne [IntPtr]::Zero) {
    $ics = New-Object System.Text.StringBuilder 128
    [void][AgyQrWin32]::GetClassName($initFg, $ics, 128)
    if ($ics.ToString() -match 'CASCADIA_HOSTING_WINDOW_CLASS|ConsoleWindowClass|VirtualConsoleClass') {
        $script:initialTermHwnd = $initFg
    }
}

$form = New-Object NoActivateForm
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.ShowInTaskbar = $false
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$form.BackColor = [System.Drawing.Color]::FromArgb(24, 28, 38)
$form.Size = New-Object System.Drawing.Size(132, 154)

$pic = New-Object System.Windows.Forms.PictureBox
$pic.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
$pic.Cursor = [System.Windows.Forms.Cursors]::Hand
$pic.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($pic)

$lbl = New-Object System.Windows.Forms.Label
$lbl.ForeColor = [System.Drawing.Color]::FromArgb(245, 200, 92)
$lbl.BackColor = [System.Drawing.Color]::Transparent
$lbl.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
$lbl.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 8.0, [System.Drawing.FontStyle]::Regular)
$lbl.Cursor = [System.Windows.Forms.Cursors]::Hand
$form.Controls.Add($lbl)

function Apply-Region {
    $hRgn = [AgyQrWin32]::CreateRoundRectRgn(0, 0, $form.Width + 1, $form.Height + 1, 12, 12)
    $form.Region = [System.Drawing.Region]::FromHrgn($hRgn)
    [void][AgyQrWin32]::DeleteObject($hRgn)
}

function Update-CardLayout {
    if ($script:expanded) {
        $w = 248; $h = 274
        $form.Size = New-Object System.Drawing.Size($w, $h)
        $pic.Location = New-Object System.Drawing.Point(8, 8)
        $pic.Size = New-Object System.Drawing.Size(232, 232)
        $pic.Image = $fullImg
        $lbl.Location = New-Object System.Drawing.Point(4, 244)
        $lbl.Size = New-Object System.Drawing.Size(240, 24)
        $lbl.Text = "感谢支持 (点击缩回角落)"
    } else {
        $w = 132; $h = 154
        $form.Size = New-Object System.Drawing.Size($w, $h)
        $pic.Location = New-Object System.Drawing.Point(8, 8)
        $pic.Size = New-Object System.Drawing.Size(116, 116)
        $pic.Image = $croppedBmp
        $lbl.Location = New-Object System.Drawing.Point(2, 127)
        $lbl.Size = New-Object System.Drawing.Size(128, 23)
        $lbl.Text = "赞赏支持 (点击放大)"
    }
    Apply-Region
}

$toggleExpand = {
    $script:expanded = -not $script:expanded
    Update-CardLayout
    Sync-Position
}
$pic.Add_Click($toggleExpand)
$lbl.Add_Click($toggleExpand)

$form.Add_Paint({
    param($s, $e)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(115, 234, 179, 8), 1)
    $e.Graphics.DrawRectangle($pen, 0, 0, $form.Width - 1, $form.Height - 1)
    $pen.Dispose()
})

function Test-IsStudioTerminal([IntPtr]$hwnd) {
    if ($hwnd -eq [IntPtr]::Zero -or (-not [AgyQrWin32]::IsWindow($hwnd)) -or (-not [AgyQrWin32]::IsWindowVisible($hwnd)) -or [AgyQrWin32]::IsIconic($hwnd)) {
        return $false
    }
    $cs = New-Object System.Text.StringBuilder 128
    [void][AgyQrWin32]::GetClassName($hwnd, $cs, 128)
    $cls = $cs.ToString()
    if ($cls -eq 'PseudoConsoleWindow') { return $false }
    if ($cls -notmatch 'CASCADIA_HOSTING_WINDOW_CLASS|ConsoleWindowClass|VirtualConsoleClass') {
        return $false
    }
    $ts = New-Object System.Text.StringBuilder 256
    [void][AgyQrWin32]::GetWindowText($hwnd, $ts, 256)
    $title = $ts.ToString()
    if ($title -like '*Antigravity Studio*') { return $true }
    if ($hwnd -eq $script:initialTermHwnd -and ($title -eq 'Windows PowerShell' -or $title -eq 'Command Prompt' -or $title -match 'cmd\.exe')) {
        return $true
    }
    return $false
}

function Sync-Position {
    $pProc = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
    if ((-not $pProc) -or (-not (Test-Path -LiteralPath $StateFile))) {
        $form.Close()
        return
    }

    $mode = ''
    try { $mode = [System.IO.File]::ReadAllText($StateFile).Trim() } catch { $mode = 'HIDE' }
    if ($mode -eq 'EXIT') {
        $form.Close()
        return
    }
    if ($mode -ne 'SHOW') {
        $script:expanded = $false
        if ($form.Visible) { $form.Hide() }
        return
    }

    $fg = [AgyQrWin32]::GetForegroundWindow()
    $target = [IntPtr]::Zero
    if (Test-IsStudioTerminal $fg) {
        $target = $fg
        $script:lastTrackedHwnd = $fg
    } elseif ($fg -eq $form.Handle -and (Test-IsStudioTerminal $script:lastTrackedHwnd)) {
        $target = $script:lastTrackedHwnd
    }

    if ($target -eq [IntPtr]::Zero) {
        if ($form.Visible) { $form.Hide() }
        return
    }

    $r = New-Object AgyQrWin32+RECT
    if ([AgyQrWin32]::GetWindowRect($target, [ref]$r)) {
        $tw = $r.Right - $r.Left
        $th = $r.Bottom - $r.Top
        if ($tw -lt 420 -or $th -lt 260) {
            if ($form.Visible) { $form.Hide() }
            return
        }
        $x = $r.Right - $form.Width - 26
        $y = $r.Bottom - $form.Height - 22
        if (-not $form.Visible) {
            Update-CardLayout
            $form.Location = New-Object System.Drawing.Point($x, $y)
            $form.Show()
        }
        # SWP_NOACTIVATE (0x0010) | SWP_NOSIZE (0x0001) = 0x0011 with HWND_TOPMOST (-1)
        [void][AgyQrWin32]::SetWindowPos($form.Handle, $HWND_TOPMOST, $x, $y, 0, 0, 0x0011)
    }
}

Update-CardLayout
Sync-Position

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 75
$timer.Add_Tick({ Sync-Position })
$timer.Start()

$form.Add_FormClosed({
    $timer.Stop()
    $croppedBmp.Dispose()
    $fullImg.Dispose()
    try { if (Test-Path -LiteralPath $StateFile) { Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue } } catch {}
    $appCtx.ExitThread()
})

[System.Windows.Forms.Application]::Run($appCtx)
`;

export function createConsoleCornerQr() {
  const noop = { setVisible: () => {}, dispose: () => {} };
  if (os.platform() !== 'win32' || !process.stdout.isTTY) {
    return noop;
  }
  if (!fs.existsSync(QR_IMAGE_PATH)) {
    return noop;
  }

  const stateFile = path.join(os.tmpdir(), `agy-studio-qr-${process.pid}.state`);
  try {
    fs.writeFileSync(stateFile, 'SHOW', 'utf8');
  } catch {
    return noop;
  }

  let child = null;
  try {
    const invocation = `& {\n${PS_CORNER_QR_SCRIPT}\n} -ParentPid ${process.pid} -ImagePath '${QR_IMAGE_PATH.replace(
      /'/g,
      "''"
    )}' -StateFile '${stateFile.replace(/'/g, "''")}'`;
    const encoded = Buffer.from(invocation, 'utf16le').toString('base64');

    child = spawn(
      'powershell.exe',
      ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }
    );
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
