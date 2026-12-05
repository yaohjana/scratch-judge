using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using ScratchJudge.Models;

namespace ScratchJudge.Services;

public static class ProblemCatalog
{
    private static readonly JsonSerializerOptions FileOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true
    };

    public static List<Problem> Load()
    {
        var dir = FindProblemsDirectory();
        var files = Directory.GetFiles(dir, "*.json")
            .Where(f => !Path.GetFileName(f).StartsWith('_'))
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (files.Count == 0)
            throw new InvalidOperationException($"題目資料夾沒有任何題目檔：{dir}");

        var problems = new List<Problem>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var file in files)
        {
            ProblemFileDto dto;
            try
            {
                dto = JsonSerializer.Deserialize<ProblemFileDto>(File.ReadAllText(file), FileOptions)
                      ?? throw new InvalidOperationException("檔案是空的。");
            }
            catch (Exception ex) when (ex is not InvalidOperationException)
            {
                throw new InvalidOperationException($"無法讀取題目檔 {Path.GetFileName(file)}：{ex.Message}", ex);
            }

            if (string.IsNullOrWhiteSpace(dto.Code) || string.IsNullOrWhiteSpace(dto.Title))
                throw new InvalidOperationException($"題目檔 {Path.GetFileName(file)} 缺少 code 或 title。");
            if (!seen.Add(dto.Code))
                throw new InvalidOperationException($"題號重複：{dto.Code}");
            if (dto.Judge.TestCases.Count == 0)
                throw new InvalidOperationException($"題目 {dto.Code} 沒有測資（judge.testCases）。");

            problems.Add(ToProblem(dto));
        }

        return problems.OrderBy(p => p.OrderIndex).ThenBy(p => p.Code, StringComparer.Ordinal).ToList();
    }

    internal static void Export(IReadOnlyList<Problem> problems, string directory)
    {
        Directory.CreateDirectory(directory);
        foreach (var problem in problems)
        {
            var dto = FromProblem(problem);
            var json = JsonSerializer.Serialize(dto, FileOptions);
            File.WriteAllText(Path.Combine(directory, $"{problem.Code}.json"), json);
        }
    }

    internal static string FindProblemsDirectory()
    {
        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
        {
            var dir = new DirectoryInfo(start);
            for (var i = 0; i < 8 && dir != null; i++)
            {
                if (File.Exists(Path.Combine(dir.FullName, "ScratchJudge.csproj"))
                    && File.Exists(Path.Combine(dir.FullName, "Problems", "B01.json")))
                {
                    return Path.Combine(dir.FullName, "Problems");
                }
                dir = dir.Parent;
            }
        }

        var published = Path.Combine(AppContext.BaseDirectory, "Problems");
        if (File.Exists(Path.Combine(published, "B01.json")))
            return published;

        throw new InvalidOperationException("找不到題目資料夾 Problems/B01.json。請確認題目檔放在專案的 Problems 目錄。");
    }

    private static Problem ToProblem(ProblemFileDto dto)
    {
        var hints = dto.Hints ?? new List<HintBlockItem>();
        var steps = dto.RecommendedSteps ?? new List<StudioBlockStep>();
        return new Problem
        {
            Code = dto.Code.Trim(),
            Title = dto.Title.Trim(),
            Difficulty = string.IsNullOrWhiteSpace(dto.Difficulty) ? DifficultyLevels.Beginner : dto.Difficulty.Trim(),
            Category = dto.Category?.Trim() ?? string.Empty,
            Story = dto.Story ?? string.Empty,
            Description = dto.Description ?? string.Empty,
            InputSpec = dto.InputSpec ?? string.Empty,
            OutputSpec = dto.OutputSpec ?? string.Empty,
            HintBlocksJson = JsonSerializer.Serialize(hints),
            StarterConfigJson = JsonSerializer.Serialize(new { recommendedSteps = steps }),
            JudgeRulesJson = JsonSerializer.Serialize(dto.Judge),
            XpReward = dto.XpReward,
            OrderIndex = dto.OrderIndex,
            IsActive = dto.IsActive
        };
    }

    private static ProblemFileDto FromProblem(Problem problem)
    {
        var hints = JsonSerializer.Deserialize<List<HintBlockItem>>(problem.HintBlocksJson, FileOptions) ?? new();
        var steps = new List<StudioBlockStep>();
        using (var starter = JsonDocument.Parse(problem.StarterConfigJson))
        {
            if (starter.RootElement.TryGetProperty("recommendedSteps", out var stepsEl))
            {
                steps = JsonSerializer.Deserialize<List<StudioBlockStep>>(stepsEl.GetRawText(), FileOptions) ?? new();
            }
        }

        var judge = JsonSerializer.Deserialize<ProblemJudgeSpec>(problem.JudgeRulesJson, FileOptions) ?? new ProblemJudgeSpec();
        return new ProblemFileDto
        {
            Code = problem.Code,
            Title = problem.Title,
            Difficulty = problem.Difficulty,
            Category = problem.Category,
            XpReward = problem.XpReward,
            OrderIndex = problem.OrderIndex,
            IsActive = problem.IsActive,
            Story = problem.Story,
            Description = problem.Description,
            InputSpec = problem.InputSpec,
            OutputSpec = problem.OutputSpec,
            Hints = hints,
            RecommendedSteps = steps,
            Judge = judge
        };
    }

    private sealed class ProblemFileDto
    {
        public string Code { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string Difficulty { get; set; } = DifficultyLevels.Beginner;
        public string Category { get; set; } = string.Empty;
        public int XpReward { get; set; } = 100;
        public int OrderIndex { get; set; } = 1;
        public bool IsActive { get; set; } = true;
        public string Story { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string InputSpec { get; set; } = string.Empty;
        public string OutputSpec { get; set; } = string.Empty;
        public List<HintBlockItem> Hints { get; set; } = new();
        public List<StudioBlockStep> RecommendedSteps { get; set; } = new();
        public ProblemJudgeSpec Judge { get; set; } = new();
    }
}
