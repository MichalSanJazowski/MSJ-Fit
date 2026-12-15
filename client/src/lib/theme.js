const META = { dark: '#0F1115', light: '#F4F5F8' };

/** Ustawia motyw: 'system' | 'light' | 'dark'. */
export function applyTheme(theme = 'system') {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? META.dark : META.light);
  localStorage.setItem('msj.theme', theme);
}
export const initTheme = () => applyTheme(localStorage.getItem('msj.theme') || 'system');
