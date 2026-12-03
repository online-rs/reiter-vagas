
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://supabase.juson.online';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzkzNzE0OTE1LCJleHAiOjE5NTEzOTQ5MTV9.bjlsDb89_hJSPnfvMDJ4kZkpBcTqNEFjWctTmg_-GXw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
