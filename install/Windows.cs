using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Atelier Home for Obsidian")]
[assembly: AssemblyVersion("1.0.4.0")]

public static class AtelierInstaller {
    static readonly string[] Files = { "main.js", "manifest.json", "styles.css", "LICENSE", "NOTICE" };

    static void RequireFolder(string path) {
        if (!Directory.Exists(path) || (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("Choose a local vault with a regular .obsidian folder. Linked folders are unsupported.");
    }

    public static void Install(string vault) {
        if (String.IsNullOrWhiteSpace(vault) || !Path.IsPathRooted(vault))
            throw new IOException("Choose a vault folder.");
        vault = Path.GetFullPath(vault);
        RequireFolder(vault);
        string config = Path.Combine(vault, ".obsidian");
        RequireFolder(config);
        string plugins = Path.Combine(config, "plugins");
        Directory.CreateDirectory(plugins);
        RequireFolder(plugins);
        string target = Path.Combine(plugins, "atelier-home");
        if (Directory.Exists(target) || File.Exists(target))
            throw new IOException("An atelier-home folder or file already exists. Nothing was replaced.");

        string stage = Path.Combine(plugins, ".atelier-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var created = new List<string>();
        try {
            var assembly = Assembly.GetExecutingAssembly();
            foreach (string name in Files) {
                string path = Path.Combine(stage, name);
                using (var source = assembly.GetManifestResourceStream(name))
                using (var output = File.Open(path, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None))
                using (var sha = SHA256.Create()) {
                    created.Add(path);
                    source.CopyTo(output);
                    output.Position = 0;
                    string hash = BitConverter.ToString(sha.ComputeHash(output)).Replace("-", "").ToLowerInvariant();
                    if (!Array.Exists(assembly.GetCustomAttributes(typeof(AssemblyMetadataAttribute), false), item => ((AssemblyMetadataAttribute)item).Key == name && ((AssemblyMetadataAttribute)item).Value == hash))
                        throw new IOException("Verification failed. Download a fresh installer from the official release.");
                }
            }
            Directory.Move(stage, target);
        } catch {
            foreach (string path in created) File.Delete(path);
            Directory.Delete(stage, false);
            throw;
        }
    }

    public static List<string> Registered(string file) {
        var paths = new List<string>();
        try {
            var root = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
            foreach (var item in ((Dictionary<string, object>)root["vaults"]).Values) {
                var entry = item as Dictionary<string, object>;
                object value;
                if (entry != null && entry.TryGetValue("path", out value) && value is string)
                    paths.Add((string)value);
            }
        } catch (Exception) { /* Missing or unreadable registry. Browse remains available. */ }
        paths.Sort(StringComparer.CurrentCultureIgnoreCase);
        return paths;
    }

    [STAThread]
    static void Main() {
        ShowInstaller(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "obsidian", "obsidian.json"));
    }

    public static void ShowInstaller(string registry) {
        Application.EnableVisualStyles();
        using (var form = new Form()) {
            form.Text = "Atelier Home 1.0.4";
            form.Font = new Font("Segoe UI", 10);
            form.AutoScaleMode = AutoScaleMode.Font;
            form.StartPosition = FormStartPosition.CenterScreen;
            form.FormBorderStyle = FormBorderStyle.FixedDialog;
            form.MaximizeBox = false;
            form.ClientSize = new Size(590, 270);
            form.BackColor = Color.White;
            var title = new Label { Text = "Install Atelier Home", Font = new Font(form.Font.FontFamily, 17, FontStyle.Bold), AutoSize = true, Left = 20, Top = 14 };
            var hint = new Label { Text = "Close Obsidian, then choose your vault folder.", Left = 24, Top = 62, Width = 540 };
            var list = new ComboBox { Left = 24, Top = 94, Width = 430, DropDownStyle = ComboBoxStyle.DropDownList, AccessibleName = "Vault folder", DropDownWidth = 720 };

            foreach (var path in Registered(registry)) list.Items.Add(path);
            var browse = new Button { Text = "Browse...", Left = 465, Top = 91, Width = 100, Height = 32 };
            var details = new Label { Text = "Adds five files to .obsidian\\plugins\\atelier-home in the selected vault.\r\nExisting installs are left alone. Enable the plugin in Obsidian afterward.", Left = 24, Top = 140, Width = 545, Height = 62 };
            var cancel = new Button { Text = "Cancel", Left = 340, Top = 212, Width = 100, Height = 36, DialogResult = DialogResult.Cancel };
            var install = new Button { Text = "Install", Left = 450, Top = 212, Width = 115, Height = 36, Enabled = false, BackColor = Color.FromArgb(30, 85, 68), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
            list.SelectedIndexChanged += delegate { install.Enabled = list.SelectedIndex >= 0; };
            browse.Click += delegate {
                using (var picker = new FolderBrowserDialog { Description = "Select your vault folder (the folder containing .obsidian)", ShowNewFolderButton = false }) {
                    if (picker.ShowDialog(form) != DialogResult.OK) return;
                    if (!list.Items.Contains(picker.SelectedPath)) list.Items.Add(picker.SelectedPath);
                    list.SelectedItem = picker.SelectedPath;
                }
            };
            install.Click += delegate {
                string vault = (string)list.SelectedItem;
                if (MessageBox.Show(form, "Install Atelier Home 1.0.4 in this vault?\r\n\r\n" + vault, form.Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
                try { Install(vault); }
                catch (Exception ex) {
                    MessageBox.Show(form, ex.Message, "Installation stopped", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                MessageBox.Show(form, "Reopen this vault in Obsidian 1.8.0 or later.\r\n\r\nGo to Settings > Community plugins. If you trust the plugin, turn on community plugins and enable Atelier Home.", "Atelier Home installed", MessageBoxButtons.OK, MessageBoxIcon.Information);
                form.Close();
            };
            form.CancelButton = cancel;
            form.Controls.AddRange(new Control[] { title, hint, list, browse, details, cancel, install });
            Application.Run(form);
        }
    }
}
