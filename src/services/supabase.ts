import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Chaves de Produção injetadas do Backend
const SUPABASE_URL = 'https://rppdkqxnvcpvxuinpdtt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJwcGRrcXhudmNwdnh1aW5wZHR0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzMTMxODQsImV4cCI6MjA5MTg4OTE4NH0.989X3S48STOXoN-pIfvezG7HGeB05GAfERYxOXptjfY';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
