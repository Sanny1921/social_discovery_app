// Copy of server/src/content/legal.ts. Keep the two in step: the app and the
// public web pages must say the same thing.
export const TERMS_VERSION = '2026-12-16';

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export const TERMS_TITLE = 'VibeMatch Terms of Service';
export const TERMS_UPDATED = '16 December 2026';
export const PRIVACY_TITLE = 'VibeMatch Privacy Policy';
export const PRIVACY_UPDATED = '16 December 2026';

export const CONTACT_EMAIL = 'thegkc77@gmail.com';

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Who can use VibeMatch',
    paragraphs: [
      'You must be at least 18 years old to create an account. We ask for your date of birth and we block sign-up for anyone under 18. If we learn that an account belongs to someone under 18, we will delete it.',
      'One account per person. Do not create an account for someone else or use another person\'s photos.',
    ],
  },
  {
    heading: '2. Your account',
    paragraphs: [
      'You sign in with a one-time code sent to your email address. Keep access to that email address secure, because anyone who can read your email can sign in to your account.',
      'You can delete your account at any time from Settings, or from the public deletion page if you can no longer sign in. Deleting your account removes your profile, photos, interests, location, matches, messages, meetup invitations and reports you filed.',
    ],
  },
  {
    heading: '3. Your content',
    paragraphs: [
      'You own the photos and text you upload. You give us permission to store them and show them to other signed-in users as part of the app (for example in Discovery and in chats).',
      'Do not upload content that is illegal, sexually explicit, hateful, threatening, or that shows another person without their permission. Do not upload photos of anyone under 18.',
    ],
  },
  {
    heading: '4. Behave safely',
    paragraphs: [
      'VibeMatch helps you find people nearby. It does not run background checks and does not verify identity in this version, so a profile is not proof of who someone is.',
      'Meet in public places, tell someone where you are going, and never send money to another user. Use Block and Report if someone makes you uncomfortable.',
    ],
  },
  {
    heading: '5. Reporting and moderation',
    paragraphs: [
      'You can report a person or a message from the chat screen and from a profile. Reports are stored with the reason you choose and the content you flag so we can review them.',
      'We may remove content, limit features, or delete accounts that break these terms. Serious reports, including anything involving someone under 18, may be passed to the authorities.',
    ],
  },
  {
    heading: '6. Notifications',
    paragraphs: [
      'If you allow notifications, we send push notifications for new matches, new messages and Talk Now matches. You can switch each of these off in Settings at any time.',
    ],
  },
  {
    heading: '7. Availability',
    paragraphs: [
      'The app is provided as it is. We do not promise that it will always be available or free of errors, and we may change or stop features.',
    ],
  },
  {
    heading: '8. Contact',
    paragraphs: [
      `Questions about these terms: ${CONTACT_EMAIL}.`,
      'If we make a material change to these terms we will ask you to accept the new version the next time you sign in.',
    ],
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. What we collect',
    paragraphs: [
      'Account: your email address, and the date and time you accepted these terms.',
      'Profile: your first name, date of birth, gender, bio, occupation and education if you add them, your photos, your interests and what you are looking for.',
      'Location: the place you pick or your device location, stored as a place name plus latitude and longitude. Other users only ever see a coarse distance such as "Within 5 km", never your coordinates.',
      'Activity: your matches, messages, meetup invitations, blocks and the reports you file.',
      'Device: a push notification token if you allow notifications.',
    ],
  },
  {
    heading: '2. Why we use it',
    paragraphs: [
      'To sign you in, to build your profile, to show you people within the distance you chose, to run chats and meetups, to send the notifications you asked for, and to review reports.',
      'We do not sell your data and we do not use it for advertising.',
    ],
  },
  {
    heading: '3. Who can see what',
    paragraphs: [
      'Other signed-in users see your first name, age, photos, bio, interests, what you are looking for, your city and a coarse distance. They do not see your email address, your exact coordinates, your date of birth or your messages with anyone else.',
      'Your photos are served only to signed-in users. Messages are visible only to the two people in that conversation.',
    ],
  },
  {
    heading: '4. Who we share it with',
    paragraphs: [
      'Our hosting provider stores the database and the photos.',
      'Our email provider sends your one-time sign-in code and account emails.',
      'Expo push service delivers notifications to your device if you allow them.',
      'We share data with authorities only where the law requires it, or where a report involves an immediate risk to someone.',
    ],
  },
  {
    heading: '5. How long we keep it',
    paragraphs: [
      'Profile and chat data stays until you delete your account. Deleting your account removes your profile, photos, location, matches, messages, meetups and the reports you filed.',
      'One-time sign-in codes expire after a few minutes. Notification tokens are removed when you sign out or delete your account.',
    ],
  },
  {
    heading: '6. Your choices',
    paragraphs: [
      'You can hide your profile from Discovery, change your discovery distance, clear your saved location, switch notifications off, block people, and delete your account, all from Settings.',
      `You can also ask us for a copy of your data or ask us to delete it by writing to ${CONTACT_EMAIL}.`,
    ],
  },
  {
    heading: '7. Children',
    paragraphs: [
      'VibeMatch is for adults. We do not knowingly collect data from anyone under 18 and we delete accounts we find to belong to minors.',
    ],
  },
  {
    heading: '8. Security',
    paragraphs: [
      'Passwords are never stored, because there are none: sign-in uses a one-time code. Photos are re-encoded on upload, which strips location data hidden inside the image. Traffic to the app should always be over HTTPS.',
      'No system is perfect. If you think your account has been accessed by someone else, write to us immediately.',
    ],
  },
  {
    heading: '9. Contact',
    paragraphs: [`Questions about this policy: ${CONTACT_EMAIL}.`],
  },
];
