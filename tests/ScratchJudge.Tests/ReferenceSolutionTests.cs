using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Xunit;
using ScratchJudge.Models;
using ScratchJudge.Services;

namespace ScratchJudge.Tests;

public class ReferenceSolutionTests
{
    private static readonly ScratchSb3Builder Builder = new();
    private static readonly ScratchJudgeEngine Engine = new();
    private static readonly List<Problem> Problems = DatabaseService.BuildDefaultProblems();

    public static IEnumerable<object[]> ProblemCodes() =>
        Problems.Select(p => new object[] { p.Code });

    [Fact]
    public void Catalog_HasEightyStages()
    {
        Assert.Equal(86, Problems.Count);
        Assert.Equal(80, Problems.Count(p => p.Difficulty != DifficultyLevels.Citadel));
        Assert.Equal(6, Problems.Count(p => p.Difficulty == DifficultyLevels.Citadel));
        Assert.Equal(86, Problems.Select(p => p.Code).Distinct(StringComparer.Ordinal).Count());
    }

    [Theory]
    [MemberData(nameof(ProblemCodes))]
    public void ReferenceSolution_IsAccepted(string code)
    {
        var report = Judge(code, "sample_ac");
        Assert.True(report.Verdict == "AC" && report.Score == 100, Describe(code, "sample_ac", report));
    }

    [Theory]
    [MemberData(nameof(ProblemCodes))]
    public void WrongAnswerSample_IsNotAccepted(string code)
    {
        var report = Judge(code, "sample_wa");
        Assert.NotEqual("AC", report.Verdict);
    }

    [Fact]
    public void DisconnectedBlocks_ArePatternError_OnGreetingStage()
    {
        var report = Judge("B01", "sample_pe");
        Assert.Equal("PE", report.Verdict);
    }

    [Fact]
    public void AuthToken_RoundTrips_WithConfiguredSecret()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Auth:Secret"] = "classroom-test-secret"
            })
            .Build();
        var auth = new AuthService(config);
        var user = new User { Id = 7, Username = "s70101", Role = UserRoles.Student, DisplayName = "王小明" };
        var token = auth.CreateToken(user);
        var payload = auth.ValidateToken(token);
        Assert.NotNull(payload);
        Assert.Equal(7, payload!.UserId);
        Assert.Equal("s70101", payload.Username);
        Assert.Null(auth.ValidateToken(token + "x"));
    }

    private static JudgeReport Judge(string code, string mode)
    {
        var problem = Problems.First(p => p.Code == code);
        var json = Builder.BuildReferenceSolutionJson(code, mode, problem.StarterConfigJson);
        var bytes = Builder.PackageProjectJsonToSb3(json);
        var spec = JsonSerializer.Deserialize<ProblemJudgeSpec>(problem.JudgeRulesJson) ?? new ProblemJudgeSpec();
        var (report, _) = Engine.Evaluate(bytes, $"{code}_{mode}.sb3", spec);
        return report;
    }

    private static string Describe(string code, string mode, JudgeReport report)
    {
        var cases = string.Join(" | ", report.TestCaseResults.Select(r =>
            $"{r.Name}: {(r.Passed ? "過" : "未過")} {r.ScoreEarned}/{r.MaxScore} 實際={r.ActualOutput} {r.Message}"));
        return $"{code} {mode} => {report.Verdict} {report.Score}分。{report.Summary} {cases}";
    }
}
