using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Registers the index.html injection with the web host.
/// </summary>
public class PluginServiceRegistrator : IPluginServiceRegistrator
{
    /// <inheritdoc />
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, InjectionStartupFilter>();
        serviceCollection.AddSingleton<UserPreferenceStore>();
        MediaSourceManagerProxy.Register(serviceCollection);
    }
}
