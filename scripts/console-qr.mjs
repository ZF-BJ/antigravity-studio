/**
 * Antigravity Studio — Non-Intrusive Console Home-Screen Corner QR Badge
 *
 * Strictly scoped ONLY to the interactive Console Home Menu (`首页`):
 *   - NEVER runs on CLI subcommands (`install`, `update`, `check-update`, `ensure`, `status`, `restore`, etc.)
 *   - Automatically hides whenever the user enters any action (`[1]`–`[7]`) inside the console
 *   - If the user clicks `×` to dismiss, stays permanently hidden for the rest of the session
 *   - Never steals keyboard focus (`WS_EX_NOACTIVATE`) and auto-exits when Node exits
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

public static class AgyWin32 {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("kernel32.dll")]
    public static extern IntPtr GetConsoleWindow();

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

    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr", SetLastError = true)]
    private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    [DllImport("user32.dll", EntryPoint = "SetWindowLong", SetLastError = true)]
    private static extern int SetWindowLong32(IntPtr hWnd, int nIndex, int dwNewLong);

    public static void SetOwner(IntPtr child, IntPtr owner) {
        if (IntPtr.Size == 8) SetWindowLongPtr64(child, -8, owner);
        else SetWindowLong32(child, -8, owner.ToInt32());
    }

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("gdi32.dll")]
    public static extern IntPtr CreateRoundRectRgn(int x1, int y1, int x2, int y2, int cx, int cy);
}

public class NoActivateForm : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get {
            CreateParams cp = base.CreateParams;
            // WS_EX_NOACTIVATE (0x08000000) | WS_EX_TOOLWINDOW (0x00000080)
            cp.ExStyle |= 0x08000080;
            return cp;
        }
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$fullImg = [System.Drawing.Image]::FromFile($ImagePath)

# Crop white QR core (removes wide dark outer padding so compact 112x112 corner view stays crisp & scannable)
$cropRect = New-Object System.Drawing.Rectangle(284, 148, 456, 456)
$croppedBmp = New-Object System.Drawing.Bitmap(224, 224)
$g = [System.Drawing.Graphics]::FromImage($croppedBmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.DrawImage($fullImg, (New-Object System.Drawing.Rectangle(0, 0, 224, 224)), $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()

if ($DryRun) {
    Write-Output "DRYRUN_OK:$($croppedBmp.Width)x$($croppedBmp.Height)"
    $croppedBmp.Dispose()
    $fullImg.Dispose()
    exit 0
}

function Find-TerminalWindow {
    $cw = [AgyWin32]::GetConsoleWindow()
    if ($cw -ne [IntPtr]::Zero -and [AgyWin32]::IsWindowVisible($cw)) {
        $r = New-Object AgyWin32+RECT
        if ([AgyWin32]::GetWindowRect($cw, [ref]$r) -and ($r.Right - $r.Left) -ge 320) {
            return $cw
        }
    }
    $fg = [AgyWin32]::GetForegroundWindow()
    if ($fg -ne [IntPtr]::Zero -and [AgyWin32]::IsWindowVisible($fg)) {
        $sb = New-Object System.Text.StringBuilder 256
        [void][AgyWin32]::GetClassName($fg, $sb, 256)
        $cls = $sb.ToString()
        if ($cls -match 'CASCADIA_HOSTING_WINDOW_CLASS|ConsoleWindowClass|VirtualConsoleClass') {
            return $fg
        }
    }
    return [IntPtr]::Zero
}

$termHwnd = Find-TerminalWindow
if ($termHwnd -eq [IntPtr]::Zero) {
    $croppedBmp.Dispose()
    $fullImg.Dispose()
    exit 0
}

$script:expanded = $false
$script:wantVisible = $true

# Read SHOW / HIDE / EXIT commands asynchronously from stdin without blocking UI loop
$stdinTask = [System.Console]::In.ReadLineAsync()

$form = New-Object NoActivateForm
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.ShowInTaskbar = $false
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$form.BackColor = [System.Drawing.Color]::FromArgb(24, 28, 38)
$form.Size = New-Object System.Drawing.Size(130, 152)

$pic = New-Object System.Windows.Forms.PictureBox
$pic.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
$pic.Cursor = [System.Windows.Forms.Cursors]::Hand
$pic.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($pic)

$lbl = New-Object System.Windows.Forms.Label
$lbl.ForeColor = [System.Drawing.Color]::FromArgb(242, 198, 92)
$lbl.BackColor = [System.Drawing.Color]::Transparent
$lbl.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
$lbl.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 8.0, [System.Drawing.FontStyle]::Regular)
$lbl.Cursor = [System.Windows.Forms.Cursors]::Hand
$form.Controls.Add($lbl)

function Update-CardLayout {
    if ($script:expanded) {
        $w = 244; $h = 270
        $form.Size = New-Object System.Drawing.Size($w, $h)
        $pic.Location = New-Object System.Drawing.Point(8, 8)
        $pic.Size = New-Object System.Drawing.Size(228, 228)
        $pic.Image = $fullImg
        $lbl.Location = New-Object System.Drawing.Point(4, 240)
        $lbl.Size = New-Object System.Drawing.Size(236, 24)
        $lbl.Text = "☕ 感谢支持 (点击缩回角落)"
    } else {
        $w = 128; $h = 150
        $form.Size = New-Object System.Drawing.Size($w, $h)
        $pic.Location = New-Object System.Drawing.Point(8, 8)
        $pic.Size = New-Object System.Drawing.Size(112, 112)
        $pic.Image = $croppedBmp
        $lbl.Location = New-Object System.Drawing.Point(2, 123)
        $lbl.Size = New-Object System.Drawing.Size(124, 23)
        $lbl.Text = "☕ 赞赏支持 (点击放大)"
    }
    $form.Region = [System.Drawing.Region]::FromHrgn([AgyWin32]::CreateRoundRectRgn(0, 0, $form.Width + 1, $form.Height + 1, 12, 12))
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
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(95, 234, 179, 8), 1)
    $e.Graphics.DrawRectangle($pen, 0, 0, $form.Width - 1, $form.Height - 1)
    $pen.Dispose()
})

function Sync-Position {
    if ($stdinTask -ne $null -and $stdinTask.IsCompleted) {
        $cmd = $stdinTask.Result
        if ($cmd -eq $null -or $cmd -eq 'EXIT') {
            $form.Close()
            return
        }
        if ($cmd -eq 'HIDE') {
            $script:wantVisible = $false
            $script:expanded = $false
        } elseif ($cmd -eq 'SHOW') {
            $script:wantVisible = $true
        }
        $stdinTask = [System.Console]::In.ReadLineAsync()
    }

    if (-not [AgyWin32]::IsWindow($termHwnd)) {
        $form.Close()
        return
    }
    $pProc = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
    if (-not $pProc) {
        $form.Close()
        return
    }
    if ((-not $script:wantVisible) -or [AgyWin32]::IsIconic($termHwnd) -or (-not [AgyWin32]::IsWindowVisible($termHwnd))) {
        if ($form.Visible) { $form.Hide() }
        return
    }

    $r = New-Object AgyWin32+RECT
    if ([AgyWin32]::GetWindowRect($termHwnd, [ref]$r)) {
        $tw = $r.Right - $r.Left
        $th = $r.Bottom - $r.Top
        if ($tw -lt 420 -or $th -lt 260) {
            if ($form.Visible) { $form.Hide() }
            return
        }
        $x = $r.Right - $form.Width - 26
        $y = $r.Bottom - $form.Height - 20
        if (-not $form.Visible) {
            Update-CardLayout
            $form.Show()
            [AgyWin32]::SetOwner($form.Handle, $termHwnd)
        }
        # SWP_NOACTIVATE (0x0010) | SWP_NOZORDER (0x0004) | SWP_NOSIZE (0x0001) = 0x0015
        [void][AgyWin32]::SetWindowPos($form.Handle, [IntPtr]::Zero, $x, $y, 0, 0, 0x0015)
    }
}

Update-CardLayout
$form.Show()
[AgyWin32]::SetOwner($form.Handle, $termHwnd)
Sync-Position

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 70
$timer.Add_Tick({ Sync-Position })
$timer.Start()

$form.Add_FormClosed({
    $timer.Stop()
    $croppedBmp.Dispose()
    $fullImg.Dispose()
    [System.Windows.Forms.Application]::ExitThread()
})

[System.Windows.Forms.Application]::Run($form)
`;

export function createConsoleCornerQr() {
  const noop = { setVisible: () => {}, dispose: () => {} };
  if (os.platform() !== 'win32' || !process.stdout.isTTY) {
    return noop;
  }
  if (!fs.existsSync(QR_IMAGE_PATH)) {
    return noop;
  }

  let child = null;
  try {
    const scriptBody = `${PS_CORNER_QR_SCRIPT}\n`;
    const invocation = `& {\n${scriptBody}\n} -ParentPid ${process.pid} -ImagePath '${QR_IMAGE_PATH.replace(/'/g, "''")}'`;
    const encoded = Buffer.from(invocation, 'utf16le').toString('base64');

    child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      {
        stdio: ['pipe', 'ignore', 'ignore'],
        windowsHide: true,
      }
    );
    child.stdin.on('error', () => {});
    child.unref();
  } catch {
    return noop;
  }

  const sendCmd = (line) => {
    if (child && !child.killed && child.stdin && !child.stdin.destroyed) {
      try {
        child.stdin.write(line + '\n');
      } catch {}
    }
  };

  const dispose = () => {
    if (!child) return;
    sendCmd('EXIT');
    const ref = child;
    child = null;
    try {
      ref.stdin?.end();
      ref.kill();
    } catch {}
  };

  process.once('exit', dispose);

  return {
    setVisible(visible) {
      sendCmd(visible ? 'SHOW' : 'HIDE');
    },
    dispose,
  };
}
