using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ScratchJudge.Models;

namespace ScratchJudge.Services;

public class ScratchSb3Builder
{
    private const string BackdropMd5 = "cd21514d0531fdffb22204e0ec5ed84a.svg";
    private const string CatMd5 = "bcf454acf82e4504149f7ffe07081dbc.svg";

    private const string BackdropSvg = """<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#ffffff"/></svg>""";

    private const string CatSvg = """<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="96" height="100" viewBox="0 0 96 100"><circle cx="48" cy="48" r="36" fill="#FF8C1A" stroke="#000" stroke-width="2"/><polygon points="20,25 30,5 40,20" fill="#FF8C1A" stroke="#000" stroke-width="2"/><polygon points="76,25 66,5 56,20" fill="#FF8C1A" stroke="#000" stroke-width="2"/><circle cx="36" cy="42" r="5" fill="#fff"/><circle cx="60" cy="42" r="5" fill="#fff"/><circle cx="37" cy="42" r="2.5" fill="#000"/><circle cx="61" cy="42" r="2.5" fill="#000"/><path d="M 38 58 Q 48 66 58 58" stroke="#000" stroke-width="2" fill="none"/></svg>""";

    public byte[] PackageProjectJsonToSb3(string projectJson)
    {
        using var ms = new MemoryStream();
        using (var archive = new ZipArchive(ms, ZipArchiveMode.Create, true))
        {
            WriteZipText(archive, "project.json", projectJson);
            WriteZipText(archive, BackdropMd5, BackdropSvg);
            WriteZipText(archive, CatMd5, CatSvg);
        }
        return ms.ToArray();
    }

    private static void WriteZipText(ZipArchive archive, string entryName, string content)
    {
        var entry = archive.CreateEntry(entryName, CompressionLevel.Optimal);
        using var writer = new StreamWriter(entry.Open(), new UTF8Encoding(false));
        writer.Write(content);
    }

    public string BuildStarterProjectJson(string problemCode)
    {
        var b = new Sb3ProjectGraph();
        var flagId = b.AddBlock("event_whenflagclicked", topLevel: true, x: 80, y: 80);

        switch (problemCode)
        {
            case "B01":
                b.ChainNext(flagId, b.AddSay("請修改這裡的文字"));
                break;
            case "B02":
                b.ChainNext(flagId, b.AddGoto("0", "0"));
                break;
            case "B03":
                b.EnsureVariable("邊數", "4");
                break;
            case "E01":
            case "E02":
                b.ChainNext(flagId, b.AddAsk("請輸入數字："));
                break;
            case "E03":
                b.EnsureVariable("上底", "0");
                b.EnsureVariable("下底", "0");
                b.EnsureVariable("高", "0");
                b.EnsureVariable("面積", "0");
                break;
            case "I01":
                b.EnsureVariable("N", "0");
                b.EnsureVariable("i", "1");
                b.EnsureVariable("總和", "0");
                break;
            case "I02":
                b.EnsureVariable("N", "0");
                b.EnsureVariable("i", "1");
                b.EnsureVariable("數量", "0");
                break;
            case "I03":
                b.EnsureVariable("計數", "0");
                break;
            case "A01":
                b.EnsureVariable("最大值", "0");
                b.EnsureVariable("目前輸入", "0");
                b.EnsureList("寶石戰力");
                break;
            case "A02":
                b.EnsureVariable("N", "0");
                b.EnsureVariable("i", "2");
                b.EnsureVariable("因數個數", "0");
                break;
            case "A03":
                b.EnsureVariable("N", "0");
                b.EnsureVariable("a", "1");
                b.EnsureVariable("b", "1");
                b.EnsureVariable("下一個", "0");
                break;
        }

        return b.ToProjectJson();
    }

