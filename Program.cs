using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Features;
using ScratchJudge;
using ScratchJudge.Models;
using ScratchJudge.Services;

if (!ServerSingleInstance.TryAcquire())
{
    ServerStatusForm.AlertAlreadyRunning();
    return;
}

var serverWindow = ServerStatusForm.Open();
try
{
var builder = WebApplication.CreateBuilder(args);

// Configure default port 8080 unless explicitly overridden by --urls or ASPNETCORE_URLS
var envUrls = Environment.GetEnvironmentVariable("ASPNETCORE_URLS");
var hasCliUrls = args.Any(a => a.StartsWith("--urls", StringComparison.OrdinalIgnoreCase));
var defaultPort = builder.Configuration.GetValue<int?>("ServerSettings:DefaultPort") ?? 8080;

if (string.IsNullOrWhiteSpace(envUrls) && !hasCliUrls)
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{defaultPort}");
}
serverWindow.SetStarting(defaultPort);

builder.Services.Configure<FormOptions>(opt =>
{
    opt.MultipartBodyLengthLimit = 32 * 1024 * 1024; // 32 MB max .sb3 upload
});

builder.Services.AddSingleton<AuthService>();
builder.Services.AddSingleton<ScratchSb3Builder>();
builder.Services.AddSingleton<ScratchJudgeEngine>();
builder.Services.AddSingleton<DatabaseService>();

var app = builder.Build();
serverWindow.Attach(app);
if (serverWindow.StopRequested)
{
    serverWindow.ForceClose();
    return;
}

// Force initialize DB & seed data on startup
var dbInit = app.Services.GetRequiredService<DatabaseService>();

app.UseDefaultFiles();
app.UseStaticFiles();

// Helper to return 403 Forbidden without requiring ASP.NET Auth scheme registration
IResult Forbidden(string msg = "權限不足，禁止執行此操作。") =>
    Results.Json(new { error = msg }, statusCode: 403);

// Helper to resolve current user from Bearer token or cookie
User? GetCurrentUser(HttpContext ctx, AuthService auth, DatabaseService db)
{
    string? token = null;
    var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault();
    if (!string.IsNullOrEmpty(authHeader) && authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
    {
        token = authHeader["Bearer ".Length..].Trim();
    }
    else if (ctx.Request.Cookies.TryGetValue("sq_token", out var cookieToken))
    {
        token = cookieToken;
    }

    var payload = auth.ValidateToken(token);
    if (payload == null) return null;
    var user = db.GetUserById(payload.UserId);
    if (user == null || !user.IsActive) return null;
    return user;
}

static bool IsLocalSetupRequest(HttpContext ctx) => LocalSetup.IsLoopback(ctx.Connection.RemoteIpAddress);

// ==================== FIRST-RUN ADMIN (LOOPBACK ONLY) ====================
app.MapGet("/api/setup/status", (HttpContext ctx, DatabaseService db) =>
{
    var needsSetup = db.CountUsers() == 0;
    var localSetup = needsSetup && IsLocalSetupRequest(ctx);
    var port = ctx.Request.Host.Port ?? ResolveActivePort();
    var message = needsSetup && !localSetup
        ? $"系統還沒有管理員。請到伺服器這台電腦開啟 http://127.0.0.1:{port}/ 建立帳號。其他電腦無法代替建立。"
        : "";
    return Results.Ok(new { needsSetup, localSetup, message });
});

app.MapPost("/api/setup/admin", (SetupAdminRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    if (!IsLocalSetupRequest(ctx))
    {
        return Results.Json(new { error = "初次管理員只能在伺服器本機建立。請在這台電腦開啟 127.0.0.1。" }, statusCode: 403);
    }

    var result = db.CreateFirstAdmin(req.Username, req.DisplayName, req.Password);
    if (!result.Success || result.User == null)
        return Results.BadRequest(new { error = result.Error ?? "無法建立管理員。" });

    var token = auth.CreateToken(result.User);
    ctx.Response.Cookies.Append("sq_token", token, new CookieOptions
    {
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,
        Expires = DateTimeOffset.UtcNow.AddDays(7)
    });
    return Results.Ok(new { token, user = result.User });
});

// ==================== AUTH ENDPOINTS ====================
app.MapPost("/api/auth/login", (LoginRequest req, AuthService auth, DatabaseService db, HttpContext ctx) =>
{
    var user = db.GetUserByUsername(req.Username ?? "");
    if (user == null || !auth.VerifyPassword(req.Password ?? "", user.PasswordHash))
    {
        return Results.Json(new { error = "帳號或密碼錯誤，請再試一次。" }, statusCode: 401);
    }
    if (!user.IsActive)
    {
        return Results.Json(new { error = "此帳號已被停用，請洽詢老師或管理員。" }, statusCode: 403);
    }

    var token = auth.CreateToken(user);
    ctx.Response.Cookies.Append("sq_token", token, new CookieOptions
    {
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,
        Expires = DateTimeOffset.UtcNow.AddDays(7)
    });

    return Results.Ok(new { token, user });
});

app.MapPost("/api/auth/logout", (HttpContext ctx) =>
{
    ctx.Response.Cookies.Delete("sq_token");
    return Results.Ok(new { ok = true });
});

app.MapPost("/api/auth/change-password", (ChangePasswordRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    var result = db.ChangeOwnPassword(actor.Id, req.CurrentPassword, req.NewPassword);
    return result.Success ? Results.Ok(new { ok = true }) : Results.BadRequest(new { error = result.Error });
});

app.MapGet("/api/auth/me", (HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var user = GetCurrentUser(ctx, auth, db);
    return user == null ? Results.Unauthorized() : Results.Ok(user);
});

List<string> GetLanUrls(int port)
{
    var urls = new List<string>();
    try
    {
        foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
            foreach (var addr in ni.GetIPProperties().UnicastAddresses)
            {
                if (addr.Address.AddressFamily == AddressFamily.InterNetwork)
                {
                    var suffix = port == 80 ? "/" : $":{port}/";
                    urls.Add($"http://{addr.Address}{suffix}");
                }
            }
        }
    }
    catch { }
    return urls;
}

