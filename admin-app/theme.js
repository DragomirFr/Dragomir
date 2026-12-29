// Runs before the page draws, so it never flashes in the wrong theme. "auto" follows the device.
(() => {
  let choice = 'auto';
  try { choice = localStorage.getItem('dragomir_admin_theme') || 'auto'; } catch { /* private window */ }
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.dataset.theme = choice === 'auto' ? (dark.matches ? 'dark' : 'light') : choice;
  };
  dark.addEventListener('change', apply);
  window.adminTheme = {
    get: () => choice,
    set(value) {
      choice = value;
      try { localStorage.setItem('dragomir_admin_theme', value); } catch { /* private window */ }
      apply();
    }
  };
  apply();
})();
