namespace Jellyfin.Plugin.Jellyflix.Configuration;

/// <summary>
/// One page of the welcome guide, written by the administrator. Plain text only.
/// </summary>
public class WelcomePage
{
    /// <summary>
    /// Gets or sets a value indicating whether users see the page.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Gets or sets the title.
    /// </summary>
    public string Title { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the text. Line breaks are kept, web addresses become links and
    /// {server} is replaced with the address the user is connected to.
    /// </summary>
    public string Text { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets an optional image: absolute http(s) or server-relative address.
    /// </summary>
    public string ImageUrl { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the label of the first button.
    /// </summary>
    public string Link1Label { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the address of the first button.
    /// </summary>
    public string Link1Url { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the label of the second button.
    /// </summary>
    public string Link2Label { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the address of the second button.
    /// </summary>
    public string Link2Url { get; set; } = string.Empty;
}
