export interface GoogleContact {
  resourceName: string;
  displayName: string;
  email?: string;
  phone?: string;
  organization?: string;
  photoUrl?: string;
  birthday?: {
    month: number;
    day: number;
    year?: number;
  };
  isOtherContact?: boolean;
}

export class ContactsAuthError extends Error {
  constructor(message = 'Your Google Contacts session expired. Please sign in again.') {
    super(message);
    this.name = 'ContactsAuthError';
  }
}

interface PeopleApiPerson {
  resourceName?: string;
  names?: Array<{ displayName?: string }>;
  emailAddresses?: Array<{ value?: string }>;
  phoneNumbers?: Array<{ value?: string }>;
  photos?: Array<{ url?: string; default?: boolean }>;
  organizations?: Array<{ name?: string; title?: string }>;
  birthdays?: Array<{ date?: { month?: number; day?: number; year?: number } }>;
}

function mapPersonToContact(person: PeopleApiPerson, isOtherContact = false): GoogleContact | null {
  const resourceName = person.resourceName;
  if (!resourceName) return null;

  const email = person.emailAddresses?.[0]?.value?.trim();
  const phone = person.phoneNumbers?.[0]?.value?.trim();
  const displayName =
    person.names?.[0]?.displayName?.trim() || email || phone || '';

  if (!displayName) return null;

  const photo = person.photos?.find((p) => p.url && !p.default)?.url || person.photos?.[0]?.url;
  const orgObj = person.organizations?.[0];
  const organization = [orgObj?.title, orgObj?.name].filter(Boolean).join(' · ') || undefined;

  const bdayDate = person.birthdays?.find(
    (b) => typeof b.date?.month === 'number' && typeof b.date?.day === 'number'
  )?.date;

  return {
    resourceName,
    displayName,
    email,
    phone,
    organization,
    photoUrl: photo,
    birthday:
      bdayDate && typeof bdayDate.month === 'number' && typeof bdayDate.day === 'number'
        ? {
            month: bdayDate.month,
            day: bdayDate.day,
            year: bdayDate.year,
          }
        : undefined,
    isOtherContact,
  };
}

export async function fetchGoogleContacts(accessToken: string): Promise<GoogleContact[]> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  const connectionsRes = await fetch(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,photos,organizations,birthdays&pageSize=100&sortOrder=FIRST_NAME_ASCENDING',
    { headers }
  );

  if (connectionsRes.status === 401 || connectionsRes.status === 403) {
    throw new ContactsAuthError();
  }

  if (!connectionsRes.ok) {
    throw new Error('Could not load Google Contacts right now. Please try again.');
  }

  const connectionsJson = (await connectionsRes.json()) as {
    connections?: PeopleApiPerson[];
  };

  const primaryContacts = (connectionsJson.connections || [])
    .map((p) => mapPersonToContact(p, false))
    .filter((c): c is GoogleContact => c !== null);

  // Also fetch "Other contacts" if permitted, ignoring non-fatal errors
  let otherContacts: GoogleContact[] = [];
  try {
    const otherRes = await fetch(
      'https://people.googleapis.com/v1/otherContacts?readMask=names,emailAddresses,phoneNumbers,photos&pageSize=50',
      { headers }
    );
    if (otherRes.ok) {
      const otherJson = (await otherRes.json()) as {
        otherContacts?: PeopleApiPerson[];
      };
      otherContacts = (otherJson.otherContacts || [])
        .map((p) => mapPersonToContact(p, true))
        .filter((c): c is GoogleContact => c !== null);
    }
  } catch {
    // Non-fatal fallback: keep primary contacts
  }

  const seenEmails = new Set(
    primaryContacts.map((c) => c.email?.toLowerCase()).filter(Boolean)
  );
  const merged = [...primaryContacts];
  for (const oc of otherContacts) {
    if (oc.email && seenEmails.has(oc.email.toLowerCase())) continue;
    merged.push(oc);
  }

  merged.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return merged;
}

export interface NewContactInput {
  givenName: string;
  familyName?: string;
  email?: string;
  phone?: string;
}

export async function createGoogleContact(
  accessToken: string,
  input: NewContactInput
): Promise<GoogleContact> {
  const body: Record<string, unknown> = {
    names: [
      {
        givenName: input.givenName.trim(),
        familyName: input.familyName?.trim() || undefined,
      },
    ],
  };

  if (input.email?.trim()) {
    body.emailAddresses = [{ value: input.email.trim() }];
  }
  if (input.phone?.trim()) {
    body.phoneNumbers = [{ value: input.phone.trim() }];
  }

  const res = await fetch(
    'https://people.googleapis.com/v1/people:createContact?personFields=names,emailAddresses,phoneNumbers,photos,organizations,birthdays',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new ContactsAuthError();
  }
  if (!res.ok) {
    throw new Error('Could not save this contact to Google Contacts.');
  }

  const created = (await res.json()) as PeopleApiPerson;
  const mapped = mapPersonToContact(created, false);
  if (!mapped) {
    throw new Error('Contact was created but could not be read back.');
  }
  return mapped;
}

export async function deleteGoogleContact(
  accessToken: string,
  resourceName: string
): Promise<void> {
  const res = await fetch(
    `https://people.googleapis.com/v1/${resourceName}:deleteContact`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new ContactsAuthError();
  }
  if (!res.ok) {
    throw new Error('Could not delete this contact from Google Contacts.');
  }
}

export function getNextBirthdayIso(birthday: { month: number; day: number }): string {
  const now = new Date();
  let target = new Date(now.getFullYear(), birthday.month - 1, birthday.day, 9, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target = new Date(now.getFullYear() + 1, birthday.month - 1, birthday.day, 9, 0, 0, 0);
  }
  return target.toISOString();
}
