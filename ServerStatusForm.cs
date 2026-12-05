using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.AspNetCore.Builder;

namespace ScratchJudge;

internal static class ServerSingleInstance
{
    private static Mutex? _mutex;

    public static bool TryAcquire()
    {
        var mutex = new Mutex(false, @"Local\DaQiaoScratchJudge.Server");
        try
        {
            if (!mutex.WaitOne(TimeSpan.Zero))
            {
                mutex.Dispose();
                return false;
            }
        }
        catch (AbandonedMutexException)
        {
            // The previous window exited without releasing the mutex. This process owns it now.
        }

        _mutex = mutex;
        return true;
    }
}

internal sealed class ServerStatusForm : Form
{
    private readonly Label _title;
    private readonly Label _status;
    private readonly TextBox _lanUrls;
    private TextBox _localUrl = null!;
    private readonly Label _note;
    private Button _openButton = null!;
    private readonly Button _stopButton;
    private readonly ManualResetEventSlim _closed = new(false);
    private Action? _stop;
    private volatile bool _stopRequested;
    private bool _failed;
    private bool _allowClose;

    private ServerStatusForm()
    {
        Text = "大橋國中Scratch英雄傳";
        Font = new Font("Microsoft JhengHei UI", 10f);
        BackColor = Color.FromArgb(244, 246, 251);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        MinimizeBox = true;
        ShowInTaskbar = true;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(560, 468);
        Icon = CreateIcon();

        var header = new Panel
        {
            Dock = DockStyle.Top,
            Height = 96,
            BackColor = Color.FromArgb(49, 46, 129)
        };
        _title = new Label
        {
            Text = "大橋國中Scratch英雄傳",
            ForeColor = Color.White,
            Font = new Font(Font.FontFamily, 16f, FontStyle.Bold),
            AutoSize = false,
            Bounds = new Rectangle(24, 18, 510, 34),
            BackColor = Color.Transparent
        };
        _status = new Label
        {
            Text = "正在啟動伺服器…",
            ForeColor = Color.FromArgb(199, 210, 254),
            Font = new Font(Font.FontFamily, 10f),
            AutoSize = false,
            Bounds = new Rectangle(24, 54, 510, 24),
            BackColor = Color.Transparent
        };
        header.Controls.Add(_title);
        header.Controls.Add(_status);

        var body = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 1,
            Padding = new Padding(22, 16, 22, 8),
            BackColor = Color.FromArgb(244, 246, 251)
        };
        body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        body.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));
        body.RowStyles.Add(new RowStyle(SizeType.Absolute, 40));
        body.RowStyles.Add(new RowStyle(SizeType.Absolute, 32));
        body.RowStyles.Add(new RowStyle(SizeType.Absolute, 96));
        body.RowStyles.Add(new RowStyle(SizeType.Percent, 100));

        body.Controls.Add(MakeCaption("這台電腦"), 0, 0);
        body.Controls.Add(MakeUrlRow(), 0, 1);
        body.Controls.Add(MakeCaption("教室裡的電腦"), 0, 2);
        _lanUrls = MakeUrlBox();
        _lanUrls.Multiline = true;
        _lanUrls.ScrollBars = ScrollBars.Vertical;
        _lanUrls.Dock = DockStyle.Fill;
        _lanUrls.Text = "正在取得網址…";
        body.Controls.Add(_lanUrls, 0, 3);

        _note = new Label
        {
            Dock = DockStyle.Fill,
            ForeColor = Color.FromArgb(71, 85, 105),
            Text = "縮小到工作列後，伺服器仍繼續執行。要停止時，關掉這個視窗。",
            AutoSize = false
        };
        body.Controls.Add(_note, 0, 4);

        var footer = new Panel
        {
            Dock = DockStyle.Bottom,
            Height = 84,
            Padding = new Padding(22, 8, 22, 4),
            BackColor = Color.FromArgb(244, 246, 251)
        };
        _stopButton = new Button
        {
            Text = "停止伺服器",
            Dock = DockStyle.Top,
            Height = 36,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.White,
            ForeColor = Color.FromArgb(153, 27, 27),
            Font = new Font(Font.FontFamily, 10f, FontStyle.Bold),
            Cursor = Cursors.Hand
        };
        _stopButton.FlatAppearance.BorderColor = Color.FromArgb(254, 202, 202);
        _stopButton.FlatAppearance.BorderSize = 1;
        _stopButton.Click += (_, _) => Close();
        var credit = new Label
        {
            Text = "Developed by Dennis.Z",
            Dock = DockStyle.Bottom,
            Height = 18,
            TextAlign = ContentAlignment.MiddleRight,
            ForeColor = Color.FromArgb(176, 184, 196),
            Font = new Font("Segoe UI", 8f),
            BackColor = Color.Transparent
        };
        footer.Controls.Add(credit);
        footer.Controls.Add(_stopButton);

        Controls.Add(body);
        Controls.Add(footer);
        Controls.Add(header);
        FormClosed += (_, _) => _closed.Set();
    }

    public bool StopRequested => _stopRequested;

    public static ServerStatusForm Open()
    {
        ServerStatusForm? form = null;
        using var ready = new ManualResetEventSlim(false);
        var thread = new Thread(() =>
        {
            ApplicationConfiguration.Initialize();
            form = new ServerStatusForm();
            form.Shown += (_, _) => ready.Set();
            Application.Run(form);
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Name = "ScratchJudge.Window";
        thread.IsBackground = false;
        thread.Start();
        if (!ready.Wait(TimeSpan.FromSeconds(10)) || form == null)
            throw new InvalidOperationException("伺服器視窗沒有出現。");
        return form;
    }

    public static void AlertAlreadyRunning()
    {
        var thread = new Thread(() =>
        {
            MessageBox.Show(
                "伺服器視窗已經在執行。請從工作列切換到「大橋國中Scratch英雄傳」。",
                "大橋國中Scratch英雄傳",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        thread.Join();
    }

    public void SetStarting(int port)
    {
        Post(() => _status.Text = $"正在啟動伺服器，連接埠 {port}…");
    }

    public void Attach(WebApplication app)
    {
        Post(() =>
        {
            _stop = () => _ = app.StopAsync();
            if (_stopRequested)
                _stop();
        });
    }

    public void ShowReady(string siteName, string localUrl, IReadOnlyList<string> lanUrls, bool needsAdmin)
    {
        Post(() =>
        {
            var name = string.IsNullOrWhiteSpace(siteName) ? "大橋國中Scratch英雄傳" : siteName.Trim();
            Text = name;
            _title.Text = name;
            _status.Text = "伺服器執行中";
            _status.ForeColor = Color.FromArgb(167, 243, 208);
            _localUrl.Text = localUrl;
            _openButton.Enabled = !string.IsNullOrWhiteSpace(localUrl);
            _lanUrls.Text = lanUrls.Count == 0
                ? "這台電腦目前沒有區網位址。"
                : string.Join(Environment.NewLine, lanUrls);
            if (needsAdmin)
            {
                _note.ForeColor = Color.FromArgb(154, 52, 18);
                _note.Text = "還沒有管理員。請按「開啟網頁」，用這台電腦建立帳號密碼。其他電腦不能代替建立。";
            }
            else
            {
                _note.ForeColor = Color.FromArgb(71, 85, 105);
                _note.Text = "學生用上面的教室網址連線。縮小到工作列後，伺服器仍繼續執行。要停止時，關掉這個視窗。";
            }
        });
    }

    public void ShowFailure(string message)
    {
        Post(() =>
        {
            _failed = true;
            _status.Text = "伺服器沒有啟動";
            _status.ForeColor = Color.FromArgb(254, 202, 202);
            _note.ForeColor = Color.FromArgb(153, 27, 27);
            _note.Text = message;
            _openButton.Enabled = false;
            _stopButton.Text = "關閉";
            _stopButton.ForeColor = Color.FromArgb(30, 41, 59);
        });
    }

    public void ForceClose()
    {
        Post(() =>
        {
            _allowClose = true;
            Close();
        });
    }

    public void WaitUntilClosed() => _closed.Wait();

    public static string Describe(Exception ex)
    {
        for (var current = ex; current != null; current = current.InnerException)
        {
            var text = current.Message ?? "";
            if (current.GetType().Name.Contains("AddressInUse", StringComparison.Ordinal)
                || text.Contains("address already in use", StringComparison.OrdinalIgnoreCase)
                || text.Contains("只允許每個通訊端位址", StringComparison.Ordinal))
            {
                return "連接埠已經被占用。請先關掉先前開啟的伺服器，再啟動一次。";
            }
        }

        var message = ex.GetBaseException().Message;
        return string.IsNullOrWhiteSpace(message) ? "伺服器沒有啟動。" : message;
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (_allowClose || _failed)
        {
            base.OnFormClosing(e);
            return;
        }

        var answer = MessageBox.Show(
            this,
            "關掉這個視窗會停止伺服器，教室裡的電腦會連不上。要停止嗎？",
            "停止伺服器",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button2);
        if (answer != DialogResult.Yes)
        {
            e.Cancel = true;
            return;
        }

        _stopRequested = true;
        _status.Text = "正在停止伺服器…";
        _status.ForeColor = Color.FromArgb(199, 210, 254);
        if (_stop == null)
        {
            e.Cancel = true;
            return;
        }

        _allowClose = true;
        _stop();
        base.OnFormClosing(e);
    }

    private Control MakeUrlRow()
    {
        var row = new Panel { Dock = DockStyle.Fill, Margin = new Padding(0) };
        _openButton = new Button
        {
            Text = "開啟網頁",
            Dock = DockStyle.Right,
            Width = 112,
            Enabled = false,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(67, 56, 202),
            ForeColor = Color.White,
            Font = new Font(Font.FontFamily, 10f, FontStyle.Bold),
            Cursor = Cursors.Hand
        };
        _openButton.FlatAppearance.BorderSize = 0;
        _openButton.Click += (_, _) => OpenLocalSite();
        _localUrl = MakeUrlBox();
        _localUrl.Dock = DockStyle.Fill;
        _localUrl.Text = "正在啟動…";
        var gap = new Panel { Dock = DockStyle.Right, Width = 8 };
        row.Controls.Add(_localUrl);
        row.Controls.Add(gap);
        row.Controls.Add(_openButton);
        return row;
    }

    private static TextBox MakeUrlBox()
    {
        return new TextBox
        {
            ReadOnly = true,
            BorderStyle = BorderStyle.FixedSingle,
            BackColor = Color.White,
            Font = new Font("Consolas", 11f),
            Margin = new Padding(0, 4, 0, 4)
        };
    }

    private static Label MakeCaption(string text)
    {
        return new Label
        {
            Text = text,
            Dock = DockStyle.Fill,
            ForeColor = Color.FromArgb(51, 65, 85),
            Font = new Font("Microsoft JhengHei UI", 10f, FontStyle.Bold),
            TextAlign = ContentAlignment.BottomLeft
        };
    }

    private void OpenLocalSite()
    {
        var url = _localUrl.Text.Trim();
        if (!url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !url.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            return;
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    private void Post(Action action)
    {
        if (IsDisposed)
            return;
        if (InvokeRequired)
            BeginInvoke(action);
        else
            action();
    }

    private static Icon CreateIcon()
    {
        using var bitmap = new Bitmap(32, 32);
        using (var graphics = Graphics.FromImage(bitmap))
        {
            graphics.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            graphics.Clear(Color.Transparent);
            using var brush = new SolidBrush(Color.FromArgb(67, 56, 202));
            graphics.FillEllipse(brush, 1, 1, 30, 30);
            using var font = new Font("Georgia", 16f, FontStyle.Bold | FontStyle.Italic);
            using var white = new SolidBrush(Color.White);
            graphics.DrawString("S", font, white, 6f, 4f);
        }

        return Icon.FromHandle(bitmap.GetHicon());
    }
}