    public string BuildReferenceSolutionJson(string problemCode, string mode = "sample_ac", string? starterConfigJson = null)
    {
        if (problemCode.StartsWith("C0", StringComparison.Ordinal))
            return BuildCitadelReference(problemCode, mode);

        var b = new Sb3ProjectGraph();

        if (mode == "sample_pe")
        {
            // Disconnected / missing hat block to trigger PE
            b.AddSay("你好，Scratch！", topLevel: true, x: 100, y: 120);
            return b.ToProjectJson();
        }

        List<StudioBlockStep>? recommendedSteps = null;
        if (!string.IsNullOrWhiteSpace(starterConfigJson))
        {
            try
            {
                using var doc = JsonDocument.Parse(starterConfigJson);
                if (doc.RootElement.TryGetProperty("recommendedSteps", out var stepsEl) && stepsEl.ValueKind == JsonValueKind.Array)
                {
                    recommendedSteps = JsonSerializer.Deserialize<List<StudioBlockStep>>(
                        stepsEl.GetRawText(),
                        new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                }
            }
            catch { /* fallback to legacy hardcoded switch below */ }
        }

        if (mode == "sample_wa")
        {
            if (recommendedSteps != null && recommendedSteps.Count > 0)
            {
                // Keep all structural blocks (loops, ifs, asks, variables) so AST checks pass,
                // while altering outputs and coordinates so dynamic test cases fail with WA.
                var waSteps = recommendedSteps.Select(s =>
                {
                    var t = (s.Type ?? "").Trim().ToLowerInvariant();
                    if (t is "say" or "say_var" or "say_answer" or "say_expr")
                        return new StudioBlockStep("say", "錯誤的測試答案_WA", null, null);
                    if (t == "goto")
                        return new StudioBlockStep("goto", "199", "199", null);
                    if (t == "change_x")
                        return new StudioBlockStep("change_x", "17", null, null);
                    if (t == "change_y")
                        return new StudioBlockStep("change_y", "17", null, null);
                    if (t == "set_x")
                        return new StudioBlockStep("set_x", "199", null, null);
                    if (t == "set_y")
                        return new StudioBlockStep("set_y", "199", null, null);
                    if (t == "move")
                        return new StudioBlockStep("move", "17", null, null);
                    if (t == "turn_right")
                        return new StudioBlockStep("turn_right", "45", null, null);
                    return s;
                }).ToList();
                return BuildCustomStepsProjectJson(waSteps);
            }

            // Fallback WA
            var f = b.AddBlock("event_whenflagclicked", topLevel: true, x: 80, y: 80);
            b.ChainNext(f, b.AddSay("錯誤的測試答案_WA"));
            return b.ToProjectJson();
        }

        if (mode == "sample_ac" && recommendedSteps != null && recommendedSteps.Count > 0)
        {
            return BuildCustomStepsProjectJson(recommendedSteps);
        }

        var flag = b.AddBlock("event_whenflagclicked", topLevel: true, x: 80, y: 80);

        switch (problemCode)
        {
            case "B01":
            {
                b.ChainNext(flag, b.AddSay("你好，Scratch！"));
                break;
            }
            case "B02":
            {
                var g = b.AddGoto("100", "50");
                var s = b.AddSay("找到寶藏");
                b.ChainNext(flag, g);
                b.ChainNext(g, s);
                break;
            }
            case "B03":
            {
                var g = b.AddGoto("0", "0");
                var m = b.AddMove("100");
                var t = b.AddTurnRight("90");
                b.ChainNext(m, t);
                var rep = b.AddRepeat("4", m);
                var say = b.AddSay("巡邏完成");
                b.ChainNext(flag, g);
                b.ChainNext(g, rep);
                b.ChainNext(rep, say);
                break;
            }
            case "E01":
            {
                var ask = b.AddAsk("請輸入一個整數：");
                var modExpr = b.AddBinaryOp("operator_mod", "NUM1", b.AddBlock("sensing_answer"), "NUM2", null, literalNum2: "2");
                var eqExpr = b.AddCompare("operator_equals", modExpr, null, literalRight: "0");
                var sayEven = b.AddSay("偶數");
                var sayOdd = b.AddSay("奇數");
                var ifElse = b.AddIfElse(eqExpr, sayEven, sayOdd);
                b.ChainNext(flag, ask);
                b.ChainNext(ask, ifElse);
                break;
            }
            case "E02":
            {
                var ask = b.AddAsk("請輸入段考分數：");
                var ans = b.AddBlock("sensing_answer");
                var lt60 = b.AddCompare("operator_lt", ans, null, literalRight: "60");
                var notLt60 = b.AddNot(lt60);
                var ifElse = b.AddIfElse(notLt60, b.AddSay("及格"), b.AddSay("再接再厲"));
                b.ChainNext(flag, ask);
                b.ChainNext(ask, ifElse);
                break;
            }
            case "E03":
            {
                var ask1 = b.AddAsk("請輸入上底：");
                var set1 = b.AddSetVar("上底", b.AddBlock("sensing_answer"));
                var ask2 = b.AddAsk("請輸入下底：");
                var set2 = b.AddSetVar("下底", b.AddBlock("sensing_answer"));
                var ask3 = b.AddAsk("請輸入高：");
                var set3 = b.AddSetVar("高", b.AddBlock("sensing_answer"));
                var sumBase = b.AddBinaryOp("operator_add", "NUM1", b.AddVarReporter("上底"), "NUM2", b.AddVarReporter("下底"));
                var mulH = b.AddBinaryOp("operator_multiply", "NUM1", sumBase, "NUM2", b.AddVarReporter("高"));
                var div2 = b.AddBinaryOp("operator_divide", "NUM1", mulH, "NUM2", null, literalNum2: "2");
                var setArea = b.AddSetVar("面積", div2);
                var say = b.AddSayExpr(b.AddVarReporter("面積"));
                b.ChainSequence(flag, ask1, set1, ask2, set2, ask3, set3, setArea, say);
                break;
            }
            case "I01":
            {
                var ask = b.AddAsk("請輸入 N：");
                var setN = b.AddSetVar("N", b.AddBlock("sensing_answer"));
                var setSum = b.AddSetVarLiteral("總和", "0");
                var setI = b.AddSetVarLiteral("i", "1");
                var chgSum = b.AddChangeVar("總和", b.AddVarReporter("i"));
                var chgI = b.AddChangeVarLiteral("i", "1");
                b.ChainNext(chgSum, chgI);
                var rep = b.AddRepeatExpr(b.AddVarReporter("N"), chgSum);
                var say = b.AddSayExpr(b.AddVarReporter("總和"));
                b.ChainSequence(flag, ask, setN, setSum, setI, rep, say);
                break;
            }
            case "I02":
            {
                var ask = b.AddAsk("請輸入上限 N：");
                var setN = b.AddSetVar("N", b.AddBlock("sensing_answer"));
                var setCnt = b.AddSetVarLiteral("數量", "0");
                var setI = b.AddSetVarLiteral("i", "1");
                var mod3 = b.AddBinaryOp("operator_mod", "NUM1", b.AddVarReporter("i"), "NUM2", null, literalNum2: "3");
                var eq0 = b.AddCompare("operator_equals", mod3, null, literalRight: "0");
                var if3 = b.AddIf(eq0, b.AddChangeVarLiteral("數量", "1"));
                var chgI = b.AddChangeVarLiteral("i", "1");
                b.ChainNext(if3, chgI);
                var rep = b.AddRepeatExpr(b.AddVarReporter("N"), if3);
                var say = b.AddSayExpr(b.AddVarReporter("數量"));
                b.ChainSequence(flag, ask, setN, setCnt, setI, rep, say);
                break;
            }
            case "I03":
            {
                var ask = b.AddAsk("請輸入倒數起始秒數 N：");
                var setC = b.AddSetVar("計數", b.AddBlock("sensing_answer"));
                var sayC = b.AddSayExpr(b.AddVarReporter("計數"));
                var chgC = b.AddChangeVarLiteral("計數", "-1");
                b.ChainNext(sayC, chgC);
                var rep = b.AddRepeatExpr(b.AddVarReporter("計數"), sayC);
                var launch = b.AddSay("發射！");
                b.ChainSequence(flag, ask, setC, rep, launch);
                break;
            }
            case "A01":
            {
                var delAll = b.AddDeleteAllList("寶石戰力");
                var askFirst = b.AddAsk("請輸入第 1 個戰力：");
                var addFirst = b.AddToList("寶石戰力", b.AddBlock("sensing_answer"));
                var setMax = b.AddSetVar("最大值", b.AddBlock("sensing_answer"));

                var askNext = b.AddAsk("請輸入下一個戰力：");
                var addNext = b.AddToList("寶石戰力", b.AddBlock("sensing_answer"));
                var gtCond = b.AddCompare("operator_gt", b.AddBlock("sensing_answer"), b.AddVarReporter("最大值"));
                var ifUpdate = b.AddIf(gtCond, b.AddSetVar("最大值", b.AddBlock("sensing_answer")));
                b.ChainSequence(askNext, addNext, ifUpdate);

                var rep4 = b.AddRepeat("4", askNext);
                var sayMax = b.AddSayExpr(b.AddVarReporter("最大值"));
                b.ChainSequence(flag, delAll, askFirst, addFirst, setMax, rep4, sayMax);
                break;
            }
            case "A02":
            {
                var ask = b.AddAsk("請輸入大於等於 2 的整數：");
                var setN = b.AddSetVar("N", b.AddBlock("sensing_answer"));
                var setCnt = b.AddSetVarLiteral("因數個數", "0");
                var setI = b.AddSetVarLiteral("i", "1");

                var modI = b.AddBinaryOp("operator_mod", "NUM1", b.AddVarReporter("N"), "NUM2", b.AddVarReporter("i"));
                var eq0 = b.AddCompare("operator_equals", modI, null, literalRight: "0");
                var ifDiv = b.AddIf(eq0, b.AddChangeVarLiteral("因數個數", "1"));
                var chgI = b.AddChangeVarLiteral("i", "1");
                b.ChainNext(ifDiv, chgI);

                var rep = b.AddRepeatExpr(b.AddVarReporter("N"), ifDiv);
                var isTwo = b.AddCompare("operator_equals", b.AddVarReporter("因數個數"), null, literalRight: "2");
                var ifPrime = b.AddIfElse(isTwo, b.AddSay("質數"), b.AddSay("合數"));
                b.ChainSequence(flag, ask, setN, setCnt, setI, rep, ifPrime);
                break;
            }
            case "A03":
            {
                var ask = b.AddAsk("請輸入項數 N：");
                var setN = b.AddSetVar("N", b.AddBlock("sensing_answer"));
                var setA = b.AddSetVarLiteral("a", "1");
                var setB = b.AddSetVarLiteral("b", "1");

                // if N <= 2 say 1 else repeat (N - 2) { next = a + b; a = b; b = next } say b
                var gt2 = b.AddCompare("operator_gt", b.AddVarReporter("N"), null, literalRight: "2");
                var sub2 = b.AddBinaryOp("operator_subtract", "NUM1", b.AddVarReporter("N"), "NUM2", null, literalNum2: "2");

                var sumAB = b.AddBinaryOp("operator_add", "NUM1", b.AddVarReporter("a"), "NUM2", b.AddVarReporter("b"));
                var setNext = b.AddSetVar("下一個", sumAB);
                var moveA = b.AddSetVar("a", b.AddVarReporter("b"));
                var moveB = b.AddSetVar("b", b.AddVarReporter("下一個"));
                b.ChainSequence(setNext, moveA, moveB);

                var rep = b.AddRepeatExpr(sub2, setNext);
                var sayB = b.AddSayExpr(b.AddVarReporter("b"));
                b.ChainNext(rep, sayB);

                var ifElse = b.AddIfElse(gt2, rep, b.AddSay("1"));
                b.ChainSequence(flag, ask, setN, setA, setB, ifElse);
                break;
            }
            default:
            {
                b.ChainNext(flag, b.AddSay("Hello Scratch!"));
                break;
            }
        }

        return b.ToProjectJson();
    }

    public string BuildCustomStepsProjectJson(List<StudioBlockStep> steps)
    {
        var b = new Sb3ProjectGraph();
        var flag = b.AddBlock("event_whenflagclicked", topLevel: true, x: 80, y: 80);

        int idx = 0;
        var rootIds = BuildChainFromSteps(b, steps, ref idx, stopOnEndOrElse: false);
        if (rootIds.Count > 0)
        {
            b.ChainNext(flag, rootIds[0]);
            for (int i = 0; i < rootIds.Count - 1; i++)
            {
                b.ChainNext(rootIds[i], rootIds[i + 1]);
            }
        }

        return b.ToProjectJson();
    }

    private List<string> BuildChainFromSteps(Sb3ProjectGraph b, List<StudioBlockStep> steps, ref int idx, bool stopOnEndOrElse)
    {
        var chain = new List<string>();
        while (idx < steps.Count)
        {
            var step = steps[idx];
            var type = (step.Type ?? string.Empty).Trim().ToLowerInvariant();

            if (stopOnEndOrElse && (type == "end_block" || type == "else"))
            {
                return chain;
            }

            idx++;
            string? blockId = null;

            switch (type)
            {
                case "say":
                    blockId = b.AddSay(step.Param1 ?? "");
                    break;
                case "say_var":
                    blockId = b.AddSayExpr(b.AddVarReporter(step.Param1 ?? "總和"));
                    break;
                case "say_expr":
                {
                    var exprParsed = ParseValueReporter(b, step.Param1 ?? "");
                    blockId = exprParsed.BlockId != null
                        ? b.AddSayExpr(exprParsed.BlockId)
                        : b.AddSay(exprParsed.Literal ?? "");
                    break;
                }
                case "say_answer":
                    blockId = b.AddSayExpr(b.AddBlock("sensing_answer"));
                    break;
                case "ask":
                    blockId = b.AddAsk(step.Param1 ?? "請輸入：");
                    break;
                case "goto":
                    blockId = b.AddGoto(step.Param1 ?? "0", step.Param2 ?? "0");
                    break;
                case "move":
                    blockId = b.AddMove(step.Param1 ?? "10");
                    break;
                case "turn_right":
                    blockId = b.AddTurnRight(step.Param1 ?? "90");
                    break;
                case "turn_left":
                    blockId = b.AddTurnLeft(step.Param1 ?? "90");
                    break;
                case "change_x":
                {
                    var dx = ParseValueReporter(b, step.Param1 ?? "10");
                    blockId = dx.BlockId != null ? b.AddChangeXExpr(dx.BlockId) : b.AddChangeX(dx.Literal ?? "10");
                    break;
                }
                case "change_y":
                {
                    var dy = ParseValueReporter(b, step.Param1 ?? "10");
                    blockId = dy.BlockId != null ? b.AddChangeYExpr(dy.BlockId) : b.AddChangeY(dy.Literal ?? "10");
                    break;
                }
                case "set_x":
                {
                    var xVal = ParseValueReporter(b, step.Param1 ?? "0");
                    blockId = xVal.BlockId != null ? b.AddSetXExpr(xVal.BlockId) : b.AddSetX(xVal.Literal ?? "0");
                    break;
                }
                case "set_y":
                {
                    var yVal = ParseValueReporter(b, step.Param1 ?? "0");
                    blockId = yVal.BlockId != null ? b.AddSetYExpr(yVal.BlockId) : b.AddSetY(yVal.Literal ?? "0");
                    break;
                }
                case "set_var":
                    blockId = BuildSetOrChangeVar(b, step.Param1 ?? "x", step.Param2 ?? "0", isChange: false);
                    break;
                case "change_var":
                    blockId = BuildSetOrChangeVar(b, step.Param1 ?? "x", step.Param2 ?? "1", isChange: true);
                    break;
                case "delete_all_list":
                    blockId = b.AddDeleteAllList(step.Param1 ?? "清單");
                    break;
                case "add_list":
                {
                    var listName = step.Param1 ?? "清單";
                    var valExpr = ParseValueReporter(b, step.Param2 ?? "0");
                    blockId = valExpr.BlockId != null
                        ? b.AddToList(listName, valExpr.BlockId)
                        : b.AddToListLiteral(listName, valExpr.Literal ?? "0");
                    break;
                }
                case "repeat_start":
                {
                    var sub = BuildChainFromSteps(b, steps, ref idx, stopOnEndOrElse: true);
                    if (idx < steps.Count && steps[idx].Type.Equals("end_block", StringComparison.OrdinalIgnoreCase))
                        idx++;
                    string? firstSub = null;
                    if (sub.Count > 0)
                    {
                        firstSub = sub[0];
                        for (int i = 0; i < sub.Count - 1; i++) b.ChainNext(sub[i], sub[i + 1]);
                    }
                    var timesExpr = ParseValueReporter(b, step.Param1 ?? "4");
                    blockId = timesExpr.BlockId != null
                        ? b.AddRepeatExpr(timesExpr.BlockId, firstSub)
                        : b.AddRepeat(timesExpr.Literal ?? "4", firstSub);
                    break;
                }
                case "repeat_until_start":
                {
                    var condBlockId = ParseConditionBlock(b, step.Param1 ?? "{i} > {N}");
                    var sub = BuildChainFromSteps(b, steps, ref idx, stopOnEndOrElse: true);
                    if (idx < steps.Count && steps[idx].Type.Equals("end_block", StringComparison.OrdinalIgnoreCase))
                        idx++;
                    string? firstSub = null;
                    if (sub.Count > 0)
                    {
                        firstSub = sub[0];
                        for (int i = 0; i < sub.Count - 1; i++) b.ChainNext(sub[i], sub[i + 1]);
                    }
                    blockId = b.AddRepeatUntil(condBlockId, firstSub);
                    break;
                }
                case "if_else_start":
                case "if_start":
                {
                    var condBlockId = ParseConditionBlock(b, step.Param1 ?? "answer = 0");
                    var sub1 = BuildChainFromSteps(b, steps, ref idx, stopOnEndOrElse: true);
                    string? firstSub1 = null;
                    if (sub1.Count > 0)
                    {
                        firstSub1 = sub1[0];
                        for (int i = 0; i < sub1.Count - 1; i++) b.ChainNext(sub1[i], sub1[i + 1]);
                    }
                    string? firstSub2 = null;
                    if (idx < steps.Count && steps[idx].Type.Equals("else", StringComparison.OrdinalIgnoreCase))
                    {
                        idx++;
                        var sub2 = BuildChainFromSteps(b, steps, ref idx, stopOnEndOrElse: true);
                        if (sub2.Count > 0)
                        {
                            firstSub2 = sub2[0];
                            for (int i = 0; i < sub2.Count - 1; i++) b.ChainNext(sub2[i], sub2[i + 1]);
                        }
                    }
                    if (idx < steps.Count && steps[idx].Type.Equals("end_block", StringComparison.OrdinalIgnoreCase))
                        idx++;

                    blockId = type == "if_else_start"
                        ? b.AddIfElse(condBlockId, firstSub1, firstSub2)
                        : b.AddIf(condBlockId, firstSub1);
                    break;
                }
            }

            if (blockId != null)
            {
                chain.Add(blockId);
            }
        }
        return chain;
    }

    private static string BuildSetOrChangeVar(Sb3ProjectGraph b, string varName, string expr, bool isChange)
    {
        if (!isChange && string.IsNullOrEmpty(expr))
        {
            return b.AddSetVarLiteral(varName, "");
        }
        var parsed = ParseValueReporter(b, expr);
        if (parsed.BlockId != null)
        {
            return isChange ? b.AddChangeVar(varName, parsed.BlockId) : b.AddSetVar(varName, parsed.BlockId);
        }
        return isChange ? b.AddChangeVarLiteral(varName, parsed.Literal ?? "1") : b.AddSetVarLiteral(varName, parsed.Literal ?? "0");
    }

    private static string StripOuterParens(string s)
    {
        s = s.Trim();
        while (s.StartsWith("(") && s.EndsWith(")"))
        {
            int depth = 0;
            bool wrapsWhole = true;
            for (int i = 0; i < s.Length; i++)
            {
                if (s[i] == '(') depth++;
                else if (s[i] == ')') depth--;
                if (depth == 0 && i < s.Length - 1)
                {
                    wrapsWhole = false;
                    break;
                }
            }
            if (wrapsWhole && depth == 0)
                s = s[1..^1].Trim();
            else
                break;
        }
        return s;
    }

    private static int FindTopLevelOperatorRightToLeft(string s, params string[] ops)
    {
        int depth = 0;
        for (int i = s.Length - 1; i >= 0; i--)
        {
            if (s[i] == ')') depth++;
            else if (s[i] == '(') depth--;
            if (depth != 0) continue;

            foreach (var op in ops)
            {
                if (i >= op.Length - 1)
                {
                    int start = i - op.Length + 1;
                    if (s.AsSpan(start, op.Length).SequenceEqual(op.AsSpan()))
                        return start;
                }
            }
        }
        return -1;
    }

    private static (string? BlockId, string? Literal) ParseValueReporter(Sb3ProjectGraph b, string raw)
    {
        var s = StripOuterParens(raw ?? "");
        if (string.IsNullOrEmpty(s)) return (null, "0");
        if (s == "{answer}" || s == "詢問的答案") return (b.AddBlock("sensing_answer"), null);
        if (s.StartsWith("{") && s.EndsWith("}") && s.Length > 2 && !s[1..^1].Contains('}'))
        {
            var varName = s[1..^1].Trim();
            return (b.AddVarReporter(varName), null);
        }

        // String join operator " ~ " (lowest precedence)
        var joinPos = FindTopLevelOperatorRightToLeft(s, " ~ ");
        if (joinPos > 0)
        {
            var left = ParseValueReporter(b, s[..joinPos]);
            var right = ParseValueReporter(b, s[(joinPos + 3)..]);
            return (b.AddJoin(left.BlockId, right.BlockId, left.Literal, right.Literal), null);
        }

        // Addition / Subtraction (right-to-left for left-associativity)
        var addSubOps = new[] { " + ", " - " };
        var pos = FindTopLevelOperatorRightToLeft(s, addSubOps);
        if (pos > 0)
        {
            var op = s.Substring(pos, 3).Trim();
            var left = ParseValueReporter(b, s[..pos]);
            var right = ParseValueReporter(b, s[(pos + 3)..]);
            var opcode = op == "+" ? "operator_add" : "operator_subtract";
            return (b.AddBinaryOp(opcode, "NUM1", left.BlockId, "NUM2", right.BlockId, left.Literal, right.Literal), null);
        }

        // Multiplication / Division / Modulo
        var mulDivOps = new[] { " * ", " / ", " % " };
        pos = FindTopLevelOperatorRightToLeft(s, mulDivOps);
        if (pos > 0)
        {
            var op = s.Substring(pos, 3).Trim();
            var left = ParseValueReporter(b, s[..pos]);
            var right = ParseValueReporter(b, s[(pos + 3)..]);
            var opcode = op switch
            {
                "*" => "operator_multiply",
                "/" => "operator_divide",
                "%" => "operator_mod",
                _ => "operator_multiply"
            };
            return (b.AddBinaryOp(opcode, "NUM1", left.BlockId, "NUM2", right.BlockId, left.Literal, right.Literal), null);
        }

        // Function reporters: floor(...), abs(...), sqrt(...), ceiling(...), round(...), len(...)
        if (s.EndsWith(")"))
        {
            foreach (var fn in new[] { "floor(", "abs(", "sqrt(", "ceiling(", "len(" })
            {
                if (s.StartsWith(fn, StringComparison.OrdinalIgnoreCase))
                {
                    var innerStr = s[fn.Length..^1];
                    var inner = ParseValueReporter(b, innerStr);
                    if (fn == "len(")
                    {
                        return (b.AddLength(inner.BlockId, inner.Literal), null);
                    }
                    var opName = fn[..^1].ToLowerInvariant();
                    return (b.AddMathOp(opName, inner.BlockId, inner.Literal), null);
                }
            }
        }

        if (s.Length >= 2 && s.StartsWith("\"") && s.EndsWith("\""))
        {
            return (null, s[1..^1]);
        }

        return (null, s);
    }

    private static string ParseConditionBlock(Sb3ProjectGraph b, string expr)
    {
        var s = StripOuterParens(expr ?? "");

        // Logical OR
        var orPos = FindTopLevelOperatorRightToLeft(s, " || ");
        if (orPos > 0)
        {
            var left = ParseConditionBlock(b, s[..orPos]);
            var right = ParseConditionBlock(b, s[(orPos + 4)..]);
            return b.AddOr(left, right);
        }

        // Logical AND
        var andPos = FindTopLevelOperatorRightToLeft(s, " && ");
        if (andPos > 0)
        {
            var left = ParseConditionBlock(b, s[..andPos]);
            var right = ParseConditionBlock(b, s[(andPos + 4)..]);
            return b.AddAnd(left, right);
        }

        foreach (var cmp in new[] { ">=", "<=", "!=", "=", ">", "<" })
        {
            var pos = FindTopLevelOperatorRightToLeft(s, cmp);
            if (pos > 0)
            {
                var left = ParseValueReporter(b, s[..pos]);
                var right = ParseValueReporter(b, s[(pos + cmp.Length)..]);
                if (cmp == ">=")
                {
                    var lt = b.AddCompare("operator_lt", left.BlockId, right.BlockId, left.Literal, right.Literal);
                    return b.AddNot(lt);
                }
                if (cmp == "<=")
                {
                    var gt = b.AddCompare("operator_gt", left.BlockId, right.BlockId, left.Literal, right.Literal);
                    return b.AddNot(gt);
                }
                if (cmp == "!=")
                {
                    var eq = b.AddCompare("operator_equals", left.BlockId, right.BlockId, left.Literal, right.Literal);
                    return b.AddNot(eq);
                }
                var opcode = cmp switch
                {
                    "=" => "operator_equals",
                    ">" => "operator_gt",
                    "<" => "operator_lt",
                    _ => "operator_equals"
                };
                return b.AddCompare(opcode, left.BlockId, right.BlockId, left.Literal, right.Literal);
            }
        }
        return b.AddCompare("operator_equals", b.AddBlock("sensing_answer"), null, null, "0");
    }

    private string BuildCitadelReference(string problemCode, string mode)
    {
        var wrong = mode == "sample_wa";
        string Say(string text) => wrong ? "錯誤的測試答案_WA" : text;

        var sender = new Sb3ProjectGraph("s_");
        var receiver = new Sb3ProjectGraph("r_");
        var third = new Sb3ProjectGraph("t_");
        Sb3ProjectGraph? extra = null;

        switch (problemCode)
        {
            case "C01":
            {
                var flag = sender.AddBlock("event_whenflagclicked", topLevel: true, x: 40, y: 40);
                sender.ChainNext(flag, sender.AddBroadcast("開城門", "bc_open"));
                var hat = receiver.AddWhenBroadcast("開城門", "bc_open");
                receiver.ChainNext(hat, receiver.AddSay(Say("城門開了")));
                break;
            }
            case "C02":
            {
                var flag = sender.AddBlock("event_whenflagclicked", topLevel: true, x: 40, y: 40);
                var morning = sender.AddBroadcast("早晨", "bc_morning");
                var night = sender.AddBroadcast("晚上", "bc_night");
                sender.ChainSequence(flag, morning, night);
                var hatMorning = receiver.AddWhenBroadcast("早晨", "bc_morning", 40, 40);
                receiver.ChainNext(hatMorning, receiver.AddSay(Say("早安")));
                var hatNight = receiver.AddWhenBroadcast("晚上", "bc_night", 40, 180);
                receiver.ChainNext(hatNight, receiver.AddSay(Say("晚安")));
                break;
            }
            case "C03":
            {
                sender.EnsureVariable("名字", "");
                var flag = sender.AddBlock("event_whenflagclicked", topLevel: true, x: 40, y: 40);
                var ask = sender.AddAsk("你叫什麼名字？");
                var setName = wrong
                    ? sender.AddSetVarLiteral("名字", "錯誤")
                    : sender.AddSetVar("名字", sender.AddBlock("sensing_answer"));
                var broadcast = sender.AddBroadcast("迎接", "bc_greet");
                sender.ChainSequence(flag, ask, setName, broadcast);
                var hat = receiver.AddWhenBroadcast("迎接", "bc_greet");
                var joined = receiver.AddJoin(null, receiver.AddVarReporter("名字"), "歡迎，", null);
                receiver.ChainNext(hat, receiver.AddSayExpr(joined));
                break;
            }
            case "C04":
            {
                extra = third;
                var flag = sender.AddBlock("event_whenflagclicked", topLevel: true, x: 40, y: 40);
                sender.ChainNext(flag, sender.AddBroadcast("到齊", "bc_ready"));
                var guard = receiver.AddWhenBroadcast("到齊", "bc_ready");
                receiver.ChainNext(guard, receiver.AddSay(Say("開門")));
                var page = third.AddWhenBroadcast("到齊", "bc_ready", 40, 40);
                third.ChainNext(page, third.AddSay(Say("歡迎光臨")));
                break;
            }
            case "C05":
            {
                var flag = sender.AddBlock("event_whenflagclicked", topLevel: true, x: 40, y: 40);
                var broadcast = sender.AddBroadcast("敲鐘", "bc_bell");
                sender.ChainNext(flag, sender.AddRepeat("3", broadcast));
                var hat = receiver.AddWhenBroadcast("敲鐘", "bc_bell");
                receiver.ChainNext(hat, receiver.AddSay(Say("噹")));
                break;
            }
            default:
            {
                sender.EnsureVariable("分數", "0");
                var flag = sender.AddBlock("event_whenflagclicked", topLevel: true, x: 40, y: 40);
                var ask = sender.AddAsk("請輸入分數：");
                var setScore = sender.AddSetVar("分數", sender.AddBlock("sensing_answer"));
                var lt = sender.AddCompare("operator_lt", sender.AddVarReporter("分數"), null, literalRight: "60");
                var passed = sender.AddNot(lt);
                var ifElse = sender.AddIfElse(passed, sender.AddBroadcast("通過", "bc_pass"), sender.AddBroadcast("再練", "bc_retry"));
                sender.ChainSequence(flag, ask, setScore, ifElse);
                var hatPass = receiver.AddWhenBroadcast("通過", "bc_pass", 40, 40);
                receiver.ChainNext(hatPass, receiver.AddSay(Say("通過了")));
                var hatRetry = receiver.AddWhenBroadcast("再練", "bc_retry", 40, 180);
                receiver.ChainNext(hatRetry, receiver.AddSay(Say("再練一次")));
                break;
            }
        }

        var sprites = new List<(Sb3ProjectGraph Graph, string Name, int X)>
        {
            (sender, "傳令官", -80),
            (receiver, "守衛", 40)
        };
        if (extra != null) sprites.Add((extra, "僕從", 150));
        return PackSprites(sender, sprites);
    }

    private string PackSprites(Sb3ProjectGraph stageOwner, List<(Sb3ProjectGraph Graph, string Name, int X)> sprites)
    {
        var spriteTargets = sprites.Select((sprite, index) => new
        {
            isStage = false,
            name = sprite.Name,
            variables = new { },
            lists = new { },
            broadcasts = new { },
            blocks = sprite.Graph.Blocks,
            comments = new { },
            currentCostume = 0,
            costumes = new[]
            {
                new
                {
                    name = "造型1",
                    dataFormat = "svg",
                    assetId = "bcf454acf82e4504149f7ffe07081dbc",
                    md5ext = CatMd5,
                    rotationCenterX = 48,
                    rotationCenterY = 50
                }
            },
            sounds = Array.Empty<object>(),
            volume = 100,
            layerOrder = index + 1,
            visible = true,
            x = sprite.X,
            y = 0,
            size = 100,
            direction = 90,
            draggable = false,
            rotationStyle = "all around"
        }).ToArray();

        var targets = new List<object>
        {
            new
            {
                isStage = true,
                name = "Stage",
                variables = stageOwner.VariableMap(),
                lists = new { },
                broadcasts = new { },
                blocks = new { },
                comments = new { },
                currentCostume = 0,
                costumes = new[]
                {
                    new
                    {
                        name = "背景1",
                        dataFormat = "svg",
                        assetId = "cd21514d0531fdffb22204e0ec5ed84a",
                        md5ext = BackdropMd5,
                        rotationCenterX = 240,
                        rotationCenterY = 180
                    }
                },
                sounds = Array.Empty<object>(),
                volume = 100,
                layerOrder = 0
            }
        };
        targets.AddRange(spriteTargets.Cast<object>());

        var project = new
        {
            targets,
            monitors = Array.Empty<object>(),
            extensions = Array.Empty<string>(),
            meta = new { semver = "3.0.0", vm = "0.2.0", agent = "ScratchQuest-Judge" }
        };
        return JsonSerializer.Serialize(project);
    }

    private class Sb3ProjectGraph
    {
        private int _seq = 1;
        private readonly string _idPrefix;
        private readonly Dictionary<string, Dictionary<string, object?>> _blocks = new();
        private readonly Dictionary<string, string> _variables = new(); // name -> id
        private readonly Dictionary<string, string> _varDefaults = new();
        private readonly Dictionary<string, string> _lists = new();     // name -> id

        public Sb3ProjectGraph(string idPrefix = "b_")
        {
            _idPrefix = idPrefix;
        }

        private string NextId() => $"{_idPrefix}{_seq++}";

        public string EnsureVariable(string name, string defaultVal = "0")
        {
            if (!_variables.TryGetValue(name, out var id))
            {
                id = $"v_{_variables.Count + 1}";
                _variables[name] = id;
                _varDefaults[name] = defaultVal;
            }
            return id;
        }

        public string EnsureList(string name)
        {
            if (!_lists.TryGetValue(name, out var id))
            {
                id = $"l_{_lists.Count + 1}";
                _lists[name] = id;
            }
            return id;
        }

        public string AddBlock(string opcode, bool topLevel = false, int x = 0, int y = 0)
        {
            var id = NextId();
            var obj = new Dictionary<string, object?>
            {
                ["opcode"] = opcode,
                ["next"] = null,
                ["parent"] = null,
                ["inputs"] = new Dictionary<string, object?>(),
                ["fields"] = new Dictionary<string, object?>(),
                ["shadow"] = false,
                ["topLevel"] = topLevel
            };
            if (topLevel)
            {
                obj["x"] = x;
                obj["y"] = y;
            }
            _blocks[id] = obj;
            return id;
        }

        public void ChainNext(string prevId, string nextId)
        {
            _blocks[prevId]["next"] = nextId;
            _blocks[nextId]["parent"] = prevId;
            _blocks[nextId]["topLevel"] = false;
        }

        public void ChainSequence(params string[] ids)
        {
            for (int i = 0; i < ids.Length - 1; i++)
            {
                ChainNext(ids[i], ids[i + 1]);
            }
        }

        private void SetInputBlock(string parentId, string inputName, string? childId, int shadowType = 3, int literalType = 10, string defaultLiteral = "")
        {
            var inputs = (Dictionary<string, object?>)_blocks[parentId]["inputs"]!;
            if (childId != null)
            {
                _blocks[childId]["parent"] = parentId;
                _blocks[childId]["topLevel"] = false;
                if (shadowType == 2)
                    inputs[inputName] = new object[] { 2, childId };
                else
                    inputs[inputName] = new object[] { 3, childId, new object[] { literalType, defaultLiteral } };
            }
            else
            {
                inputs[inputName] = new object[] { 1, new object[] { literalType, defaultLiteral } };
            }
        }

        private void SetInputLiteral(string parentId, string inputName, int literalType, string value)
        {
            var inputs = (Dictionary<string, object?>)_blocks[parentId]["inputs"]!;
            inputs[inputName] = new object[] { 1, new object[] { literalType, value } };
        }

        private void SetField(string blockId, string fieldName, params object?[] values)
        {
            var fields = (Dictionary<string, object?>)_blocks[blockId]["fields"]!;
            fields[fieldName] = values;
        }

        public string AddBroadcast(string message, string broadcastId)
        {
            var id = AddBlock("event_broadcast");
            var inputs = (Dictionary<string, object?>)_blocks[id]["inputs"]!;
            inputs["BROADCAST_INPUT"] = new object[] { 1, new object[] { 11, message, broadcastId } };
            return id;
        }

        public string AddWhenBroadcast(string message, string broadcastId, int x = 80, int y = 80)
        {
            var id = AddBlock("event_whenbroadcastreceived", topLevel: true, x, y);
            SetField(id, "BROADCAST_OPTION", message, broadcastId);
            return id;
        }

        public Dictionary<string, Dictionary<string, object?>> Blocks => _blocks;

        public Dictionary<string, object> VariableMap()
        {
            var varsObj = new Dictionary<string, object>();
            foreach (var kv in _variables)
            {
                var def = _varDefaults.TryGetValue(kv.Key, out var d) ? d : "0";
                varsObj[kv.Value] = new object[] { kv.Key, def };
            }
            return varsObj;
        }

        public string AddSay(string text, bool topLevel = false, int x = 0, int y = 0)
        {
            var id = AddBlock("looks_say", topLevel, x, y);
            SetInputLiteral(id, "MESSAGE", 10, text);
            return id;
        }

        public string AddSayExpr(string reporterId)
        {
            var id = AddBlock("looks_say");
            SetInputBlock(id, "MESSAGE", reporterId, 3, 10, "");
            return id;
        }

        public string AddAsk(string question)
        {
            var id = AddBlock("sensing_askandwait");
            SetInputLiteral(id, "QUESTION", 10, question);
            return id;
        }

        public string AddGoto(string x, string y)
        {
            var id = AddBlock("motion_gotoxy");
            SetInputLiteral(id, "X", 4, x);
            SetInputLiteral(id, "Y", 4, y);
            return id;
        }

        public string AddMove(string steps)
        {
            var id = AddBlock("motion_movesteps");
            SetInputLiteral(id, "STEPS", 4, steps);
            return id;
        }

        public string AddTurnRight(string deg)
        {
            var id = AddBlock("motion_turnright");
            SetInputLiteral(id, "DEGREES", 4, deg);
            return id;
        }

        public string AddTurnLeft(string deg)
        {
            var id = AddBlock("motion_turnleft");
            SetInputLiteral(id, "DEGREES", 4, deg);
            return id;
        }

        public string AddChangeX(string dx)
        {
            var id = AddBlock("motion_changexby");
            SetInputLiteral(id, "DX", 4, dx);
            return id;
        }

        public string AddChangeXExpr(string dxBlockId)
        {
            var id = AddBlock("motion_changexby");
            SetInputBlock(id, "DX", dxBlockId, 3, 4, "10");
            return id;
        }

        public string AddChangeY(string dy)
        {
            var id = AddBlock("motion_changeyby");
            SetInputLiteral(id, "DY", 4, dy);
            return id;
        }

        public string AddChangeYExpr(string dyBlockId)
        {
            var id = AddBlock("motion_changeyby");
            SetInputBlock(id, "DY", dyBlockId, 3, 4, "10");
            return id;
        }

        public string AddSetX(string x)
        {
            var id = AddBlock("motion_setx");
            SetInputLiteral(id, "X", 4, x);
            return id;
        }

        public string AddSetXExpr(string xBlockId)
        {
            var id = AddBlock("motion_setx");
            SetInputBlock(id, "X", xBlockId, 3, 4, "0");
            return id;
        }

        public string AddSetY(string y)
        {
            var id = AddBlock("motion_sety");
            SetInputLiteral(id, "Y", 4, y);
            return id;
        }

        public string AddSetYExpr(string yBlockId)
        {
            var id = AddBlock("motion_sety");
            SetInputBlock(id, "Y", yBlockId, 3, 4, "0");
            return id;
        }

        public string AddVarReporter(string name)
        {
            var vid = EnsureVariable(name);
            var id = AddBlock("data_variable");
            SetField(id, "VARIABLE", name, vid);
            return id;
        }

        public string AddSetVar(string name, string valueBlockId)
        {
            var vid = EnsureVariable(name);
            var id = AddBlock("data_setvariableto");
            SetField(id, "VARIABLE", name, vid);
            SetInputBlock(id, "VALUE", valueBlockId, 3, 10, "0");
            return id;
        }

        public string AddSetVarLiteral(string name, string val)
        {
            var vid = EnsureVariable(name);
            var id = AddBlock("data_setvariableto");
            SetField(id, "VARIABLE", name, vid);
            SetInputLiteral(id, "VALUE", 10, val);
            return id;
        }

        public string AddChangeVar(string name, string valueBlockId)
        {
            var vid = EnsureVariable(name);
            var id = AddBlock("data_changevariableby");
            SetField(id, "VARIABLE", name, vid);
            SetInputBlock(id, "VALUE", valueBlockId, 3, 4, "1");
            return id;
        }

        public string AddChangeVarLiteral(string name, string delta)
        {
            var vid = EnsureVariable(name);
            var id = AddBlock("data_changevariableby");
            SetField(id, "VARIABLE", name, vid);
            SetInputLiteral(id, "VALUE", 4, delta);
            return id;
        }

        public string AddDeleteAllList(string listName)
        {
            var lid = EnsureList(listName);
            var id = AddBlock("data_deletealloflist");
            SetField(id, "LIST", listName, lid);
            return id;
        }

        public string AddToList(string listName, string itemBlockId)
        {
            var lid = EnsureList(listName);
            var id = AddBlock("data_addtolist");
            SetField(id, "LIST", listName, lid);
            SetInputBlock(id, "ITEM", itemBlockId, 3, 10, "");
            return id;
        }

        public string AddToListLiteral(string listName, string itemLiteral)
        {
            var lid = EnsureList(listName);
            var id = AddBlock("data_addtolist");
            SetField(id, "LIST", listName, lid);
            SetInputLiteral(id, "ITEM", 10, itemLiteral);
            return id;
        }

        public string AddRepeat(string times, string? firstSubstackId)
        {
            var id = AddBlock("control_repeat");
            SetInputLiteral(id, "TIMES", 6, times);
            if (firstSubstackId != null) SetInputBlock(id, "SUBSTACK", firstSubstackId, 2);
            return id;
        }

        public string AddRepeatExpr(string timesBlockId, string? firstSubstackId)
        {
            var id = AddBlock("control_repeat");
            SetInputBlock(id, "TIMES", timesBlockId, 3, 6, "10");
            if (firstSubstackId != null) SetInputBlock(id, "SUBSTACK", firstSubstackId, 2);
            return id;
        }

        public string AddIf(string condBlockId, string? firstSubstackId)
        {
            var id = AddBlock("control_if");
            SetInputBlock(id, "CONDITION", condBlockId, 2);
            if (firstSubstackId != null) SetInputBlock(id, "SUBSTACK", firstSubstackId, 2);
            return id;
        }

        public string AddIfElse(string condBlockId, string? sub1Id, string? sub2Id)
        {
            var id = AddBlock("control_if_else");
            SetInputBlock(id, "CONDITION", condBlockId, 2);
            if (sub1Id != null) SetInputBlock(id, "SUBSTACK", sub1Id, 2);
            if (sub2Id != null) SetInputBlock(id, "SUBSTACK2", sub2Id, 2);
            return id;
        }

        public string AddBinaryOp(string opcode, string in1, string? b1, string in2, string? b2, string? literalNum1 = null, string? literalNum2 = null)
        {
            var id = AddBlock(opcode);
            if (b1 != null) SetInputBlock(id, in1, b1, 3, 4, "");
            else SetInputLiteral(id, in1, 4, literalNum1 ?? "0");
            if (b2 != null) SetInputBlock(id, in2, b2, 3, 4, "");
            else SetInputLiteral(id, in2, 4, literalNum2 ?? "0");
            return id;
        }

        public string AddCompare(string opcode, string? leftBlockId, string? rightBlockId, string? literalLeft = null, string? literalRight = null)
        {
            var id = AddBlock(opcode);
            if (leftBlockId != null) SetInputBlock(id, "OPERAND1", leftBlockId, 3, 10, "");
            else SetInputLiteral(id, "OPERAND1", 10, literalLeft ?? "");
            if (rightBlockId != null) SetInputBlock(id, "OPERAND2", rightBlockId, 3, 10, "");
            else SetInputLiteral(id, "OPERAND2", 10, literalRight ?? "");
            return id;
        }

        public string AddNot(string operandBlockId)
        {
            var id = AddBlock("operator_not");
            SetInputBlock(id, "OPERAND", operandBlockId, 2);
            return id;
        }

        public string AddRepeatUntil(string condBlockId, string? firstSubstackId)
        {
            var id = AddBlock("control_repeat_until");
            SetInputBlock(id, "CONDITION", condBlockId, 2);
            if (firstSubstackId != null) SetInputBlock(id, "SUBSTACK", firstSubstackId, 2);
            return id;
        }

        public string AddAnd(string leftBlockId, string rightBlockId)
        {
            var id = AddBlock("operator_and");
            SetInputBlock(id, "OPERAND1", leftBlockId, 2);
            SetInputBlock(id, "OPERAND2", rightBlockId, 2);
            return id;
        }

        public string AddOr(string leftBlockId, string rightBlockId)
        {
            var id = AddBlock("operator_or");
            SetInputBlock(id, "OPERAND1", leftBlockId, 2);
            SetInputBlock(id, "OPERAND2", rightBlockId, 2);
            return id;
        }

        public string AddMathOp(string opName, string? numBlockId, string? literalNum)
        {
            var id = AddBlock("operator_mathop");
            SetField(id, "OPERATOR", opName);
            if (numBlockId != null) SetInputBlock(id, "NUM", numBlockId, 3, 4, "0");
            else SetInputLiteral(id, "NUM", 4, literalNum ?? "0");
            return id;
        }

        public string AddLength(string? strBlockId, string? literalStr)
        {
            var id = AddBlock("operator_length");
            if (strBlockId != null) SetInputBlock(id, "STRING", strBlockId, 3, 10, "");
            else SetInputLiteral(id, "STRING", 10, literalStr ?? "");
            return id;
        }

        public string AddJoin(string? leftBlockId, string? rightBlockId, string? literalLeft, string? literalRight)
        {
            var id = AddBlock("operator_join");
            if (leftBlockId != null) SetInputBlock(id, "STRING1", leftBlockId, 3, 10, "");
            else SetInputLiteral(id, "STRING1", 10, literalLeft ?? "");
            if (rightBlockId != null) SetInputBlock(id, "STRING2", rightBlockId, 3, 10, "");
            else SetInputLiteral(id, "STRING2", 10, literalRight ?? "");
            return id;
        }

        public string ToProjectJson()
        {
            var varsObj = new Dictionary<string, object>();
            foreach (var kv in _variables)
            {
                var def = _varDefaults.TryGetValue(kv.Key, out var d) ? d : "0";
                varsObj[kv.Value] = new object[] { kv.Key, def };
            }

            var listsObj = new Dictionary<string, object>();
            foreach (var kv in _lists)
            {
                listsObj[kv.Value] = new object[] { kv.Key, Array.Empty<object>() };
            }

            var project = new
            {
                targets = new object[]
                {
                    new
                    {
                        isStage = true,
                        name = "Stage",
                        variables = varsObj,
                        lists = listsObj,
                        broadcasts = new { },
                        blocks = new { },
                        comments = new { },
                        currentCostume = 0,
                        costumes = new[]
                        {
                            new
                            {
                                name = "背景1",
                                dataFormat = "svg",
                                assetId = "cd21514d0531fdffb22204e0ec5ed84a",
                                md5ext = BackdropMd5,
                                rotationCenterX = 240,
                                rotationCenterY = 180
                            }
                        },
                        sounds = Array.Empty<object>(),
                        volume = 100,
                        layerOrder = 0
                    },
                    new
                    {
                        isStage = false,
                        name = "角色1",
                        variables = new { },
                        lists = new { },
                        broadcasts = new { },
                        blocks = _blocks,
                        comments = new { },
                        currentCostume = 0,
                        costumes = new[]
                        {
                            new
                            {
                                name = "造型1",
                                dataFormat = "svg",
                                assetId = "bcf454acf82e4504149f7ffe07081dbc",
                                md5ext = CatMd5,
                                rotationCenterX = 48,
                                rotationCenterY = 50
                            }
                        },
                        sounds = Array.Empty<object>(),
                        volume = 100,
                        layerOrder = 1,
                        visible = true,
                        x = 0,
                        y = 0,
                        size = 100,
                        direction = 90,
                        draggable = false,
                        rotationStyle = "all around"
                    }
                },
                monitors = Array.Empty<object>(),
                extensions = Array.Empty<string>(),
                meta = new
                {
                    semver = "3.0.0",
                    vm = "0.2.0",
                    agent = "ScratchQuest-Judge"
                }
            };

            return JsonSerializer.Serialize(project, new JsonSerializerOptions { WriteIndented = false });
        }
    }
}
