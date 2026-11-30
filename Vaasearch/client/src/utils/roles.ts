export const LISTER_ROLES = ["owner", "agent", "builder", "admin"];
export const isLister = (role?: string) => Boolean(role && LISTER_ROLES.includes(role));
