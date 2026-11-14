import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

/**
 * Route-level access control. This is a first line of defence that keeps
 * people out of areas that are not theirs; the API enforces every permission
 * again on each request, and the dashboard layout confirms the session with it.
 */

type Role = 'admin' | 'priest' | 'instructor' | 'parent' | 'student';

/** Which roles may open each dashboard area. */
const AREA_ROLES: { prefix: string; roles: Role[] }[] = [
  { prefix: '/admin', roles: ['admin'] },
  { prefix: '/priest', roles: ['priest', 'admin'] },
  { prefix: '/instructor', roles: ['instructor'] },
  { prefix: '/parent', roles: ['parent'] },
  { prefix: '/student', roles: ['student'] },
  // Shared student profile page; the API decides which students are visible.
  { prefix: '/students', roles: ['admin', 'priest', 'instructor', 'parent'] },
  { prefix: '/complete-profile', roles: ['student'] },
];

/** Pages that require a signed-in user of any role. */
const AUTHENTICATED_ONLY = ['/change-password'];

function dashboardFor(role: string): string {
  switch (role) {
    case 'admin':
      return '/admin/dashboard';
    case 'priest':
      return '/priest/dashboard';
    case 'instructor':
      return '/instructor/dashboard';
    case 'parent':
      return '/parent/dashboard';
    default:
      return '/student/dashboard';
  }
}

const matches = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

async function readRole(request: NextRequest): Promise<Role | null> {
  const token = request.cookies.get('ACCESS_TOKEN')?.value;
  const secret = process.env.JWT_SECRET;
  // Without a configured secret nobody is treated as signed in.
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    return (payload.role as Role) ?? null;
  } catch {
    return null;
  }
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const role = await readRole(request);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });
  const redirectTo = (path: string) =>
    NextResponse.redirect(new URL(path, request.url));

  // Signed-in users do not need the login page.
  if (role && pathname === '/login') return redirectTo(dashboardFor(role));

  const area = AREA_ROLES.find((a) => matches(pathname, a.prefix));
  const needsAuth =
    !!area || AUTHENTICATED_ONLY.some((p) => matches(pathname, p));

  if (needsAuth && !role) return redirectTo('/login');
  if (area && role && !area.roles.includes(role)) {
    return redirectTo(dashboardFor(role));
  }

  return next();
}

export const config = {
  matcher: ['/((?!api|_next|.*\\..*).*)'],
};
