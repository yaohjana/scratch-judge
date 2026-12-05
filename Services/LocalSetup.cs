using System.Net;

namespace ScratchJudge.Services;

internal static class LocalSetup
{
    public static bool IsLoopback(IPAddress? ip)
    {
        if (ip is null) return false;
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        return IPAddress.IsLoopback(ip);
    }
}
