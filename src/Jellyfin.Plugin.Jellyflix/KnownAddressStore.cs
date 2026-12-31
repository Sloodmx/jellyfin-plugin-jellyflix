using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Addresses users have signed in from during the last 30 days, kept in
/// <c>DataPath/jellyflix/addresses.json</c>. A stylesheet request carries no
/// account, so this is what tells a user's TV from a stranger.
/// </summary>
public class KnownAddressStore
{
    private const int MaxAddresses = 1000;
    private const int MaxUsersPerAddress = 10;
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);
    private static readonly TimeSpan Refresh = TimeSpan.FromDays(1);
    private readonly ILogger<KnownAddressStore> _logger;
    private readonly IApplicationPaths _applicationPaths;
    private readonly object _lock = new();
    private Dictionary<string, Dictionary<Guid, DateTime>>? _seen;
    private byte[]? _tokenKey;

    /// <summary>
    /// Initializes a new instance of the <see cref="KnownAddressStore"/> class.
    /// </summary>
    /// <param name="logger">Logger.</param>
    /// <param name="applicationPaths">Server application paths.</param>
    public KnownAddressStore(ILogger<KnownAddressStore> logger, IApplicationPaths applicationPaths)
    {
        _logger = logger;
        _applicationPaths = applicationPaths;
    }

    private string TokenKeyPath => Path.Combine(_applicationPaths.DataPath, "jellyflix", "tv.key");

    private string FilePath => Path.Combine(_applicationPaths.DataPath, "jellyflix", "addresses.json");

    /// <summary>
    /// Gets what identifies a home: the IPv4 address, or the /64 network in
    /// IPv6, where each device has its own address.
    /// </summary>
    /// <param name="address">Remote address.</param>
    /// <returns>The key.</returns>
    internal static string GetKey(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
        {
            address = address.MapToIPv4();
        }

        if (address.AddressFamily != AddressFamily.InterNetworkV6)
        {
            return address.ToString();
        }

        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return new IPAddress(bytes).ToString() + "/64";
    }

    /// <summary>
    /// Remembers that a signed-in user came from an address.
    /// </summary>
    /// <param name="address">Remote address.</param>
    /// <param name="userId">Signed-in user.</param>
    public void Remember(IPAddress address, Guid userId) => Remember(address, userId, DateTime.UtcNow);

    /// <summary>
    /// Gets the users seen at an address.
    /// </summary>
    /// <param name="address">Remote address.</param>
    /// <returns>User ids, empty for an unknown address.</returns>
    public Guid[] GetUsers(IPAddress address) => GetUsers(address, DateTime.UtcNow);

    /// <summary>
    /// Creates a token that stands for an address without showing it. It is the
    /// same all week, so that a TV does not load its stylesheet twice, and works
    /// for 7 to 14 days.
    /// </summary>
    /// <param name="address">Remote address.</param>
    /// <returns>The token, safe in a URL.</returns>
    public string CreateToken(IPAddress address) => CreateToken(address, DateTime.UtcNow);

    /// <summary>
    /// Gets the users seen at the address a token was made for.
    /// </summary>
    /// <param name="token">Token.</param>
    /// <returns>User ids, empty for a wrong or old token.</returns>
    public Guid[] GetUsers(string? token) => GetUsers(token, DateTime.UtcNow);

    /// <summary>
    /// Forgets every address.
    /// </summary>
    public void Clear()
    {
        lock (_lock)
        {
            if (Load().Count > 0)
            {
                _seen = [];
                Save();
            }
        }
    }

    internal void Remember(IPAddress address, Guid userId, DateTime now)
    {
        var key = GetKey(address);
        lock (_lock)
        {
            var seen = Load();
            if (seen.TryGetValue(key, out var users)
                && users.TryGetValue(userId, out var last)
                && now - last < Refresh)
            {
                return;
            }

            if (users is null)
            {
                users = [];
                seen[key] = users;
            }

            users[userId] = now;
            Prune(seen, now);
            Save();
        }
    }

    internal Guid[] GetUsers(IPAddress address, DateTime now)
    {
        lock (_lock)
        {
            return Load().TryGetValue(GetKey(address), out var users)
                ? users.Where(u => now - u.Value < Lifetime).Select(u => u.Key).ToArray()
                : [];
        }
    }

    internal string CreateToken(IPAddress address, DateTime now)
    {
        var expires = ((DateOnly.FromDateTime(now).DayNumber / 7) + 2) * 7;
        lock (_lock)
        {
            return Sign(GetKey(address), expires);
        }
    }

    internal Guid[] GetUsers(string? token, DateTime now)
    {
        var today = DateOnly.FromDateTime(now).DayNumber;
        if (token is not { Length: < 100 }
            || !int.TryParse(token.Split('.')[0], NumberStyles.None, CultureInfo.InvariantCulture, out var expires)
            || expires <= today
            || expires > today + 14)
        {
            return [];
        }

        var given = Encoding.UTF8.GetBytes(token);
        lock (_lock)
        {
            var address = Load().Keys.FirstOrDefault(key => CryptographicOperations.FixedTimeEquals(given, Encoding.UTF8.GetBytes(Sign(key, expires))));
            return address is null
                ? []
                : Load()[address].Where(u => now - u.Value < Lifetime).Select(u => u.Key).ToArray();
        }
    }

    private static void Prune(Dictionary<string, Dictionary<Guid, DateTime>> seen, DateTime now)
    {
        foreach (var (key, users) in seen.ToArray())
        {
            foreach (var old in users.OrderByDescending(u => u.Value).Where((u, i) => i >= MaxUsersPerAddress || now - u.Value >= Lifetime).ToArray())
            {
                users.Remove(old.Key);
            }

            if (users.Count == 0)
            {
                seen.Remove(key);
            }
        }

        foreach (var old in seen.OrderByDescending(a => a.Value.Values.Max()).Skip(MaxAddresses).ToArray())
        {
            seen.Remove(old.Key);
        }
    }

    private string Sign(string address, int expires)
    {
        var day = expires.ToString(CultureInfo.InvariantCulture);
        return day + "." + Convert.ToHexString(HMACSHA256.HashData(LoadTokenKey(), Encoding.UTF8.GetBytes(day + "\n" + address)));
    }

    // Kept on disk: the client may hold the custom CSS across a server restart.
    private byte[] LoadTokenKey()
    {
        if (_tokenKey is not null)
        {
            return _tokenKey;
        }

        try
        {
            if (File.Exists(TokenKeyPath) && File.ReadAllBytes(TokenKeyPath) is { Length: 32 } saved)
            {
                return _tokenKey = saved;
            }

            _tokenKey = RandomNumberGenerator.GetBytes(32);
            Directory.CreateDirectory(Path.GetDirectoryName(TokenKeyPath)!);
            File.WriteAllBytes(TokenKeyPath, _tokenKey);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not keep {Path}", TokenKeyPath);
        }

        return _tokenKey ??= RandomNumberGenerator.GetBytes(32);
    }

    private Dictionary<string, Dictionary<Guid, DateTime>> Load()
    {
        if (_seen is not null)
        {
            return _seen;
        }

        try
        {
            if (File.Exists(FilePath))
            {
                _seen = JsonSerializer.Deserialize<Dictionary<string, Dictionary<Guid, DateTime>>>(File.ReadAllText(FilePath));
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            // Nothing precious: the list fills up again as users come back.
            _logger.LogWarning(ex, "Jellyflix: could not read {Path}", FilePath);
        }

        return _seen ??= [];
    }

    private void Save()
    {
        var temp = FilePath + ".tmp-" + Guid.NewGuid().ToString("N", CultureInfo.InvariantCulture);
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
            File.WriteAllText(temp, JsonSerializer.Serialize(_seen));
            File.Move(temp, FilePath, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not save {Path}", FilePath);
        }
    }
}
