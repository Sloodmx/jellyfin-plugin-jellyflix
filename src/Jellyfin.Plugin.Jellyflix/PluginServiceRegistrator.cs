using Jellyfin.Plugin.Jellyflix.Api;
using Jellyfin.Plugin.Jellyflix.Requests;
using Jellyfin.Plugin.Jellyflix.TvHome;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Registers the index.html injection and avatar guard with the web host.
/// </summary>
public class PluginServiceRegistrator : IPluginServiceRegistrator
{
    /// <inheritdoc />
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, InjectionStartupFilter>();
        serviceCollection.AddSingleton<UserPreferenceStore>();
        serviceCollection.AddSingleton<WelcomeStore>();
        serviceCollection.AddSingleton<AvatarGuardFilter>();
        serviceCollection.AddSingleton<KnownAddressStore>();
        serviceCollection.AddSingleton<TvStylesheetStore>();
        serviceCollection.AddSingleton<TvLightFilter>();
        serviceCollection.AddSingleton<KnownAddressFilter>();
        serviceCollection.AddSingleton<BrandingTokenFilter>();
        serviceCollection.AddSingleton<SeriesPosterFilter>();
        serviceCollection.AddSingleton<RequestsFilter>();
        serviceCollection.AddSingleton<UpcomingEpisodesFilter>();
        serviceCollection.AddSingleton<TvSearchFilter>();
        serviceCollection.AddSingleton<TvHomeRows>();
        serviceCollection.AddSingleton<TvHomeFilter>();
        serviceCollection.AddSingleton<PluginUpdateService>();
        serviceCollection.AddHostedService<PluginImageRepair>();
        serviceCollection.Configure<MvcOptions>(options =>
        {
            options.Filters.Add<AvatarGuardFilter>();
            options.Filters.AddService<TvLightFilter>();
            options.Filters.AddService<KnownAddressFilter>();
            options.Filters.AddService<BrandingTokenFilter>();
            options.Filters.AddService<SeriesPosterFilter>();
            options.Filters.AddService<RequestsFilter>();
            options.Filters.AddService<UpcomingEpisodesFilter>();
            options.Filters.AddService<TvSearchFilter>();
            options.Filters.AddService<TvHomeFilter>();
        });
        serviceCollection.AddSingleton<SeerrClient>();
        serviceCollection.AddSingleton<MyRequests>();
        serviceCollection.AddSingleton<RequestPages>();
        serviceCollection.AddSingleton<RequestsChannel>();
        serviceCollection.AddSingleton<IChannel>(services => services.GetRequiredService<RequestsChannel>());
        serviceCollection.AddSingleton<RequestTitles>();
        serviceCollection.AddHostedService<RequestsWarmup>();
        serviceCollection.AddHostedService<ComingWarmup>();
        MediaSourceManagerProxy.Register(serviceCollection);
    }
}
