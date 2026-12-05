using System.Globalization;
using System.Text.Json;

namespace ScratchJudge.Services;

public class VmLimitExceededException : Exception
{
    public VmLimitExceededException(string message) : base(message) { }
}

public class ScratchTargetModel
{
    public string Name { get; set; } = string.Empty;
    public bool IsStage { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public double Direction { get; set; } = 90;
    public Dictionary<string, string> VariableIdToName { get; set; } = new();
    public Dictionary<string, string> VariableValues { get; set; } = new();
    public Dictionary<string, string> ListIdToName { get; set; } = new();
    public Dictionary<string, List<string>> ListValues { get; set; } = new();
    public Dictionary<string, JsonElement> Blocks { get; set; } = new();
}

public class ScratchVmResult
{
    public bool TimedOut { get; set; }
    public string? ErrorMessage { get; set; }
    public int ExecutedSteps { get; set; }
    public List<string> SaidOutputs { get; set; } = new();
    public double FinalX { get; set; }
    public double FinalY { get; set; }
    public double FinalDirection { get; set; }
    public Dictionary<string, string> Variables { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, List<string>> Lists { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

public class ScratchVirtualMachine
{
    private const int MaxSteps = 20000;
    private const int MaxRecursionDepth = 64;

    private readonly List<ScratchTargetModel> _targets = new();
    private ScratchTargetModel? _stage;
    private ScratchTargetModel? _primarySprite;
    private readonly Queue<string> _inputQueue = new();
    private string _answer = string.Empty;
    private int _steps;
    private bool _stopAll;
    private readonly List<string> _saidOutputs = new();
    private readonly Random _random = new(42);

    // Map proccode -> (target, prototypeBlockId, definitionNextBlockId, argNames)
    private readonly Dictionary<string, (ScratchTargetModel Target, string? FirstBodyBlockId, List<string> ArgNames)> _procedures = new();

    public static List<ScratchTargetModel> ParseTargets(JsonElement root)
    {
        var result = new List<ScratchTargetModel>();
        if (!root.TryGetProperty("targets", out var targetsEl) || targetsEl.ValueKind != JsonValueKind.Array)
        {
            return result;
        }

        foreach (var tEl in targetsEl.EnumerateArray())
        {
            var target = new ScratchTargetModel
            {
                Name = tEl.TryGetProperty("name", out var nEl) ? nEl.GetString() ?? "Sprite" : "Sprite",
                IsStage = tEl.TryGetProperty("isStage", out var sEl) && sEl.ValueKind == JsonValueKind.True,
                X = tEl.TryGetProperty("x", out var xEl) && xEl.TryGetDouble(out var x) ? x : 0,
                Y = tEl.TryGetProperty("y", out var yEl) && yEl.TryGetDouble(out var y) ? y : 0,
                Direction = tEl.TryGetProperty("direction", out var dEl) && dEl.TryGetDouble(out var d) ? d : 90
            };

            if (tEl.TryGetProperty("variables", out var varsEl) && varsEl.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in varsEl.EnumerateObject())
                {
                    if (prop.Value.ValueKind == JsonValueKind.Array && prop.Value.GetArrayLength() >= 2)
                    {
                        var varName = prop.Value[0].GetString() ?? prop.Name;
                        var initVal = JsonValueToString(prop.Value[1]);
                        target.VariableIdToName[prop.Name] = varName;
                        target.VariableValues[varName] = initVal;
                    }
                }
            }

            if (tEl.TryGetProperty("lists", out var listsEl) && listsEl.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in listsEl.EnumerateObject())
                {
                    if (prop.Value.ValueKind == JsonValueKind.Array && prop.Value.GetArrayLength() >= 2)
                    {
                        var listName = prop.Value[0].GetString() ?? prop.Name;
                        var items = new List<string>();
                        if (prop.Value[1].ValueKind == JsonValueKind.Array)
                        {
                            foreach (var item in prop.Value[1].EnumerateArray())
                            {
                                items.Add(JsonValueToString(item));
                            }
                        }
                        target.ListIdToName[prop.Name] = listName;
                        target.ListValues[listName] = items;
                    }
                }
            }

            if (tEl.TryGetProperty("blocks", out var blocksEl) && blocksEl.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in blocksEl.EnumerateObject())
                {
                    if (prop.Value.ValueKind == JsonValueKind.Object)
                    {
                        target.Blocks[prop.Name] = prop.Value;
                    }
                }
            }

            result.Add(target);
        }

        return result;
    }

