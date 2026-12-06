import type { ThemeId } from '@/theme/themes';

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  theme: ThemeId;
  couple_id: string | null;
}

export interface Couple {
  id: string;
  name: string;
  invite_code: string;
  created_by: string | null;
}
