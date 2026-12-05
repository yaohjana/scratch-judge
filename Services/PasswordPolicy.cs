namespace ScratchJudge.Services;

internal static class PasswordPolicy
{
    public const int MinLength = 8;

    public static string? Validate(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < MinLength)
            return "密碼至少要 8 個字元。";
        if (password.Length > 64)
            return "密碼請在 64 個字元以內。";
        return null;
    }
}