    public ScratchVmResult Execute(JsonElement projectRoot, IEnumerable<string> inputs)
    {
        _targets.Clear();
        _targets.AddRange(ParseTargets(projectRoot));
        _stage = _targets.FirstOrDefault(t => t.IsStage);
        _primarySprite = _targets.FirstOrDefault(t => !t.IsStage) ?? _stage;
        _inputQueue.Clear();
        foreach (var inp in inputs)
        {
            _inputQueue.Enqueue(inp);
        }

        _answer = string.Empty;
        _steps = 0;
        _stopAll = false;
        _saidOutputs.Clear();
        _procedures.Clear();

        IndexProcedures();

        try
        {
            // Find all event_whenflagclicked hat blocks across targets (sprites first, then stage)
            var orderedTargets = _targets.OrderBy(t => t.IsStage ? 1 : 0).ToList();
            foreach (var target in orderedTargets)
            {
                foreach (var kv in target.Blocks)
                {
                    var opcode = GetOpcode(kv.Value);
                    if (opcode == "event_whenflagclicked")
                    {
                        var firstNext = GetNextBlockId(kv.Value);
                        if (!string.IsNullOrEmpty(firstNext))
                        {
                            ExecuteChain(target, firstNext, new Dictionary<string, string>(), 0);
                        }
                    }
                    if (_stopAll) break;
                }
                if (_stopAll) break;
            }

            var mergedVars = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var mergedLists = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
            foreach (var t in orderedTargets)
            {
                foreach (var v in t.VariableValues)
                    mergedVars[v.Key] = v.Value;
                foreach (var l in t.ListValues)
                    mergedLists[l.Key] = new List<string>(l.Value);
            }

            return new ScratchVmResult
            {
                TimedOut = false,
                ExecutedSteps = _steps,
                SaidOutputs = new List<string>(_saidOutputs),
                FinalX = _primarySprite?.X ?? 0,
                FinalY = _primarySprite?.Y ?? 0,
                FinalDirection = _primarySprite?.Direction ?? 90,
                Variables = mergedVars,
                Lists = mergedLists
            };
        }
        catch (VmLimitExceededException ex)
        {
            return new ScratchVmResult
            {
                TimedOut = true,
                ErrorMessage = ex.Message,
                ExecutedSteps = _steps,
                SaidOutputs = new List<string>(_saidOutputs),
                FinalX = _primarySprite?.X ?? 0,
                FinalY = _primarySprite?.Y ?? 0,
                FinalDirection = _primarySprite?.Direction ?? 90
            };
        }
        catch (Exception ex)
        {
            return new ScratchVmResult
            {
                TimedOut = false,
                ErrorMessage = ex.Message,
                ExecutedSteps = _steps,
                SaidOutputs = new List<string>(_saidOutputs)
            };
        }
    }

    private void IndexProcedures()
    {
        foreach (var target in _targets)
        {
            foreach (var kv in target.Blocks)
            {
                if (GetOpcode(kv.Value) != "procedures_definition") continue;

                var protoId = GetInputBlockId(kv.Value, "custom_block");
                if (protoId == null || !target.Blocks.TryGetValue(protoId, out var protoBlock)) continue;

                if (protoBlock.TryGetProperty("mutation", out var mut) &&
                    mut.TryGetProperty("proccode", out var procEl))
                {
                    var proccode = procEl.GetString() ?? string.Empty;
                    var argNames = new List<string>();
                    if (mut.TryGetProperty("argumentnames", out var argNamesEl))
                    {
                        try
                        {
                            var rawJson = argNamesEl.GetString();
                            if (!string.IsNullOrEmpty(rawJson))
                            {
                                var parsed = JsonSerializer.Deserialize<List<string>>(rawJson);
                                if (parsed != null) argNames = parsed;
                            }
                        }
                        catch { /* ignore malformed arg names */ }
                    }
                    var bodyFirst = GetNextBlockId(kv.Value);
                    _procedures[proccode] = (target, bodyFirst, argNames);
                }
            }
        }
    }

