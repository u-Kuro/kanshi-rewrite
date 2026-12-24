// Which studios count for the Studio filter: only the main studios of a title, or every credited studio.
export const STUDIO_ROLE_MAIN_ONLY = 'main_only';
export const STUDIO_ROLE_ANY_CREDITED = 'any_credited';
export const STUDIO_ROLES = [STUDIO_ROLE_MAIN_ONLY, STUDIO_ROLE_ANY_CREDITED] as const;
