using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GlassPlayer
{
    static class Program
    {
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int msg, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);
        public static readonly int ShowMessage = RegisterWindowMessage("GlassPlayer.Show");

        [STAThread]
        static void Main()
        {
            bool first;
            using (new Mutex(true, "GlassPlayer.SingleInstance", out first))
            {
                if (!first)   // ask the running copy to show itself, even if it's hidden in the tray
                {
                    AllowSetForegroundWindow(-1);
                    PostMessage((IntPtr)0xFFFF, ShowMessage, IntPtr.Zero, IntPtr.Zero);
                    return;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new PlayerWindow());
            }
        }
    }

    sealed class PlayerWindow : Form
    {
        const int Port = 8888;
        const string Origin = "http://127.0.0.1:8888";
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int value, int size);

        [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);

        readonly string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GlassPlayer");
        readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(16, 24, 29) };
        LoopbackServer server;
        readonly Updater updater;
        static readonly Size SmallestFull = new Size(480, 560), MiniSize = new Size(400, 124);
        bool mini, wasMaximized, canDragPage, closeToTray;
        Rectangle fullBounds;
        Point? miniAt;
        Color titleColor;

        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
        [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
        [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
        sealed class Hotkey { public string Action; public uint Mods, Key; }
        readonly List<Hotkey> hotkeys = new List<Hotkey>();
        readonly NotifyIcon tray = new NotifyIcon { Text = "Glass Player" };
        readonly ToolStripMenuItem trayPlay = new ToolStripMenuItem("Play");

        public PlayerWindow()
        {
            updater = new Updater(Updater.Releases, typeof(Program).Assembly.GetName().Version, Path.Combine(data, "updates"));
            Text = "Glass Player";
            BackColor = Color.FromArgb(16, 24, 29);
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = SmallestFull;
            Size = new Size(1320, 860);
            RestoreBounds_();
            Controls.Add(view);
            BuildTray();
            Load += async (s, e) =>
            {
                try { await Start(); }
                catch (WebView2RuntimeNotFoundException)
                {
                    if (MessageBox.Show("Glass Player needs Microsoft's free WebView2 Runtime, which isn't on this PC.\n\nOpen Microsoft's download page?", Text, MessageBoxButtons.YesNo) == DialogResult.Yes)
                        Open("https://developer.microsoft.com/microsoft-edge/webview2/");
                    Close();
                }
                catch (Exception ex) { MessageBox.Show("Glass Player couldn't start.\n\n" + ex.Message, Text); Close(); }
            };
            FormClosing += (s, e) => SaveBounds();
            FormClosed += (s, e) => { if (server != null) server.Dispose(); tray.Visible = false; tray.Dispose(); };
        }

        async System.Threading.Tasks.Task Start()
        {
            SetTitleBar(BackColor);
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(data, "WebView2"), options);
            await view.EnsureCoreWebView2Async(env);
            var web = view.CoreWebView2;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            try { web.Settings.IsNonClientRegionSupportEnabled = true; canDragPage = true; }   // lets the mini player be dragged by its background
            catch (Exception) { }                                                              // older WebView2: the mini player keeps a title bar

            // The page is answered from inside the program, so nothing listens on the network here.
            web.AddWebResourceRequestedFilter(Origin + "/*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += (s, e) =>
            {
                string type; var body = WebFiles.Get(new Uri(e.Request.Uri).AbsolutePath, out type);
                e.Response = body == null
                    ? env.CreateWebResourceResponse(null, 404, "Not Found", "")
                    : env.CreateWebResourceResponse(new MemoryStream(body), 200, "OK", "Content-Type: " + type + "\r\nCache-Control: no-store");
            };
            web.NavigationStarting += (s, e) =>
            {
                Uri u;
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out u) && u.GetLeftPart(UriPartial.Authority) == Origin) return;
                e.Cancel = true;
                if (u != null && u.Scheme == "https" && u.Host == "accounts.spotify.com" && u.AbsolutePath == "/authorize") SignIn(u.AbsoluteUri);
            };
            web.NewWindowRequested += (s, e) => { e.Handled = true; Open(e.Uri); };
            web.ContextMenuRequested += (s, e) => { if (!e.ContextMenuTarget.IsEditable) e.Handled = true; };
            web.DocumentTitleChanged += (s, e) => Text = web.DocumentTitle;
            web.ProcessFailed += (s, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) web.Reload(); };
            web.WebMessageReceived += (s, e) =>
            {
                if (!e.Source.StartsWith(Origin + "/", StringComparison.Ordinal)) return;
                var msg = e.TryGetWebMessageAsString();
                if (msg == "edge") RunInEdge();
                else if (msg == "mini:on") SetMini(true);
                else if (msg == "mini:off") SetMini(false);
                else if (msg == "update:check") CheckForUpdate();
                else if (msg == "close:tray") closeToTray = true;
                else if (msg == "close:exit") closeToTray = false;
                else if (msg.StartsWith("keys:", StringComparison.Ordinal)) SetHotkeys(msg.Substring(5));
                else if (msg.StartsWith("now:", StringComparison.Ordinal)) ShowInTray(msg.Substring(4));
                else if (msg.StartsWith("notify:", StringComparison.Ordinal)) tray.ShowBalloonTip(2500, "Glass Player", msg.Substring(7), ToolTipIcon.None);
                else if (msg == "update:install") InstallUpdate();
                else if (msg.StartsWith("titlebar:#", StringComparison.Ordinal)) { try { SetTitleBar(ColorTranslator.FromHtml(msg.Substring(9))); } catch (Exception) { } }
            };
            await web.AddScriptToExecuteOnDocumentCreatedAsync("window.glassVersion='" + typeof(Program).Assembly.GetName().Version.ToString(3) + "'");
            web.Navigate(Origin + "/");
        }

        async void CheckForUpdate()
        {
            string reply;
            try { reply = await updater.Check() ? "available|" + updater.Found : "none"; }
            catch (Exception) { reply = "error|Couldn't check for updates. Try again later."; }
            Tell(reply);
        }
        // Runs the new installer silently. It waits for this copy to close, replaces it and opens the new one.
        async void InstallUpdate()
        {
            try
            {
                var setup = await updater.Download();
                Process.Start(new ProcessStartInfo(setup, "/S /UPDATE") { UseShellExecute = false });
                Close();
            }
            catch (Exception ex) { Tell("error|The update didn't install. " + ex.Message); }
        }
        void Tell(string update) { if (!IsDisposed && view.CoreWebView2 != null) view.CoreWebView2.PostWebMessageAsString("update|" + update); }
        void Act(string action) { if (!IsDisposed && view.CoreWebView2 != null) view.CoreWebView2.PostWebMessageAsString("act|" + action); }

        // Sign-in happens in the user's normal browser. Spotify then sends it to 127.0.0.1, where we pick up the reply.
        void SignIn(string url)
        {
            if (!Listen(query => BeginInvoke((Action)(() =>
            {
                if (server != null) { server.Dispose(); server = null; }
                view.CoreWebView2.Navigate(Origin + "/callback" + query);
                Reveal();
            })))) return;
            Open(url);
        }
        void RunInEdge()
        {
            if (!Listen(null)) return;
            try { Process.Start(new ProcessStartInfo("msedge", "--app=" + Origin + "/") { UseShellExecute = true }); }
            catch (Exception) { Open(Origin + "/"); }
            WindowState = FormWindowState.Minimized;   // this window keeps serving the page
        }
        bool Listen(Action<string> onCallback)
        {
            if (server != null) { server.Dispose(); server = null; }
            try { server = new LoopbackServer(Port, onCallback); return true; }
            catch (SocketException)
            {
                MessageBox.Show("Another program is using port " + Port + ". If the older Glass Player is still running, close its black window and try again.", Text);
                return false;
            }
        }
        static void Open(string url)
        {
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u) || (u.Scheme != "https" && !url.StartsWith(Origin + "/", StringComparison.Ordinal))) return;
            try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); }
            catch (Exception) { MessageBox.Show("Couldn't open your web browser. Go to:\n" + u.AbsoluteUri, "Glass Player"); }
        }

        void BuildTray()
        {
            var menu = new ContextMenuStrip();
            trayPlay.Click += (s, e) => Act("toggle");
            menu.Items.Add(trayPlay);
            menu.Items.Add("Next", null, (s, e) => Act("next"));
            menu.Items.Add("Previous", null, (s, e) => Act("prev"));
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Open Glass Player", null, (s, e) => { Reveal(); Act("mini-off"); });
            menu.Items.Add("Mini player", null, (s, e) => { Reveal(); Act("mini-on"); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Exit", null, (s, e) => Close());
            tray.Icon = Icon; tray.ContextMenuStrip = menu; tray.Visible = true;
            tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) Reveal(); };
        }
        // info: "1" or "0" for playing, a line break, then the song
        void ShowInTray(string info)
        {
            trayPlay.Text = info.StartsWith("1", StringComparison.Ordinal) ? "Pause" : "Play";
            var song = info.Length > 2 ? info.Substring(2) : "Glass Player";
            tray.Text = song.Length > 63 ? song.Substring(0, 62) + "\u2026" : song;   // Windows allows 63 characters
        }
        void Reveal()
        {
            if (!Visible) Show();
            if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9);   // back to normal or maximized, whichever it was
            Activate();
        }
        void HideToTray()
        {
            Hide();
            var seen = Path.Combine(data, "tray-hint");
            try
            {
                if (File.Exists(seen)) return;
                Directory.CreateDirectory(data); File.WriteAllText(seen, "");
            }
            catch (IOException) { }
            tray.ShowBalloonTip(6000, "Glass Player is still running", "Click this icon to bring it back, or right-click it to exit. You can change this in Options.", ToolTipIcon.None);
        }

        // spec: "action=modifiers,key;..." using Windows' own numbers for the keys
        void SetHotkeys(string spec)
        {
            for (int i = 0; i < hotkeys.Count; i++) UnregisterHotKey(Handle, i + 1);
            hotkeys.Clear();
            foreach (Match m in Regex.Matches(spec, @"([a-z]{1,20})=([1-7]|0),(\d{1,3})(?:;|$)"))
                hotkeys.Add(new Hotkey { Action = m.Groups[1].Value, Mods = uint.Parse(m.Groups[2].Value), Key = uint.Parse(m.Groups[3].Value) });
            var taken = RegisterHotkeys();
            view.CoreWebView2.PostWebMessageAsString("keys|" + string.Join(",", taken));
        }
        List<string> RegisterHotkeys()
        {
            var taken = new List<string>();
            for (int i = 0; i < hotkeys.Count; i++)
            {
                uint noRepeat = hotkeys[i].Action == "louder" || hotkeys[i].Action == "quieter" ? 0u : 0x4000u;
                if (!RegisterHotKey(Handle, i + 1, hotkeys[i].Mods | noRepeat, hotkeys[i].Key)) taken.Add(hotkeys[i].Action);
            }
            return taken;
        }
        protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); RegisterHotkeys(); }

        // The mini player is this same window, made small and kept on top, so the music never stops.
        void SetMini(bool on)
        {
            if (on == mini) return;
            if (on)
            {
                wasMaximized = WindowState == FormWindowState.Maximized;
                fullBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                var area = Screen.FromControl(this).WorkingArea;
                mini = true;
                WindowState = FormWindowState.Normal;
                MinimumSize = Size.Empty;
                MaximizeBox = false;
                FormBorderStyle = canDragPage ? FormBorderStyle.None : FormBorderStyle.FixedSingle;
                ClientSize = MiniPixels(WindowDpi());
                var corner = new Point(area.Right - Width - 20, area.Bottom - Height - 20);
                Location = miniAt.HasValue && OnScreen(new Rectangle(miniAt.Value, Size)) ? miniAt.Value : corner;
                TopMost = true;
            }
            else
            {
                miniAt = Location;
                mini = false;
                TopMost = false;
                FormBorderStyle = FormBorderStyle.Sizable;
                MaximizeBox = true;
                MinimumSize = SmallestFull;
                Bounds = fullBounds;
                if (wasMaximized) WindowState = FormWindowState.Maximized;
            }
            int corners = on ? 2 : 0;   // rounded corners on Windows 11
            try { DwmSetWindowAttribute(Handle, 33, ref corners, 4); } catch (DllNotFoundException) { }
            SetTitleBar(titleColor);
            if (ActiveForm == this) view.Focus();   // don't pull focus from another app when a global shortcut did this
        }
        static Size MiniPixels(int dpi) { return new Size(MiniSize.Width * dpi / 96, MiniSize.Height * dpi / 96); }
        int WindowDpi() { try { return (int)GetDpiForWindow(Handle); } catch (EntryPointNotFoundException) { return DeviceDpi; } }
        static bool OnScreen(Rectangle r) { return Screen.AllScreens.Any(x => x.WorkingArea.Contains(r.X + r.Width / 2, r.Y + r.Height / 2)); }
        protected override void WndProc(ref Message m)
        {
            // The X, Alt+F4 and the taskbar arrive as this command. The installer and Windows shutting down don't, so those really close it.
            if (m.Msg == 0x0112 && (m.WParam.ToInt64() & 0xFFF0) == 0xF060 && closeToTray) { HideToTray(); return; }
            if (m.Msg == Program.ShowMessage) { Reveal(); return; }
            if (m.Msg == 0x0312)
            {
                int i = m.WParam.ToInt32() - 1;
                if (i >= 0 && i < hotkeys.Count)
                {
                    bool away = !Visible || WindowState == FormWindowState.Minimized;
                    if (hotkeys[i].Action == "mini" && away) { Reveal(); Act("mini-on"); } else Act(hotkeys[i].Action + "|global");
                }
                return;
            }
            base.WndProc(ref m);
            if (m.Msg == 0x02E0 && mini) ClientSize = MiniPixels((int)(m.WParam.ToInt64() & 0xFFFF));   // moved to a screen with different scaling
        }

        void SetTitleBar(Color c)
        {
            titleColor = c;
            int dark = c.GetBrightness() < .5f ? 1 : 0, rgb = ColorTranslator.ToWin32(c);
            try { DwmSetWindowAttribute(Handle, 20, ref dark, 4); DwmSetWindowAttribute(Handle, 35, ref rgb, 4); }   // older Windows ignores these
            catch (DllNotFoundException) { }
        }
        void RestoreBounds_()
        {
            try
            {
                var v = File.ReadAllText(Path.Combine(data, "window.txt")).Split(',').Select(int.Parse).ToArray();
                var r = new Rectangle(v[0], v[1], v[2], v[3]);
                if (!Screen.AllScreens.Any(x => x.WorkingArea.IntersectsWith(Rectangle.Inflate(r, -80, -80)))) return;
                StartPosition = FormStartPosition.Manual; Bounds = r;
                if (v[4] == 1) WindowState = FormWindowState.Maximized;
            }
            catch (Exception) { }   // first run, or an unreadable file: use the default size
        }
        void SaveBounds()
        {
            var r = mini ? fullBounds : WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            bool max = mini ? wasMaximized : WindowState == FormWindowState.Maximized;
            try
            {
                Directory.CreateDirectory(data);
                File.WriteAllText(Path.Combine(data, "window.txt"), string.Join(",", r.X, r.Y, r.Width, r.Height, max ? 1 : 0));
            }
            catch (IOException) { }
        }
    }
}
