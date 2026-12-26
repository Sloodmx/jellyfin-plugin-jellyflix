/* Jellyflix module: tracks
   Readable names for audio and subtitle tracks. Jellyfin only stores "French"
   as the language, so Quebec and France dubs looked the same: the dub is read
   from the track title ("VFQ AC3 2.0", "French (Canadien)", "VFF"...) and,
   when the file has a single French track without one, from the file name
   ("... - VFQ - ..."). Nothing is guessed: no hint means plain "French". */
(function () {
  'use strict';
  var A = window.Jellyflix;
  if (!A) { return; }

  A.addStrings({
    en: { trForced: 'Forced', trSdh: 'SDH', trAd: 'Audio description', trComment: 'Commentary' },
    fr: { trForced: 'Forc\u00e9s', trSdh: 'Malentendants', trAd: 'Audiodescription', trComment: 'Commentaires' },
    de: { trForced: 'Erzwungen', trSdh: 'H\u00f6rgesch\u00e4digte', trAd: 'Audiodeskription', trComment: 'Kommentar' },
    es: { trForced: 'Forzados', trSdh: 'Para sordos', trAd: 'Audiodescripci\u00f3n', trComment: 'Comentarios' }
  });

  /* Jellyfin's own translated label when it has one (Forced, SDH,
     Commentary...), else our module string for the current language. */
  function tr(jfKey, ourKey) {
    var fb = (typeof A.t === 'function' ? A.t(ourKey) : '') || ourKey;
    if (typeof A.translate === 'function') {
      try { return A.translate(jfKey, fb); } catch (e) { /* fall back */ }
    }
    return fb;
  }

  /* Words are matched whole: "VQ" must not be found inside another word. */
  function has(text, words) {
    return new RegExp('(^|[^a-z0-9\u00e0-\u00ff])(' + words + ')(?![a-z0-9\u00e0-\u00ff])', 'i').test(text || '');
  }

  /* The metadata title is the main clue; DisplayTitle is Jellyfin's own
     cleaned text and may carry the same tag when Title is empty. */
  function labelText(s) {
    return [s && s.Title, s && s.DisplayTitle].filter(Boolean).join(' ');
  }

  function variantIn(text, strict) {
    if (has(text, 'vfq|vq')) { return 'VFQ'; }
    if (has(text, 'vff|truefrench')) { return 'VFF'; }
    if (has(text, 'vfi')) { return 'VFI'; }
    if (strict) { return ''; }
    if (has(text, 'qu[e\u00e9]b[e\u00e9]cois|qu[e\u00e9]bec|canad(a|ien|ienne|ian)|fr-ca|ca')) { return 'VFQ'; }
    if (has(text, 'france|parisien|fr-fr')) { return 'VFF'; }
    return '';
  }

  function isFrench(s) {
    return /^(fr|fre|fra)([-_]|$)/i.test(s.Language || '');
  }

  function isAd(s) {
    return has(labelText(s), 'ad|audio ?description|descriptive|described');
  }

  function variant(s, source) {
    if (!isFrench(s)) { return ''; }
    var v = variantIn(labelText(s));
    if (!v && /^fr[-_]ca$/i.test(s.Language)) { v = 'VFQ'; }
    if (!v && /^fr[-_]fr$/i.test(s.Language)) { v = 'VFF'; }
    if (v || s.Type !== 'Audio' || !source) { return v; }
    var french = (source.MediaStreams || []).filter(function (x) {
      return x.Type === 'Audio' && isFrench(x) && !isAd(x);
    });
    if (french.length !== 1 || isAd(s)) { return ''; }
    var file = String(source.Path || '').split(/[\\/]/).pop();
    /* Two dubs named in the file but one track: no way to know which. */
    var text = file + ' ' + (source.Name || '');
    var found = ['vfq|vq', 'vff|truefrench', 'vfi'].filter(function (w) { return has(text, w); });
    return found.length === 1 ? variantIn(text, true) : '';
  }

  function language(s) {
    var code = s.Language;
    if (!code || /^(und|mis|zxx)$/i.test(code)) { return ''; }
    try {
      var n = new Intl.DisplayNames([document.documentElement.lang || 'en'], { type: 'language' }).of(Intl.getCanonicalLocales(isFrench(s) ? 'fr' : code)[0]);
      if (n && n.toLowerCase() !== code.toLowerCase()) { return n.charAt(0).toUpperCase() + n.slice(1); }
    } catch (e) { /* old TV browser */ }
    return s.LocalizedLanguage || (isFrench(s) ? 'French' : '');
  }

  function sound(s) {
    var c = String(s.Codec || '').toLowerCase();
    var p = (s.Profile || '') + ' ' + (s.Title || '');
    var name = { ac3: 'Dolby Digital', eac3: 'Dolby Digital+', truehd: 'TrueHD', dts: 'DTS', aac: 'AAC', flac: 'FLAC', opus: 'Opus', mp3: 'MP3' }[c] || (/^pcm/.test(c) ? 'PCM' : c.toUpperCase());
    if (/atmos/i.test(p)) { name = 'Dolby Atmos'; }
    else if (c === 'dts' && /dts[-: ]?x/i.test(p)) { name = 'DTS:X'; }
    else if (c === 'dts' && /hd/i.test(s.Profile || '')) { name = 'DTS-HD'; }
    var ch = { 1: 'Mono', 2: 'Stereo', 6: '5.1', 7: '6.1', 8: '7.1' }[s.Channels] || (s.Channels ? s.Channels + ' ch' : '');
    return [name, ch].filter(Boolean).join(' ');
  }

  function subFormat(s) {
    var c = String(s.Codec || '').toLowerCase();
    return { subrip: 'SRT', pgssub: 'PGS', dvdsub: 'VobSub', mov_text: 'Text', webvtt: 'VTT' }[c] || c.toUpperCase();
  }

  /* { streamIndex: label }, only for tracks whose language is known: the
     others keep Jellyfin's own text, which may hold the only clue. */
  function trackLabels(source, type) {
    var list = ((source && source.MediaStreams) || []).filter(function (s) { return s.Type === type; });
    var out = {};
    var used = {};
    list.forEach(function (s) {
      var lang = language(s);
      if (!lang) { return; }
      var v = variant(s, source);
      var text = labelText(s);
      var parts = [lang + (v ? ' (' + v + ')' : '')];
      if (type === 'Audio') {
        if (isAd(s)) { parts.push(tr('Audio Description', 'trAd')); }
        if (has(text, 'comment(ary|aires?|aries)')) { parts.push(tr('Commentary', 'trComment')); }
        parts.push(sound(s));
      } else {
        if (s.IsForced || has(text, 'forced|forc[e\u00e9]s?')) { parts.push(tr('Forced', 'trForced')); }
        if (s.IsHearingImpaired || has(text, 'sdh|cc|malentendants?')) { parts.push(tr('SDH', 'trSdh')); }
      }
      var label = parts.filter(Boolean).join(' \u00b7 ');
      (used[label] = used[label] || []).push(s);
      out[s.Index] = label;
    });
    /* Still the same text twice: tell them apart by format, then number. */
    Object.keys(used).forEach(function (label) {
      if (used[label].length < 2) { return; }
      var again = {};
      used[label].forEach(function (s) {
        var l = type === 'Subtitle' ? label + ' \u00b7 ' + subFormat(s) : label;
        again[l] = (again[l] || 0) + 1;
        out[s.Index] = again[l] > 1 ? l + ' (' + again[l] + ')' : l;
      });
    });
    return out;
  }

  /* French dubs present in the file, for the badges: ["VFQ", "VFF"]. */
  function dubs(source) {
    var seen = {};
    ((source && source.MediaStreams) || []).forEach(function (s) {
      var v = s.Type === 'Audio' && variant(s, source);
      if (v) { seen[v] = true; }
    });
    return ['VFQ', 'VFF', 'VFI'].filter(function (v) { return seen[v]; });
  }

  A.trackLabels = trackLabels;
  A.dubs = dubs;
})();
