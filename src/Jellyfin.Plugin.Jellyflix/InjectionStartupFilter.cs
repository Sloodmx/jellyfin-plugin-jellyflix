using System;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Puts <see cref="IndexInjectionMiddleware"/> in front of the whole pipeline,
/// so it sees index.html before response compression is applied.
/// </summary>
public class InjectionStartupFilter : IStartupFilter
{
    /// <inheritdoc />
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            app.UseMiddleware<IndexInjectionMiddleware>();
            next(app);
        };
    }
}