int ResolveActivePort()
{
    var firstUrl = app.Urls.FirstOrDefault();
    if (!string.IsNullOrEmpty(firstUrl) && Uri.TryCreate(firstUrl.Replace("0.0.0.0", "127.0.0.1").Replace("*", "127.0.0.1"), UriKind.Absolute, out var uri))
    {
        return uri.Port;
    }
    return defaultPort;
}

// ==================== SYSTEM SETTINGS ENDPOINTS ====================
app.MapGet("/api/settings", (DatabaseService db) =>
{
    var activePort = ResolveActivePort();
    return Results.Ok(db.GetSystemSettings(activePort, GetLanUrls(activePort)));
});

app.MapPut("/api/admin/settings", (UpdateSystemSettingsRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("僅系統管理員可修改網站名稱與連線 Port 設定。");

    var activePort = ResolveActivePort();
    var res = db.UpdateSystemSettings(req.SiteName, req.Port, activePort, GetLanUrls);
    return res.Success ? Results.Ok(res.Settings) : Results.BadRequest(new { error = res.Error });
});

// ==================== OVERVIEW & LEADERBOARD ====================
app.MapGet("/api/stats/overview", (DatabaseService db) =>
{
    var allUsers = db.ListUsers();
    var problems = db.ListProblems(null);
    var subs = db.ListSubmissions(limit: 500);
    var acCount = subs.Count(s => s.Verdict == "AC");
    var activePort = ResolveActivePort();
    var sysSettings = db.GetSystemSettings(activePort, GetLanUrls(activePort));
    return Results.Ok(new
    {
        siteName = sysSettings.SiteName,
        port = sysSettings.Port,
        totalStudents = allUsers.Count(u => u.Role == UserRoles.Student),
        totalTeachers = allUsers.Count(u => u.Role == UserRoles.Teacher),
        totalProblems = problems.Count,
        totalSubmissions = subs.Count,
        acRate = subs.Count > 0 ? Math.Round(acCount * 100.0 / subs.Count, 1) : 0,
        classes = db.ListDistinctClasses()
    });
});

app.MapGet("/api/classes", (HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor?.Role == UserRoles.Teacher)
        return Results.Ok(db.ListManagedClassNames(actor.Id));
    return Results.Ok(db.ListClassNames());
});

app.MapGet("/api/classes/details", (HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("只有管理員可以管理班級清單。");
    return Results.Ok(db.ListClassDetails());
});

app.MapPost("/api/classes", (CreateClassRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();
    var result = db.CreateClass(req.Name, actor.Id, actor.Role == UserRoles.Teacher);
    return result.Success ? Results.Ok(new { name = (req.Name ?? "").Trim() }) : Results.BadRequest(new { error = result.Error });
});

