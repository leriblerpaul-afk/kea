import { Redirect } from 'expo-router';

import { useAuth } from '@/providers/AuthProvider';

export default function Index() {
  const { session, profile } = useAuth();
  if (!session) return <Redirect href="/connexion" />;
  if (!profile?.couple_id) return <Redirect href="/couple" />;
  return <Redirect href="/calendrier" />;
}
