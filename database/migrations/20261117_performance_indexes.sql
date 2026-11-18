-- ==============================================================================
-- TVET-Connect Davao del Sur - Comprehensive Database Indexing Migration
-- Mirror migration in database/migrations/ for Supabase SQL Editor / CI
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE INDEX IF NOT EXISTS idx_tp_institution_id ON training_programs(institution_id);
CREATE INDEX IF NOT EXISTS idx_tp_sector_id ON training_programs(sector_id);
CREATE INDEX IF NOT EXISTS idx_aca_institution_id ON assessment_center_accreditations(institution_id);
CREATE INDEX IF NOT EXISTS idx_aca_qualification_id ON assessment_center_accreditations(qualification_id);
CREATE INDEX IF NOT EXISTS idx_pa_practitioner_id ON practitioner_accreditations(practitioner_id);
CREATE INDEX IF NOT EXISTS idx_pa_qualification_id ON practitioner_accreditations(qualification_id);
CREATE INDEX IF NOT EXISTS idx_qual_sector_id ON qualifications(sector_id);

CREATE INDEX IF NOT EXISTS idx_aca_accred_number ON assessment_center_accreditations(accreditation_number);
CREATE INDEX IF NOT EXISTS idx_pa_accred_number ON practitioner_accreditations(accreditation_number);
CREATE INDEX IF NOT EXISTS idx_tp_reg_no ON training_programs(program_reg_no);

CREATE INDEX IF NOT EXISTS idx_aca_valid_inst ON assessment_center_accreditations(valid_until ASC, institution_id);
CREATE INDEX IF NOT EXISTS idx_pa_valid_prac ON practitioner_accreditations(valid_until ASC, practitioner_id);
CREATE INDEX IF NOT EXISTS idx_tp_status_inst ON training_programs(status, institution_id);
CREATE INDEX IF NOT EXISTS idx_inst_flags ON institutions(is_assessment_center, is_training_center);
CREATE INDEX IF NOT EXISTS idx_inst_assessment_only ON institutions(name ASC) WHERE is_assessment_center = TRUE;
CREATE INDEX IF NOT EXISTS idx_inst_training_only ON institutions(name ASC) WHERE is_training_center = TRUE;
CREATE INDEX IF NOT EXISTS idx_inst_district ON institutions(congressional_district);
CREATE INDEX IF NOT EXISTS idx_prac_roles ON practitioners(is_assessor, is_trainer);
CREATE INDEX IF NOT EXISTS idx_prac_full_name_asc ON practitioners(full_name ASC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created ON audit_logs(actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inst_name_trgm ON institutions USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_inst_address_trgm ON institutions USING gin (address gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_qual_title_trgm ON qualifications USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_tp_course_name_trgm ON training_programs USING gin (course_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_prac_full_name_trgm ON practitioners USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_prac_company_trgm ON practitioners USING gin (company_name gin_trgm_ops);

ANALYZE institutions;
ANALYZE training_programs;
ANALYZE assessment_center_accreditations;
ANALYZE practitioners;
ANALYZE practitioner_accreditations;
ANALYZE qualifications;
ANALYZE sectors;
ANALYZE audit_logs;
