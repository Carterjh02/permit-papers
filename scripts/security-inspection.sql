-- READ-ONLY checks for the Supabase SQL Editor, before deploying.
-- No customer/contact records or secrets are selected. Do not blindly enable RLS
-- across this project before confirming server and Railway service roles.
SELECT schemaname, tablename, rowsecurity
FROM pg_tables WHERE schemaname IN ('public','storage') ORDER BY schemaname,tablename;

SELECT grantee, table_schema, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema IN ('public','storage') AND grantee IN ('anon','authenticated')
ORDER BY table_schema,table_name,grantee,privilege_type;

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname IN ('public','storage') ORDER BY schemaname,tablename,policyname;

SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets ORDER BY id;

SELECT count(*) AS duplicate_company_job_number_groups
FROM (SELECT "companyId","jobNumber" FROM "Job" GROUP BY 1,2 HAVING count(*) > 1) duplicates;

SELECT count(*) AS duplicate_case_insensitive_company_code_groups
FROM (SELECT lower("companyCode") FROM "Company" GROUP BY 1 HAVING count(*) > 1) duplicates;
