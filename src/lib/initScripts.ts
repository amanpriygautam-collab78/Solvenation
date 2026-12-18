export const THEME_STORAGE_KEY = "solvenation_theme";
export const SPLASH_SESSION_KEY = "solvenation_splash_seen";

export const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('${THEME_STORAGE_KEY}');
    var pref = (stored === 'light' || stored === 'dark' || stored === 'system') ? stored : 'system';
    var isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var resolved = isDark ? 'dark' : 'light';
    var root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
  } catch (e) {}
})();
`;

export const splashInitScript = `
(function() {
  try {
    var params = new URLSearchParams(window.location.search);
    var forced = params.get('splash') === '1';
    var seen = sessionStorage.getItem('${SPLASH_SESSION_KEY}') === '1';
    document.documentElement.dataset.splash = (forced || !seen) ? 'show' : 'done';
  } catch (e) {
    document.documentElement.dataset.splash = 'done';
  }
})();
`;
