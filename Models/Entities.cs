using System.Text.Json.Serialization;

namespace ScratchJudge.Models;

public static class UserRoles
{
    public const string Admin = "Admin";
    public const string Teacher = "Teacher";
    public const string Student = "Student";
}

public static class DifficultyLevels
{
    public const string Beginner = "Beginner";         // 入門
    public const string Basic = "Basic";               // 基礎
    public const string Intermediate = "Intermediate"; // 進階
    public const string Advanced = "Advanced";         // 高階
    public const string Citadel = "Citadel";           // 城內副本
}

public class User
{
    public int Id { get; set; }
    public string Username { get; set; } = string.Empty;
    [JsonIgnore]
    public string PasswordHash { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Role { get; set; } = UserRoles.Student;
    public string ClassName { get; set; } = string.Empty;
    public int? SeatNumber { get; set; }
    public int Xp { get; set; }
    public int SolvedCount { get; set; }
    public int? CreatedById { get; set; }
    public bool IsActive { get; set; } = true;
    public string CreatedAt { get; set; } = string.Empty;
    public int? StudentQuota { get; set; }
    public int ManagedStudentCount { get; set; }
    public List<string> ManagedClasses { get; set; } = new();
}

public class ClassDetail
{
    public string Name { get; set; } = string.Empty;
    public int StudentCount { get; set; }
    public List<string> TeacherNames { get; set; } = new();
}

public class Problem
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Difficulty { get; set; } = DifficultyLevels.Beginner;
    public string Category { get; set; } = string.Empty;
    public string Story { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string InputSpec { get; set; } = string.Empty;
    public string OutputSpec { get; set; } = string.Empty;
    public string HintBlocksJson { get; set; } = "[]";
    public string StarterConfigJson { get; set; } = "{}";
    public string JudgeRulesJson { get; set; } = "{}";
    public int XpReward { get; set; } = 100;
    public int OrderIndex { get; set; }
    public bool IsActive { get; set; } = true;
    public int TotalSubmissions { get; set; }
    public int AcSubmissions { get; set; }
    public string? UserBestVerdict { get; set; }
    public int? UserBestScore { get; set; }
}

public class Submission
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public string UserDisplayName { get; set; } = string.Empty;
    public string ClassName { get; set; } = string.Empty;
    public int ProblemId { get; set; }
    public string ProblemCode { get; set; } = string.Empty;
    public string ProblemTitle { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string Verdict { get; set; } = "WA"; // AC, WA, PE, TLE, RE
    public int Score { get; set; }
    public int ExecutionTimeMs { get; set; }
    public int TotalBlocks { get; set; }
    public int SpriteCount { get; set; }
    public string ReportJson { get; set; } = "{}";
    [JsonIgnore]
    public string ProjectJson { get; set; } = "{}";
    public string SubmittedAt { get; set; } = string.Empty;
}

public class NestingRule
{
    public string ParentOpcode { get; set; } = string.Empty;
    public string ChildOpcode { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class ProblemJudgeSpec
{
    public List<string> RequiredHatOpcodes { get; set; } = new();
    public List<string> RequiredOpcodes { get; set; } = new();
    public List<string> ForbiddenOpcodes { get; set; } = new();
    public List<NestingRule> RequiredNesting { get; set; } = new();
    public int MinBlocks { get; set; } = 1;
    public List<JudgeTestCase> TestCases { get; set; } = new();
}

public class JudgeTestCase
{
    public string Name { get; set; } = string.Empty;
    public int Weight { get; set; } = 25;
    // StaticAST, ExecutionSayContains, ExecutionSayExact, ExecutionPosition, ExecutionVariable, ExecutionList
    public string CheckType { get; set; } = "ExecutionSayContains";
    public List<string> Inputs { get; set; } = new();
    public List<string> ExpectedOutputs { get; set; } = new();
    public string? TargetVariableName { get; set; }
    public string? TargetListName { get; set; }
    public double? ExpectedX { get; set; }
    public double? ExpectedY { get; set; }
    public double Tolerance { get; set; } = 2.0;
    public string FailureHint { get; set; } = string.Empty;
}

public class TestCaseResult
{
    public string Name { get; set; } = string.Empty;
    public bool Passed { get; set; }
    public int ScoreEarned { get; set; }
    public int MaxScore { get; set; }
    public string InputSummary { get; set; } = string.Empty;
    public string ActualOutput { get; set; } = string.Empty;
    public string ExpectedOutputSummary { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
}

public class JudgeReport
{
    public string Verdict { get; set; } = "WA";
    public int Score { get; set; }
    public int RawScore { get; set; } = 100;
    public int ScoreCap { get; set; } = 100;
    public string AssistTag { get; set; } = "👑 真功夫零提示";
    public string MasteryRank { get; set; } = "S+";
    public int ExecutionTimeMs { get; set; }
    public int TotalBlocks { get; set; }
    public int ActiveBlocks { get; set; }
    public int OrphanBlocks { get; set; }
    public int SpriteCount { get; set; }
    public List<string> DetectedOpcodes { get; set; } = new();
    public List<string> StructureWarnings { get; set; } = new();
    public string Summary { get; set; } = string.Empty;
    public List<TestCaseResult> TestCaseResults { get; set; } = new();
}

public class HintBlockItem
{
    public string Category { get; set; } = "motion"; // events, motion, looks, control, sensing, operators, variables, list
    public string Label { get; set; } = string.Empty;
    public string Opcode { get; set; } = string.Empty;
}

// Request / Response DTOs
public record LoginRequest(string Username, string Password);

public record SetupAdminRequest(string? Username, string? DisplayName, string? Password);

public record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);

public record CreateClassRequest(string? Name);

public record RenameClassRequest(string? OldName, string? NewName);

public record CreateUserRequest(
    string Username,
    string Password,
    string DisplayName,
    string Role,
    string? ClassName,
    int? SeatNumber,
    bool IsActive = true
);

public record UpdateUserRequest(
    string? DisplayName,
    string? Password,
    string? ClassName,
    int? SeatNumber,
    bool? IsActive,
    string? Role,
    int? StudentQuota = null,
    bool UpdateQuota = false,
    List<string>? ManagedClasses = null
);

public record BatchSeatRangeRequest(
    string ClassName,
    string UsernamePrefix,
    int StartSeat,
    int EndSeat,
    string PasswordRule, // "same_as_username", "seat_padded", or custom fixed password
    string? CustomPassword,
    string? NamePrefix
);

public record BatchCsvStudentRow(int? SeatNumber, string DisplayName, string? Username, string? Password);

public record BatchCsvRequest(
    string ClassName,
    string UsernamePrefix,
    string PasswordRule,
    string? CustomPassword,
    List<BatchCsvStudentRow> Students
);

public record BatchDeleteUsersRequest(List<int> UserIds);

public record CreateProblemRequest(
    string Code,
    string Title,
    string Difficulty,
    string Category,
    string Story,
    string Description,
    string InputSpec,
    string OutputSpec,
    string HintBlocksJson,
    string StarterConfigJson,
    string JudgeRulesJson,
    int XpReward,
    int OrderIndex,
    bool IsActive = true
);

public record StudioBlockStep(
    string Type, // say, say_expr, ask, goto, move, turn_right, set_var, change_var, repeat_start, repeat_end, if_gt_start, if_mod_start, else, end_block, add_list
    string? Param1,
    string? Param2,
    string? Param3
);

public record StudioSubmitRequest(
    int ProblemId,
    string? Mode, // "custom_steps", "sample_ac", "sample_wa", "sample_pe"
    string? FileName,
    List<StudioBlockStep>? Steps,
    int? ScoreCap = null,
    string? AssistTag = null
);

public class SystemSettingsDto
{
    public string SiteName { get; set; } = "大橋國中Scratch英雄傳";
    public int Port { get; set; } = 8080;
    public int ActivePort { get; set; } = 8080;
    public List<string> LanUrls { get; set; } = new();
}

public record UpdateSystemSettingsRequest(string SiteName, int Port);
