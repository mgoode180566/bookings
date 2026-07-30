import type { TrackdayEvent, SkillLevel, Participant } from '../types';

export interface CreateEventInput {
  venue: string;
  date: string;
  timeOfDay: 'Day' | 'Evening';
  organiser: string;
  groups: SkillLevel[];
}

let csrfToken: string | null = null;

// In development Vite proxies /api and /auth to the backend. Set VITE_API_ROOT_URL when the backend is hosted separately.
const ROOT_URL = (import.meta.env.VITE_API_ROOT_URL as string | undefined) ?? '';
const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? `${ROOT_URL}/api`;

const NETWORK_ERROR_MESSAGE =
  'Cannot reach backend. Check API URL, CORS, and backend health.';

const parseErrorMessage = async (res: Response, fallback: string) => {
  const err = await res.json().catch(() => ({ error: res.statusText }));
  return (err as { error?: string }).error || fallback;
};

const safeFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(NETWORK_ERROR_MESSAGE);
  }
};

const withCsrf = (init: RequestInit = {}): RequestInit => {
  const headers = new Headers(init.headers);

  if (csrfToken) {
    headers.set('x-csrf-token', csrfToken);
  }

  return {
    ...init,
    headers,
  };
};

export const fetchEvents = async (): Promise<TrackdayEvent[]> => {
  const res = await safeFetch(`${BASE_URL}/events`);
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to fetch events'));
  return res.json() as Promise<TrackdayEvent[]>;
};

export const fetchParticipants = async (): Promise<Participant[]> => {
  const res = await safeFetch(`${BASE_URL}/participants`);
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to fetch participants'));
  return res.json() as Promise<Participant[]>;
};

export const removeAttendeeFromGroup = async (
  eventId: number,
  skillLevel: SkillLevel,
): Promise<TrackdayEvent[]> => {
  const res = await safeFetch(
    `${BASE_URL}/events/${eventId}/groups/${encodeURIComponent(skillLevel)}/attendees/self`,
    withCsrf({
      method: 'DELETE',
      credentials: 'include',
    }),
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to remove attendee'));
  }
  return res.json() as Promise<TrackdayEvent[]>;
};

export const addAttendeeToGroup = async (
  eventId: number,
  skillLevel: SkillLevel,
  _accessToken: string,
): Promise<TrackdayEvent[]> => {
  const res = await safeFetch(
    `${BASE_URL}/events/${eventId}/groups/${encodeURIComponent(skillLevel)}/attendees`,
    withCsrf({
      method: 'POST',
      credentials: 'include',
    }),
  );

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to add attendee'));
  }

  return res.json() as Promise<TrackdayEvent[]>;
};
export const createEvent = async (
  payload: CreateEventInput,
): Promise<TrackdayEvent[]> => {
  const res = await safeFetch(`${BASE_URL}/createevent`, withCsrf({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  }));

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to create event'));
  }

  return res.json() as Promise<TrackdayEvent[]>;
};

export interface AuthUser {
  id: string;
  name: string;
  email?: string;
  picture?: string;
  csrfToken: string;
}

export function loginWithFacebook() {
  window.location.href = `${ROOT_URL}/auth/cognito/login`;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const res = await safeFetch(`${ROOT_URL}/auth/me`, {
    credentials: 'include',
  });

  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to fetch current user'));

  const user = (await res.json()) as AuthUser | null;
  csrfToken = user?.csrfToken ?? null;
  return user;
}

export async function logout() {
  const res = await safeFetch(`${ROOT_URL}/auth/logout`, withCsrf({
    method: 'POST',
    credentials: 'include',
  }));

  if (res.ok) {
    csrfToken = null;
  }

  return res;
}
