using Microsoft.Extensions.Configuration;
using ScratchJudge.Models;
using ScratchJudge.Services;
using Xunit;

namespace ScratchJudge.Tests;

public class AccountRosterTests
{
    [Fact]
    public void ShortExistingPassword_StillLogsIn_AndNewPasswordNeedsEightCharacters()
    {
        using var db = OpenTemp();
        db.Service.SeedDemoClassroom();
        var student = db.Service.GetUserByUsername("s70101");
        Assert.NotNull(student);
        Assert.True(db.Auth.VerifyPassword("s70101", student!.PasswordHash));

        var tooShort = db.Service.ChangeOwnPassword(student.Id, "s70101", "1234567");
        Assert.False(tooShort.Success);

        var changed = db.Service.ChangeOwnPassword(student.Id, "s70101", "bridge-701");
        Assert.True(changed.Success);
        var updated = db.Service.GetUserByUsername("s70101");
        Assert.True(db.Auth.VerifyPassword("bridge-701", updated!.PasswordHash));
    }

    [Fact]
    public void Teacher_CreatesAClass_AndCannotJoinAnExistingOne()
    {
        using var db = OpenTemp();
        var teacher = CreateTeacher(db, "teacherlin");
        var created = db.Service.CreateClass("703班", teacher.Id, assignCreator: true);
        Assert.True(created.Success);
        Assert.Equal(new[] { "703班" }, db.Service.ListManagedClassNames(teacher.Id));

        var duplicate = db.Service.CreateClass("703班", teacher.Id, assignCreator: true);
        Assert.False(duplicate.Success);
    }

    [Fact]
    public void SharedClass_CountsTowardEveryTeacherQuota()
    {
        using var db = OpenTemp();
        var lead = CreateTeacher(db, "lead");
        var partner = CreateTeacher(db, "partner");
        Assert.True(db.Service.CreateClass("704班", lead.Id, true).Success);
        Assert.True(db.Service.SetManagedClasses(partner.Id, ["704班"]).Success);
        Assert.True(db.Service.UpdateUser(lead.Id, new UpdateUserRequest(null, null, null, null, null, null, 2, true)).Success);
        Assert.True(db.Service.UpdateUser(partner.Id, new UpdateUserRequest(null, null, null, null, null, null, 1, true)).Success);

        var first = db.Service.CreateUser(new CreateUserRequest("s70401", "class-704", "一號", UserRoles.Student, "704班", 1, true), lead.Id);
        Assert.True(first.Success);

        var blocked = db.Service.ExplainQuotaBlock("704班", 1, enforce: true);
        Assert.Contains("上限是 1 人", blocked);

        Assert.False(db.Service.DeleteClass("704班").Success);
    }

    [Fact]
    public void BatchCreate_RejectsTheWholeClass_WhenQuotaWouldBeExceeded()
    {
        using var db = OpenTemp();
        var teacher = CreateTeacher(db, "homeroom");
        Assert.True(db.Service.CreateClass("705班", teacher.Id, true).Success);
        Assert.True(db.Service.UpdateUser(teacher.Id, new UpdateUserRequest(null, null, null, null, null, null, 1, true)).Success);
        teacher = db.Service.GetUserById(teacher.Id)!;

        var result = db.Service.BatchCreateStudentsBySeatRange(new BatchSeatRangeRequest(
            "705班", "s705", 1, 3, "custom", "class-705", "705班"), teacher);

        Assert.NotNull(result.Error);
        Assert.Empty(result.Created);
        Assert.Equal(0, db.Service.CountManagedStudents(teacher.Id));
    }

    private static User CreateTeacher(TempDb db, string username)
    {
        var created = db.Service.CreateUser(
            new CreateUserRequest(username, "teacher-88", username, UserRoles.Teacher, "資訊科", null, true),
            null);
        Assert.True(created.Success);
        return created.User!;
    }

    private static TempDb OpenTemp()
    {
        var dir = Path.Combine(Path.GetTempPath(), "sj-roster-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ServerSettings:DatabaseFile"] = Path.Combine(dir, "roster.db"),
                ["Auth:Secret"] = "roster-test-secret"
            })
            .Build();
        var auth = new AuthService(config);
        var service = new DatabaseService(config, auth, new ScratchSb3Builder(), new ScratchJudgeEngine());
        return new TempDb(dir, service, auth);
    }

    private sealed class TempDb : IDisposable
    {
        public TempDb(string directory, DatabaseService service, AuthService auth)
        {
            DirectoryPath = directory;
            Service = service;
            Auth = auth;
        }

        public string DirectoryPath { get; }
        public DatabaseService Service { get; }
        public AuthService Auth { get; }

        public void Dispose()
        {
            try { Directory.Delete(DirectoryPath, true); } catch { }
        }
    }
}
