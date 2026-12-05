using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.Sqlite;
using ScratchJudge.Models;

namespace ScratchJudge.Services;

public class DatabaseService
{
    public const string DefaultSiteName = "大橋國中Scratch英雄傳";
    public const int DefaultServerPort = 8080;

    private readonly string _connectionString;
    private readonly string _appSettingsPath;
    private readonly AuthService _authService;
    private readonly ScratchSb3Builder _sb3Builder;
    private readonly ScratchJudgeEngine _judgeEngine;

    public DatabaseService(
        IConfiguration config,
        AuthService authService,
        ScratchSb3Builder sb3Builder,
        ScratchJudgeEngine judgeEngine)
    {
        _authService = authService;
        _sb3Builder = sb3Builder;
        _judgeEngine = judgeEngine;

        var dbFile = config["ServerSettings:DatabaseFile"] ?? "scratch_judge.db";
        var dbPath = Path.IsPathRooted(dbFile)
            ? dbFile
            : Path.Combine(AppContext.BaseDirectory, dbFile);
        var settingsPath = Path.Combine(AppContext.BaseDirectory, "appsettings.json");
        // Prefer working directory if running via dotnet run in project dir
        var cwdPath = Path.Combine(Directory.GetCurrentDirectory(), dbFile);
        if (File.Exists(Path.Combine(Directory.GetCurrentDirectory(), "ScratchJudge.csproj")))
        {
            dbPath = cwdPath;
            settingsPath = Path.Combine(Directory.GetCurrentDirectory(), "appsettings.json");
        }

        _appSettingsPath = settingsPath;
        _connectionString = $"Data Source={dbPath};Pooling=True";
        InitializeDatabase();
    }

    private SqliteConnection OpenConnection()
    {
        var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var pragma = conn.CreateCommand();
        pragma.CommandText = "PRAGMA foreign_keys = ON;";
        pragma.ExecuteNonQuery();
        return conn;
    }