    // Returns true if script should stop (control_stop)
    private bool ExecuteChain(ScratchTargetModel target, string? startBlockId, Dictionary<string, string> localArgs, int depth)
    {
        if (depth > MaxRecursionDepth)
            throw new VmLimitExceededException("自訂積木遞迴層數過深，請檢查終止條件。");

        var currentId = startBlockId;
        while (!string.IsNullOrEmpty(currentId) && !_stopAll)
        {
            if (!target.Blocks.TryGetValue(currentId, out var block))
                break;

            StepTick();

            var opcode = GetOpcode(block);
            var stopScript = ExecuteStatement(target, block, opcode, localArgs, depth);
            if (stopScript || _stopAll)
                return true;

            currentId = GetNextBlockId(block);
        }

        return false;
    }

    private void StepTick()
    {
        _steps++;
        if (_steps > MaxSteps)
        {
            throw new VmLimitExceededException($"執行步數超過上限 ({MaxSteps} 步)，可能發生無窮迴圈，請檢查重複條件。");
        }
    }

    private bool ExecuteStatement(ScratchTargetModel target, JsonElement block, string opcode, Dictionary<string, string> localArgs, int depth)
    {
        switch (opcode)
        {
            // Motion
            case "motion_movesteps":
            {
                var steps = EvalNumber(target, block, "STEPS", localArgs);
                var rad = (90.0 - target.Direction) * Math.PI / 180.0;
                target.X += steps * Math.Cos(rad);
                target.Y += steps * Math.Sin(rad);
                break;
            }
            case "motion_turnright":
            {
                var deg = EvalNumber(target, block, "DEGREES", localArgs);
                target.Direction = NormalizeDirection(target.Direction + deg);
                break;
            }
            case "motion_turnleft":
            {
                var deg = EvalNumber(target, block, "DEGREES", localArgs);
                target.Direction = NormalizeDirection(target.Direction - deg);
                break;
            }
            case "motion_pointindirection":
            {
                target.Direction = NormalizeDirection(EvalNumber(target, block, "DIRECTION", localArgs));
                break;
            }
            case "motion_gotoxy":
            case "motion_glidesecstoxy":
            {
                target.X = EvalNumber(target, block, "X", localArgs);
                target.Y = EvalNumber(target, block, "Y", localArgs);
                break;
            }
            case "motion_changexby":
            {
                target.X += EvalNumber(target, block, "DX", localArgs);
                break;
            }
            case "motion_setx":
            {
                target.X = EvalNumber(target, block, "X", localArgs);
                break;
            }
            case "motion_changeyby":
            {
                target.Y += EvalNumber(target, block, "DY", localArgs);
                break;
            }
            case "motion_sety":
            {
                target.Y = EvalNumber(target, block, "Y", localArgs);
                break;
            }

            // Looks
            case "looks_say":
            case "looks_sayforsecs":
            case "looks_think":
            case "looks_thinkforsecs":
            {
                var msg = EvalString(target, block, "MESSAGE", localArgs);
                _saidOutputs.Add(msg);
                break;
            }

            // Sensing
            case "sensing_askandwait":
            {
                _answer = _inputQueue.Count > 0 ? _inputQueue.Dequeue() : string.Empty;
                break;
            }

            // Variables
            case "data_setvariableto":
            {
                var varName = GetFieldName(block, "VARIABLE");
                var val = EvalString(target, block, "VALUE", localArgs);
                SetVariable(target, varName, val);
                break;
            }
            case "data_changevariableby":
            {
                var varName = GetFieldName(block, "VARIABLE");
                var delta = EvalNumber(target, block, "VALUE", localArgs);
                var current = ParseNumber(GetVariable(target, varName));
                SetVariable(target, varName, FormatNumber(current + delta));
                break;
            }

            // Lists
            case "data_addtolist":
            {
                var listName = GetFieldName(block, "LIST");
                var item = EvalString(target, block, "ITEM", localArgs);
                GetOrCreateList(target, listName).Add(item);
                break;
            }
            case "data_deleteoflist":
            {
                var listName = GetFieldName(block, "LIST");
                var idxStr = EvalString(target, block, "INDEX", localArgs);
                var list = GetOrCreateList(target, listName);
                if (string.Equals(idxStr, "all", StringComparison.OrdinalIgnoreCase))
                {
                    list.Clear();
                }
                else if (string.Equals(idxStr, "last", StringComparison.OrdinalIgnoreCase))
                {
                    if (list.Count > 0) list.RemoveAt(list.Count - 1);
                }
                else
                {
                    var idx = (int)Math.Floor(ParseNumber(idxStr)) - 1;
                    if (idx >= 0 && idx < list.Count) list.RemoveAt(idx);
                }
                break;
            }
            case "data_deletealloflist":
            {
                var listName = GetFieldName(block, "LIST");
                GetOrCreateList(target, listName).Clear();
                break;
            }
            case "data_insertatlist":
            {
                var listName = GetFieldName(block, "LIST");
                var item = EvalString(target, block, "ITEM", localArgs);
                var idxStr = EvalString(target, block, "INDEX", localArgs);
                var list = GetOrCreateList(target, listName);
                if (string.Equals(idxStr, "last", StringComparison.OrdinalIgnoreCase))
                {
                    list.Add(item);
                }
                else
                {
                    var idx = (int)Math.Floor(ParseNumber(idxStr)) - 1;
                    if (idx >= 0 && idx <= list.Count) list.Insert(idx, item);
                }
                break;
            }
            case "data_replaceitemoflist":
            {
                var listName = GetFieldName(block, "LIST");
                var item = EvalString(target, block, "ITEM", localArgs);
                var idxStr = EvalString(target, block, "INDEX", localArgs);
                var list = GetOrCreateList(target, listName);
                if (string.Equals(idxStr, "last", StringComparison.OrdinalIgnoreCase))
                {
                    if (list.Count > 0) list[^1] = item;
                }
                else
                {
                    var idx = (int)Math.Floor(ParseNumber(idxStr)) - 1;
                    if (idx >= 0 && idx < list.Count) list[idx] = item;
                }
                break;
            }

            // Control
            case "control_repeat":
            {
                var times = (int)Math.Round(EvalNumber(target, block, "TIMES", localArgs));
                var substack = GetInputBlockId(block, "SUBSTACK");
                for (int i = 0; i < times; i++)
                {
                    StepTick();
                    if (!string.IsNullOrEmpty(substack))
                    {
                        if (ExecuteChain(target, substack, localArgs, depth)) return true;
                    }
                    if (_stopAll) return true;
                }
                break;
            }
            case "control_forever":
            {
                var substack = GetInputBlockId(block, "SUBSTACK");
                while (!_stopAll)
                {
                    StepTick();
                    if (!string.IsNullOrEmpty(substack))
                    {
                        if (ExecuteChain(target, substack, localArgs, depth)) return true;
                    }
                }
                break;
            }
            case "control_repeat_until":
            {
                var substack = GetInputBlockId(block, "SUBSTACK");
                while (!EvalBool(target, block, "CONDITION", localArgs) && !_stopAll)
                {
                    StepTick();
                    if (!string.IsNullOrEmpty(substack))
                    {
                        if (ExecuteChain(target, substack, localArgs, depth)) return true;
                    }
                }
                break;
            }
            case "control_if":
            {
                if (EvalBool(target, block, "CONDITION", localArgs))
                {
                    var substack = GetInputBlockId(block, "SUBSTACK");
                    if (!string.IsNullOrEmpty(substack))
                    {
                        if (ExecuteChain(target, substack, localArgs, depth)) return true;
                    }
                }
                break;
            }
            case "control_if_else":
            {
                var cond = EvalBool(target, block, "CONDITION", localArgs);
                var branch = GetInputBlockId(block, cond ? "SUBSTACK" : "SUBSTACK2");
                if (!string.IsNullOrEmpty(branch))
                {
                    if (ExecuteChain(target, branch, localArgs, depth)) return true;
                }
                break;
            }
            case "control_stop":
            {
                var opt = GetFieldName(block, "STOP_OPTION");
                if (string.Equals(opt, "all", StringComparison.OrdinalIgnoreCase))
                {
                    _stopAll = true;
                    return true;
                }
                if (string.Equals(opt, "this script", StringComparison.OrdinalIgnoreCase) || string.IsNullOrEmpty(opt))
                {
                    return true;
                }
                break;
            }
            case "control_wait":
            {
                // No-op wait in judge simulation
                break;
            }

            // Events: broadcast
            case "event_broadcast":
            case "event_broadcastandwait":
            {
                var msgName = EvalString(target, block, "BROADCAST_INPUT", localArgs);
                if (!string.IsNullOrEmpty(msgName))
                {
                    TriggerBroadcast(msgName, depth + 1);
                }
                break;
            }

            // Custom Procedures
            case "procedures_call":
            {
                if (block.TryGetProperty("mutation", out var mut) &&
                    mut.TryGetProperty("proccode", out var procEl))
                {
                    var proccode = procEl.GetString() ?? string.Empty;
                    if (_procedures.TryGetValue(proccode, out var procDef))
                    {
                        var callArgs = new Dictionary<string, string>();
                        var argIds = new List<string>();
                        if (mut.TryGetProperty("argumentids", out var argIdsEl))
                        {
                            try
                            {
                                var parsed = JsonSerializer.Deserialize<List<string>>(argIdsEl.GetString() ?? "[]");
                                if (parsed != null) argIds = parsed;
                            }
                            catch { }
                        }

                        for (int i = 0; i < procDef.ArgNames.Count && i < argIds.Count; i++)
                        {
                            var val = EvalString(target, block, argIds[i], localArgs);
                            callArgs[procDef.ArgNames[i]] = val;
                        }

                        if (!string.IsNullOrEmpty(procDef.FirstBodyBlockId))
                        {
                            ExecuteChain(procDef.Target, procDef.FirstBodyBlockId, callArgs, depth + 1);
                        }
                    }
                }
                break;
            }
        }

        return false;
    }