app.MapPut("/api/classes", (RenameClassRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("只有管理員可以重新命名班級。");
    var result = db.RenameClass(req.OldName, req.NewName);
    return result.Success ? Results.Ok(new { ok = true }) : Results.BadRequest(new { error = result.Error });
});

app.MapDelete("/api/classes", (string name, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("只有管理員可以刪除班級。");
    var result = db.DeleteClass(name);
    return result.Success ? Results.Ok(new { ok = true }) : Results.BadRequest(new { error = result.Error });
});

app.MapGet("/api/leaderboard", (string? className, DatabaseService db) =>
{
    var ranked = db.GetLeaderboard(className);
    return Results.Ok(ranked);
});

IResult? RejectUnmanagedClass(User actor, string? className, DatabaseService db)
{
    if (actor.Role != UserRoles.Teacher) return null;
    if (string.IsNullOrWhiteSpace(className) || !db.ManagesClass(actor.Id, className))
        return Forbidden("你沒有管理這個班級。");
    return null;
}

// ==================== USER MANAGEMENT (3-TIER RBAC) ====================
app.MapGet("/api/users", (string? role, string? className, string? search, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();

    if (actor.Role == UserRoles.Teacher)
    {
        var mine = db.ListManagedClassNames(actor.Id);
        if (!string.IsNullOrWhiteSpace(className))
        {
            var denied = RejectUnmanagedClass(actor, className, db);
            if (denied != null) return denied;
            return Results.Ok(db.ListUsers(UserRoles.Student, className, search));
        }
        return Results.Ok(db.ListUsers(UserRoles.Student, null, search, mine));
    }

    var users = db.ListUsers(role, className, search);
    return Results.Ok(users);
});

app.MapPost("/api/users", (CreateUserRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();

    var targetRole = string.IsNullOrWhiteSpace(req.Role) ? UserRoles.Student : req.Role;
    if (targetRole != UserRoles.Admin && targetRole != UserRoles.Teacher && targetRole != UserRoles.Student)
        return Results.BadRequest(new { error = "無效的角色類型。" });

    if (actor.Role == UserRoles.Teacher && targetRole != UserRoles.Student)
        return Results.Json(new { error = "教師權限僅能新增學生帳號，無法新增教師或管理員帳號。" }, statusCode: 403);

    if (targetRole == UserRoles.Student)
    {
        var denied = RejectUnmanagedClass(actor, req.ClassName, db);
        if (denied != null) return denied;
        var quotaError = db.ExplainQuotaBlock(req.ClassName ?? "", 1, actor.Role != UserRoles.Admin);
        if (quotaError != null) return Results.BadRequest(new { error = quotaError });
    }

    var res = db.CreateUser(req with { Role = targetRole }, actor.Id);
    return res.Success ? Results.Ok(res.User) : Results.BadRequest(new { error = res.Error });
});

app.MapPut("/api/users/{id:int}", (int id, UpdateUserRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();

    var target = db.GetUserById(id);
    if (target == null) return Results.NotFound(new { error = "找不到指定帳號。" });

    var update = req;
    if (actor.Role == UserRoles.Teacher)
    {
        if (target.Role != UserRoles.Student)
            return Results.Json(new { error = "教師僅能修改學生帳號資料。" }, statusCode: 403);
        var denied = RejectUnmanagedClass(actor, target.ClassName, db);
        if (denied != null) return denied;
        var nextClass = req.ClassName ?? target.ClassName;
        denied = RejectUnmanagedClass(actor, nextClass, db);
        if (denied != null) return denied;
        update = req with { Role = UserRoles.Student, UpdateQuota = false, ManagedClasses = null };
    }

    var removesAdmin = target.Role == UserRoles.Admin && target.IsActive && (
        update.IsActive == false ||
        (!string.IsNullOrWhiteSpace(update.Role) && update.Role != UserRoles.Admin));
    if (removesAdmin && db.CountActiveAdmins() <= 1)
        return Results.BadRequest(new { error = "系統至少要保留一位啟用中的管理員。" });

    if (target.Role == UserRoles.Student && update.ClassName != null
        && !string.Equals(update.ClassName.Trim(), target.ClassName, StringComparison.Ordinal))
    {
        if (!db.ClassExists(update.ClassName.Trim()))
            return Results.BadRequest(new { error = "請先建立班級。" });
        var moveError = actor.Role == UserRoles.Admin
            ? null
            : db.ExplainMoveQuota(target.ClassName, update.ClassName.Trim());
        if (moveError != null) return Results.BadRequest(new { error = moveError });
    }

    var res = db.UpdateUser(id, update);
    if (!res.Success) return Results.BadRequest(new { error = res.Error });

    if (actor.Role == UserRoles.Admin && target.Role == UserRoles.Teacher)
    {
        var stillTeacher = string.IsNullOrWhiteSpace(update.Role) || update.Role == UserRoles.Teacher;
        var assigned = stillTeacher
            ? update.ManagedClasses == null ? (true, null) : db.SetManagedClasses(id, update.ManagedClasses)
            : db.SetManagedClasses(id, []);
        if (!assigned.Item1) return Results.BadRequest(new { error = assigned.Item2 });
    }

    return Results.Ok(db.GetUserById(id));
});

