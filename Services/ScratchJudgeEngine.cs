using System.Diagnostics;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using ScratchJudge.Models;

namespace ScratchJudge.Services;

public class ScratchJudgeEngine
{
    private static readonly HashSet<string> HatOpcodes = new(StringComparer.Ordinal)
    {
        "event_whenflagclicked",
        "event_whenkeypressed",
        "event_whenthisspriteclicked",
        "event_whenbackdropswitchesto",
        "event_whengreaterthan",
        "event_whenbroadcastreceived",
        "control_start_as_clone",
        "procedures_definition"
    };

    public (JudgeReport Report, string ExtractedProjectJson) Evaluate(byte[] fileBytes, string fileName, ProblemJudgeSpec spec)
    {
        var sw = Stopwatch.StartNew();
        string projectJson;

        try
        {
            projectJson = ExtractProjectJson(fileBytes, fileName);
        }
        catch (Exception ex)
        {
            sw.Stop();
            return (new JudgeReport
            {
                Verdict = "RE",
                Score = 0,
                ExecutionTimeMs = (int)sw.ElapsedMilliseconds,
                Summary = $"檔案解析失敗：{ex.Message} 請確認上傳的是 Scratch 3.0 匯出的 .sb3 檔案或有效的 project.json。"
            }, "{}");
        }

        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(projectJson);
        }
        catch (Exception ex)
        {
            sw.Stop();
            return (new JudgeReport
            {
                Verdict = "RE",
                Score = 0,
                ExecutionTimeMs = (int)sw.ElapsedMilliseconds,
                Summary = $"project.json 格式損毀：{ex.Message}"
            }, "{}");
        }

