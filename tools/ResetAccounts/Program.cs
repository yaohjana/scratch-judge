using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using ScratchJudge.Services;

if (args.Any(a => a is "--help" or "-h" or "/?"))
{
    PrintHelp();
    return 0;
}

var dbPath = FindDatabasePath(args);
if (!IsLocalFilePath(dbPath))
{
    Console.WriteLine("此程式只處理這台電腦上的資料庫，不能指向網路磁碟或其他電腦。");
    Console.WriteLine(dbPath);
    return 1;
}

if (!File.Exists(dbPath))
{
    Console.WriteLine("這台電腦上還沒有帳號資料庫，不需要清空。");
    Console.WriteLine(dbPath);
    Console.WriteLine("請啟動伺服器，用這台電腦的瀏覽器開啟 http://127.0.0.1:8080/ ，系統會詢問管理員帳號與密碼。");
    return 0;
}

DatabaseService db;
try
{
    var config = new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ServerSettings:DatabaseFile"] = dbPath,
            ["Auth:Secret"] = "reset-accounts-local-only"
        })
        .Build();
    db = new DatabaseService(config, new AuthService(config), new ScratchSb3Builder(), new ScratchJudgeEngine());
}
catch (Exception ex)
{
    Console.WriteLine("無法開啟資料庫。請先關閉正在執行的 ScratchJudge，再執行一次。");
    Console.WriteLine(ex.Message);
    return 1;
}

var users = db.CountUsers();
Console.WriteLine("ResetAccounts 只在這台電腦作用，沒有網路功能。");
Console.WriteLine($"資料庫：{dbPath}");
if (users == 0)
{
    Console.WriteLine("帳號已經是空的。請啟動伺服器，用這台電腦的瀏覽器開啟 http://127.0.0.1:8080/ 建立管理員。");
    return 0;
}

Console.WriteLine($"將刪除 {users} 個帳號與密碼，以及這些帳號的評測紀錄。題目會保留。");
if (!args.Contains("--yes"))
{
    Console.Write("輸入 RESET 後按 Enter 才會執行：");
    var line = Console.ReadLine();
    if (!string.Equals(line?.Trim(), "RESET", StringComparison.Ordinal))
    {
        Console.WriteLine("已取消，帳號沒有變動。");
        return 1;
    }
}

try
{
    var cleared = db.ClearAccounts();
    Console.WriteLine($"已清空 {cleared.UsersRemoved} 個帳號、{cleared.SubmissionsRemoved} 筆評測紀錄。{cleared.ProblemsKept} 題題目仍在。");
    Console.WriteLine("請啟動伺服器，用這台電腦的瀏覽器開啟 http://127.0.0.1:8080/ ，系統會詢問管理員帳號與密碼。");
    return 0;
}
catch (SqliteException ex)
{
    Console.WriteLine("無法寫入資料庫。請先關閉正在執行的 ScratchJudge，再執行一次。");
    Console.WriteLine(ex.Message);
    return 1;
}

static string FindDatabasePath(string[] args)
{
    var explicitPath = args.FirstOrDefault(a => !a.StartsWith('-'));
    if (!string.IsNullOrWhiteSpace(explicitPath))
        return Path.GetFullPath(explicitPath);

    // 包裝後的資料夾同時放了 ResetAccounts.exe 與 ScratchJudge.exe。
    // 只處理這個資料夾裡的資料庫，避免往上找到開發用的專案。
    if (File.Exists(Path.Combine(AppContext.BaseDirectory, "ScratchJudge.exe"))
        && !File.Exists(Path.Combine(AppContext.BaseDirectory, "ScratchJudge.csproj")))
    {
        return Path.Combine(AppContext.BaseDirectory, "scratch_judge.db");
    }

    var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
    for (var i = 0; i < 8 && dir != null; i++)
    {
        if (File.Exists(Path.Combine(dir.FullName, "ScratchJudge.csproj")))
            return Path.Combine(dir.FullName, "scratch_judge.db");
        dir = dir.Parent;
    }

    dir = new DirectoryInfo(AppContext.BaseDirectory);
    for (var i = 0; i < 8 && dir != null; i++)
    {
        if (File.Exists(Path.Combine(dir.FullName, "ScratchJudge.csproj")))
            return Path.Combine(dir.FullName, "scratch_judge.db");
        dir = dir.Parent;
    }

    return Path.Combine(AppContext.BaseDirectory, "scratch_judge.db");
}

static bool IsLocalFilePath(string fullPath)
{
    if (fullPath.StartsWith(@"\\", StringComparison.Ordinal) || fullPath.StartsWith("//", StringComparison.Ordinal))
        return false;
    var root = Path.GetPathRoot(fullPath);
    if (string.IsNullOrEmpty(root)) return false;
    try
    {
        var drive = new DriveInfo(root);
        return drive.DriveType is DriveType.Fixed or DriveType.Removable;
    }
    catch
    {
        return false;
    }
}

static void PrintHelp()
{
    Console.WriteLine("""
        ResetAccounts — 只在這台電腦清空 Scratch 評測系統的帳號與密碼

        用法：
          dotnet run --project tools/ResetAccounts
          dotnet run --project tools/ResetAccounts -- --yes
          ResetAccounts.exe D:\路徑\scratch_judge.db

        會刪除所有帳號、密碼與評測紀錄。題目保留。
        此程式沒有網路功能，不能從其他電腦呼叫。
        執行後請啟動伺服器，並在這台電腦的瀏覽器開啟 http://127.0.0.1:8080/ 建立管理員。
        """);
}