app.MapDelete("/api/users/{id:int}", (int id, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();
    if (actor.Id == id) return Results.BadRequest(new { error = "無法刪除目前登入中的自己帳號。" });

    var target = db.GetUserById(id);
    if (target == null) return Results.NotFound(new { error = "找不到指定帳號。" });
    if (db.IsLastActiveAdmin(target))
        return Results.BadRequest(new { error = "系統至少要保留一位啟用中的管理員。" });

    if (actor.Role == UserRoles.Teacher)
    {
        if (target.Role != UserRoles.Student)
            return Results.Json(new { error = "教師僅能刪除學生帳號。" }, statusCode: 403);
        var denied = RejectUnmanagedClass(actor, target.ClassName, db);
        if (denied != null) return denied;
    }

    db.DeleteUser(id);
    return Results.Ok(new { ok = true });
});

app.MapPost("/api/users/batch-delete", (BatchDeleteUsersRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();

    int deleted = 0;
    foreach (var uid in req.UserIds ?? new List<int>())
    {
        if (uid == actor.Id) continue;
        var target = db.GetUserById(uid);
        if (target == null) continue;
        if (db.IsLastActiveAdmin(target)) continue;
        if (actor.Role == UserRoles.Teacher)
        {
            if (target.Role != UserRoles.Student || !db.ManagesClass(actor.Id, target.ClassName)) continue;
        }
        if (db.DeleteUser(uid)) deleted++;
    }
    return Results.Ok(new { deleted });
});

app.MapPost("/api/users/batch-range", (BatchSeatRangeRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();

    if (string.IsNullOrWhiteSpace(req.ClassName) || string.IsNullOrWhiteSpace(req.UsernamePrefix))
        return Results.BadRequest(new { error = "班級名稱與帳號前綴不可空白。" });
    if (req.StartSeat < 1 || req.EndSeat < req.StartSeat || (req.EndSeat - req.StartSeat) > 100)
        return Results.BadRequest(new { error = "座號範圍不合理（單次最多建立 100 位學生）。" });

    var (created, skipped, error) = db.BatchCreateStudentsBySeatRange(req, actor);
    if (error != null) return Results.BadRequest(new { error });
    return Results.Ok(new { createdCount = created.Count, skippedCount = skipped.Count, created, skipped });
});

app.MapPost("/api/users/batch-csv", (BatchCsvRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();

    if (string.IsNullOrWhiteSpace(req.ClassName) || req.Students == null || req.Students.Count == 0)
        return Results.BadRequest(new { error = "請填寫班級名稱並輸入至少一筆學生資料。" });

    var (created, skipped, error) = db.BatchCreateStudentsByCsv(req, actor);
    if (error != null) return Results.BadRequest(new { error });
    return Results.Ok(new { createdCount = created.Count, skippedCount = skipped.Count, created, skipped });
});

app.MapGet("/api/teacher/matrix", (string? className, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role == UserRoles.Student) return Forbidden();
    if (actor.Role == UserRoles.Teacher)
    {
        var mine = db.ListManagedClassNames(actor.Id);
        if (!string.IsNullOrWhiteSpace(className))
        {
            var denied = RejectUnmanagedClass(actor, className, db);
            if (denied != null) return denied;
            return Results.Ok(db.GetClassProgressMatrix(className));
        }
        return Results.Ok(db.GetClassProgressMatrix(null, mine));
    }

    return Results.Ok(db.GetClassProgressMatrix(className));
});

// ==================== PROBLEMS ENDPOINTS ====================
app.MapGet("/api/problems", (string? difficulty, bool? all, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    bool includeInactive = (all == true) && actor?.Role == UserRoles.Admin;
    return Results.Ok(db.ListProblems(actor?.Id, difficulty, includeInactive));
});

