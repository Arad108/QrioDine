using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Written for the C# 5 compiler that comes with Windows, so nothing has to be installed to build it.
namespace QrioDine
{
    static class Program
    {
        static readonly int ShowMessage = Native.RegisterWindowMessage(BuildInfo.Name + ".Show");

        [STAThread]
        static void Main()
        {
            bool isFirst;
            using (new Mutex(true, BuildInfo.Name + ".SingleInstance", out isFirst))
            {
                if (!isFirst)
                {
                    // Already open: bring that window forward instead of opening a second one.
                    Native.PostMessage(Native.Broadcast, ShowMessage, IntPtr.Zero, IntPtr.Zero);
                    return;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainWindow(new Uri(BuildInfo.ServerUrl), ShowMessage));
            }
        }
    }

    sealed class MainWindow : Form
    {
        static readonly Color Navy = Color.FromArgb(8, 22, 32);
        static readonly Color Teal = Color.FromArgb(0, 194, 184);

        /// <summary>Shared, so all windows have the same sign-ins.</summary>
        static CoreWebView2Environment environment;

        readonly Uri start;
        readonly int showMessage;
        readonly WebView2 web = new WebView2();
        readonly Panel offline = new Panel();
        readonly Label offlineText = new Label();
        readonly System.Windows.Forms.Timer retry = new System.Windows.Forms.Timer();
        bool isFullScreen;

        public MainWindow(Uri start, int showMessage)
        {
            this.start = start;
            this.showMessage = showMessage;
            Text = BuildInfo.Name;
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Navy;
            MinimumSize = new Size(380, 600);
            Size = new Size(1280, 800);
            StartPosition = FormStartPosition.CenterScreen;
            WindowState = FormWindowState.Maximized;

            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = Navy;
            web.KeyDown += OnKey;
            BuildOfflinePanel();
            Controls.Add(web);
            Controls.Add(offline);

            retry.Interval = 10000;
            retry.Tick += delegate { Open(); };
            Load += async delegate { await Start(); };
        }

        async Task Start()
        {
            try
            {
                if (environment == null)
                {
                    var data = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        BuildInfo.Name, "Data");
                    // New orders must be heard even before anybody has clicked anything.
                    var options = new CoreWebView2EnvironmentOptions(
                        "--autoplay-policy=no-user-gesture-required");
                    environment = await CoreWebView2Environment.CreateAsync(null, data, options);
                }
                await web.EnsureCoreWebView2Async(environment);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show(
                    "QrioDine needs \"Microsoft Edge WebView2\", which is missing on this computer.\n\n" +
                    "The download page opens now. Install it, then start QrioDine again.",
                    "QrioDine", MessageBoxButtons.OK, MessageBoxIcon.Information);
                Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
                Close();
                return;
            }
            catch (Exception error)
            {
                MessageBox.Show("QrioDine could not start.\n\n" + error.Message, "QrioDine",
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
                return;
            }

            var core = web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false; // the counter computer is shared
            core.Settings.IsGeneralAutofillEnabled = false;
            core.NavigationStarting += OnNavigating;
            core.NavigationCompleted += OnNavigated;
            core.NewWindowRequested += OnNewWindow;
            core.ProcessFailed += delegate { ShowOffline("QrioDine is restarting…"); };
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "window.qriodineDevice = " +
                new JavaScriptSerializer().Serialize(Environment.MachineName) + ";");

            // A kitchen screen must not go dark while orders are waiting.
            if (!BuildInfo.IsAdmin)
                Native.SetThreadExecutionState(
                    Native.Continuous | Native.DisplayRequired | Native.SystemRequired);
            Open();
        }

        void Open()
        {
            retry.Stop();
            if (web.CoreWebView2 == null) return;
            try { web.CoreWebView2.Navigate(start.AbsoluteUri); }
            catch (InvalidOperationException) { retry.Start(); }
        }

        static bool IsSameSite(Uri a, Uri b)
        {
            return a.Scheme == b.Scheme && a.Authority == b.Authority;
        }

        bool IsOurs(Uri address)
        {
            return IsSameSite(address, start);
        }

        /// <summary>This window shows QrioDine only. Other links go to the normal browser.</summary>
        static void OpenOutside(Uri address)
        {
            var scheme = address.Scheme;
            if (scheme != "http" && scheme != "https" && scheme != "tel") return;
            try { Process.Start(address.AbsoluteUri); }
            catch (System.ComponentModel.Win32Exception) { } // no program for phone links
        }

        void OnNavigating(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            Uri address;
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out address) && IsOurs(address)) return;
            e.Cancel = true;
            if (address != null && e.IsUserInitiated) OpenOutside(address);
        }

        void OnNewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            Uri address;
            if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out address)) return;
            if (IsOurs(address)) web.CoreWebView2.Navigate(address.AbsoluteUri);
            // The admin program shows a restaurant's dashboard beside the admin panel.
            else if (BuildInfo.IsAdmin && IsSameSite(address, new Uri(BuildInfo.DashboardUrl)))
                new MainWindow(address, 0).Show();
            else OpenOutside(address);
        }

        void OnNavigated(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (e.IsSuccess)
            {
                offline.Visible = false;
                return;
            }
            if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
            ShowOffline("QrioDine cannot be reached.\n\nCheck the internet connection. " +
                "QrioDine opens by itself as soon as it is back.");
        }

        void ShowOffline(string text)
        {
            offlineText.Text = text;
            offline.Visible = true;
            offline.BringToFront();
            retry.Start();
        }

        void BuildOfflinePanel()
        {
            offline.Dock = DockStyle.Fill;
            offline.BackColor = Navy;
            offline.Visible = false;
            var rows = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 4, ColumnCount = 1 };
            rows.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            rows.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            rows.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            rows.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            offlineText.Anchor = AnchorStyles.None;
            offlineText.AutoSize = true;
            offlineText.MaximumSize = new Size(440, 0);
            offlineText.ForeColor = Color.White;
            offlineText.Font = new Font("Segoe UI", 12f);
            offlineText.TextAlign = ContentAlignment.MiddleCenter;
            var button = new Button
            {
                Text = "Try again",
                Anchor = AnchorStyles.None,
                Size = new Size(160, 44),
                Margin = new Padding(0, 24, 0, 0),
                FlatStyle = FlatStyle.Flat,
                BackColor = Teal,
                ForeColor = Navy,
                Font = new Font("Segoe UI Semibold", 11f),
            };
            button.FlatAppearance.BorderSize = 0;
            button.Click += delegate { Open(); };
            rows.Controls.Add(offlineText, 0, 1);
            rows.Controls.Add(button, 0, 2);
            offline.Controls.Add(rows);
        }

        void OnKey(object sender, KeyEventArgs e)
        {
            if (e.KeyCode != Keys.F11) return;
            e.Handled = true;
            isFullScreen = !isFullScreen;
            WindowState = FormWindowState.Normal; // lets Windows cover the taskbar afterwards
            FormBorderStyle = isFullScreen ? FormBorderStyle.None : FormBorderStyle.Sizable;
            WindowState = FormWindowState.Maximized;
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == showMessage && showMessage != 0)
            {
                if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Maximized;
                Activate();
            }
            base.WndProc(ref m);
        }
    }

    static class Native
    {
        public static readonly IntPtr Broadcast = new IntPtr(0xffff);
        public const uint Continuous = 0x80000000, DisplayRequired = 2, SystemRequired = 1;

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int RegisterWindowMessage(string name);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);

        [DllImport("kernel32.dll")]
        public static extern uint SetThreadExecutionState(uint flags);
    }
}
