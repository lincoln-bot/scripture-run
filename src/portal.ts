export const portal =
  import.meta.env.VITE_PORTAL_MODE === "true" || window.self !== window.top;
