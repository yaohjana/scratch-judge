using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ScratchJudge.Models;

namespace ScratchJudge.Services;

public class AuthService
{
    private readonly byte[] _hmacKey;

    public AuthService(IConfiguration config)
    {
        var secret = ResolveSecret(config);
        _hmacKey = SHA256.HashData(Encoding.UTF8.GetBytes(secret));
    }

    private static string ResolveSecret(IConfiguration config)
    {
        var configured = config["Auth:Secret"];
        if (!string.IsNullOrWhiteSpace(configured))
            return configured.Trim();

        var path = Path.Combine(ResolveDataDirectory(config), "auth.secret");
        if (File.Exists(path))
        {
            var existing = File.ReadAllText(path).Trim();
            if (!string.IsNullOrWhiteSpace(existing))
                return existing;
        }

        var created = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, created);
        return created;
    }

    private static string ResolveDataDirectory(IConfiguration config)
    {
        var dbFile = config["ServerSettings:DatabaseFile"] ?? "scratch_judge.db";
        if (Path.IsPathRooted(dbFile))
        {
            var dir = Path.GetDirectoryName(dbFile);
            return string.IsNullOrEmpty(dir) ? Directory.GetCurrentDirectory() : dir;
        }

        if (File.Exists(Path.Combine(Directory.GetCurrentDirectory(), "ScratchJudge.csproj")))
            return Directory.GetCurrentDirectory();

        return AppContext.BaseDirectory;
    }

    public string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 10000, HashAlgorithmName.SHA256, 32);
        return $"{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    public bool VerifyPassword(string password, string storedHash)
    {
        var parts = storedHash.Split(':');
        if (parts.Length != 2) return false;
        try
        {
            var salt = Convert.FromBase64String(parts[0]);
            var expected = Convert.FromBase64String(parts[1]);
            var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, 10000, HashAlgorithmName.SHA256, 32);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch
        {
            return false;
        }
    }

    public string CreateToken(User user)
    {
        var payloadObj = new TokenPayload(user.Id, user.Username, user.Role, DateTimeOffset.UtcNow.AddDays(7).ToUnixTimeSeconds());
        var payloadBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payloadObj));
        var payloadB64 = Base64UrlEncode(payloadBytes);
        var sig = ComputeSignature(payloadB64);
        return $"{payloadB64}.{sig}";
    }

    public TokenPayload? ValidateToken(string? token)
    {
        if (string.IsNullOrWhiteSpace(token)) return null;
        var parts = token.Split('.');
        if (parts.Length != 2) return null;

        var expectedSig = ComputeSignature(parts[0]);
        if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(parts[1]), Encoding.UTF8.GetBytes(expectedSig)))
            return null;

        try
        {
            var json = Encoding.UTF8.GetString(Base64UrlDecode(parts[0]));
            var payload = JsonSerializer.Deserialize<TokenPayload>(json);
            if (payload == null) return null;
            if (payload.Exp < DateTimeOffset.UtcNow.ToUnixTimeSeconds()) return null;
            return payload;
        }
        catch
        {
            return null;
        }
    }

    private string ComputeSignature(string data)
    {
        using var hmac = new HMACSHA256(_hmacKey);
        var bytes = hmac.ComputeHash(Encoding.UTF8.GetBytes(data));
        return Base64UrlEncode(bytes);
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string s)
    {
        var padded = s.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }

    public record TokenPayload(int UserId, string Username, string Role, long Exp);
}