        using (doc)
        {
            var root = doc.RootElement;
            if (!root.TryGetProperty("targets", out var targetsCheck) || targetsCheck.ValueKind != JsonValueKind.Array)
            {
                sw.Stop();
                return (new JudgeReport
                {
                    Verdict = "RE",
                    Score = 0,
                    ExecutionTimeMs = (int)sw.ElapsedMilliseconds,
                    Summary = "此檔案不是有效的 Scratch 3.0 專案（缺少 targets 結構）。"
                }, projectJson);
            }

            var targets = ScratchVirtualMachine.ParseTargets(root);
            var spriteCount = targets.Count(t => !t.IsStage);

            // AST analysis across all targets
            var allOpcodes = new HashSet<string>(StringComparer.Ordinal);
            var activeOpcodes = new HashSet<string>(StringComparer.Ordinal);
            var nestingPairs = new HashSet<(string Parent, string Child)>();
            int totalBlocks = 0;
            int activeBlocks = 0;

            foreach (var target in targets)
            {
                totalBlocks += target.Blocks.Count;
                var visited = new HashSet<string>(StringComparer.Ordinal);

                foreach (var kv in target.Blocks)
                {
                    var op = ScratchVirtualMachine.GetOpcode(kv.Value);
                    if (!string.IsNullOrEmpty(op)) allOpcodes.Add(op);
                }

                // Walk from every hat block
                foreach (var kv in target.Blocks)
                {
                    var op = ScratchVirtualMachine.GetOpcode(kv.Value);
                    if (HatOpcodes.Contains(op))
                    {
                        TraverseAst(target, kv.Key, visited, activeOpcodes, new Stack<string>(), nestingPairs);
                    }
                }

                activeBlocks += visited.Count;
            }

            int orphanBlocks = Math.Max(0, totalBlocks - activeBlocks);
            var structureWarnings = new List<string>();
            bool hasStructureError = false;

            // Check Hat Opcodes
            foreach (var reqHat in spec.RequiredHatOpcodes)
            {
                if (!activeOpcodes.Contains(reqHat))
                {
                    hasStructureError = true;
                    structureWarnings.Add($"缺少必備事件起手積木：{TranslateOpcode(reqHat)}");
                }
            }

            // Check Required Opcodes (must be reachable/active, not orphaned!)
            foreach (var reqOp in spec.RequiredOpcodes)
            {
                if (!activeOpcodes.Contains(reqOp))
                {
                    hasStructureError = true;
                    if (allOpcodes.Contains(reqOp))
                        structureWarnings.Add($"偵測到「{TranslateOpcode(reqOp)}」積木，但它未連接到綠旗主程式串流中！");
                    else
                        structureWarnings.Add($"缺少題目要求使用的積木：{TranslateOpcode(reqOp)}");
                }
            }

            // Check Forbidden Opcodes
            foreach (var forb in spec.ForbiddenOpcodes)
            {
                if (activeOpcodes.Contains(forb))
                {
                    hasStructureError = true;
                    structureWarnings.Add($"不可使用限制積木：{TranslateOpcode(forb)}");
                }
            }

            // Check Required Nesting
            foreach (var nest in spec.RequiredNesting)
            {
                if (!nestingPairs.Contains((nest.ParentOpcode, nest.ChildOpcode)))
                {
                    hasStructureError = true;
                    var desc = string.IsNullOrWhiteSpace(nest.Description)
                        ? $"「{TranslateOpcode(nest.ChildOpcode)}」必須包在「{TranslateOpcode(nest.ParentOpcode)}」積木裡面"
                        : nest.Description;
                    structureWarnings.Add(desc);
                }
            }

            if (activeBlocks < spec.MinBlocks)
            {
                hasStructureError = true;
                structureWarnings.Add($"有效連接的積木數量不足（目前 {activeBlocks} 個，題目至少需要 {spec.MinBlocks} 個）。");
            }

            var testResults = new List<TestCaseResult>();
            bool anyTle = false;
            int totalScore = 0;

            foreach (var tc in spec.TestCases)
            {
                if (tc.CheckType == "StaticAST")
                {
                    bool passed = !hasStructureError;
                    int earned = passed ? tc.Weight : 0;
                    totalScore += earned;
                    testResults.Add(new TestCaseResult
                    {
                        Name = tc.Name,
                        Passed = passed,
                        ScoreEarned = earned,
                        MaxScore = tc.Weight,
                        InputSummary = "靜態積木結構檢查",
                        ActualOutput = passed ? $"有效積木 {activeBlocks} 個，結構符合要求" : string.Join("；", structureWarnings),
                        ExpectedOutputSummary = "符合指定事件起手與核心積木結構",
                        Message = passed ? "積木結構與巢狀邏輯檢查通過！" : (string.IsNullOrEmpty(tc.FailureHint) ? string.Join("；", structureWarnings) : $"{string.Join("；", structureWarnings)}（提示：{tc.FailureHint}）")
                    });
                    continue;
                }

                // Dynamic VM execution for this test case
                var vm = new ScratchVirtualMachine();
                var vmRes = vm.Execute(root, tc.Inputs);
                if (vmRes.TimedOut) anyTle = true;

                var (passedDynamic, actualStr, expectedStr, diagMsg) = EvaluateTestCaseOutcome(tc, vmRes);

                // Note: if required structure failed (e.g., hardcoded answer without required loop/if/ask), do not award full AC
                int earnedDynamic = passedDynamic ? tc.Weight : 0;
                totalScore += earnedDynamic;

                testResults.Add(new TestCaseResult
                {
                    Name = tc.Name,
                    Passed = passedDynamic,
                    ScoreEarned = earnedDynamic,
                    MaxScore = tc.Weight,
                    InputSummary = tc.Inputs.Count > 0 ? $"輸入：[{string.Join(", ", tc.Inputs)}]" : "無輸入（點擊綠旗直接執行）",
                    ActualOutput = actualStr,
                    ExpectedOutputSummary = expectedStr,
                    Message = passedDynamic ? "測資輸出完全正確！" : diagMsg
                });
            }

            sw.Stop();
            totalScore = Math.Clamp(totalScore, 0, 100);

            string verdict;
            if (anyTle)
            {
                verdict = "TLE";
            }
            else if (hasStructureError && totalScore < 100)
            {
                verdict = "PE"; // Structure / Presentation / Pattern Error
            }
            else if (hasStructureError && totalScore == 100)
            {
                // Even if output matched by accident (hardcoding), enforce structure check
                verdict = "PE";
                totalScore = Math.Max(0, totalScore - 20);
            }
            else if (totalScore >= 100)
            {
                verdict = "AC";
            }
            else
            {
                verdict = "WA";
            }

            string summary = verdict switch
            {
                "AC" => $"恭喜過關（Accepted）！所有 {testResults.Count} 項自動檢核全部通過，獲得 100 分！",
                "PE" => $"程式積木結構未達關卡規定（Pattern Error）：{string.Join("；", structureWarnings)}",
                "TLE" => "執行逾時（Time Limit Exceeded）：迴圈步數超過上限，請檢查重複直到或迴圈停止條件。",
                "WA" => $"答案未通過（Wrong Answer）：通過 {testResults.Count(r => r.Passed)} / {testResults.Count} 項測資，請查看下方測資比對與提示。",
                _ => "評測完成"
            };

            var report = new JudgeReport
            {
                Verdict = verdict,
                Score = totalScore,
                ExecutionTimeMs = Math.Max(1, (int)sw.ElapsedMilliseconds),
                TotalBlocks = totalBlocks,
                ActiveBlocks = activeBlocks,
                OrphanBlocks = orphanBlocks,
                SpriteCount = spriteCount,
                DetectedOpcodes = activeOpcodes.OrderBy(x => x).ToList(),
                StructureWarnings = structureWarnings,
                Summary = summary,
                TestCaseResults = testResults
            };

            return (report, projectJson);
        }
    }

    private static (bool Passed, string Actual, string Expected, string Message) EvaluateTestCaseOutcome(JudgeTestCase tc, ScratchVmResult vmRes)
    {
        if (vmRes.TimedOut)
        {
            return (false, "執行逾時（超過 20,000 步）", string.Join(" / ", tc.ExpectedOutputs), vmRes.ErrorMessage ?? "迴圈超過安全步數限制。");
        }

        if (!string.IsNullOrEmpty(vmRes.ErrorMessage))
        {
            return (false, $"執行錯誤：{vmRes.ErrorMessage}", string.Join(" / ", tc.ExpectedOutputs), vmRes.ErrorMessage);
        }

        switch (tc.CheckType)
        {
            case "ExecutionSayContains":
            {
                var actualJoined = vmRes.SaidOutputs.Count > 0 ? string.Join(" → ", vmRes.SaidOutputs) : "（角色沒有說出任何文字）";
                var expectedDesc = string.Join(" 且包含 ", tc.ExpectedOutputs);
                bool ok = tc.ExpectedOutputs.All(exp =>
                    vmRes.SaidOutputs.Any(said => NormalizeText(said).Contains(NormalizeText(exp), StringComparison.OrdinalIgnoreCase)));
                var msg = ok ? "通過" : $"角色說出的內容未包含預期結果「{expectedDesc}」。{(string.IsNullOrEmpty(tc.FailureHint) ? "" : "提示：" + tc.FailureHint)}";
                return (ok, actualJoined, $"說出內容包含：{expectedDesc}", msg);
            }

            case "ExecutionSayExact":
            {
                var actualJoined = vmRes.SaidOutputs.Count > 0 ? string.Join(" → ", vmRes.SaidOutputs) : "（角色沒有說出任何文字）";
                var expectedDesc = string.Join(" → ", tc.ExpectedOutputs);
                bool ok = tc.ExpectedOutputs.Count == vmRes.SaidOutputs.Count &&
                          tc.ExpectedOutputs.Zip(vmRes.SaidOutputs, (e, a) => string.Equals(NormalizeText(e), NormalizeText(a), StringComparison.OrdinalIgnoreCase)).All(b => b);
                // Also allow matching the last N outputs if student printed extra prompt or if single expected matches last output when single item
                if (!ok && tc.ExpectedOutputs.Count > 0 && vmRes.SaidOutputs.Count >= tc.ExpectedOutputs.Count)
                {
                    var tail = vmRes.SaidOutputs.Skip(vmRes.SaidOutputs.Count - tc.ExpectedOutputs.Count).ToList();
                    ok = tc.ExpectedOutputs.Zip(tail, (e, a) => string.Equals(NormalizeText(e), NormalizeText(a), StringComparison.OrdinalIgnoreCase)).All(b => b);
                }
                var msg = ok ? "通過" : $"輸出順序或文字不符，預期為「{expectedDesc}」。{(string.IsNullOrEmpty(tc.FailureHint) ? "" : "提示：" + tc.FailureHint)}";
                return (ok, actualJoined, $"依序說出：{expectedDesc}", msg);
            }

            case "ExecutionPosition":
            {
                double expX = tc.ExpectedX ?? 0;
                double expY = tc.ExpectedY ?? 0;
                double tol = tc.Tolerance > 0 ? tc.Tolerance : 2.0;
                bool posOk = Math.Abs(vmRes.FinalX - expX) <= tol && Math.Abs(vmRes.FinalY - expY) <= tol;
                bool textOk = tc.ExpectedOutputs.Count == 0 || tc.ExpectedOutputs.All(exp =>
                    vmRes.SaidOutputs.Any(said => NormalizeText(said).Contains(NormalizeText(exp), StringComparison.OrdinalIgnoreCase)));
                bool ok = posOk && textOk;
                var actualPos = $"座標 ({vmRes.FinalX:0.##}, {vmRes.FinalY:0.##})" +
                                (vmRes.SaidOutputs.Count > 0 ? $"，說出：{string.Join(", ", vmRes.SaidOutputs)}" : "");
                var expStr = $"座標 ({expX:0.##}, {expY:0.##})" +
                             (tc.ExpectedOutputs.Count > 0 ? $"，說出包含：{string.Join(", ", tc.ExpectedOutputs)}" : "");
                var msg = ok ? "通過" : $"角色最終位置或對話未達目標。{(string.IsNullOrEmpty(tc.FailureHint) ? "" : "提示：" + tc.FailureHint)}";
                return (ok, actualPos, expStr, msg);
            }

            case "ExecutionVariable":
            {
                var varName = tc.TargetVariableName ?? string.Empty;
                vmRes.Variables.TryGetValue(varName, out var actualVal);
                actualVal ??= "（未找到變數）";
                var exp = tc.ExpectedOutputs.FirstOrDefault() ?? string.Empty;
                bool ok = string.Equals(NormalizeText(actualVal), NormalizeText(exp), StringComparison.OrdinalIgnoreCase);
                return (ok, $"{varName} = {actualVal}", $"{varName} = {exp}", ok ? "通過" : $"變數 {varName} 的結果不符。{tc.FailureHint}");
            }

            default:
                return (false, "不支援的檢查模式", "", "題目設定錯誤");
        }
    }

    private static string NormalizeText(string s)
    {
        return s.Trim()
            .Replace("！", "!")
            .Replace("，", ",")
            .Replace("：", ":")
            .Replace("　", " ");
    }

    private void TraverseAst(
        ScratchTargetModel target,
        string blockId,
        HashSet<string> visited,
        HashSet<string> activeOpcodes,
        Stack<string> controlStack,
        HashSet<(string Parent, string Child)> nestingPairs)
    {
        if (string.IsNullOrEmpty(blockId) || !visited.Add(blockId)) return;
        if (!target.Blocks.TryGetValue(blockId, out var block)) return;

        var opcode = ScratchVirtualMachine.GetOpcode(block);
        if (!string.IsNullOrEmpty(opcode))
        {
            activeOpcodes.Add(opcode);
            foreach (var ancestor in controlStack)
            {
                nestingPairs.Add((ancestor, opcode));
            }
        }

        // Traverse inputs (both nested reporters and SUBSTACK/SUBSTACK2)
        if (block.TryGetProperty("inputs", out var inputs) && inputs.ValueKind == JsonValueKind.Object)
        {
            foreach (var prop in inputs.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.Array && prop.Value.GetArrayLength() >= 2)
                {
                    if (prop.Value[1].ValueKind == JsonValueKind.String)
                    {
                        var childId = prop.Value[1].GetString();
                        if (!string.IsNullOrEmpty(childId))
                        {
                            bool isSubstack = prop.Name.StartsWith("SUBSTACK", StringComparison.Ordinal);
                            if (isSubstack && !string.IsNullOrEmpty(opcode))
                            {
                                controlStack.Push(opcode);
                                TraverseAst(target, childId, visited, activeOpcodes, controlStack, nestingPairs);
                                controlStack.Pop();
                            }
                            else
                            {
                                TraverseAst(target, childId, visited, activeOpcodes, controlStack, nestingPairs);
                            }
                        }
                    }
                }
            }
        }

        var nextId = ScratchVirtualMachine.GetNextBlockId(block);
        if (!string.IsNullOrEmpty(nextId))
        {
            TraverseAst(target, nextId, visited, activeOpcodes, controlStack, nestingPairs);
        }
    }

    private static string ExtractProjectJson(byte[] fileBytes, string fileName)
    {
        if (fileBytes.Length == 0)
            throw new InvalidOperationException("上傳的檔案是空的。");

        // Check ZIP magic bytes PK (0x50, 0x4B)
        bool looksLikeZip = fileBytes.Length >= 4 && fileBytes[0] == 0x50 && fileBytes[1] == 0x4B;
        if (looksLikeZip || fileName.EndsWith(".sb3", StringComparison.OrdinalIgnoreCase))
        {
            using var ms = new MemoryStream(fileBytes);
            using var archive = new ZipArchive(ms, ZipArchiveMode.Read);
            var entry = archive.GetEntry("project.json") ??
                        archive.Entries.FirstOrDefault(e => e.Name.Equals("project.json", StringComparison.OrdinalIgnoreCase));
            if (entry == null)
                throw new InvalidOperationException("在 .sb3 壓縮檔中找不到 project.json。");

            using var reader = new StreamReader(entry.Open(), Encoding.UTF8);
            return reader.ReadToEnd();
        }

        // Otherwise treat as raw JSON if it starts with '{'
        var text = Encoding.UTF8.GetString(fileBytes).TrimStart('\uFEFF', ' ', '\r', '\n', '\t');
        if (!text.StartsWith('{'))
            throw new InvalidOperationException("檔案既不是有效的 .sb3 壓縮檔，也不是 project.json 文字檔。");
        return text;
    }

    public static string TranslateOpcode(string opcode) => opcode switch
    {
        "event_whenflagclicked" => "當綠旗被點擊 (event_whenflagclicked)",
        "event_broadcast" => "廣播 (event_broadcast)",
        "event_broadcastandwait" => "廣播並等待 (event_broadcastandwait)",
        "event_whenbroadcastreceived" => "當我收到訊息 (event_whenbroadcastreceived)",
        "looks_say" => "說出... (looks_say)",
        "looks_sayforsecs" => "說出...持續幾秒 (looks_sayforsecs)",
        "motion_gotoxy" => "定位到 x:... y:... (motion_gotoxy)",
        "motion_movesteps" => "移動...點 (motion_movesteps)",
        "motion_turnright" => "右轉...度 (motion_turnright)",
        "motion_turnleft" => "左轉...度 (motion_turnleft)",
        "motion_changexby" => "x 改變... (motion_changexby)",
        "motion_changeyby" => "y 改變... (motion_changeyby)",
        "motion_setx" => "x 設為... (motion_setx)",
        "motion_sety" => "y 設為... (motion_sety)",
        "control_repeat" => "重複...次 (control_repeat)",
        "control_repeat_until" => "重複直到... (control_repeat_until)",
        "control_if" => "如果...那麼 (control_if)",
        "control_if_else" => "如果...那麼...否則 (control_if_else)",
        "sensing_askandwait" => "詢問...並等待 (sensing_askandwait)",
        "sensing_answer" => "詢問的答案 (sensing_answer)",
        "operator_mod" => "取餘數 (operator_mod)",
        "operator_add" => "加法運算 (operator_add)",
        "operator_subtract" => "減法運算 (operator_subtract)",
        "operator_multiply" => "乘法運算 (operator_multiply)",
        "operator_divide" => "除法運算 (operator_divide)",
        "operator_and" => "且 and (operator_and)",
        "operator_or" => "或 or (operator_or)",
        "operator_mathop" => "數學函式運算 (operator_mathop)",
        "operator_length" => "字串長度 (operator_length)",
        "operator_join" => "字串組合 (operator_join)",
        "data_setvariableto" => "變數設為... (data_setvariableto)",
        "data_changevariableby" => "變數改變... (data_changevariableby)",
        "data_addtolist" => "新增項目到清單 (data_addtolist)",
        _ => opcode
    };
}