    private void TriggerBroadcast(string msgName, int depth)
    {
        foreach (var t in _targets)
        {
            foreach (var kv in t.Blocks)
            {
                if (GetOpcode(kv.Value) == "event_whenbroadcastreceived")
                {
                    var opt = GetFieldName(kv.Value, "BROADCAST_OPTION");
                    if (string.Equals(opt, msgName, StringComparison.OrdinalIgnoreCase))
                    {
                        var body = GetNextBlockId(kv.Value);
                        if (!string.IsNullOrEmpty(body))
                        {
                            ExecuteChain(t, body, new Dictionary<string, string>(), depth);
                        }
                    }
                }
            }
        }
    }

    private string EvalString(ScratchTargetModel target, JsonElement parentBlock, string inputName, Dictionary<string, string> localArgs)
    {
        if (!parentBlock.TryGetProperty("inputs", out var inputs) ||
            !inputs.TryGetProperty(inputName, out var inputArr) ||
            inputArr.ValueKind != JsonValueKind.Array ||
            inputArr.GetArrayLength() < 2)
        {
            return string.Empty;
        }

        var valEl = inputArr[1];
        return EvalInputElement(target, valEl, localArgs);
    }

    private string EvalInputElement(ScratchTargetModel target, JsonElement valEl, Dictionary<string, string> localArgs)
    {
        if (valEl.ValueKind == JsonValueKind.Null) return string.Empty;
        if (valEl.ValueKind == JsonValueKind.String)
        {
            var blockId = valEl.GetString();
            if (string.IsNullOrEmpty(blockId) || !target.Blocks.TryGetValue(blockId, out var reporterBlock))
                return string.Empty;
            return EvalReporterBlock(target, reporterBlock, localArgs);
        }
        if (valEl.ValueKind == JsonValueKind.Array && valEl.GetArrayLength() >= 2)
        {
            var typeCode = valEl[0].ValueKind == JsonValueKind.Number ? valEl[0].GetInt32() : 10;
            if (typeCode == 12) // variable pill [12, "varName", "varId"]
            {
                var varName = valEl[1].GetString() ?? string.Empty;
                return GetVariable(target, varName);
            }
            if (typeCode == 13) // list pill [13, "listName", "listId"]
            {
                var listName = valEl[1].GetString() ?? string.Empty;
                return string.Join(" ", GetOrCreateList(target, listName));
            }
            return JsonValueToString(valEl[1]);
        }
        return JsonValueToString(valEl);
    }

