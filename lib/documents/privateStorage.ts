import { supabaseServer } from "@/lib/supabaseServer";
// Do not silently modify the existing bucket/policies. Refuse new private documents
// if the bucket is public or the service role cannot confirm its privacy setting.
export async function requirePrivateCompanyStorage() {
  const {data, error} = await supabaseServer.storage.getBucket("companies");
  if (error || !data || data.public) throw new Error("The companies storage bucket must be private for company documents. Check its visibility and storage policies in Supabase before using this feature.");
}
