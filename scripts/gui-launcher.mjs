/**
 * Antigravity Studio v3.0.1 — Integrated Sage-Eyecare Desktop GUI Launcher (Zero-Dependency DirectX WPF)
 *
 * Styled in the signature "青瓷护眼 (Sage Eyecare)" low-saturation Morandi celadon palette:
 *   - Soothing celadon-porcelain surfaces (#ECF4ED / #F7FBF7), deep pine-ink typography (#1D2D23),
 *     and emerald-jade accents (#2E7D5B / #5FA882) matching the in-app Studio Control Center!
 *   - Cohesive single-window layout with natively embedded Appreciation QR card on the Home screen
 *     (auto-switches to clean celadon log console during command execution).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
export const QR_IMAGE_PATH = path.join(ROOT_DIR, 'assets', 'sponsor-qr.jpg');
export const APP_ICON_PATH = path.join(ROOT_DIR, 'assets', 'app-icon.ico');

export const WPF_LAUNCHER_CSHARP = `
using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;

internal sealed class StudioLauncherWindow : Window {
    private readonly string _nodeExe;
    private readonly string _studioDir;
    private readonly string _cliPath;
    private readonly string _qrPath;
    private string _customResPath = "";
    private bool _isBusy = false;

    private TextBlock _headerStatusPill;
    private Border _headerStatusBorder;
    private TextBlock _valAppVer;
    private TextBlock _valPluginState;
    private TextBlock _valBackup;
    private TextBlock _valPathHint;

    private Grid _homeRightPanel;
    private Grid _logRightPanel;
    private TextBox _logBox;
    private TextBlock _logTitle;
    private Grid _qrZoomOverlay;

    public StudioLauncherWindow(string nodeExe, string studioDir, string qrPath, string iconPath) {
        _nodeExe = nodeExe;
        _studioDir = studioDir;
        _cliPath = Path.Combine(studioDir, "cli.mjs");
        _qrPath = qrPath;

        Title = "Antigravity Studio - 统一管理控制台";
        if (!string.IsNullOrEmpty(iconPath) && File.Exists(iconPath)) {
            try {
                Icon = BitmapFrame.Create(new Uri(iconPath, UriKind.Absolute));
            } catch {}
        }
        Width = 910;
        Height = 620;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ResizeMode = ResizeMode.CanMinimize;
        FontFamily = new FontFamily("Microsoft YaHei UI, Segoe UI");

        BuildUi();
        Loaded += delegate { RefreshStatusAsync(); };
    }

    private static SolidColorBrush Hex(string hex) {
        return (SolidColorBrush)(new BrushConverter().ConvertFromString(hex));
    }

    private static LinearGradientBrush Grad(string c1, string c2) {
        LinearGradientBrush b = new LinearGradientBrush();
        b.StartPoint = new Point(0, 0);
        b.EndPoint = new Point(1, 1);
        b.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString(c1), 0.0));
        b.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString(c2), 1.0));
        return b;
    }

    private void BuildUi() {
        Border outerFrame = new Border();
        outerFrame.Margin = new Thickness(14);
        outerFrame.CornerRadius = new CornerRadius(18);
        outerFrame.Background = Grad("#EFF6F0", "#E6F0E8");
        outerFrame.BorderBrush = Hex("#C2D8C7");
        outerFrame.BorderThickness = new Thickness(1);
        outerFrame.Effect = new DropShadowEffect {
            Color = Color.FromRgb(24, 52, 36),
            BlurRadius = 26,
            ShadowDepth = 6,
            Opacity = 0.20
        };

        Grid rootGrid = new Grid();
        rootGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(58) });
        rootGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        rootGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });

        // 1. Custom Draggable Titlebar (Sage Eyecare Header)
        Border titleBar = new Border();
        titleBar.Background = Grad("#E3EFE5", "#ECF5EE");
        titleBar.CornerRadius = new CornerRadius(18, 18, 0, 0);
        titleBar.BorderBrush = Hex("#CFE1D3");
        titleBar.BorderThickness = new Thickness(0, 0, 0, 1);
        titleBar.Padding = new Thickness(20, 0, 14, 0);
        titleBar.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e) {
            if (e.ButtonState == MouseButtonState.Pressed) DragMove();
        };

        DockPanel titleDock = new DockPanel();
        titleDock.LastChildFill = false;

        StackPanel brandStack = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
        Border logoBox = new Border {
            Width = 34, Height = 34, CornerRadius = new CornerRadius(10),
            Background = Grad("#2E7D5B", "#5FA882"),
            Margin = new Thickness(0, 0, 11, 0)
        };
        logoBox.Child = new TextBlock {
            Text = "✦", Foreground = Brushes.White, FontSize = 16, FontWeight = FontWeights.Bold,
            HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center
        };
        brandStack.Children.Add(logoBox);

        StackPanel titleTextStack = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        titleTextStack.Children.Add(new TextBlock {
            Text = "Antigravity Studio v3.0.2 · 桌面总控台",
            Foreground = Hex("#1D2D23"), FontSize = 15, FontWeight = FontWeights.Bold
        });
        titleTextStack.Children.Add(new TextBlock {
            Text = "青瓷护眼主题 · 模拟苹果 macOS 窗口栏 · 全界面中文汉化 · GitHub 在线热更新",
            Foreground = Hex("#5A7263"), FontSize = 11.2, Margin = new Thickness(0, 1, 0, 0)
        });
        brandStack.Children.Add(titleTextStack);
        DockPanel.SetDock(brandStack, Dock.Left);
        titleDock.Children.Add(brandStack);

        StackPanel winBtns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };

        _headerStatusBorder = new Border {
            CornerRadius = new CornerRadius(11),
            Background = Hex("#D6ECDD"),
            BorderBrush = Hex("#8EC5A5"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(10, 3, 10, 3),
            Margin = new Thickness(0, 0, 8, 0),
            VerticalAlignment = VerticalAlignment.Center
        };
        _headerStatusPill = new TextBlock {
            Text = "正在读取状态...", Foreground = Hex("#1F6346"), FontSize = 11.5, FontWeight = FontWeights.SemiBold
        };
        _headerStatusBorder.Child = _headerStatusPill;
        winBtns.Children.Add(_headerStatusBorder);

        Button btnPickDir = MakeSmallHeaderButton("选择目录", "#E2EEE4", "#2C4034");
        btnPickDir.Margin = new Thickness(0, 0, 8, 0);
        btnPickDir.ToolTip = "手动指定自定义 Antigravity 安装目录";
        btnPickDir.Click += OnPickDirectory;
        winBtns.Children.Add(btnPickDir);

        Button btnMin = MakeWindowControlButton("─", false);
        btnMin.Click += delegate { WindowState = WindowState.Minimized; };
        winBtns.Children.Add(btnMin);

        Button btnClose = MakeWindowControlButton("✕", true);
        btnClose.Click += delegate { Close(); };
        winBtns.Children.Add(btnClose);

        DockPanel.SetDock(winBtns, Dock.Right);
        titleDock.Children.Add(winBtns);
        titleBar.Child = titleDock;
        Grid.SetRow(titleBar, 0);
        rootGrid.Children.Add(titleBar);

        // 2. Top Status Metrics Strip
        Border statusCard = new Border {
            Margin = new Thickness(20, 14, 20, 8),
            Padding = new Thickness(16, 10, 16, 10),
            CornerRadius = new CornerRadius(13),
            Background = Hex("#F7FBF7"),
            BorderBrush = Hex("#CFE1D3"),
            BorderThickness = new Thickness(1)
        };
        Grid statusGrid = new Grid();
        statusGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.0, GridUnitType.Star) });
        statusGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.2, GridUnitType.Star) });
        statusGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.2, GridUnitType.Star) });
        statusGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1.15, GridUnitType.Star) });

        _valAppVer = AddMetricCell(statusGrid, 0, "客户端版本", "检测中...");
        _valPluginState = AddMetricCell(statusGrid, 1, "当前激活状态", "检测中...");
        _valBackup = AddMetricCell(statusGrid, 2, "防降级纯净备份", "检测中...");
        TextBlock repoLink = AddMetricCell(statusGrid, 3, "GitHub 开源仓库 (点击打开)", "ZF-BJ/antigravity-studio");
        repoLink.Foreground = Hex("#236B4E");
        repoLink.Cursor = Cursors.Hand;
        repoLink.MouseLeftButtonUp += delegate {
            try { Process.Start("https://github.com/ZF-BJ/antigravity-studio"); } catch {}
        };

        statusCard.Child = statusGrid;
        Grid.SetRow(statusCard, 1);
        rootGrid.Children.Add(statusCard);

        // 3. Main Split Content (Left Actions + Right Home/Terminal)
        Grid bodyGrid = new Grid { Margin = new Thickness(20, 6, 20, 18) };
        bodyGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(468) });
        bodyGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(14) });
        bodyGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

        // Left Column: Action Cards
        StackPanel leftCol = new StackPanel();

        Border btnInstallZh = MakeActionCard(
            "一键安装 / 重新注入（中文汉化 + 8套主题 + 模拟 macOS）",
            "自动校验客户端版本与备份 · 支持运行中自动重启注入",
            true
        );
        btnInstallZh.MouseLeftButtonUp += delegate { RunInstallAction("zh-CN"); };
        leftCol.Children.Add(btnInstallZh);

        Border btnInstallEn = MakeActionCard(
            "仅安装视觉美化与 macOS 模式（保持 English 英文界面）",
            "100% 保留原版英文界面，仅启用 8 套深浅护眼主题与柔光壁纸",
            false
        );
        btnInstallEn.MouseLeftButtonUp += delegate { RunInstallAction("en"); };
        leftCol.Children.Add(btnInstallEn);

        Border btnUpdate = MakeActionCard(
            "检测 GitHub 更新 & 一键在线拉取升级",
            "连接 GitHub 比对远程最新版本，支持 Git 与 ZIP 双模式一键热更新",
            false
        );
        btnUpdate.MouseLeftButtonUp += delegate { RunUpdateCheckAndApply(); };
        leftCol.Children.Add(btnUpdate);

        Border btnEnsure = MakeActionCard(
            "极速自检自愈并启动 Antigravity",
            "当官方自动升级冲掉补丁时 1 秒自动刷新备份、重注补丁并打开软件",
            false
        );
        btnEnsure.MouseLeftButtonUp += delegate { RunCliCommand("极速自检并启动", new string[] { "ensure", "--launch" }, false); };
        leftCol.Children.Add(btnEnsure);

        // Dual compact buttons row: Themes + Browser Preview
        Grid dualRow = new Grid { Margin = new Thickness(0, 0, 0, 8) };
        dualRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        dualRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(10) });
        dualRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

        Border btnThemes = MakeCompactCard("查看内置 8 套深浅主题", "预览主题 ID 与配色定位");
        btnThemes.MouseLeftButtonUp += delegate { RunCliCommand("内置主题列表", new string[] { "themes" }, false); };
        Grid.SetColumn(btnThemes, 0);
        dualRow.Children.Add(btnThemes);

        Border btnPreview = MakeCompactCard("浏览器免安装交互预览", "打开独立 HTML 演示页");
        btnPreview.MouseLeftButtonUp += delegate { RunCliCommand("打开浏览器预览", new string[] { "preview" }, false); };
        Grid.SetColumn(btnPreview, 2);
        dualRow.Children.Add(btnPreview);
        leftCol.Children.Add(dualRow);

        Border btnRestore = MakeActionCard(
            "一键无损还原为 Antigravity 官方纯净原版",
            "严格校验同版本 SHA-256 备份指纹，安全恢复至未修改状态",
            false
        );
        btnRestore.Margin = new Thickness(0);
        btnRestore.MouseLeftButtonUp += delegate { RunRestoreAction(); };
        leftCol.Children.Add(btnRestore);

        Grid.SetColumn(leftCol, 0);
        bodyGrid.Children.Add(leftCol);

        // Right Column Container (Switches cleanly between Home View [with Corner QR] and Execution Log View!)
        Grid rightContainer = new Grid();

        // 3A. Home Right Panel (Shortcuts Guide + Embedded Bottom-Right Appreciation QR Card)
        _homeRightPanel = new Grid();
        _homeRightPanel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        _homeRightPanel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(10) });
        _homeRightPanel.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

        Border tipsCard = new Border {
            CornerRadius = new CornerRadius(13),
            Background = Hex("#F7FBF7"),
            BorderBrush = Hex("#CFE1D3"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(16, 14, 16, 14)
        };
        StackPanel tipsStack = new StackPanel();
        tipsStack.Children.Add(new TextBlock {
            Text = "使用指南 & 快捷键",
            Foreground = Hex("#1D2D23"), FontSize = 13, FontWeight = FontWeights.Bold,
            Margin = new Thickness(0, 0, 0, 10)
        });
        AddTipRow(tipsStack, "Alt + S", "在软件内随时唤出美化与汉化控制中心");
        AddTipRow(tipsStack, "Ctrl+Shift+L", "零重启瞬间切换 简体中文 / English");
        AddTipRow(tipsStack, "托盘右键", "系统托盘菜单亦可直接打开控制中心");
        AddTipRow(tipsStack, "日常使用", "安装一次后，平时直接打开桌面原版图标即自动生效");

        _valPathHint = new TextBlock {
            Text = "", Foreground = Hex("#6B8273"), FontSize = 10.5,
            TextTrimming = TextTrimming.CharacterEllipsis,
            Margin = new Thickness(0, 12, 0, 0)
        };
        tipsStack.Children.Add(_valPathHint);
        tipsCard.Child = tipsStack;
        Grid.SetRow(tipsCard, 0);
        _homeRightPanel.Children.Add(tipsCard);

        // Embedded Bottom-Right Corner Appreciation QR Card (ONLY in Home Panel, NO close button, Sage + Warm Amber accent!)
        Border sponsorCard = new Border {
            CornerRadius = new CornerRadius(13),
            Background = Grad("#F6FAF4", "#FBF7EC"),
            BorderBrush = Hex("#DEC996"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(12, 11, 14, 11)
        };
        Grid spGrid = new Grid();
        spGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        spGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(12) });
        spGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

        Border qrFrame = new Border {
            Width = 106, Height = 106,
            CornerRadius = new CornerRadius(9),
            Background = Brushes.White,
            BorderBrush = Hex("#E2DEC9"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(4),
            Cursor = Cursors.Hand,
            ToolTip = "点击放大查看完整赞赏码海报"
        };
        Image qrSmallImg = new Image { Stretch = Stretch.Uniform };
        RenderOptions.SetBitmapScalingMode(qrSmallImg, BitmapScalingMode.HighQuality);
        BitmapSource croppedQr = LoadQrImage(true);
        if (croppedQr != null) qrSmallImg.Source = croppedQr;
        qrFrame.Child = qrSmallImg;
        qrFrame.MouseLeftButtonUp += delegate {
            if (_qrZoomOverlay != null) _qrZoomOverlay.Visibility = Visibility.Visible;
        };
        Grid.SetColumn(qrFrame, 0);
        spGrid.Children.Add(qrFrame);

        StackPanel spText = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        spText.Children.Add(new TextBlock {
            Text = "☕ 赞赏支持 · 蛋维尼亚",
            Foreground = Hex("#B46914"), FontSize = 13, FontWeight = FontWeights.Bold
        });
        spText.Children.Add(new TextBlock {
            Text = "“感谢各位大佬的馈赠，大佬 2027 年铁定是崛起势不可挡”",
            Foreground = Hex("#2C4034"), FontSize = 11.2, TextWrapping = TextWrapping.Wrap,
            Margin = new Thickness(0, 6, 0, 6)
        });
        TextBlock zoomHint = new TextBlock {
            Text = "微信扫一扫 · 点击二维码可放大",
            Foreground = Hex("#5A7263"), FontSize = 10.5, Cursor = Cursors.Hand
        };
        zoomHint.MouseLeftButtonUp += delegate {
            if (_qrZoomOverlay != null) _qrZoomOverlay.Visibility = Visibility.Visible;
        };
        spText.Children.Add(zoomHint);
        Grid.SetColumn(spText, 2);
        spGrid.Children.Add(spText);

        sponsorCard.Child = spGrid;
        Grid.SetRow(sponsorCard, 2);
        _homeRightPanel.Children.Add(sponsorCard);
        rightContainer.Children.Add(_homeRightPanel);

        // 3B. Execution Log Panel (Clean Sage Eyecare Console Log Surface!)
        _logRightPanel = new Grid { Visibility = Visibility.Collapsed };
        Border logCard = new Border {
            CornerRadius = new CornerRadius(13),
            Background = Hex("#F5FAF5"),
            BorderBrush = Hex("#C6DBC9"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(12, 10, 12, 12)
        };
        Grid logInner = new Grid();
        logInner.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        logInner.RowDefinitions.Add(new RowDefinition { Height = new GridLength(8) });
        logInner.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });

        DockPanel logHeader = new DockPanel();
        _logTitle = new TextBlock {
            Text = "执行输出", Foreground = Hex("#236B4E"), FontSize = 12.2, FontWeight = FontWeights.Bold,
            VerticalAlignment = VerticalAlignment.Center
        };
        DockPanel.SetDock(_logTitle, Dock.Left);
        logHeader.Children.Add(_logTitle);

        Button btnBackHome = MakeSmallHeaderButton("← 返回首页", "#E2EEE4", "#2C4034");
        btnBackHome.Click += delegate {
            if (!_isBusy) ShowHomeView();
        };
        DockPanel.SetDock(btnBackHome, Dock.Right);
        logHeader.Children.Add(btnBackHome);
        Grid.SetRow(logHeader, 0);
        logInner.Children.Add(logHeader);

        _logBox = new TextBox {
            IsReadOnly = true,
            Background = Brushes.Transparent,
            Foreground = Hex("#1D2D23"),
            BorderThickness = new Thickness(0),
            FontFamily = new FontFamily("Consolas, Microsoft YaHei UI"),
            FontSize = 11.8,
            TextWrapping = TextWrapping.Wrap,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto
        };
        Grid.SetRow(_logBox, 2);
        logInner.Children.Add(_logBox);

        logCard.Child = logInner;
        _logRightPanel.Children.Add(logCard);
        rightContainer.Children.Add(_logRightPanel);

        Grid.SetColumn(rightContainer, 2);
        bodyGrid.Children.Add(rightContainer);

        Grid.SetRow(bodyGrid, 2);
        rootGrid.Children.Add(bodyGrid);

        // 4. In-Window Full QR Poster Zoom Overlay
        _qrZoomOverlay = new Grid {
            Background = new SolidColorBrush(Color.FromArgb(140, 24, 42, 30)),
            Visibility = Visibility.Collapsed,
            Cursor = Cursors.Hand
        };
        Grid.SetRowSpan(_qrZoomOverlay, 3);
        _qrZoomOverlay.MouseLeftButtonUp += delegate { _qrZoomOverlay.Visibility = Visibility.Collapsed; };

        Border zoomCard = new Border {
            Width = 344, Height = 392,
            CornerRadius = new CornerRadius(18),
            Background = Hex("#F7FBF7"),
            BorderBrush = Hex("#2E7D5B"),
            BorderThickness = new Thickness(1.5),
            Padding = new Thickness(16),
            HorizontalAlignment = HorizontalAlignment.Center,
            VerticalAlignment = VerticalAlignment.Center
        };
        zoomCard.Effect = new DropShadowEffect { Color = Color.FromRgb(20, 44, 30), BlurRadius = 24, Opacity = 0.28 };
        StackPanel zoomStack = new StackPanel { HorizontalAlignment = HorizontalAlignment.Center };
        Border imgWrap = new Border {
            CornerRadius = new CornerRadius(12),
            ClipToBounds = true,
            Width = 304,
            Height = 304
        };
        Image fullQrImg = new Image { Width = 304, Height = 304, Stretch = Stretch.Uniform };
        RenderOptions.SetBitmapScalingMode(fullQrImg, BitmapScalingMode.HighQuality);
        BitmapSource fullSrc = LoadQrImage(false);
        if (fullSrc != null) fullQrImg.Source = fullSrc;
        imgWrap.Child = fullQrImg;
        zoomStack.Children.Add(imgWrap);
        zoomStack.Children.Add(new TextBlock {
            Text = "点击任意处返回控制台首页",
            Foreground = Hex("#2E7D5B"), FontSize = 12, FontWeight = FontWeights.SemiBold,
            HorizontalAlignment = HorizontalAlignment.Center,
            Margin = new Thickness(0, 14, 0, 0)
        });
        zoomCard.Child = zoomStack;
        _qrZoomOverlay.Children.Add(zoomCard);
        rootGrid.Children.Add(_qrZoomOverlay);

        outerFrame.Child = rootGrid;
        Content = outerFrame;
    }

    private BitmapSource LoadQrImage(bool cropCore) {
        try {
            if (!File.Exists(_qrPath)) return null;
            BitmapImage bi = new BitmapImage();
            bi.BeginInit();
            bi.CacheOption = BitmapCacheOption.OnLoad;
            bi.UriSource = new Uri(_qrPath, UriKind.Absolute);
            bi.EndInit();
            bi.Freeze();
            if (!cropCore) return bi;
            if (bi.PixelWidth >= 800 && bi.PixelHeight >= 800) {
                CroppedBitmap cb = new CroppedBitmap(bi, new Int32Rect(284, 148, 456, 456));
                cb.Freeze();
                return cb;
            }
            return bi;
        } catch {
            return null;
        }
    }

    private static TextBlock AddMetricCell(Grid grid, int col, string label, string initialVal) {
        StackPanel sp = new StackPanel { Margin = new Thickness(0, 0, 8, 0) };
        sp.Children.Add(new TextBlock {
            Text = label, Foreground = Hex("#5A7263"), FontSize = 11
        });
        TextBlock val = new TextBlock {
            Text = initialVal, Foreground = Hex("#1D2D23"), FontSize = 12.5, FontWeight = FontWeights.SemiBold,
            Margin = new Thickness(0, 3, 0, 0), TextTrimming = TextTrimming.CharacterEllipsis
        };
        sp.Children.Add(val);
        Grid.SetColumn(sp, col);
        grid.Children.Add(sp);
        return val;
    }

    private static void AddTipRow(StackPanel parent, string badge, string desc) {
        Grid row = new Grid { Margin = new Thickness(0, 0, 0, 8) };
        row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(92) });
        row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

        Border b = new Border {
            CornerRadius = new CornerRadius(6),
            Background = Hex("#E2EFE5"),
            BorderBrush = Hex("#BED8C5"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(6, 2, 6, 2),
            HorizontalAlignment = HorizontalAlignment.Left,
            VerticalAlignment = VerticalAlignment.Top
        };
        b.Child = new TextBlock {
            Text = badge, Foreground = Hex("#236B4E"), FontSize = 10.8, FontWeight = FontWeights.SemiBold,
            FontFamily = new FontFamily("Consolas, Microsoft YaHei UI")
        };
        Grid.SetColumn(b, 0);
        row.Children.Add(b);

        TextBlock d = new TextBlock {
            Text = desc, Foreground = Hex("#2C4034"), FontSize = 11.5, TextWrapping = TextWrapping.Wrap,
            VerticalAlignment = VerticalAlignment.Center
        };
        Grid.SetColumn(d, 1);
        row.Children.Add(d);
        parent.Children.Add(row);
    }

    private static Button MakeSmallHeaderButton(string text, string bgHex, string fgHex) {
        Button btn = new Button {
            Content = text,
            Cursor = Cursors.Hand,
            Foreground = Hex(fgHex),
            Background = Hex(bgHex),
            BorderBrush = Hex("#BFD6C5"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(10, 4, 10, 4),
            FontSize = 11.5
        };
        ControlTemplate tpl = new ControlTemplate(typeof(Button));
        FrameworkElementFactory bd = new FrameworkElementFactory(typeof(Border));
        bd.SetValue(Border.CornerRadiusProperty, new CornerRadius(8));
        bd.SetValue(Border.BackgroundProperty, new TemplateBindingExtension(Button.BackgroundProperty));
        bd.SetValue(Border.BorderBrushProperty, new TemplateBindingExtension(Button.BorderBrushProperty));
        bd.SetValue(Border.BorderThicknessProperty, new TemplateBindingExtension(Button.BorderThicknessProperty));
        bd.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Button.PaddingProperty));
        FrameworkElementFactory cp = new FrameworkElementFactory(typeof(ContentPresenter));
        cp.SetValue(ContentPresenter.HorizontalAlignmentProperty, HorizontalAlignment.Center);
        cp.SetValue(ContentPresenter.VerticalAlignmentProperty, VerticalAlignment.Center);
        bd.AppendChild(cp);
        tpl.VisualTree = bd;
        btn.Template = tpl;
        return btn;
    }

    private static Button MakeWindowControlButton(string glyph, bool isClose) {
        Button btn = MakeSmallHeaderButton(glyph, "#E2EEE4", "#3E5948");
        btn.Width = 30;
        btn.Height = 28;
        btn.Padding = new Thickness(0);
        btn.BorderBrush = Hex("#C8DEC9");
        btn.MouseEnter += delegate {
            btn.Background = isClose ? Hex("#DC4C4C") : Hex("#D0E4D4");
            btn.Foreground = isClose ? Brushes.White : Hex("#1D2D23");
        };
        btn.MouseLeave += delegate {
            btn.Background = Hex("#E2EEE4");
            btn.Foreground = Hex("#3E5948");
        };
        return btn;
    }

    private static Border MakeActionCard(string title, string sub, bool primary) {
        Brush normalBg = primary ? (Brush)Grad("#DCECE0", "#E5F2E8") : (Brush)Hex("#F7FBF7");
        Brush hoverBg = primary ? (Brush)Grad("#CFE5D5", "#DCEEE0") : (Brush)Hex("#EBF5ED");
        Brush normalBorder = primary ? (Brush)Hex("#2E7D5B") : (Brush)Hex("#CFE1D3");
        Brush hoverBorder = primary ? (Brush)Hex("#236B4E") : (Brush)Hex("#5FA882");

        Border card = new Border {
            CornerRadius = new CornerRadius(12),
            Background = normalBg,
            BorderBrush = normalBorder,
            BorderThickness = new Thickness(primary ? 1.5 : 1.0),
            Padding = new Thickness(15, 11, 15, 11),
            Margin = new Thickness(0, 0, 0, 8),
            Cursor = Cursors.Hand
        };

        DockPanel dp = new DockPanel();
        TextBlock arrow = new TextBlock {
            Text = "›", Foreground = primary ? Hex("#2E7D5B") : Hex("#6B8574"),
            FontSize = 20, FontWeight = FontWeights.Bold, VerticalAlignment = VerticalAlignment.Center,
            Margin = new Thickness(8, -2, 0, 0)
        };
        DockPanel.SetDock(arrow, Dock.Right);
        dp.Children.Add(arrow);

        StackPanel sp = new StackPanel();
        sp.Children.Add(new TextBlock {
            Text = title, Foreground = Hex("#1D2D23"), FontSize = 13, FontWeight = FontWeights.SemiBold
        });
        sp.Children.Add(new TextBlock {
            Text = sub, Foreground = primary ? Hex("#28644A") : Hex("#5A7263"), FontSize = 11.2,
            Margin = new Thickness(0, 3, 0, 0)
        });
        dp.Children.Add(sp);
        card.Child = dp;

        card.MouseEnter += delegate { card.Background = hoverBg; card.BorderBrush = hoverBorder; };
        card.MouseLeave += delegate { card.Background = normalBg; card.BorderBrush = normalBorder; };
        return card;
    }

    private static Border MakeCompactCard(string title, string sub) {
        Border card = MakeActionCard(title, sub, false);
        card.Margin = new Thickness(0);
        card.Padding = new Thickness(13, 9, 13, 9);
        return card;
    }

    private void ShowHomeView() {
        _logRightPanel.Visibility = Visibility.Collapsed;
        _homeRightPanel.Visibility = Visibility.Visible;
    }

    private void ShowLogView(string title) {
        _homeRightPanel.Visibility = Visibility.Collapsed;
        _logRightPanel.Visibility = Visibility.Visible;
        _logTitle.Text = title;
        _logBox.Clear();
    }

    private void AppendLog(string line) {
        Dispatcher.BeginInvoke((Action)(delegate {
            _logBox.AppendText(line + Environment.NewLine);
            _logBox.ScrollToEnd();
        }));
    }

    private static string StripAnsi(string input) {
        if (string.IsNullOrEmpty(input)) return "";
        return Regex.Replace(input, @"\\x1B\\[[0-9;]*[a-zA-Z]|\\x1B\\][^\\a]*\\a", "");
    }

    private static string ExtractJsonString(string json, string key) {
        string pat = "\\"" + key + "\\"\\\\s*:\\\\s*\\"((?:\\\\\\\\.|[^\\"\\\\\\\\])*)\\"";
        Match m = Regex.Match(json, pat);
        return m.Success ? Regex.Unescape(m.Groups[1].Value) : "";
    }

    private static bool ExtractJsonBool(string json, string key) {
        string pat = "\\"" + key + "\\"\\\\s*:\\\\s*(true|false)";
        Match m = Regex.Match(json, pat);
        return m.Success && m.Groups[1].Value == "true";
    }

    private string[] WithCustomPath(string[] baseArgs) {
        if (string.IsNullOrEmpty(_customResPath)) return baseArgs;
        string[] res = new string[baseArgs.Length + 2];
        Array.Copy(baseArgs, res, baseArgs.Length);
        res[baseArgs.Length] = "--path";
        res[baseArgs.Length + 1] = _customResPath;
        return res;
    }

    private void RefreshStatusAsync() {
        ThreadPool.QueueUserWorkItem(delegate {
            int code;
            string output = RunNodeCapture(WithCustomPath(new string[] { "status", "--json" }), out code);
            Dispatcher.BeginInvoke((Action)(delegate {
                if (code != 0 || string.IsNullOrEmpty(output) || !output.Contains("\\"exists\\":true") && !output.Contains("\\"exists\\": true")) {
                    _headerStatusPill.Text = "未找到客户端";
                    _headerStatusPill.Foreground = Hex("#C44545");
                    _headerStatusBorder.Background = Hex("#F9E4E4");
                    _headerStatusBorder.BorderBrush = Hex("#E5B2B2");
                    _valAppVer.Text = "未检测到";
                    _valPluginState.Text = "请点击右上角选择目录";
                    _valBackup.Text = "-";
                    return;
                }
                string appVer = ExtractJsonString(output, "appVersion");
                string studioVer = ExtractJsonString(output, "studioVersion");
                string resDir = ExtractJsonString(output, "resDir");
                bool hasStudio = ExtractJsonBool(output, "hasStudio");
                bool bakExists = ExtractJsonBool(output, "backupExists");
                bool bakMatch = ExtractJsonBool(output, "backupMatches");

                _valAppVer.Text = "Antigravity v" + (string.IsNullOrEmpty(appVer) ? "unknown" : appVer);
                _valPathHint.Text = "当前路径: " + resDir;

                if (hasStudio) {
                    _headerStatusPill.Text = "● 已激活 v" + studioVer;
                    _headerStatusPill.Foreground = Hex("#1F6346");
                    _headerStatusBorder.Background = Hex("#D6ECDD");
                    _headerStatusBorder.BorderBrush = Hex("#8EC5A5");
                    _valPluginState.Text = "✔ 已激活 Studio v" + studioVer;
                    _valPluginState.Foreground = Hex("#257A4B");
                } else {
                    _headerStatusPill.Text = "○ 官方原版未注入";
                    _headerStatusPill.Foreground = Hex("#5A7263");
                    _headerStatusBorder.Background = Hex("#E2EEE4");
                    _headerStatusBorder.BorderBrush = Hex("#C2D8C7");
                    _valPluginState.Text = "○ 官方纯净原版";
                    _valPluginState.Foreground = Hex("#2C4034");
                }

                if (bakExists) {
                    _valBackup.Text = bakMatch ? ("✔ 版本一致 (v" + appVer + ")") : "↻ 待刷新为新版备份";
                    _valBackup.Foreground = bakMatch ? Hex("#257A4B") : Hex("#B46914");
                } else {
                    _valBackup.Text = "首次安装时自动创建";
                    _valBackup.Foreground = Hex("#5A7263");
                }
            }));
        });
    }

    private string RunNodeCapture(string[] cliArgs, out int exitCode) {
        exitCode = -1;
        try {
            StringBuilder argSb = new StringBuilder();
            argSb.Append("\\"").Append(_cliPath).Append("\\"");
            foreach (string a in cliArgs) {
                argSb.Append(" \\"").Append(a.Replace("\\"", "\\\\\\"")).Append("\\"");
            }
            ProcessStartInfo psi = new ProcessStartInfo {
                FileName = _nodeExe,
                Arguments = argSb.ToString(),
                WorkingDirectory = _studioDir,
                CreateNoWindow = true,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8
            };
            using (Process p = Process.Start(psi)) {
                string stdout = p.StandardOutput.ReadToEnd();
                string stderr = p.StandardError.ReadToEnd();
                p.WaitForExit(45000);
                exitCode = p.ExitCode;
                return string.IsNullOrEmpty(stdout) ? stderr : stdout;
            }
        } catch (Exception ex) {
            return ex.Message;
        }
    }

    private void OnPickDirectory(object sender, RoutedEventArgs e) {
        using (System.Windows.Forms.FolderBrowserDialog dlg = new System.Windows.Forms.FolderBrowserDialog()) {
            dlg.Description = "请选择 Antigravity 安装目录（包含 Antigravity.exe 或 resources/app.asar 的文件夹）";
            if (dlg.ShowDialog() == System.Windows.Forms.DialogResult.OK && !string.IsNullOrEmpty(dlg.SelectedPath)) {
                _customResPath = dlg.SelectedPath;
                RefreshStatusAsync();
            }
        }
    }

    private void RunInstallAction(string lang) {
        if (_isBusy) return;
        string title = lang == "en" ? "安装主题美化 (English UI)" : "安装全量汉化 + 主题美化";
        RunCliCommand(title, new string[] { "install", "--lang", lang }, true);
    }

    private void RunRestoreAction() {
        if (_isBusy) return;
        RunCliCommand("无损还原官方原版", new string[] { "restore" }, true);
    }

    private void RunUpdateCheckAndApply() {
        if (_isBusy) return;
        _isBusy = true;
        ShowLogView("检测 GitHub 在线更新...");
        AppendLog("→ 正在连接 GitHub (ZF-BJ/antigravity-studio) 检测最新版本...");

        ThreadPool.QueueUserWorkItem(delegate {
            int code;
            string json = RunNodeCapture(new string[] { "check-update", "--json" }, out code);
            bool ok = ExtractJsonBool(json, "ok");
            bool hasUpdate = ExtractJsonBool(json, "hasUpdate");
            string curVer = ExtractJsonString(json, "currentVersion");
            string remVer = ExtractJsonString(json, "remoteVersion");
            string msg = ExtractJsonString(json, "message");
            string summary = ExtractJsonString(json, "summary");

            Dispatcher.BeginInvoke((Action)(delegate {
                _isBusy = false;
                if (!ok) {
                    AppendLog("⚠ " + (string.IsNullOrEmpty(msg) ? "无法连接 GitHub，请检查网络后重试。" : msg));
                    return;
                }
                AppendLog("• 本地当前版本: v" + curVer);
                AppendLog("• 远程最新版本: v" + remVer);
                if (!string.IsNullOrEmpty(summary)) {
                    AppendLog("• 远端最近提交: " + summary);
                }

                if (hasUpdate) {
                    AppendLog("");
                    AppendLog("🎉 发现新版本 v" + remVer + "！");
                    MessageBoxResult r = MessageBox.Show(
                        this,
                        "检测到 GitHub 新版本 v" + remVer + "（当前 v" + curVer + "）！\\n\\n是否立即拉取最新词库与主题并自动升级生效？",
                        "发现新版本",
                        MessageBoxButton.YesNo,
                        MessageBoxImage.Information
                    );
                    if (r == MessageBoxResult.Yes) {
                        RunCliCommand("在线拉取并升级至 v" + remVer, new string[] { "update" }, false);
                    }
                } else {
                    AppendLog("");
                    AppendLog("✔ 当前已是最新版本 (v" + curVer + ")，无需更新。");
                }
            }));
        });
    }

    private void RunCliCommand(string title, string[] rawArgs, bool promptRestartOnBusy) {
        if (_isBusy) return;
        _isBusy = true;
        ShowLogView(title);
        string[] finalArgs = WithCustomPath(rawArgs);

        ThreadPool.QueueUserWorkItem(delegate {
            int exitCode = RunStreamingNode(finalArgs);
            Dispatcher.BeginInvoke((Action)(delegate {
                _isBusy = false;
                RefreshStatusAsync();
                if (exitCode == 2 && promptRestartOnBusy) {
                    MessageBoxResult ans = MessageBox.Show(
                        this,
                        "检测到 Antigravity 当前正在运行并占用了文件。\\n\\n是否自动关闭并重新启动 Antigravity 以立即生效？",
                        "客户端正在运行",
                        MessageBoxButton.YesNo,
                        MessageBoxImage.Question
                    );
                    if (ans == MessageBoxResult.Yes) {
                        string[] retryArgs = new string[rawArgs.Length + (rawArgs[0] == "install" ? 2 : 1)];
                        Array.Copy(rawArgs, retryArgs, rawArgs.Length);
                        retryArgs[rawArgs.Length] = "--force-close";
                        if (rawArgs[0] == "install") retryArgs[rawArgs.Length + 1] = "--launch";
                        RunCliCommand(title + " (自动重启生效)", retryArgs, false);
                    }
                }
            }));
        });
    }

    private int RunStreamingNode(string[] cliArgs) {
        try {
            StringBuilder argSb = new StringBuilder();
            argSb.Append("\\"").Append(_cliPath).Append("\\"");
            foreach (string a in cliArgs) {
                argSb.Append(" \\"").Append(a.Replace("\\"", "\\\\\\"")).Append("\\"");
            }
            ProcessStartInfo psi = new ProcessStartInfo {
                FileName = _nodeExe,
                Arguments = argSb.ToString(),
                WorkingDirectory = _studioDir,
                CreateNoWindow = true,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8
            };
            using (Process p = new Process { StartInfo = psi }) {
                p.OutputDataReceived += delegate(object s, DataReceivedEventArgs ev) {
                    if (ev.Data != null) AppendLog(StripAnsi(ev.Data));
                };
                p.ErrorDataReceived += delegate(object s, DataReceivedEventArgs ev) {
                    if (ev.Data != null) AppendLog(StripAnsi(ev.Data));
                };
                p.Start();
                p.BeginOutputReadLine();
                p.BeginErrorReadLine();
                p.WaitForExit();
                return p.ExitCode;
            }
        } catch (Exception ex) {
            AppendLog("✖ 执行异常: " + ex.Message);
            return 1;
        }
    }
}

internal static class Program {
    [STAThread]
    private static int Main(string[] args) {
        if (args.Length >= 1 && args[0] == "--self-test") {
            Console.WriteLine("WPF_GUI_OK");
            return 0;
        }
        if (args.Length < 3) return 1;
        string iconPath = args.Length >= 4 ? args[3] : "";
        Application app = new Application();
        StudioLauncherWindow win = new StudioLauncherWindow(args[0], args[1], args[2], iconPath);
        app.Run(win);
        return 0;
    }
}
`;

function findCscAndWpf() {
  const windir = process.env.WINDIR || 'C:\\Windows';
  const fwDirs = [
    path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319'),
    path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319'),
  ];
  for (const fw of fwDirs) {
    const csc = path.join(fw, 'csc.exe');
    const wpf = path.join(fw, 'WPF');
    if (fs.existsSync(csc) && fs.existsSync(path.join(wpf, 'PresentationFramework.dll'))) {
      return { csc, fw, wpf };
    }
  }
  return null;
}

export function ensureGuiLauncherExe() {
  if (os.platform() !== 'win32') return null;
  const tool = findCscAndWpf();
  if (!tool) return null;

  const hasIcon = fs.existsSync(APP_ICON_PATH);
  const hasher = crypto.createHash('sha1').update(WPF_LAUNCHER_CSHARP);
  if (hasIcon) hasher.update(fs.readFileSync(APP_ICON_PATH));
  const hash = hasher.digest('hex').slice(0, 10);
  const cacheDir = path.join(os.tmpdir(), 'antigravity-studio-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const exePath = path.join(cacheDir, `AntigravityStudioConsole-${hash}.exe`);
  if (fs.existsSync(exePath)) return exePath;

  const csPath = path.join(cacheDir, `AntigravityStudioConsole-${hash}.cs`);
  fs.writeFileSync(csPath, '\uFEFF' + WPF_LAUNCHER_CSHARP, 'utf8');
  try {
    const cscArgs = [
      '/nologo',
      '/optimize+',
      '/target:winexe',
      `/out:${exePath}`,
      `/lib:${tool.wpf}`,
      '/r:System.dll',
      '/r:System.Core.dll',
      '/r:System.Xaml.dll',
      '/r:WindowsBase.dll',
      '/r:PresentationCore.dll',
      '/r:PresentationFramework.dll',
      '/r:System.Windows.Forms.dll',
    ];
    if (hasIcon) {
      cscArgs.push(`/win32icon:${APP_ICON_PATH}`);
    }
    cscArgs.push(csPath);
    execFileSync(tool.csc, cscArgs, { windowsHide: true, stdio: 'pipe', timeout: 15000 });
    try { fs.unlinkSync(csPath); } catch {}
    return fs.existsSync(exePath) ? exePath : null;
  } catch (err) {
    try { fs.unlinkSync(csPath); } catch {}
    throw new Error(`编译桌面控制台失败: ${(err.stdout || err.stderr || err.message || '').toString()}`);
  }
}

export function launchDesktopGuiConsole() {
  const exePath = ensureGuiLauncherExe();
  if (!exePath) return false;
  const child = spawn(exePath, [process.execPath, ROOT_DIR, QR_IMAGE_PATH, APP_ICON_PATH], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  return true;
}