    private double EvalNumber(ScratchTargetModel target, JsonElement parentBlock, string inputName, Dictionary<string, string> localArgs)
    {
        var str = EvalString(target, parentBlock, inputName, localArgs);
        return ParseNumber(str);
    }

    private bool EvalBool(ScratchTargetModel target, JsonElement parentBlock, string inputName, Dictionary<string, string> localArgs)
    {
        if (!parentBlock.TryGetProperty("inputs", out var inputs) ||
            !inputs.TryGetProperty(inputName, out var inputArr) ||
            inputArr.ValueKind != JsonValueKind.Array ||
            inputArr.GetArrayLength() < 2)
        {
            return false;
        }

        var valEl = inputArr[1];
        if (valEl.ValueKind == JsonValueKind.String)
        {
            var blockId = valEl.GetString();
            if (string.IsNullOrEmpty(blockId) || !target.Blocks.TryGetValue(blockId, out var reporterBlock))
                return false;
            var res = EvalReporterBlock(target, reporterBlock, localArgs);
            return ToScratchBool(res);
        }
        return ToScratchBool(EvalInputElement(target, valEl, localArgs));
    }

    private string EvalReporterBlock(ScratchTargetModel target, JsonElement block, Dictionary<string, string> localArgs)
    {
        var opcode = GetOpcode(block);
        switch (opcode)
        {
            case "math_number":
            case "math_whole_number":
            case "math_positive_number":
            case "math_integer":
            case "math_angle":
                return GetFieldName(block, "NUM");

            case "text":
                return GetFieldName(block, "TEXT");

            case "sensing_answer":
                return _answer;

            case "motion_xposition":
                return FormatNumber(target.X);
            case "motion_yposition":
                return FormatNumber(target.Y);
            case "motion_direction":
                return FormatNumber(target.Direction);

            case "data_variable":
                return GetVariable(target, GetFieldName(block, "VARIABLE"));

            case "data_itemoflist":
            {
                var listName = GetFieldName(block, "LIST");
                var idxStr = EvalString(target, block, "INDEX", localArgs);
                var list = GetOrCreateList(target, listName);
                if (string.Equals(idxStr, "last", StringComparison.OrdinalIgnoreCase))
                    return list.Count > 0 ? list[^1] : string.Empty;
                var idx = (int)Math.Floor(ParseNumber(idxStr)) - 1;
                return (idx >= 0 && idx < list.Count) ? list[idx] : string.Empty;
            }
            case "data_lengthoflist":
            {
                var listName = GetFieldName(block, "LIST");
                return GetOrCreateList(target, listName).Count.ToString(CultureInfo.InvariantCulture);
            }
            case "data_listcontainsitem":
            {
                var listName = GetFieldName(block, "LIST");
                var item = EvalString(target, block, "ITEM", localArgs);
                var contains = GetOrCreateList(target, listName).Any(x => ScratchEquals(x, item));
                return contains ? "true" : "false";
            }

            // Arithmetic Operators
            case "operator_add":
                return FormatNumber(EvalNumber(target, block, "NUM1", localArgs) + EvalNumber(target, block, "NUM2", localArgs));
            case "operator_subtract":
                return FormatNumber(EvalNumber(target, block, "NUM1", localArgs) - EvalNumber(target, block, "NUM2", localArgs));
            case "operator_multiply":
                return FormatNumber(EvalNumber(target, block, "NUM1", localArgs) * EvalNumber(target, block, "NUM2", localArgs));
            case "operator_divide":
            {
                var d = EvalNumber(target, block, "NUM2", localArgs);
                if (Math.Abs(d) < 1e-12) return "Infinity";
                return FormatNumber(EvalNumber(target, block, "NUM1", localArgs) / d);
            }
            case "operator_mod":
            {
                var a = EvalNumber(target, block, "NUM1", localArgs);
                var b = EvalNumber(target, block, "NUM2", localArgs);
                if (Math.Abs(b) < 1e-12) return "NaN";
                // Scratch mod always takes sign of divisor b
                var r = a % b;
                if (r != 0 && ((r < 0) != (b < 0))) r += b;
                return FormatNumber(r);
            }
            case "operator_round":
                return FormatNumber(Math.Round(EvalNumber(target, block, "NUM", localArgs), MidpointRounding.AwayFromZero));
            case "operator_mathop":
            {
                var op = GetFieldName(block, "OPERATOR").ToLowerInvariant();
                var num = EvalNumber(target, block, "NUM", localArgs);
                double res = op switch
                {
                    "abs" => Math.Abs(num),
                    "floor" => Math.Floor(num),
                    "ceiling" => Math.Ceiling(num),
                    "sqrt" => Math.Sqrt(num),
                    "sin" => Math.Sin(num * Math.PI / 180.0),
                    "cos" => Math.Cos(num * Math.PI / 180.0),
                    "tan" => Math.Tan(num * Math.PI / 180.0),
                    "ln" => Math.Log(num),
                    "log" => Math.Log10(num),
                    "e ^" => Math.Exp(num),
                    "10 ^" => Math.Pow(10, num),
                    _ => num
                };
                return FormatNumber(res);
            }
            case "operator_random":
            {
                var s1 = EvalString(target, block, "FROM", localArgs);
                var s2 = EvalString(target, block, "TO", localArgs);
                var n1 = ParseNumber(s1);
                var n2 = ParseNumber(s2);
                if (n1 > n2) (n1, n2) = (n2, n1);
                if (!s1.Contains('.') && !s2.Contains('.'))
                {
                    return _random.Next((int)n1, (int)n2 + 1).ToString(CultureInfo.InvariantCulture);
                }
                return FormatNumber(n1 + _random.NextDouble() * (n2 - n1));
            }

            // Comparison & Logic
            case "operator_gt":
                return ScratchCompare(EvalString(target, block, "OPERAND1", localArgs), EvalString(target, block, "OPERAND2", localArgs)) > 0 ? "true" : "false";
            case "operator_lt":
                return ScratchCompare(EvalString(target, block, "OPERAND1", localArgs), EvalString(target, block, "OPERAND2", localArgs)) < 0 ? "true" : "false";
            case "operator_equals":
                return ScratchEquals(EvalString(target, block, "OPERAND1", localArgs), EvalString(target, block, "OPERAND2", localArgs)) ? "true" : "false";
            case "operator_and":
                return (EvalBool(target, block, "OPERAND1", localArgs) && EvalBool(target, block, "OPERAND2", localArgs)) ? "true" : "false";
            case "operator_or":
                return (EvalBool(target, block, "OPERAND1", localArgs) || EvalBool(target, block, "OPERAND2", localArgs)) ? "true" : "false";
            case "operator_not":
                return !EvalBool(target, block, "OPERAND", localArgs) ? "true" : "false";

            // String Operators
            case "operator_join":
                return EvalString(target, block, "STRING1", localArgs) + EvalString(target, block, "STRING2", localArgs);
            case "operator_letter_of":
            {
                var idx = (int)Math.Floor(EvalNumber(target, block, "LETTER", localArgs)) - 1;
                var str = EvalString(target, block, "STRING", localArgs);
                return (idx >= 0 && idx < str.Length) ? str[idx].ToString() : string.Empty;
            }
            case "operator_length":
                return EvalString(target, block, "STRING", localArgs).Length.ToString(CultureInfo.InvariantCulture);
            case "operator_contains":
            {
                var str1 = EvalString(target, block, "STRING1", localArgs);
                var str2 = EvalString(target, block, "STRING2", localArgs);
                return str1.Contains(str2, StringComparison.OrdinalIgnoreCase) ? "true" : "false";
            }

            // Custom Procedure Arguments
            case "argument_reporter_string_number":
            case "argument_reporter_boolean":
            {
                var argName = GetFieldName(block, "VALUE");
                return localArgs.TryGetValue(argName, out var v) ? v : string.Empty;
            }
        }

        return string.Empty;
    }

