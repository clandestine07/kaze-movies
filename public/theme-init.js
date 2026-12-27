// Runs synchronously in <head> before first paint so the saved light/dark
// preference is applied without a flash. External file keeps production CSP
// free of inline-script exceptions.
(function () {
  try {
    var saved = window.localStorage.getItem('kaze_theme_v1');
    if (saved === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  } catch (error) {
    document.documentElement.classList.add('dark');
  }
})();
