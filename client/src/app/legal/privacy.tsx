import React from 'react';
import LegalDocument from '../../components/LegalDocument';
import { CONTACT_EMAIL, PRIVACY_SECTIONS, PRIVACY_TITLE, PRIVACY_UPDATED } from '../../content/legal';

export default function PrivacyScreen() {
  return (
    <LegalDocument title={PRIVACY_TITLE} updated={PRIVACY_UPDATED} sections={PRIVACY_SECTIONS} contactEmail={CONTACT_EMAIL} />
  );
}
