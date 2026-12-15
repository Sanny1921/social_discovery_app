import { API_BASE_URL } from '../config/api';
import { getAccessToken } from '../utils/storage';

export type FaceVerificationStatus = 'unverified' | 'pending' | 'verified' | 'failed';

export interface VerificationStatusResponse {
  available: boolean;
  status: FaceVerificationStatus;
  verified: boolean;
}

export const checkVerificationStatus = async (): Promise<VerificationStatusResponse> => {
  const token = await getAccessToken();
  if (!token) throw new Error('Sign in to check your verification status.');
  const response = await fetch(`${API_BASE_URL}/profile/verification-status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok || data?.success !== true) {
    throw new Error(data?.message || 'Could not check verification status.');
  }
  const status = String(data.status || '').toLowerCase();
  const verified = status === 'verified' && data.verified === true;
  return {
    available: data.available === true,
    status: verified ? 'verified' : status === 'pending' || status === 'failed' ? status : 'unverified',
    verified,
  };
};
