using System.Net;
using Microsoft.Extensions.Configuration;
using ScratchJudge.Services;
using Xunit;

namespace ScratchJudge.Tests;

public class AccountSetupTests
{
    [Fact]
    public void FreshDatabase_HasNoAccounts_UntilFirstAdminIsCreated()
    {
        using var db = OpenTemp();
        Assert.Equal(0, db.Service.CountUsers());

        var weak = db.Service.CreateFirstAdmin("admin", "系統管理員", "admin");
        Assert.False(weak.Success);

        var same = db.Service.CreateFirstAdmin("schooladmin", "教務處", "schooladmin");
        Assert.False(same.Success);

        var created = db.Service.CreateFirstAdmin("schooladmin", "教務處", "bridge-8080");
        Assert.True(created.Success);
        Assert.Equal("Admin", created.User!.Role);
        Assert.Equal(1, db.Service.CountUsers());

        var second = db.Service.CreateFirstAdmin("otheradmin", "另一位", "bridge-8081");
        Assert.False(second.Success);
        Assert.Equal(1, db.Service.CountUsers());
    }

    [Fact]
    public void ClearAccounts_RemovesUsersAndSubmissions_AndKeepsProblems()
    {
        using var db = OpenTemp();
        db.Service.SeedDemoClassroom();
        Assert.True(db.Service.CountUsers() > 0);

        var cleared = db.Service.ClearAccounts();
        Assert.True(cleared.UsersRemoved > 0);
        Assert.True(cleared.SubmissionsRemoved > 0);
        Assert.Equal(86, cleared.ProblemsKept);
        Assert.Equal(0, db.Service.CountUsers());

        var created = db.Service.CreateFirstAdmin("schooladmin", "教務處", "bridge-8080");
        Assert.True(created.Success);
        Assert.Equal(1, db.Service.CountUsers());
    }

    [Fact]
    public void LoopbackAddresses_AreTheOnlyOnesThatCanSetUp()
    {
        Assert.True(LocalSetup.IsLoopback(IPAddress.Loopback));
        Assert.True(LocalSetup.IsLoopback(IPAddress.IPv6Loopback));
        Assert.True(LocalSetup.IsLoopback(IPAddress.Parse("::ffff:127.0.0.1")));
        Assert.False(LocalSetup.IsLoopback(IPAddress.Parse("10.0.0.8")));
        Assert.False(LocalSetup.IsLoopback(null));
    }

    private static TempDb OpenTemp()
    {
        var dir = Path.Combine(Path.GetTempPath(), "sj-setup-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ServerSettings:DatabaseFile"] = Path.Combine(dir, "setup.db"),
                ["Auth:Secret"] = "setup-test-secret"
            })
            .Build();
        var service = new DatabaseService(config, new AuthService(config), new ScratchSb3Builder(), new ScratchJudgeEngine());
        return new TempDb(dir, service);
    }

    private sealed class TempDb : IDisposable
    {
        public TempDb(string directory, DatabaseService service)
        {
            DirectoryPath = directory;
            Service = service;
        }

        public string DirectoryPath { get; }
        public DatabaseService Service { get; }

        public void Dispose()
        {
            try { Directory.Delete(DirectoryPath, true); } catch { }
        }
    }
}
