import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://fxdwnkljtwaotvuuhytb.supabase.co';
export const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ4ZHdua2xqdHdhb3R2dXVoeXRiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NTY3NDQzMiwiZXhwIjoyMTAxMjUwNDMyfQ.1dTVrr3jUVDWsWoBWfLnPxN2lKLuDMaDT_j_CstN6Sk';
export const BUCKET_NAME = 'pdf-book';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

