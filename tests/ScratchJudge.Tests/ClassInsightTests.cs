using System.Text.Json;
using Microsoft.Extensions.Configuration;
using ScratchJudge.Services;
using Xunit;

namespace ScratchJudge.Tests;

public class ClassInsightTests
{
    [Fact]
    public void ClassMatrix_HighlightsTheStageWithTheLowestPassRate()
    {
        var dir = Path.Combine(Path.GetTempPath(), "sj-insight-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ServerSettings:DatabaseFile"] = Path.Combine(dir, "insight.db"),
                ["Auth:Secret"] = "insight-test-secret"
            })
            .Build();

        var db = new DatabaseService(config, new AuthService(config), new ScratchSb3Builder(), new ScratchJudgeEngine());
        db.SeedDemoClassroom();
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(db.GetClassProgressMatrix("701班")));
        var summary = doc.RootElement.GetProperty("summary");

        Assert.Equal(5, summary.GetProperty("studentCount").GetInt32());
        Assert.Equal("E01", summary.GetProperty("lowestAc").GetProperty("code").GetString());
        Assert.Equal(0, summary.GetProperty("lowestAc").GetProperty("acRate").GetDouble());
        Assert.Equal("B01", summary.GetProperty("mostAttempts").GetProperty("code").GetString());
        Assert.Equal("WA", summary.GetProperty("failureVerdict").GetProperty("verdict").GetString());

        var sawE01 = false;
        foreach (var stage in summary.GetProperty("stages").EnumerateArray())
        {
            if (stage.GetProperty("code").GetString() != "E01") continue;
            sawE01 = true;
            Assert.Equal("WA", stage.GetProperty("topFailureVerdict").GetString());
        }
        Assert.True(sawE01);
    }
}