    private string GetVariable(ScratchTargetModel target, string varName)
    {
        if (target.VariableValues.TryGetValue(varName, out var val)) return val;
        if (_stage != null && _stage.VariableValues.TryGetValue(varName, out var stageVal)) return stageVal;
        return "0";
    }

    private void SetVariable(ScratchTargetModel target, string varName, string value)
    {
        if (target.VariableValues.ContainsKey(varName))
        {
            target.VariableValues[varName] = value;
        }
        else if (_stage != null && _stage.VariableValues.ContainsKey(varName))
        {
            _stage.VariableValues[varName] = value;
        }
        else
        {
            target.VariableValues[varName] = value;
        }
    }

    private List<string> GetOrCreateList(ScratchTargetModel target, string listName)
    {
        if (target.ListValues.TryGetValue(listName, out var list)) return list;
        if (_stage != null && _stage.ListValues.TryGetValue(listName, out var stageList)) return stageList;
        var created = new List<string>();
        target.ListValues[listName] = created;
        return created;
    }

    private static double NormalizeDirection(double d)
    {
        var mod = ((d + 180.0) % 360.0 + 360.0) % 360.0 - 180.0;
        return Math.Abs(mod + 180.0) < 1e-9 ? 180.0 : mod;
    }

    private static double ParseNumber(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return 0;
        if (string.Equals(s, "true", StringComparison.OrdinalIgnoreCase)) return 1;
        if (string.Equals(s, "false", StringComparison.OrdinalIgnoreCase)) return 0;
        return double.TryParse(s.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var num) ? num : 0;
    }