app.MapGet("/api/problems/{id:int}", (int id, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var p = db.GetProblemById(id);
    if (p == null) return Results.NotFound();
    return Results.Ok(p);
});

app.MapGet("/api/problems/{id:int}/starter.sb3", (int id, DatabaseService db, ScratchSb3Builder builder) =>
{
    var p = db.GetProblemById(id);
    if (p == null) return Results.NotFound();
    var json = builder.BuildStarterProjectJson(p.Code);
    var sb3 = builder.PackageProjectJsonToSb3(json);
    return Results.File(sb3, "application/x.scratch.sb3", $"{p.Code}_Starter.sb3");
});

app.MapPost("/api/studio/download-sb3", (StudioSubmitRequest req, DatabaseService db, ScratchSb3Builder builder) =>
{
    var p = db.GetProblemById(req.ProblemId);
    if (p == null) return Results.NotFound(new { error = "找不到題目。" });

    string projectJson = req.Mode switch
    {
        "sample_ac" or "sample_wa" or "sample_pe" => builder.BuildReferenceSolutionJson(p.Code, req.Mode, p.StarterConfigJson),
        _ => builder.BuildCustomStepsProjectJson(req.Steps ?? new List<StudioBlockStep>())
    };
    var sb3 = builder.PackageProjectJsonToSb3(projectJson);
    var fname = string.IsNullOrWhiteSpace(req.FileName) ? $"{p.Code}_Studio.sb3" : req.FileName;
    return Results.File(sb3, "application/x.scratch.sb3", fname);
});

app.MapPost("/api/problems", (CreateProblemRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("只有管理員可以管理題庫與檢核規則。");

    var res = db.CreateProblem(req);
    return res.Success ? Results.Ok(res.Problem) : Results.BadRequest(new { error = res.Error });
});

app.MapPut("/api/problems/{id:int}", (int id, CreateProblemRequest req, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("只有管理員可以管理題庫與檢核規則。");

    var res = db.UpdateProblem(id, req);
    return res.Success ? Results.Ok(res.Problem) : Results.BadRequest(new { error = res.Error });
});

app.MapDelete("/api/problems/{id:int}", (int id, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();
    if (actor.Role != UserRoles.Admin) return Forbidden("只有管理員可以管理題庫與檢核規則。");

    return db.DeleteProblem(id) ? Results.Ok(new { ok = true }) : Results.NotFound();
});

// ==================== JUDGE & SUBMISSIONS ENDPOINTS ====================
void ApplyAssistScoring(JudgeReport report, int? requestedCap, string? assistTag)
{
    report.RawScore = report.Score;
    var cap = Math.Clamp(requestedCap ?? 100, 50, 100);
    report.ScoreCap = cap;
    report.AssistTag = string.IsNullOrWhiteSpace(assistTag) ? "👑 真功夫零提示" : assistTag.Trim();
    report.Score = (int)Math.Round(report.RawScore * (cap / 100.0));

    if (report.Verdict == "AC")
    {
        report.MasteryRank = report.Score >= 100 ? "S+"
            : report.Score >= 90 ? "S"
            : report.Score >= 80 ? "A"
            : report.Score >= 70 ? "B" : "C";

        report.Summary += report.MasteryRank switch
        {
            "S+" => "（👑 S+ 真功夫零提示！獲得 125% 經驗加成）",
            "S" => $"（🌟 S 級・{report.AssistTag}，獲得 100% 經驗）",
            "A" => $"（🗡️ A 級・{report.AssistTag}，獲得 85% 經驗；不用提示再挑戰可拿 125% XP！）",
            "B" => $"（⚔️ B 級・{report.AssistTag}，獲得 70% 經驗；改以自力通關可衝更高榮譽！）",
            _ => $"（☄️ C 級・{report.AssistTag} 觀摩通關，獲得 40% 經驗；建議重置為真功夫再戰衝 S+！）"
        };
    }
    else
    {
        report.MasteryRank = report.Verdict;
    }
}

