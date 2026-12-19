export const isSignInBlockedOverWss = (
	session: { signInBlock?: string | null } | null | undefined,
) => !!session?.signInBlock;