    private static string FormatNumber(double val)
    {
        if (double.IsNaN(val)) return "NaN";
        if (double.IsPositiveInfinity(val)) return "Infinity";
        if (double.IsNegativeInfinity(val)) return "-Infinity";
        if (Math.Abs(val) < 1e-12) return "0";
        if (Math.Abs(val - Math.Round(val)) < 1e-9)
        {
            return Math.Round(val).ToString("0", CultureInfo.InvariantCulture);
        }
        return val.ToString("G12", CultureInfo.InvariantCulture);
    }

    private static bool ToScratchBool(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return false;
        if (string.Equals(s, "false", StringComparison.OrdinalIgnoreCase)) return false;
        if (string.Equals(s, "0", StringComparison.OrdinalIgnoreCase)) return false;
        return true;
    }

    private static bool ScratchEquals(string a, string b)
    {
        if (double.TryParse(a.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var da) &&
            double.TryParse(b.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var db))
        {
            return Math.Abs(da - db) < 1e-9;
        }
        return string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);
    }

    private static int ScratchCompare(string a, string b)
    {
        if (double.TryParse(a.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var da) &&
            double.TryParse(b.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var db))
        {
            return da.CompareTo(db);
        }
        return string.Compare(a, b, StringComparison.OrdinalIgnoreCase);
    }

