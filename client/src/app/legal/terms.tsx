import React from 'react';
import LegalDocument from '../../components/LegalDocument';
import { CONTACT_EMAIL, TERMS_SECTIONS, TERMS_TITLE, TERMS_UPDATED } from '../../content/legal';

export default function TermsScreen() {
  return (
    <LegalDocument title={TERMS_TITLE} updated={TERMS_UPDATED} sections={TERMS_SECTIONS} contactEmail={CONTACT_EMAIL} />
  );
}
