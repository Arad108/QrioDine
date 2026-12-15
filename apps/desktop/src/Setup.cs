using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

// One file that installs QrioDine for the signed-in Windows user, without administrator rights.
// "/quiet" installs without questions; "/uninstall" removes it.
namespace QrioDine
{
    static class Setup
    {
        const string Name = BuildInfo.Name;
        const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + Name;
        /// <summary>Program files are packed into this one under names that start with this.</summary>
        const string Prefix = "file:";

        static readonly string Target = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Name);
        static readonly string Exe = Path.Combine(Target, Name + ".exe");
        static readonly string Uninstaller = Path.Combine(Target, "Uninstall.exe");
        static readonly string[] Shortcuts =
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Name + ".lnk"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Name + ".lnk"),
        };

        [STAThread]
        static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var isQuiet = args.Contains("/quiet");
            try
            {
                if (args.Contains("/uninstall")) return Uninstall(isQuiet, args.Contains("/moved"));
                if (isQuiet)
                {
                    Install();
                    return 0;
                }
                Application.Run(new SetupWindow());
                return 0;
            }
            catch (Exception error)
            {
                if (!isQuiet) Tell(Name + " could not be set up.\n\n" + error.Message, MessageBoxIcon.Error);
                return 1;
            }
        }

        static DialogResult Tell(string text, MessageBoxIcon icon, MessageBoxButtons buttons = MessageBoxButtons.OK)
        {
            return MessageBox.Show(text, Name, buttons, icon);
        }

        public static void Install()
        {
            CloseRunning();
            Directory.CreateDirectory(Target);
            var me = Assembly.GetExecutingAssembly();
            foreach (var resource in me.GetManifestResourceNames().Where(n => n.StartsWith(Prefix)))
            {
                using (var from = me.GetManifestResourceStream(resource))
                using (var to = File.Create(Path.Combine(Target, resource.Substring(Prefix.Length))))
                    from.CopyTo(to);
            }
            File.Copy(me.Location, Uninstaller, true);
            foreach (var path in Shortcuts) MakeShortcut(path);
            using (var key = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                key.SetValue("DisplayName", Name);
                key.SetValue("DisplayVersion", BuildInfo.Version);
                key.SetValue("DisplayIcon", Exe);
                key.SetValue("Publisher", "QrioDine");
                key.SetValue("InstallLocation", Target);
                key.SetValue("UninstallString", "\"" + Uninstaller + "\" /uninstall");
                key.SetValue("QuietUninstallString", "\"" + Uninstaller + "\" /uninstall /quiet");
                key.SetValue("NoModify", 1);
                key.SetValue("NoRepair", 1);
            }
        }

        public static void Launch()
        {
            Process.Start(new ProcessStartInfo(Exe) { WorkingDirectory = Target });
        }

        static int Uninstall(bool isQuiet, bool isMoved)
        {
            if (!isMoved)
            {
                if (!isQuiet && Tell("Remove " + Name + " from this computer?\n\nAll menus, orders and reports stay safe " +
                    "with QrioDine.", MessageBoxIcon.Question, MessageBoxButtons.YesNo) != DialogResult.Yes) return 0;
                // A running program cannot delete itself, so a copy does the work.
                var copy = Path.Combine(Path.GetTempPath(), Name + "-Uninstall.exe");
                File.Copy(Assembly.GetExecutingAssembly().Location, copy, true);
                Process.Start(copy, "/uninstall /moved" + (isQuiet ? " /quiet" : ""));
                return 0;
            }

            CloseRunning();
            foreach (var path in Shortcuts) File.Delete(path);
            // Only what the installer put there, one by one. The licence of this computer is kept in
            // another folder, so installing again needs no second place on the licence.
            var files = Assembly.GetExecutingAssembly().GetManifestResourceNames()
                .Where(n => n.StartsWith(Prefix))
                .Select(n => Path.Combine(Target, n.Substring(Prefix.Length)))
                .Concat(new[] { Uninstaller });
            foreach (var path in files) DeleteWhenFree(path);
            if (Directory.Exists(Target) && !Directory.EnumerateFileSystemEntries(Target).Any())
                Directory.Delete(Target);
            Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
            if (!isQuiet) Tell(Name + " is removed.", MessageBoxIcon.Information);
            return 0;
        }

        /// <summary>The uninstaller that started us may need a moment to end.</summary>
        static void DeleteWhenFree(string path)
        {
            for (var attempt = 0; ; attempt++)
            {
                try { File.Delete(path); return; }
                catch (DirectoryNotFoundException) { return; }
                catch (UnauthorizedAccessException) { if (attempt == 20) throw; }
                catch (IOException) { if (attempt == 20) throw; }
                System.Threading.Thread.Sleep(250);
            }
        }

        /// <summary>Asks an open QrioDine of this installation to close, as its X button would.</summary>
        static void CloseRunning()
        {
            foreach (var process in Process.GetProcessesByName(Name))
            {
                using (process)
                {
                    string path;
                    try { path = process.MainModule.FileName; }
                    catch (System.ComponentModel.Win32Exception) { continue; } // another user's
                    catch (InvalidOperationException) { continue; } // just ended
                    if (!string.Equals(path, Exe, StringComparison.OrdinalIgnoreCase)) continue;
                    process.CloseMainWindow();
                    if (!process.WaitForExit(10000))
                        throw new IOException(Name + " is open. Close it and try again.");
                }
            }
        }

        static void MakeShortcut(string path)
        {
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            var link = shell.CreateShortcut(path);
            link.TargetPath = Exe;
            link.WorkingDirectory = Target;
            link.Description = BuildInfo.IsAdmin ? "QrioDine platform admin" : "QrioDine restaurant software";
            link.Save();
        }
    }

    sealed class SetupWindow : Form
    {
        static Image LargeLogo()
        {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("logo"))
            using (var icon = new Icon(stream, 128, 128))
                return icon.ToBitmap();
        }

        public SetupWindow()
        {
            var navy = Color.FromArgb(8, 22, 32);
            Text = BuildInfo.Name + " Setup";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = navy;
            ForeColor = Color.White;
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(460, 300);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;

            var logo = new PictureBox
            {
                Image = LargeLogo(),
                SizeMode = PictureBoxSizeMode.Zoom,
                Bounds = new Rectangle(198, 28, 64, 64),
            };
            var title = new Label
            {
                Text = "Install " + BuildInfo.Name,
                Font = new Font("Segoe UI Semibold", 16f),
                TextAlign = ContentAlignment.MiddleCenter,
                Bounds = new Rectangle(20, 102, 420, 36),
            };
            var text = new Label
            {
                Text = BuildInfo.IsAdmin
                    ? "For the QrioDine team: restaurants, plans and licence keys. No licence key needed."
                    : "The restaurant software for orders, kitchen, menu and tables. Keep your licence key ready.",
                Font = new Font("Segoe UI", 10f),
                TextAlign = ContentAlignment.TopCenter,
                Bounds = new Rectangle(50, 144, 360, 48),
            };
            var button = new Button
            {
                Text = "Install",
                Font = new Font("Segoe UI Semibold", 11f),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(0, 194, 184),
                ForeColor = navy,
                Bounds = new Rectangle(130, 216, 200, 46),
            };
            button.FlatAppearance.BorderSize = 0;
            var isInstalled = false;
            button.Click += delegate
            {
                if (isInstalled)
                {
                    Setup.Launch();
                    Close();
                    return;
                }
                button.Enabled = false;
                button.Text = "Installing…";
                Refresh();
                try
                {
                    Setup.Install();
                    isInstalled = true;
                    title.Text = BuildInfo.Name + " is installed";
                    text.Text = "You also find it on the desktop and in the Start menu.";
                    button.Text = "Open " + BuildInfo.Name;
                }
                catch (Exception error)
                {
                    text.Text = error.Message;
                    button.Text = "Try again";
                }
                button.Enabled = true;
            };
            AcceptButton = button;
            Controls.AddRange(new Control[] { logo, title, text, button });
        }
    }
}