    public static string GetOpcode(JsonElement block) =>
        block.TryGetProperty("opcode", out var op) ? op.GetString() ?? string.Empty : string.Empty;

    public static string? GetNextBlockId(JsonElement block) =>
        block.TryGetProperty("next", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString() : null;

    public static string? GetInputBlockId(JsonElement block, string inputName)
    {
        if (block.TryGetProperty("inputs", out var inputs) &&
            inputs.TryGetProperty(inputName, out var arr) &&
            arr.ValueKind == JsonValueKind.Array &&
            arr.GetArrayLength() >= 2 &&
            arr[1].ValueKind == JsonValueKind.String)
        {
            return arr[1].GetString();
        }
        return null;
    }

    public static string GetFieldName(JsonElement block, string fieldName)
    {
        if (block.TryGetProperty("fields", out var fields) &&
            fields.TryGetProperty(fieldName, out var arr) &&
            arr.ValueKind == JsonValueKind.Array &&
            arr.GetArrayLength() >= 1)
        {
            return JsonValueToString(arr[0]);
        }
        return string.Empty;
    }

    private static string JsonValueToString(JsonElement el) => el.ValueKind switch
    {
        JsonValueKind.String => el.GetString() ?? string.Empty,
        JsonValueKind.Number => el.TryGetDouble(out var d) ? FormatNumber(d) : el.ToString(),
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        JsonValueKind.Null => string.Empty,
        _ => el.ToString()
    };
}
