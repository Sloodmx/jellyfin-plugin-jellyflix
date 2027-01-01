using System.Globalization;

namespace Jellyfin.Plugin.Jellyflix.TvHome;

/// <summary>
/// Titles of the rows, as in <c>30-home-rows.js</c>.
/// </summary>
internal static class TvHomeText
{
    /// <summary>
    /// Gets a title.
    /// </summary>
    /// <param name="key">Row.</param>
    /// <param name="language">Language of the server, such as fr or en-US.</param>
    /// <param name="name">What goes in the title.</param>
    /// <returns>The title.</returns>
    internal static string Get(string key, string? language, string? name = null)
    {
        var column = (language ?? string.Empty).Split('-', '_')[0].ToLowerInvariant() switch { "fr" => 1, "de" => 2, "es" => 3, _ => 0 };
        string[] texts = key switch
        {
            "top10" => ["Top 10 on {0}", "Top 10 sur {0}", "Top 10 auf {0}", "Top 10 en {0}"],
            "requests" => ["My Requests", "Mes demandes", "Meine Anfragen", "Mis solicitudes"],
            "mylist" => ["My List", "Ma liste", "Meine Liste", "Mi lista"],
            "because" => ["Because You Watched {0}", "Parce que vous avez regardé {0}", "Weil du {0} angesehen hast", "Porque viste {0}"],
            "liked" => ["Because You Liked {0}", "Parce que vous avez aimé {0}", "Weil dir {0} gefällt", "Porque te gustó {0}"],
            "neweps" => ["New Episodes", "Nouveaux épisodes", "Neue Folgen", "Nuevos episodios"],
            "featured" => ["Staff Picks", "La sélection", "Unsere Auswahl", "Nuestra selección"],
            "coming" => ["Coming Soon", "À venir cette semaine", "Demnächst", "Próximamente esta semana"],
            "christmas" => ["Christmas Movies", "Films de Noël", "Weihnachtsfilme", "Películas de Navidad"],
            "valentine" => ["Valentine's Day Picks", "Spécial Saint-Valentin", "Zum Valentinstag", "Especial San Valentín"],
            "easter" => ["Easter Holidays", "Vacances de Pâques", "Osterferien", "Semana Santa"],
            "summer" => ["Summer Vibes", "Un air d'été", "Sommergefühle", "Películas de verano"],
            "halloween" => ["Halloween Specials", "Spécial Halloween", "Halloween-Special", "Especial Halloween"],
            "today" => ["Today", "Aujourd'hui", "Heute", "Hoy"],
            "tomorrow" => ["Tomorrow", "Demain", "Morgen", "Mañana"],
            "season" => ["Season {0}", "Saison {0}", "Staffel {0}", "Temporada {0}"],
            "episode" => ["S{0}", "S{0}", "S{0}", "T{0}"],
            _ => ["{0}", "{0}", "{0}", "{0}"]
        };
        return string.Format(CultureInfo.InvariantCulture, texts[column], name);
    }
}