    private void InitializeDatabase()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS Users (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                Username TEXT NOT NULL UNIQUE,
                PasswordHash TEXT NOT NULL,
                DisplayName TEXT NOT NULL,
                Role TEXT NOT NULL,
                ClassName TEXT NOT NULL DEFAULT '',
                SeatNumber INTEGER NULL,
                Xp INTEGER NOT NULL DEFAULT 0,
                SolvedCount INTEGER NOT NULL DEFAULT 0,
                CreatedById INTEGER NULL,
                IsActive INTEGER NOT NULL DEFAULT 1,
                CreatedAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS Problems (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                Code TEXT NOT NULL UNIQUE,
                Title TEXT NOT NULL,
                Difficulty TEXT NOT NULL,
                Category TEXT NOT NULL,
                Story TEXT NOT NULL,
                Description TEXT NOT NULL,
                InputSpec TEXT NOT NULL,
                OutputSpec TEXT NOT NULL,
                HintBlocksJson TEXT NOT NULL,
                StarterConfigJson TEXT NOT NULL,
                JudgeRulesJson TEXT NOT NULL,
                XpReward INTEGER NOT NULL DEFAULT 100,
                OrderIndex INTEGER NOT NULL DEFAULT 1,
                IsActive INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS Submissions (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                UserId INTEGER NOT NULL,
                ProblemId INTEGER NOT NULL,
                FileName TEXT NOT NULL,
                Verdict TEXT NOT NULL,
                Score INTEGER NOT NULL,
                ExecutionTimeMs INTEGER NOT NULL,
                TotalBlocks INTEGER NOT NULL,
                SpriteCount INTEGER NOT NULL,
                ReportJson TEXT NOT NULL,
                ProjectJson TEXT NOT NULL,
                SubmittedAt TEXT NOT NULL,
                FOREIGN KEY (UserId) REFERENCES Users(Id) ON DELETE CASCADE,
                FOREIGN KEY (ProblemId) REFERENCES Problems(Id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS SystemSettings (
                Key TEXT PRIMARY KEY,
                Value TEXT NOT NULL
            );

            INSERT OR IGNORE INTO SystemSettings (Key, Value) VALUES ('SiteName', '大橋國中Scratch英雄傳');
            INSERT OR IGNORE INTO SystemSettings (Key, Value) VALUES ('Port', '8080');

            CREATE INDEX IF NOT EXISTS IX_Submissions_User ON Submissions(UserId);
            CREATE INDEX IF NOT EXISTS IX_Submissions_Problem ON Submissions(ProblemId);
            CREATE INDEX IF NOT EXISTS IX_Users_Role_Class ON Users(Role, ClassName);

            CREATE TABLE IF NOT EXISTS Classes (
                Name TEXT PRIMARY KEY,
                CreatedById INTEGER NULL,
                CreatedAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS TeacherClasses (
                TeacherId INTEGER NOT NULL,
                ClassName TEXT NOT NULL,
                PRIMARY KEY (TeacherId, ClassName),
                FOREIGN KEY (TeacherId) REFERENCES Users(Id) ON DELETE CASCADE
            );
            """;
        cmd.ExecuteNonQuery();

        EnsureUserQuotaColumn(conn);
        EnsureDefaultProblems(conn);
        EnsureClassRegistry(conn);
    }

    private static void EnsureUserQuotaColumn(SqliteConnection conn)
    {
        using var info = conn.CreateCommand();
        info.CommandText = "PRAGMA table_info(Users);";
        using var reader = info.ExecuteReader();
        while (reader.Read())
        {
            if (string.Equals(reader.GetString(1), "StudentQuota", StringComparison.OrdinalIgnoreCase))
                return;
        }
        reader.Close();
        using var alter = conn.CreateCommand();
        alter.CommandText = "ALTER TABLE Users ADD COLUMN StudentQuota INTEGER NULL;";
        alter.ExecuteNonQuery();
    }

    internal void SeedDemoClassroom()
    {
        using (var conn = OpenConnection())
        {
            using var checkCmd = conn.CreateCommand();
            checkCmd.CommandText = "SELECT COUNT(1) FROM Users;";
            if (Convert.ToInt64(checkCmd.ExecuteScalar()) == 0)
            {
                var adminId = InsertSeedUser(conn, "admin", "admin123", "系統管理員", UserRoles.Admin, "教務處", null, null);
                var t1Id = InsertSeedUser(conn, "teacher1", "teacher123", "林冠宏 老師", UserRoles.Teacher, "資訊科", null, adminId);
                InsertSeedUser(conn, "teacher2", "teacher123", "陳怡君 老師", UserRoles.Teacher, "資訊科", null, adminId);

                InsertSeedUser(conn, "s70101", "s70101", "王小明", UserRoles.Student, "701班", 1, t1Id);
                InsertSeedUser(conn, "s70102", "s70102", "李小華", UserRoles.Student, "701班", 2, t1Id);
                InsertSeedUser(conn, "s70103", "s70103", "張美玲", UserRoles.Student, "701班", 3, t1Id);
                InsertSeedUser(conn, "s70104", "s70104", "劉建志", UserRoles.Student, "701班", 4, t1Id);
                InsertSeedUser(conn, "s70105", "s70105", "黃詩涵", UserRoles.Student, "701班", 5, t1Id);

                InsertSeedUser(conn, "s80101", "s80101", "陳冠宇", UserRoles.Student, "801班", 1, t1Id);
                InsertSeedUser(conn, "s80102", "s80102", "林佳穎", UserRoles.Student, "801班", 2, t1Id);
                InsertSeedUser(conn, "s80103", "s80103", "吳宗翰", UserRoles.Student, "801班", 3, t1Id);
            }
        }

        using var subConn = OpenConnection();
        using var subCheck = subConn.CreateCommand();
        subCheck.CommandText = "SELECT COUNT(1) FROM Submissions;";
        if (Convert.ToInt64(subCheck.ExecuteScalar()) == 0)
            SeedSampleSubmissions();

        EnsureClassRegistry();
    }

    internal void EnsureClassRegistry()
    {
        using var conn = OpenConnection();
        EnsureClassRegistry(conn);
    }

    private static void EnsureClassRegistry(SqliteConnection conn)
    {
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT OR IGNORE INTO Classes (Name, CreatedById, CreatedAt)
            SELECT DISTINCT ClassName, NULL, $now
            FROM Users
            WHERE Role = 'Student' AND TRIM(ClassName) != '';

            INSERT OR IGNORE INTO TeacherClasses (TeacherId, ClassName)
            SELECT DISTINCT s.CreatedById, s.ClassName
            FROM Users s
            JOIN Users t ON t.Id = s.CreatedById AND t.Role = 'Teacher'
            WHERE s.Role = 'Student' AND TRIM(s.ClassName) != '';
            """;
        cmd.Parameters.AddWithValue("$now", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
        cmd.ExecuteNonQuery();
    }

    public int CountUsers()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT COUNT(1) FROM Users;";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    public (int UsersRemoved, int SubmissionsRemoved, int ProblemsKept) ClearAccounts()
    {
        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();

        int Scalar(string sql)
        {
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = sql;
            return Convert.ToInt32(cmd.ExecuteScalar());
        }

        void Exec(string sql)
        {
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = sql;
            cmd.ExecuteNonQuery();
        }

        var users = Scalar("SELECT COUNT(1) FROM Users;");
        var submissions = Scalar("SELECT COUNT(1) FROM Submissions;");
        var problems = Scalar("SELECT COUNT(1) FROM Problems;");
        Exec("DELETE FROM Submissions;");
        Exec("DELETE FROM Users;");
        tx.Commit();
        return (users, submissions, problems);
    }

    public (bool Success, string? Error, User? User) CreateFirstAdmin(string? username, string? displayName, string? password)
    {
        var name = (username ?? "").Trim();
        var shown = string.IsNullOrWhiteSpace(displayName) ? "系統管理員" : displayName.Trim();
        var pwd = password ?? "";
        var error = ValidateFirstAdmin(name, shown, pwd);
        if (error != null) return (false, error, null);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO Users (Username, PasswordHash, DisplayName, Role, ClassName, SeatNumber, Xp, SolvedCount, CreatedById, IsActive, CreatedAt)
            SELECT $u, $p, $d, $r, $c, NULL, 0, 0, NULL, 1, $ca
            WHERE (SELECT COUNT(1) FROM Users) = 0;
            """;
        cmd.Parameters.AddWithValue("$u", name);
        cmd.Parameters.AddWithValue("$p", _authService.HashPassword(pwd));
        cmd.Parameters.AddWithValue("$d", shown);
        cmd.Parameters.AddWithValue("$r", UserRoles.Admin);
        cmd.Parameters.AddWithValue("$c", "教務處");
        cmd.Parameters.AddWithValue("$ca", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
        if (cmd.ExecuteNonQuery() == 0)
            return (false, "系統已有帳號，不能再從初次設定建立管理員。", null);

        return (true, null, GetUserByUsername(name));
    }

    private static string? ValidateFirstAdmin(string username, string displayName, string password)
    {
        if (!IsAdminUsername(username))
            return "帳號請用 3 到 32 個英數，並以英文開頭。";
        if (displayName.Length > 40)
            return "顯示名稱請在 40 字以內。";
        if (password.Length < 8 || password.Length > 64)
            return "密碼請設 8 到 64 個字元。";
        if (string.Equals(password, username, StringComparison.OrdinalIgnoreCase))
            return "管理員密碼不能與帳號相同。";
        return null;
    }

    private static bool IsAdminUsername(string value)
    {
        if (value.Length < 3 || value.Length > 32) return false;
        if (!char.IsAsciiLetter(value[0])) return false;
        foreach (var ch in value)
        {
            if (!char.IsAsciiLetterOrDigit(ch) && ch != '_') return false;
        }
        return true;
    }

    private int InsertSeedUser(SqliteConnection conn, string username, string password, string displayName, string role, string className, int? seat, int? createdById)
    {
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO Users (Username, PasswordHash, DisplayName, Role, ClassName, SeatNumber, Xp, SolvedCount, CreatedById, IsActive, CreatedAt)
            VALUES ($u, $p, $d, $r, $c, $s, 0, 0, $cb, 1, $ca);
            SELECT last_insert_rowid();
            """;
        cmd.Parameters.AddWithValue("$u", username);
        cmd.Parameters.AddWithValue("$p", _authService.HashPassword(password));
        cmd.Parameters.AddWithValue("$d", displayName);
        cmd.Parameters.AddWithValue("$r", role);
        cmd.Parameters.AddWithValue("$c", className);
        cmd.Parameters.AddWithValue("$s", (object?)seat ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$cb", (object?)createdById ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$ca", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    private void EnsureDefaultProblems(SqliteConnection conn)
    {
        var problems = BuildDefaultProblems();
        using var tx = conn.BeginTransaction();
        foreach (var p in problems)
        {
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = """
                INSERT INTO Problems (Code, Title, Difficulty, Category, Story, Description, InputSpec, OutputSpec, HintBlocksJson, StarterConfigJson, JudgeRulesJson, XpReward, OrderIndex, IsActive)
                VALUES ($code, $title, $diff, $cat, $story, $desc, $in, $out, $hints, $starter, $rules, $xp, $ord, $act)
                ON CONFLICT(Code) DO UPDATE SET
                    Title = excluded.Title,
                    Difficulty = excluded.Difficulty,
                    Category = excluded.Category,
                    Story = excluded.Story,
                    Description = excluded.Description,
                    InputSpec = excluded.InputSpec,
                    OutputSpec = excluded.OutputSpec,
                    HintBlocksJson = excluded.HintBlocksJson,
                    StarterConfigJson = excluded.StarterConfigJson,
                    JudgeRulesJson = excluded.JudgeRulesJson,
                    XpReward = excluded.XpReward,
                    OrderIndex = excluded.OrderIndex,
                    IsActive = excluded.IsActive;
                """;
            cmd.Parameters.AddWithValue("$code", p.Code);
            cmd.Parameters.AddWithValue("$title", p.Title);
            cmd.Parameters.AddWithValue("$diff", p.Difficulty);
            cmd.Parameters.AddWithValue("$cat", p.Category);
            cmd.Parameters.AddWithValue("$story", p.Story);
            cmd.Parameters.AddWithValue("$desc", p.Description);
            cmd.Parameters.AddWithValue("$in", p.InputSpec);
            cmd.Parameters.AddWithValue("$out", p.OutputSpec);
            cmd.Parameters.AddWithValue("$hints", p.HintBlocksJson);
            cmd.Parameters.AddWithValue("$starter", p.StarterConfigJson);
            cmd.Parameters.AddWithValue("$rules", p.JudgeRulesJson);
            cmd.Parameters.AddWithValue("$xp", p.XpReward);
            cmd.Parameters.AddWithValue("$ord", p.OrderIndex);
            cmd.Parameters.AddWithValue("$act", p.IsActive ? 1 : 0);
            cmd.ExecuteNonQuery();
        }
        tx.Commit();
    }

    private void SeedSampleSubmissions()
    {
        var s1 = GetUserByUsername("s70101");
        var s2 = GetUserByUsername("s70102");
        var s3 = GetUserByUsername("s80101");
        var probs = ListProblems(null);

        void SubmitDemo(User? u, string code, string mode)
        {
            if (u == null) return;
            var p = probs.FirstOrDefault(x => x.Code == code);
            if (p == null) return;
            var json = _sb3Builder.BuildReferenceSolutionJson(code, mode, p.StarterConfigJson);
            var sb3Bytes = _sb3Builder.PackageProjectJsonToSb3(json);
            var spec = JsonSerializer.Deserialize<ProblemJudgeSpec>(p.JudgeRulesJson) ?? new ProblemJudgeSpec();
            var (report, extracted) = _judgeEngine.Evaluate(sb3Bytes, $"{code}_{mode}.sb3", spec);
            CreateSubmission(u.Id, p.Id, $"{code}_demo.sb3", report, extracted);
        }

        SubmitDemo(s1, "B01", "sample_ac");
        SubmitDemo(s1, "B02", "sample_ac");
        SubmitDemo(s1, "E01", "sample_wa");
        SubmitDemo(s2, "B01", "sample_ac");
        SubmitDemo(s2, "B03", "sample_ac");
        SubmitDemo(s3, "B01", "sample_ac");
        SubmitDemo(s3, "E01", "sample_ac");
        SubmitDemo(s3, "I01", "sample_ac");
    }

    // ==================== USER CRUD ====================
    public User? GetUserById(int id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT * FROM Users WHERE Id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        using var r = cmd.ExecuteReader();
        if (!r.Read()) return null;
        var user = MapUser(r);
        r.Close();
        AttachTeacherStats([user]);
        return user;
    }

    public User? GetUserByUsername(string username)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT * FROM Users WHERE LOWER(Username) = LOWER($u);";
        cmd.Parameters.AddWithValue("$u", username.Trim());
        using var r = cmd.ExecuteReader();
        if (!r.Read()) return null;
        var user = MapUser(r);
        r.Close();
        AttachTeacherStats([user]);
        return user;
    }

    public List<User> ListUsers(string? role = null, string? className = null, string? search = null, IReadOnlyList<string>? classNames = null)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        var clauses = new List<string>();
        if (!string.IsNullOrWhiteSpace(role))
        {
            clauses.Add("Role = $role");
            cmd.Parameters.AddWithValue("$role", role);
        }
        if (classNames != null)
        {
            if (classNames.Count == 0) return [];
            var names = new List<string>(classNames.Count);
            for (var i = 0; i < classNames.Count; i++)
            {
                var pname = "$cn" + i;
                names.Add(pname);
                cmd.Parameters.AddWithValue(pname, classNames[i]);
            }
            clauses.Add($"ClassName IN ({string.Join(", ", names)})");
        }
        else if (!string.IsNullOrWhiteSpace(className))
        {
            clauses.Add("ClassName = $cls");
            cmd.Parameters.AddWithValue("$cls", className);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            clauses.Add("(Username LIKE $q OR DisplayName LIKE $q OR ClassName LIKE $q)");
            cmd.Parameters.AddWithValue("$q", $"%{search.Trim()}%");
        }
        var where = clauses.Count > 0 ? "WHERE " + string.Join(" AND ", clauses) : "";
        cmd.CommandText = $"SELECT * FROM Users {where} ORDER BY Role ASC, ClassName ASC, COALESCE(SeatNumber, 9999) ASC, Id ASC;";

        var list = new List<User>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(MapUser(r));
        r.Close();
        AttachTeacherStats(list);
        return list;
    }

    public List<string> ListDistinctClasses()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT DISTINCT ClassName FROM Users WHERE Role = 'Student' AND ClassName != '' ORDER BY ClassName ASC;";
        var list = new List<string>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(r.GetString(0));
        return list;
    }

    public (bool Success, string? Error, User? User) CreateUser(CreateUserRequest req, int? createdById)
    {
        var username = req.Username.Trim();
        if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(req.Password))
            return (false, "帳號與密碼不可為空白。", null);
        var passwordError = PasswordPolicy.Validate(req.Password);
        if (passwordError != null)
            return (false, passwordError, null);
        if (req.Role == UserRoles.Student)
        {
            var className = (req.ClassName ?? "").Trim();
            if (string.IsNullOrWhiteSpace(className))
                return (false, "請選擇班級。", null);
            if (!ClassExists(className))
                return (false, "請先建立班級。", null);
        }

        if (GetUserByUsername(username) != null)
            return (false, $"帳號「{username}」已存在。", null);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO Users (Username, PasswordHash, DisplayName, Role, ClassName, SeatNumber, Xp, SolvedCount, CreatedById, IsActive, CreatedAt)
            VALUES ($u, $p, $d, $r, $c, $s, 0, 0, $cb, $act, $ca);
            SELECT last_insert_rowid();
            """;
        cmd.Parameters.AddWithValue("$u", username);
        cmd.Parameters.AddWithValue("$p", _authService.HashPassword(req.Password));
        cmd.Parameters.AddWithValue("$d", string.IsNullOrWhiteSpace(req.DisplayName) ? username : req.DisplayName.Trim());
        cmd.Parameters.AddWithValue("$r", req.Role);
        cmd.Parameters.AddWithValue("$c", (req.ClassName ?? "").Trim());
        cmd.Parameters.AddWithValue("$s", (object?)req.SeatNumber ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$cb", (object?)createdById ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$act", req.IsActive ? 1 : 0);
        cmd.Parameters.AddWithValue("$ca", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));

        var newId = Convert.ToInt32(cmd.ExecuteScalar());
        return (true, null, GetUserById(newId));
    }

    public (bool Success, string? Error, User? User) UpdateUser(int id, UpdateUserRequest req)
    {
        var existing = GetUserById(id);
        if (existing == null) return (false, "找不到指定帳號。", null);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        var sets = new List<string>();
        if (!string.IsNullOrWhiteSpace(req.DisplayName))
        {
            sets.Add("DisplayName = $d");
            cmd.Parameters.AddWithValue("$d", req.DisplayName.Trim());
        }
        if (!string.IsNullOrWhiteSpace(req.Password))
        {
            var passwordError = PasswordPolicy.Validate(req.Password);
            if (passwordError != null) return (false, passwordError, null);
            sets.Add("PasswordHash = $p");
            cmd.Parameters.AddWithValue("$p", _authService.HashPassword(req.Password));
        }
        if (req.UpdateQuota)
        {
            if (req.StudentQuota is < 0)
                return (false, "學生人數上限不能是負數。", null);
            sets.Add("StudentQuota = $quota");
            cmd.Parameters.AddWithValue("$quota", (object?)req.StudentQuota ?? DBNull.Value);
        }
        if (req.ClassName != null)
        {
            sets.Add("ClassName = $c");
            cmd.Parameters.AddWithValue("$c", req.ClassName.Trim());
        }
        if (req.SeatNumber.HasValue)
        {
            sets.Add("SeatNumber = $s");
            cmd.Parameters.AddWithValue("$s", req.SeatNumber.Value);
        }
        if (req.IsActive.HasValue)
        {
            sets.Add("IsActive = $act");
            cmd.Parameters.AddWithValue("$act", req.IsActive.Value ? 1 : 0);
        }
        if (!string.IsNullOrWhiteSpace(req.Role))
        {
            sets.Add("Role = $r");
            cmd.Parameters.AddWithValue("$r", req.Role);
        }

        if (sets.Count == 0) return (true, null, existing);

        cmd.CommandText = $"UPDATE Users SET {string.Join(", ", sets)} WHERE Id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
        return (true, null, GetUserById(id));
    }

    public bool DeleteUser(int id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM Users WHERE Id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    public (bool Success, string? Error) ChangeOwnPassword(int userId, string? currentPassword, string? newPassword)
    {
        var user = GetUserById(userId);
        if (user == null) return (false, "找不到帳號。");
        if (!_authService.VerifyPassword(currentPassword ?? "", user.PasswordHash))
            return (false, "目前密碼不正確。");
        var passwordError = PasswordPolicy.Validate(newPassword);
        if (passwordError != null) return (false, passwordError);
        if (_authService.VerifyPassword(newPassword ?? "", user.PasswordHash))
            return (false, "新密碼不能與目前密碼相同。");

        var updated = UpdateUser(userId, new UpdateUserRequest(null, newPassword, null, null, null, null));
        return updated.Success ? (true, null) : (false, updated.Error);
    }

    public int CountActiveAdmins()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT COUNT(1) FROM Users WHERE Role = 'Admin' AND IsActive = 1;";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    public bool IsLastActiveAdmin(User user) =>
        user.Role == UserRoles.Admin && user.IsActive && CountActiveAdmins() <= 1;

    public (List<object> Created, List<string> Skipped, string? Error) BatchCreateStudentsBySeatRange(BatchSeatRangeRequest req, User actor)
    {
        var created = new List<object>();
        var skipped = new List<string>();
        var prefix = (req.UsernamePrefix ?? "").Trim();
        var className = (req.ClassName ?? "").Trim();
        var password = (req.CustomPassword ?? "").Trim();
        var gate = ValidateStudentBatch(actor, className, password);
        if (gate != null) return (created, skipped, gate);

        var planned = new List<(string Username, string DisplayName, int Seat)>();
        for (int seat = req.StartSeat; seat <= req.EndSeat; seat++)
        {
            var username = $"{prefix}{seat.ToString("D2")}";
            if (GetUserByUsername(username) != null)
            {
                skipped.Add($"{username}（帳號已存在）");
                continue;
            }
            var namePrefix = string.IsNullOrWhiteSpace(req.NamePrefix) ? className : req.NamePrefix.Trim();
            planned.Add((username, $"{namePrefix} {seat}號", seat));
        }

        var quotaError = ExplainQuotaBlock(className, planned.Count, actor.Role != UserRoles.Admin);
        if (quotaError != null) return ([], [], quotaError);

        foreach (var item in planned)
        {
            var res = CreateUser(new CreateUserRequest(item.Username, password, item.DisplayName, UserRoles.Student, className, item.Seat, true), actor.Id);
            if (res.Success && res.User != null)
                created.Add(new { res.User.Id, res.User.Username, Password = password, res.User.DisplayName, res.User.ClassName, res.User.SeatNumber });
            else
                skipped.Add($"{item.Username}（{res.Error}）");
        }
        return (created, skipped, null);
    }

    public (List<object> Created, List<string> Skipped, string? Error) BatchCreateStudentsByCsv(BatchCsvRequest req, User actor)
    {
        var created = new List<object>();
        var skipped = new List<string>();
        var prefix = (req.UsernamePrefix ?? "").Trim();
        var className = (req.ClassName ?? "").Trim();
        var password = (req.CustomPassword ?? "").Trim();
        var gate = ValidateStudentBatch(actor, className, password);
        if (gate != null) return (created, skipped, gate);

        var planned = new List<(string Username, string DisplayName, int Seat)>();
        int autoSeat = 1;
        foreach (var row in req.Students)
        {
            int seat = row.SeatNumber ?? autoSeat;
            autoSeat = seat + 1;
            var username = !string.IsNullOrWhiteSpace(row.Username) ? row.Username.Trim() : $"{prefix}{seat.ToString("D2")}";
            if (GetUserByUsername(username) != null)
            {
                skipped.Add($"{username}（帳號已存在）");
                continue;
            }
            var displayName = string.IsNullOrWhiteSpace(row.DisplayName) ? $"{className} {seat}號" : row.DisplayName.Trim();
            planned.Add((username, displayName, seat));
        }

        var quotaError = ExplainQuotaBlock(className, planned.Count, actor.Role != UserRoles.Admin);
        if (quotaError != null) return ([], [], quotaError);

        foreach (var item in planned)
        {
            var res = CreateUser(new CreateUserRequest(item.Username, password, item.DisplayName, UserRoles.Student, className, item.Seat, true), actor.Id);
            if (res.Success && res.User != null)
                created.Add(new { res.User.Id, res.User.Username, Password = password, res.User.DisplayName, res.User.ClassName, res.User.SeatNumber });
            else
                skipped.Add($"{item.Username}（{res.Error}）");
        }
        return (created, skipped, null);
    }

    private string? ValidateStudentBatch(User actor, string className, string password)
    {
        if (string.IsNullOrWhiteSpace(className)) return "請選擇班級。";
        if (!ClassExists(className)) return "請先建立班級。";
        if (actor.Role == UserRoles.Teacher && !ManagesClass(actor.Id, className))
            return "你沒有管理這個班級。";
        return PasswordPolicy.Validate(password);
    }

    public List<string> ListClassNames()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT Name FROM Classes ORDER BY Name ASC;";
        var list = new List<string>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(r.GetString(0));
        return list;
    }

    public List<string> ListManagedClassNames(int teacherId)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT ClassName FROM TeacherClasses WHERE TeacherId = $id ORDER BY ClassName ASC;";
        cmd.Parameters.AddWithValue("$id", teacherId);
        var list = new List<string>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(r.GetString(0));
        return list;
    }

    public bool ClassExists(string name)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT COUNT(1) FROM Classes WHERE Name = $n;";
        cmd.Parameters.AddWithValue("$n", name.Trim());
        return Convert.ToInt32(cmd.ExecuteScalar()) > 0;
    }

    public bool ManagesClass(int teacherId, string className)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT COUNT(1) FROM TeacherClasses WHERE TeacherId = $id AND ClassName = $n;";
        cmd.Parameters.AddWithValue("$id", teacherId);
        cmd.Parameters.AddWithValue("$n", className.Trim());
        return Convert.ToInt32(cmd.ExecuteScalar()) > 0;
    }

    public (bool Success, string? Error) CreateClass(string? rawName, int creatorId, bool assignCreator)
    {
        var name = (rawName ?? "").Trim();
        if (name.Length is < 1 or > 30)
            return (false, "班級名稱請在 1 到 30 個字以內。");
        if (ClassExists(name))
        {
            return (false, assignCreator
                ? "這個班級已經存在。請由管理員把你加入這個班。"
                : "這個班級已經存在。");
        }

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        using (var cmd = conn.CreateCommand())
        {
            cmd.Transaction = tx;
            cmd.CommandText = "INSERT INTO Classes (Name, CreatedById, CreatedAt) VALUES ($n, $by, $at);";
            cmd.Parameters.AddWithValue("$n", name);
            cmd.Parameters.AddWithValue("$by", creatorId);
            cmd.Parameters.AddWithValue("$at", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
            cmd.ExecuteNonQuery();
        }
        if (assignCreator)
        {
            using var link = conn.CreateCommand();
            link.Transaction = tx;
            link.CommandText = "INSERT INTO TeacherClasses (TeacherId, ClassName) VALUES ($id, $n);";
            link.Parameters.AddWithValue("$id", creatorId);
            link.Parameters.AddWithValue("$n", name);
            link.ExecuteNonQuery();
        }
        tx.Commit();
        return (true, null);
    }

    public (bool Success, string? Error) RenameClass(string? oldName, string? newName)
    {
        var oldValue = (oldName ?? "").Trim();
        var newValue = (newName ?? "").Trim();
        if (!ClassExists(oldValue)) return (false, "找不到這個班級。");
        if (newValue.Length is < 1 or > 30) return (false, "班級名稱請在 1 到 30 個字以內。");
        if (!string.Equals(oldValue, newValue, StringComparison.Ordinal) && ClassExists(newValue))
            return (false, "這個班級名稱已經有人使用。");

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        void Exec(string sql)
        {
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = sql;
            cmd.Parameters.AddWithValue("$old", oldValue);
            cmd.Parameters.AddWithValue("$new", newValue);
            cmd.ExecuteNonQuery();
        }
        Exec("UPDATE Classes SET Name = $new WHERE Name = $old;");
        Exec("UPDATE Users SET ClassName = $new WHERE Role = 'Student' AND ClassName = $old;");
        Exec("UPDATE TeacherClasses SET ClassName = $new WHERE ClassName = $old;");
        tx.Commit();
        return (true, null);
    }

    public (bool Success, string? Error) DeleteClass(string? rawName)
    {
        var name = (rawName ?? "").Trim();
        if (!ClassExists(name)) return (false, "找不到這個班級。");
        using var conn = OpenConnection();
        using var count = conn.CreateCommand();
        count.CommandText = "SELECT COUNT(1) FROM Users WHERE Role = 'Student' AND ClassName = $n;";
        count.Parameters.AddWithValue("$n", name);
        if (Convert.ToInt32(count.ExecuteScalar()) > 0)
            return (false, "班上還有學生，不能刪除。可以先把學生調到別班，或停用帳號。");

        using var tx = conn.BeginTransaction();
        using (var unlink = conn.CreateCommand())
        {
            unlink.Transaction = tx;
            unlink.CommandText = "DELETE FROM TeacherClasses WHERE ClassName = $n;";
            unlink.Parameters.AddWithValue("$n", name);
            unlink.ExecuteNonQuery();
        }
        using (var drop = conn.CreateCommand())
        {
            drop.Transaction = tx;
            drop.CommandText = "DELETE FROM Classes WHERE Name = $n;";
            drop.Parameters.AddWithValue("$n", name);
            drop.ExecuteNonQuery();
        }
        tx.Commit();
        return (true, null);
    }

    public (bool Success, string? Error) SetManagedClasses(int teacherId, IReadOnlyList<string>? classNames)
    {
        var names = (classNames ?? [])
            .Select(n => (n ?? "").Trim())
            .Where(n => n.Length > 0)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        foreach (var name in names)
        {
            if (!ClassExists(name)) return (false, $"班級「{name}」不存在。");
        }

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        using (var clear = conn.CreateCommand())
        {
            clear.Transaction = tx;
            clear.CommandText = "DELETE FROM TeacherClasses WHERE TeacherId = $id;";
            clear.Parameters.AddWithValue("$id", teacherId);
            clear.ExecuteNonQuery();
        }
        foreach (var name in names)
        {
            using var link = conn.CreateCommand();
            link.Transaction = tx;
            link.CommandText = "INSERT INTO TeacherClasses (TeacherId, ClassName) VALUES ($id, $n);";
            link.Parameters.AddWithValue("$id", teacherId);
            link.Parameters.AddWithValue("$n", name);
            link.ExecuteNonQuery();
        }
        tx.Commit();
        return (true, null);
    }

    public List<ClassDetail> ListClassDetails()
    {
        var details = ListClassNames().Select(name => new ClassDetail { Name = name }).ToList();
        var byName = details.ToDictionary(d => d.Name, StringComparer.Ordinal);
        using var conn = OpenConnection();
        using (var students = conn.CreateCommand())
        {
            students.CommandText = "SELECT ClassName, COUNT(1) FROM Users WHERE Role = 'Student' AND ClassName != '' GROUP BY ClassName;";
            using var r = students.ExecuteReader();
            while (r.Read())
            {
                if (byName.TryGetValue(r.GetString(0), out var detail))
                    detail.StudentCount = r.GetInt32(1);
            }
        }
        using (var teachers = conn.CreateCommand())
        {
            teachers.CommandText = """
                SELECT tc.ClassName, u.DisplayName
                FROM TeacherClasses tc
                JOIN Users u ON u.Id = tc.TeacherId
                ORDER BY u.DisplayName ASC;
                """;
            using var r = teachers.ExecuteReader();
            while (r.Read())
            {
                if (byName.TryGetValue(r.GetString(0), out var detail))
                    detail.TeacherNames.Add(r.GetString(1));
            }
        }
        return details;
    }

    public string? ExplainQuotaBlock(string className, int additional, bool enforce)
    {
        if (!enforce || additional <= 0) return null;
        foreach (var teacher in ListTeachersOfClass(className))
        {
            if (teacher.StudentQuota is not int cap) continue;
            var count = CountManagedStudents(teacher.Id);
            if (count + additional <= cap) continue;
            var room = Math.Max(0, cap - count);
            return $"{teacher.DisplayName} 目前管理 {count} 位學生，上限是 {cap} 人，還能再加 {room} 人。";
        }
        return null;
    }

    public string? ExplainMoveQuota(string sourceClass, string destinationClass)
    {
        if (string.Equals(sourceClass, destinationClass, StringComparison.Ordinal)) return null;
        foreach (var teacher in ListTeachersOfClass(destinationClass))
        {
            if (teacher.StudentQuota is not int cap) continue;
            if (ManagesClass(teacher.Id, sourceClass)) continue;
            var count = CountManagedStudents(teacher.Id);
            if (count + 1 <= cap) continue;
            return $"{teacher.DisplayName} 目前管理 {count} 位學生，上限是 {cap} 人，不能再把學生調進這個班。";
        }
        return null;
    }

    public int CountManagedStudents(int teacherId)
    {
        var classes = ListManagedClassNames(teacherId);
        if (classes.Count == 0) return 0;
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        var names = new List<string>(classes.Count);
        for (var i = 0; i < classes.Count; i++)
        {
            var pname = "$c" + i;
            names.Add(pname);
            cmd.Parameters.AddWithValue(pname, classes[i]);
        }
        cmd.CommandText = $"SELECT COUNT(1) FROM Users WHERE Role = 'Student' AND ClassName IN ({string.Join(", ", names)});";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    private List<User> ListTeachersOfClass(string className)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT u.*
            FROM TeacherClasses tc
            JOIN Users u ON u.Id = tc.TeacherId
            WHERE tc.ClassName = $n;
            """;
        cmd.Parameters.AddWithValue("$n", className);
        var list = new List<User>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(MapUser(r));
        return list;
    }

    private void AttachTeacherStats(List<User> users)
    {
        var teachers = users.Where(u => u.Role == UserRoles.Teacher).ToList();
        if (teachers.Count == 0) return;

        var classesByTeacher = new Dictionary<int, List<string>>();
        var studentCounts = new Dictionary<string, int>(StringComparer.Ordinal);
        using var conn = OpenConnection();
        using (var links = conn.CreateCommand())
        {
            links.CommandText = "SELECT TeacherId, ClassName FROM TeacherClasses ORDER BY ClassName ASC;";
            using var r = links.ExecuteReader();
            while (r.Read())
            {
                var id = r.GetInt32(0);
                if (!classesByTeacher.TryGetValue(id, out var list))
                {
                    list = [];
                    classesByTeacher[id] = list;
                }
                list.Add(r.GetString(1));
            }
        }
        using (var counts = conn.CreateCommand())
        {
            counts.CommandText = "SELECT ClassName, COUNT(1) FROM Users WHERE Role = 'Student' AND ClassName != '' GROUP BY ClassName;";
            using var r = counts.ExecuteReader();
            while (r.Read()) studentCounts[r.GetString(0)] = r.GetInt32(1);
        }

        foreach (var teacher in teachers)
        {
            var classes = classesByTeacher.TryGetValue(teacher.Id, out var list) ? list : [];
            teacher.ManagedClasses = classes;
            teacher.ManagedStudentCount = classes.Sum(name => studentCounts.GetValueOrDefault(name));
        }
    }

    // ==================== PROBLEMS CRUD ====================
    public List<Problem> ListProblems(int? currentUserId, string? difficulty = null, bool includeInactive = false)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        var where = includeInactive ? "" : "WHERE p.IsActive = 1";
        if (!string.IsNullOrWhiteSpace(difficulty))
        {
            where += (where == "" ? "WHERE " : " AND ") + "p.Difficulty = $diff";
            cmd.Parameters.AddWithValue("$diff", difficulty);
        }

        cmd.CommandText = $"""
            SELECT p.*,
                   (SELECT COUNT(1) FROM Submissions s WHERE s.ProblemId = p.Id) AS TotalSubmissions,
                   (SELECT COUNT(1) FROM Submissions s WHERE s.ProblemId = p.Id AND s.Verdict = 'AC') AS AcSubmissions
            FROM Problems p
            {where}
            ORDER BY p.OrderIndex ASC, p.Id ASC;
            """;

        var list = new List<Problem>();
        using var r = cmd.ExecuteReader();
        while (r.Read())
        {
            list.Add(MapProblem(r));
        }

        if (currentUserId.HasValue)
        {
            using var bestCmd = conn.CreateCommand();
            bestCmd.CommandText = """
                SELECT ProblemId,
                       COALESCE(MAX(CASE WHEN Verdict = 'AC' THEN Score END), MAX(Score)) AS BestScore,
                       MAX(CASE WHEN Verdict = 'AC' THEN 1 ELSE 0 END) AS HasAc
                FROM Submissions
                WHERE UserId = $uid
                GROUP BY ProblemId;
                """;
            bestCmd.Parameters.AddWithValue("$uid", currentUserId.Value);
            var map = new Dictionary<int, (int BestScore, bool HasAc)>();
            using var br = bestCmd.ExecuteReader();
            while (br.Read())
            {
                map[br.GetInt32(0)] = (br.GetInt32(1), br.GetInt32(2) == 1);
            }

            foreach (var p in list)
            {
                if (map.TryGetValue(p.Id, out var st))
                {
                    p.UserBestScore = st.BestScore;
                    p.UserBestVerdict = st.HasAc ? "AC" : "ATTEMPTED";
                }
            }
        }

        return list;
    }

    public Problem? GetProblemById(int id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT p.*,
                   (SELECT COUNT(1) FROM Submissions s WHERE s.ProblemId = p.Id) AS TotalSubmissions,
                   (SELECT COUNT(1) FROM Submissions s WHERE s.ProblemId = p.Id AND s.Verdict = 'AC') AS AcSubmissions
            FROM Problems p WHERE p.Id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        using var r = cmd.ExecuteReader();
        return r.Read() ? MapProblem(r) : null;
    }

    public (bool Success, string? Error, Problem? Problem) CreateProblem(CreateProblemRequest req)
    {
        using var conn = OpenConnection();
        using var check = conn.CreateCommand();
        check.CommandText = "SELECT COUNT(1) FROM Problems WHERE LOWER(Code) = LOWER($c);";
        check.Parameters.AddWithValue("$c", req.Code.Trim());
        if (Convert.ToInt64(check.ExecuteScalar()) > 0)
            return (false, $"題目代號「{req.Code}」已存在。", null);

        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO Problems (Code, Title, Difficulty, Category, Story, Description, InputSpec, OutputSpec, HintBlocksJson, StarterConfigJson, JudgeRulesJson, XpReward, OrderIndex, IsActive)
            VALUES ($code, $title, $diff, $cat, $story, $desc, $in, $out, $hints, $starter, $rules, $xp, $ord, $act);
            SELECT last_insert_rowid();
            """;
        cmd.Parameters.AddWithValue("$code", req.Code.Trim().ToUpperInvariant());
        cmd.Parameters.AddWithValue("$title", req.Title.Trim());
        cmd.Parameters.AddWithValue("$diff", req.Difficulty);
        cmd.Parameters.AddWithValue("$cat", req.Category);
        cmd.Parameters.AddWithValue("$story", req.Story);
        cmd.Parameters.AddWithValue("$desc", req.Description);
        cmd.Parameters.AddWithValue("$in", req.InputSpec);
        cmd.Parameters.AddWithValue("$out", req.OutputSpec);
        cmd.Parameters.AddWithValue("$hints", string.IsNullOrWhiteSpace(req.HintBlocksJson) ? "[]" : req.HintBlocksJson);
        cmd.Parameters.AddWithValue("$starter", string.IsNullOrWhiteSpace(req.StarterConfigJson) ? "{}" : req.StarterConfigJson);
        cmd.Parameters.AddWithValue("$rules", req.JudgeRulesJson);
        cmd.Parameters.AddWithValue("$xp", req.XpReward);
        cmd.Parameters.AddWithValue("$ord", req.OrderIndex);
        cmd.Parameters.AddWithValue("$act", req.IsActive ? 1 : 0);
        var id = Convert.ToInt32(cmd.ExecuteScalar());
        return (true, null, GetProblemById(id));
    }

    public (bool Success, string? Error, Problem? Problem) UpdateProblem(int id, CreateProblemRequest req)
    {
        if (GetProblemById(id) == null) return (false, "找不到題目。", null);
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE Problems SET
                Code = $code, Title = $title, Difficulty = $diff, Category = $cat,
                Story = $story, Description = $desc, InputSpec = $in, OutputSpec = $out,
                HintBlocksJson = $hints, StarterConfigJson = $starter, JudgeRulesJson = $rules,
                XpReward = $xp, OrderIndex = $ord, IsActive = $act
            WHERE Id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$code", req.Code.Trim().ToUpperInvariant());
        cmd.Parameters.AddWithValue("$title", req.Title.Trim());
        cmd.Parameters.AddWithValue("$diff", req.Difficulty);
        cmd.Parameters.AddWithValue("$cat", req.Category);
        cmd.Parameters.AddWithValue("$story", req.Story);
        cmd.Parameters.AddWithValue("$desc", req.Description);
        cmd.Parameters.AddWithValue("$in", req.InputSpec);
        cmd.Parameters.AddWithValue("$out", req.OutputSpec);
        cmd.Parameters.AddWithValue("$hints", string.IsNullOrWhiteSpace(req.HintBlocksJson) ? "[]" : req.HintBlocksJson);
        cmd.Parameters.AddWithValue("$starter", string.IsNullOrWhiteSpace(req.StarterConfigJson) ? "{}" : req.StarterConfigJson);
        cmd.Parameters.AddWithValue("$rules", req.JudgeRulesJson);
        cmd.Parameters.AddWithValue("$xp", req.XpReward);
        cmd.Parameters.AddWithValue("$ord", req.OrderIndex);
        cmd.Parameters.AddWithValue("$act", req.IsActive ? 1 : 0);
        cmd.ExecuteNonQuery();
        return (true, null, GetProblemById(id));
    }

    public bool DeleteProblem(int id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM Problems WHERE Id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    // ==================== SUBMISSIONS & STATS ====================
    public Submission CreateSubmission(int userId, int problemId, string fileName, JudgeReport report, string projectJson)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO Submissions (UserId, ProblemId, FileName, Verdict, Score, ExecutionTimeMs, TotalBlocks, SpriteCount, ReportJson, ProjectJson, SubmittedAt)
            VALUES ($uid, $pid, $fn, $v, $sc, $ms, $tb, $sp, $rj, $pj, $sa);
            SELECT last_insert_rowid();
            """;
        cmd.Parameters.AddWithValue("$uid", userId);
        cmd.Parameters.AddWithValue("$pid", problemId);
        cmd.Parameters.AddWithValue("$fn", fileName);
        cmd.Parameters.AddWithValue("$v", report.Verdict);
        cmd.Parameters.AddWithValue("$sc", report.Score);
        cmd.Parameters.AddWithValue("$ms", report.ExecutionTimeMs);
        cmd.Parameters.AddWithValue("$tb", report.TotalBlocks);
        cmd.Parameters.AddWithValue("$sp", report.SpriteCount);
        cmd.Parameters.AddWithValue("$rj", JsonSerializer.Serialize(report));
        cmd.Parameters.AddWithValue("$pj", projectJson);
        cmd.Parameters.AddWithValue("$sa", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));

        var subId = Convert.ToInt32(cmd.ExecuteScalar());
        RecalculateUserStats(conn, userId);

        return GetSubmissionById(subId)!;
    }

    private void RecalculateUserStats(SqliteConnection conn, int userId)
    {
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT COUNT(*) AS SolvedCount,
                   COALESCE(SUM(CASE
                       WHEN s.BestAcScore >= 100 THEN CAST(ROUND(p.XpReward * 1.25) AS INTEGER)
                       WHEN s.BestAcScore >= 90 THEN p.XpReward
                       WHEN s.BestAcScore >= 80 THEN CAST(ROUND(p.XpReward * 0.85) AS INTEGER)
                       WHEN s.BestAcScore >= 70 THEN CAST(ROUND(p.XpReward * 0.70) AS INTEGER)
                       ELSE CAST(ROUND(p.XpReward * 0.40) AS INTEGER)
                   END), 0) AS TotalXp
            FROM (
                SELECT ProblemId, MAX(Score) AS BestAcScore
                FROM Submissions
                WHERE UserId = $uid AND Verdict = 'AC'
                GROUP BY ProblemId
            ) s
            JOIN Problems p ON p.Id = s.ProblemId;
            """;
        cmd.Parameters.AddWithValue("$uid", userId);
        using var r = cmd.ExecuteReader();
        if (r.Read())
        {
            var solved = r.GetInt32(0);
            var xp = r.GetInt32(1);
            r.Close();
            using var upd = conn.CreateCommand();
            upd.CommandText = "UPDATE Users SET SolvedCount = $sc, Xp = $xp WHERE Id = $uid;";
            upd.Parameters.AddWithValue("$sc", solved);
            upd.Parameters.AddWithValue("$xp", xp);
            upd.Parameters.AddWithValue("$uid", userId);
            upd.ExecuteNonQuery();
        }
    }

    public List<Submission> ListSubmissions(int? userId = null, int? problemId = null, string? className = null, int limit = 60, IReadOnlyList<string>? onlyClasses = null)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        var clauses = new List<string>();
        if (userId.HasValue)
        {
            clauses.Add("s.UserId = $uid");
            cmd.Parameters.AddWithValue("$uid", userId.Value);
        }
        if (problemId.HasValue)
        {
            clauses.Add("s.ProblemId = $pid");
            cmd.Parameters.AddWithValue("$pid", problemId.Value);
        }
        if (!string.IsNullOrWhiteSpace(className))
        {
            clauses.Add("u.ClassName = $cls");
            cmd.Parameters.AddWithValue("$cls", className);
        }
        else if (onlyClasses != null)
        {
            if (onlyClasses.Count == 0) return [];
            var names = new List<string>(onlyClasses.Count);
            for (var i = 0; i < onlyClasses.Count; i++)
            {
                var pname = "$oc" + i;
                names.Add(pname);
                cmd.Parameters.AddWithValue(pname, onlyClasses[i]);
            }
            clauses.Add($"u.ClassName IN ({string.Join(", ", names)})");
        }
        var where = clauses.Count > 0 ? "WHERE " + string.Join(" AND ", clauses) : "";

        cmd.CommandText = $"""
            SELECT s.*, u.Username, u.DisplayName, u.ClassName, p.Code AS ProblemCode, p.Title AS ProblemTitle
            FROM Submissions s
            JOIN Users u ON u.Id = s.UserId
            JOIN Problems p ON p.Id = s.ProblemId
            {where}
            ORDER BY s.Id DESC
            LIMIT $lim;
            """;
        cmd.Parameters.AddWithValue("$lim", limit);

        var list = new List<Submission>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(MapSubmission(r));
        return list;
    }

    public Submission? GetSubmissionById(int id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT s.*, u.Username, u.DisplayName, u.ClassName, p.Code AS ProblemCode, p.Title AS ProblemTitle
            FROM Submissions s
            JOIN Users u ON u.Id = s.UserId
            JOIN Problems p ON p.Id = s.ProblemId
            WHERE s.Id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        using var r = cmd.ExecuteReader();
        return r.Read() ? MapSubmission(r) : null;
    }

    public List<User> GetLeaderboard(string? className = null)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        var where = "WHERE Role = 'Student' AND IsActive = 1";
        if (!string.IsNullOrWhiteSpace(className))
        {
            where += " AND ClassName = $cls";
            cmd.Parameters.AddWithValue("$cls", className);
        }
        cmd.CommandText = $"SELECT * FROM Users {where} ORDER BY SolvedCount DESC, Xp DESC, Id ASC LIMIT 100;";
        var list = new List<User>();
        using var r = cmd.ExecuteReader();
        while (r.Read()) list.Add(MapUser(r));
        return list;
    }

    public object GetClassProgressMatrix(string? className = null, IReadOnlyList<string>? onlyClasses = null)
    {
        var students = !string.IsNullOrWhiteSpace(className)
            ? ListUsers(UserRoles.Student, className)
            : onlyClasses != null
                ? ListUsers(UserRoles.Student, null, null, onlyClasses)
                : ListUsers(UserRoles.Student, null);
        var problems = ListProblems(null).Where(p => p.Difficulty != DifficultyLevels.Citadel).ToList();

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT UserId, ProblemId,
                   MAX(Score) AS BestScore,
                   MAX(CASE WHEN Verdict = 'AC' THEN 1 ELSE 0 END) AS IsAc,
                   COUNT(1) AS Attempts
            FROM Submissions
            GROUP BY UserId, ProblemId;
            """;

        var cellMap = new Dictionary<(int UserId, int ProblemId), (int BestScore, bool IsAc, int Attempts)>();
        using var r = cmd.ExecuteReader();
        while (r.Read())
        {
            cellMap[(r.GetInt32(0), r.GetInt32(1))] = (r.GetInt32(2), r.GetInt32(3) == 1, r.GetInt32(4));
        }

        var verdictByProblem = new Dictionary<int, Dictionary<string, int>>();
        var verdictTotals = new Dictionary<string, int>(StringComparer.Ordinal);
        if (students.Count > 0)
        {
            using var vcmd = conn.CreateCommand();
            var names = new List<string>(students.Count);
            for (var i = 0; i < students.Count; i++)
            {
                var pname = "$stu" + i;
                names.Add(pname);
                vcmd.Parameters.AddWithValue(pname, students[i].Id);
            }
            vcmd.CommandText = $"""
                SELECT ProblemId, Verdict, COUNT(1)
                FROM Submissions
                WHERE UserId IN ({string.Join(", ", names)})
                GROUP BY ProblemId, Verdict;
                """;
            using var vr = vcmd.ExecuteReader();
            while (vr.Read())
            {
                var problemId = vr.GetInt32(0);
                var verdict = vr.GetString(1);
                var count = vr.GetInt32(2);
                if (!verdictByProblem.TryGetValue(problemId, out var bucket))
                {
                    bucket = new Dictionary<string, int>(StringComparer.Ordinal);
                    verdictByProblem[problemId] = bucket;
                }
                bucket[verdict] = count;
                verdictTotals[verdict] = verdictTotals.GetValueOrDefault(verdict) + count;
            }
        }

        var stageStats = new List<(Problem Problem, int Attempted, int Ac, double AvgAttempts, string TopFailureVerdict, int TopFailureCount)>();
        foreach (var problem in problems)
        {
            var attempted = 0;
            var ac = 0;
            var attemptSum = 0;
            foreach (var student in students)
            {
                if (!cellMap.TryGetValue((student.Id, problem.Id), out var cell) || cell.Attempts <= 0)
                    continue;
                attempted++;
                attemptSum += cell.Attempts;
                if (cell.IsAc) ac++;
            }
            if (attempted == 0) continue;

            var topFailureVerdict = "";
            var topFailureCount = 0;
            if (verdictByProblem.TryGetValue(problem.Id, out var buckets))
            {
                foreach (var pair in buckets.Where(pair => pair.Key != "AC").OrderByDescending(pair => pair.Value).ThenBy(pair => pair.Key, StringComparer.Ordinal))
                {
                    topFailureVerdict = pair.Key;
                    topFailureCount = pair.Value;
                    break;
                }
            }
            stageStats.Add((problem, attempted, ac, attemptSum / (double)attempted, topFailureVerdict, topFailureCount));
        }

        object Shape(Problem problem, int attempted, int ac, double avgAttempts, string topFailureVerdict, int topFailureCount) => new
        {
            code = problem.Code,
            title = problem.Title,
            difficulty = problem.Difficulty,
            attemptedCount = attempted,
            acCount = ac,
            acRate = Math.Round(ac * 100.0 / attempted, 1),
            avgAttempts = Math.Round(avgAttempts, 1),
            topFailureVerdict,
            topFailureCount
        };

        var byRate = stageStats
            .OrderBy(s => s.Ac / (double)s.Attempted)
            .ThenByDescending(s => s.AvgAttempts)
            .ThenByDescending(s => s.TopFailureCount)
            .ThenBy(s => s.Problem.OrderIndex)
            .ToList();
        var byRetry = stageStats
            .OrderByDescending(s => s.AvgAttempts)
            .ThenByDescending(s => s.Attempted)
            .ThenBy(s => s.Problem.OrderIndex)
            .ToList();

        var failureTotal = verdictTotals.Where(pair => pair.Key != "AC").Sum(pair => pair.Value);
        var topFailure = verdictTotals
            .Where(pair => pair.Key != "AC")
            .OrderByDescending(pair => pair.Value)
            .ThenBy(pair => pair.Key, StringComparer.Ordinal)
            .FirstOrDefault();
        var submissionCount = verdictTotals.Values.Sum();

        var rows = students.Select(s => new
        {
            studentId = s.Id,
            username = s.Username,
            displayName = s.DisplayName,
            className = s.ClassName,
            seatNumber = s.SeatNumber,
            xp = s.Xp,
            solvedCount = s.SolvedCount,
            cells = problems.ToDictionary(
                p => p.Code,
                p => cellMap.TryGetValue((s.Id, p.Id), out var c)
                    ? new { bestScore = c.BestScore, isAc = c.IsAc, attempts = c.Attempts }
                    : new { bestScore = 0, isAc = false, attempts = 0 }
            )
        });

        return new
        {
            problems = problems.Select(p => new { p.Id, p.Code, p.Title, p.Difficulty }),
            students = rows,
            summary = new
            {
                studentCount = students.Count,
                submissionCount,
                lowestAc = byRate.Count == 0 ? null : Shape(byRate[0].Problem, byRate[0].Attempted, byRate[0].Ac, byRate[0].AvgAttempts, byRate[0].TopFailureVerdict, byRate[0].TopFailureCount),
                mostAttempts = byRetry.Count == 0 ? null : Shape(byRetry[0].Problem, byRetry[0].Attempted, byRetry[0].Ac, byRetry[0].AvgAttempts, byRetry[0].TopFailureVerdict, byRetry[0].TopFailureCount),
                failureVerdict = failureTotal == 0 ? null : new
                {
                    verdict = topFailure.Key,
                    count = topFailure.Value,
                    share = Math.Round(topFailure.Value * 100.0 / failureTotal, 1)
                },
                verdicts = verdictTotals
                    .OrderByDescending(pair => pair.Value)
                    .Select(pair => new { verdict = pair.Key, count = pair.Value }),
                stages = byRate.Take(8).Select(s => Shape(s.Problem, s.Attempted, s.Ac, s.AvgAttempts, s.TopFailureVerdict, s.TopFailureCount))
            }
        };
    }

    // ==================== SYSTEM SETTINGS ====================
    public SystemSettingsDto GetSystemSettings(int activePort, List<string> lanUrls)
    {
        string siteName = DefaultSiteName;
        int port = DefaultServerPort;

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT Key, Value FROM SystemSettings WHERE Key IN ('SiteName', 'Port');";
        using var r = cmd.ExecuteReader();
        while (r.Read())
        {
            var key = r.GetString(0);
            var val = r.GetString(1);
            if (key == "SiteName" && !string.IsNullOrWhiteSpace(val))
            {
                siteName = val.Trim();
            }
            else if (key == "Port" && int.TryParse(val, out var parsedPort) && parsedPort >= 1 && parsedPort <= 65535)
            {
                port = parsedPort;
            }
        }

        return new SystemSettingsDto
        {
            SiteName = siteName,
            Port = port,
            ActivePort = activePort,
            LanUrls = lanUrls
        };
    }

    public (bool Success, string? Error, SystemSettingsDto? Settings) UpdateSystemSettings(
        string? siteName, int port, int activePort, Func<int, List<string>> getLanUrls)
    {
        var cleanName = (siteName ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(cleanName))
        {
            return (false, "網站名稱不可為空白。", null);
        }
        if (cleanName.Length > 80)
        {
            return (false, "網站名稱長度不可超過 80 個字元。", null);
        }
        if (port < 1 || port > 65535)
        {
            return (false, "Port 必須介於 1 到 65535 之間。", null);
        }

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        foreach (var (k, v) in new[] { ("SiteName", cleanName), ("Port", port.ToString()) })
        {
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = """
                INSERT INTO SystemSettings (Key, Value) VALUES ($k, $v)
                ON CONFLICT(Key) DO UPDATE SET Value = excluded.Value;
                """;
            cmd.Parameters.AddWithValue("$k", k);
            cmd.Parameters.AddWithValue("$v", v);
            cmd.ExecuteNonQuery();
        }
        tx.Commit();

        SyncAppSettingsFile(cleanName, port);

        var dto = new SystemSettingsDto
        {
            SiteName = cleanName,
            Port = port,
            ActivePort = activePort,
            LanUrls = getLanUrls(port)
        };
        return (true, null, dto);
    }

    private void SyncAppSettingsFile(string siteName, int port)
    {
        try
        {
            JsonObject root;
            if (File.Exists(_appSettingsPath))
            {
                var parsed = JsonNode.Parse(File.ReadAllText(_appSettingsPath));
                root = parsed as JsonObject ?? new JsonObject();
            }
            else
            {
                root = new JsonObject();
            }

            if (root["ServerSettings"] is not JsonObject serverNode)
            {
                serverNode = new JsonObject();
                root["ServerSettings"] = serverNode;
            }
            serverNode["SiteName"] = siteName;
            serverNode["DefaultPort"] = port;

            var opts = new JsonSerializerOptions
            {
                WriteIndented = true,
                Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
            };
            File.WriteAllText(_appSettingsPath, root.ToJsonString(opts));
        }
        catch
        {
            // Ignore disk write failure on read-only deployment targets; SQLite holds authoritative copy.
        }
    }

    private static User MapUser(SqliteDataReader r) => new()
    {
        Id = r.GetInt32(r.GetOrdinal("Id")),
        Username = r.GetString(r.GetOrdinal("Username")),
        PasswordHash = r.GetString(r.GetOrdinal("PasswordHash")),
        DisplayName = r.GetString(r.GetOrdinal("DisplayName")),
        Role = r.GetString(r.GetOrdinal("Role")),
        ClassName = r.GetString(r.GetOrdinal("ClassName")),
        SeatNumber = r.IsDBNull(r.GetOrdinal("SeatNumber")) ? null : r.GetInt32(r.GetOrdinal("SeatNumber")),
        Xp = r.GetInt32(r.GetOrdinal("Xp")),
        SolvedCount = r.GetInt32(r.GetOrdinal("SolvedCount")),
        CreatedById = r.IsDBNull(r.GetOrdinal("CreatedById")) ? null : r.GetInt32(r.GetOrdinal("CreatedById")),
        IsActive = r.GetInt32(r.GetOrdinal("IsActive")) == 1,
        CreatedAt = r.GetString(r.GetOrdinal("CreatedAt")),
        StudentQuota = r.IsDBNull(r.GetOrdinal("StudentQuota")) ? null : r.GetInt32(r.GetOrdinal("StudentQuota"))
    };

    private static Problem MapProblem(SqliteDataReader r) => new()
    {
        Id = r.GetInt32(r.GetOrdinal("Id")),
        Code = r.GetString(r.GetOrdinal("Code")),
        Title = r.GetString(r.GetOrdinal("Title")),
        Difficulty = r.GetString(r.GetOrdinal("Difficulty")),
        Category = r.GetString(r.GetOrdinal("Category")),
        Story = r.GetString(r.GetOrdinal("Story")),
        Description = r.GetString(r.GetOrdinal("Description")),
        InputSpec = r.GetString(r.GetOrdinal("InputSpec")),
        OutputSpec = r.GetString(r.GetOrdinal("OutputSpec")),
        HintBlocksJson = r.GetString(r.GetOrdinal("HintBlocksJson")),
        StarterConfigJson = r.GetString(r.GetOrdinal("StarterConfigJson")),
        JudgeRulesJson = r.GetString(r.GetOrdinal("JudgeRulesJson")),
        XpReward = r.GetInt32(r.GetOrdinal("XpReward")),
        OrderIndex = r.GetInt32(r.GetOrdinal("OrderIndex")),
        IsActive = r.GetInt32(r.GetOrdinal("IsActive")) == 1,
        TotalSubmissions = r.GetInt32(r.GetOrdinal("TotalSubmissions")),
        AcSubmissions = r.GetInt32(r.GetOrdinal("AcSubmissions"))
    };

    private static Submission MapSubmission(SqliteDataReader r) => new()
    {
        Id = r.GetInt32(r.GetOrdinal("Id")),
        UserId = r.GetInt32(r.GetOrdinal("UserId")),
        Username = r.GetString(r.GetOrdinal("Username")),
        UserDisplayName = r.GetString(r.GetOrdinal("DisplayName")),
        ClassName = r.GetString(r.GetOrdinal("ClassName")),
        ProblemId = r.GetInt32(r.GetOrdinal("ProblemId")),
        ProblemCode = r.GetString(r.GetOrdinal("ProblemCode")),
        ProblemTitle = r.GetString(r.GetOrdinal("ProblemTitle")),
        FileName = r.GetString(r.GetOrdinal("FileName")),
        Verdict = r.GetString(r.GetOrdinal("Verdict")),
        Score = r.GetInt32(r.GetOrdinal("Score")),
        ExecutionTimeMs = r.GetInt32(r.GetOrdinal("ExecutionTimeMs")),
        TotalBlocks = r.GetInt32(r.GetOrdinal("TotalBlocks")),
        SpriteCount = r.GetInt32(r.GetOrdinal("SpriteCount")),
        ReportJson = r.GetString(r.GetOrdinal("ReportJson")),
        ProjectJson = r.GetString(r.GetOrdinal("ProjectJson")),
        SubmittedAt = r.GetString(r.GetOrdinal("SubmittedAt"))
    };

    internal static List<Problem> BuildDefaultProblems() => ProblemCatalog.Load();
}
