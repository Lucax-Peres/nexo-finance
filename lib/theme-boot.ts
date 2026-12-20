/** Browser chrome colour (address bar, status bar) for each theme. */
export const themeChrome = { dark: "#0b1628", light: "#f4f6f9" } as const;

/**
 * Runs in <head> before the page paints, so the chosen theme shows from the
 * first frame (no flash of the other one). The key is the device preference
 * "nexo-theme" (lib/device-prefs.ts). Kept out of the client module so the
 * server layout receives the text itself.
 */
export const themeBootScript = `(function(){try{var p=localStorage.getItem("nexo-theme");var t=p==="light"||p==="dark"?p:(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==="light"?"${"#f4f6f9"}":"${"#0b1628"}";}catch(e){document.documentElement.dataset.theme="dark";}})();`;