app.MapPost("/api/submissions/upload", async (HttpContext ctx, AuthService auth, DatabaseService db, ScratchJudgeEngine judge) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();

    if (!ctx.Request.HasFormContentType)
        return Results.BadRequest(new { error = "請使用表單格式上傳 .sb3 或 project.json 檔案。" });

    var form = await ctx.Request.ReadFormAsync();
    if (!int.TryParse(form["problemId"].FirstOrDefault(), out var problemId))
        return Results.BadRequest(new { error = "缺少 problemId。" });

    var problem = db.GetProblemById(problemId);
    if (problem == null) return Results.NotFound(new { error = "找不到指定關卡。" });

    var file = form.Files.GetFile("file") ?? form.Files.FirstOrDefault();
    if (file == null || file.Length == 0)
        return Results.BadRequest(new { error = "請選擇一個有效的 .sb3 或 project.json 檔案。" });

    int? scoreCap = int.TryParse(form["scoreCap"].FirstOrDefault(), out var parsedCap) ? parsedCap : null;
    var assistTag = form["assistTag"].FirstOrDefault();

    using var ms = new MemoryStream();
    await file.CopyToAsync(ms);
    var bytes = ms.ToArray();

    var spec = JsonSerializer.Deserialize<ProblemJudgeSpec>(problem.JudgeRulesJson) ?? new ProblemJudgeSpec();
    var (report, extractedJson) = judge.Evaluate(bytes, file.FileName, spec);
    ApplyAssistScoring(report, scoreCap, assistTag);
    var sub = db.CreateSubmission(actor.Id, problem.Id, file.FileName, report, extractedJson);

    return Results.Ok(new { submission = sub, report, updatedUser = db.GetUserById(actor.Id) });
});

app.MapPost("/api/submissions/studio", (StudioSubmitRequest req, HttpContext ctx, AuthService auth, DatabaseService db, ScratchSb3Builder builder, ScratchJudgeEngine judge) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();

    var problem = db.GetProblemById(req.ProblemId);
    if (problem == null) return Results.NotFound(new { error = "找不到指定關卡。" });

    string projectJson = req.Mode switch
    {
        "sample_ac" or "sample_wa" or "sample_pe" => builder.BuildReferenceSolutionJson(problem.Code, req.Mode, problem.StarterConfigJson),
        _ => builder.BuildCustomStepsProjectJson(req.Steps ?? new List<StudioBlockStep>())
    };

    var sb3Bytes = builder.PackageProjectJsonToSb3(projectJson);
    var fileName = string.IsNullOrWhiteSpace(req.FileName) ? $"{problem.Code}_StudioBlock.sb3" : req.FileName;
    var spec = JsonSerializer.Deserialize<ProblemJudgeSpec>(problem.JudgeRulesJson) ?? new ProblemJudgeSpec();
    var (report, extractedJson) = judge.Evaluate(sb3Bytes, fileName, spec);
    ApplyAssistScoring(report, req.ScoreCap, req.AssistTag);
    var sub = db.CreateSubmission(actor.Id, problem.Id, fileName, report, extractedJson);

    return Results.Ok(new { submission = sub, report, updatedUser = db.GetUserById(actor.Id) });
});

app.MapGet("/api/submissions", (int? userId, int? problemId, string? className, int? limit, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();

    IReadOnlyList<string>? onlyClasses = null;
    if (actor.Role == UserRoles.Teacher)
    {
        var mine = db.ListManagedClassNames(actor.Id);
        if (!string.IsNullOrWhiteSpace(className))
        {
            var denied = RejectUnmanagedClass(actor, className, db);
            if (denied != null) return denied;
        }
        else onlyClasses = mine;
    }

    var list = db.ListSubmissions(userId, problemId, className, Math.Clamp(limit ?? 60, 1, 200), onlyClasses);
    return Results.Ok(list);
});

app.MapGet("/api/submissions/{id:int}", (int id, HttpContext ctx, AuthService auth, DatabaseService db) =>
{
    var actor = GetCurrentUser(ctx, auth, db);
    if (actor == null) return Results.Unauthorized();

    var sub = db.GetSubmissionById(id);
    if (sub == null) return Results.NotFound();
    if (actor.Role == UserRoles.Teacher && !db.ManagesClass(actor.Id, sub.ClassName))
        return Forbidden("你沒有管理這個班級。");
    var report = JsonSerializer.Deserialize<JudgeReport>(sub.ReportJson);
    return Results.Ok(new { submission = sub, report });
});

app.Lifetime.ApplicationStarted.Register(() =>
{
    var activePort = ResolveActivePort();
    var lanUrls = GetLanUrls(activePort);
    var settings = dbInit.GetSystemSettings(activePort, lanUrls);
    serverWindow.ShowReady(settings.SiteName, $"http://127.0.0.1:{activePort}/", lanUrls, dbInit.CountUsers() == 0);
});

app.Run();
serverWindow.ForceClose();
}
catch (Exception ex)
{
    serverWindow.ShowFailure(ServerStatusForm.Describe(ex));
    serverWindow.WaitUntilClosed();
}
