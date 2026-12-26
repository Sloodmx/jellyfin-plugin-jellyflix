using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Net.Http;
using System.Net.Mime;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Top 10 source for signed-in users.
/// </summary>
[ApiController]
[Route("Jellyflix")]
[Authorize]
public class JellyflixTop10Controller : ControllerBase
{
    private const int MaxCacheEntries = 1024;
    private static readonly TimeSpan UserCacheTtl = TimeSpan.FromSeconds(60);
    private static readonly ConcurrentDictionary<string, UserCacheEntry> UserCache = new(StringComparer.Ordinal);

    private readonly ILibraryManager _libraryManager;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<JellyflixTop10Controller> _logger;
    private readonly IAuthorizationContext _auth;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixTop10Controller"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="httpClientFactory">Http client factory.</param>
    /// <param name="logger">Logger.</param>
    /// <param name="auth">Authorization context used to resolve the signed-in user.</param>
    public JellyflixTop10Controller(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger<JellyflixTop10Controller> logger,
        IAuthorizationContext auth)
    {
        _logger = logger;
        _libraryManager = libraryManager;
        _httpClientFactory = httpClientFactory;
        _auth = auth;
    }

    /// <summary>
    /// Gets the Top 10 candidates visible to the signed-in user: library titles
    /// that trend on TMDb this week, most trending first. Empty when the source
    /// is set to local plays, when no TMDb API key is configured, when TMDb is
    /// unreachable and no previous list exists, or when the user cannot be
    /// resolved (the client then uses local plays).
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Item ids.</returns>
    [HttpGet("Top10")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<string[]>> GetTop10(CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "private, no-cache";
        var c = Plugin.Instance?.Configuration;
        if (c is null || !string.Equals(c.Top10Source, "Trending", StringComparison.Ordinal))
        {
            return Array.Empty<string>();
        }

        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        var user = info.User;
        if (user is null)
        {
            return Array.Empty<string>();
        }

        var candidates = await TrendingService.GetIdsAsync(
            _libraryManager,
            _httpClientFactory,
            _logger,
            c.TmdbApiKey,
            cancellationToken).ConfigureAwait(false);
        if (candidates.Length == 0)
        {
            return Array.Empty<string>();
        }

        var userId = user.Id.ToString("N", CultureInfo.InvariantCulture);
        var cacheKey = userId + "|" + Fingerprint(candidates);
        var now = DateTime.UtcNow;
        if (UserCache.TryGetValue(cacheKey, out var cached) && cached.ExpiresUtc > now)
        {
            return cached.Ids;
        }

        var visible = new List<string>(candidates.Length);
        foreach (var candidate in candidates)
        {
            if (!Guid.TryParse(candidate, out var id))
            {
                continue;
            }

            var item = _libraryManager.GetItemById<BaseItem>(id, user);
            if (item is not null && item.IsVisibleStandalone(user))
            {
                visible.Add(candidate);
            }
        }

        var result = visible.ToArray();
        Store(cacheKey, result, now + UserCacheTtl);
        return result;
    }

    private static string Fingerprint(string[] candidates)
    {
        var joined = string.Join(",", candidates);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(joined));
        return Convert.ToHexString(hash.AsSpan(0, 8));
    }

    private static void Store(string key, string[] ids, DateTime expiresUtc)
    {
        if (UserCache.Count >= MaxCacheEntries)
        {
            var now = DateTime.UtcNow;
            foreach (var pair in UserCache)
            {
                if (pair.Value.ExpiresUtc <= now)
                {
                    UserCache.TryRemove(pair.Key, out _);
                }
            }

            if (UserCache.Count >= MaxCacheEntries)
            {
                foreach (var pair in UserCache)
                {
                    UserCache.TryRemove(pair.Key, out _);
                    if (UserCache.Count < MaxCacheEntries / 2)
                    {
                        break;
                    }
                }
            }
        }

        UserCache[key] = new UserCacheEntry(ids, expiresUtc);
    }

    private sealed record UserCacheEntry(string[] Ids, DateTime ExpiresUtc);
}
