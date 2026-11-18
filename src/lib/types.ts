export interface Institution {
  id: string;
  region: string;
  province: string;
  congressional_district?: string;
  name: string;
  institution_type?: string;
  classification?: string;
  address: string;
  telephone?: string;
  center_manager?: string;
  longitude?: number;
  latitude?: number;
  geocoord_needs_review?: boolean;
  is_training_center: boolean;
  is_assessment_center: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface PublicAssessmentCenter {
  accreditation_id: string;
  institution_id: string;
  region: string;
  province: string;
  assessment_center: string;
  address: string;
  longitude?: number;
  latitude?: number;
  center_manager?: string;
  telephone?: string;
  sector: string;
  qualification_title: string;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  status_badge: 'Active' | 'Expiring Soon' | 'Expired';
}

export interface CenterQualification {
  accreditation_id: string;
  qualification_title: string;
  accreditation_number: string;
  sector: string;
  date_accredited?: string;
  valid_until: string;
  duration?: string;
  reg_type?: string;
  status_badge: 'Active' | 'Expiring Soon' | 'Expired';
}

export interface GroupedAssessmentCenter {
  id: string;
  assessment_center: string;
  address: string;
  longitude?: number;
  latitude?: number;
  center_manager?: string;
  telephone?: string;
  sectors: string[];
  qualifications: CenterQualification[];
  status_badge: 'Active' | 'Expiring Soon' | 'Expired';
}

export interface ProgramCourse {
  program_id: string;
  course_name: string;
  sector: string;
  duration?: string;
  program_reg_no: string;
  date_issued?: string;
  status: string;
}

export interface GroupedTrainingInstitution {
  id: string;
  institution_name: string;
  institution_type?: string;
  institution_classification?: string;
  congressional_district?: string;
  address: string;
  telephone?: string;
  sectors: string[];
  programs: ProgramCourse[];
}

export interface PublicTrainingProgram {
  program_id: string;
  institution_id: string;
  region: string;
  province: string;
  congressional_district?: string;
  institution_name: string;
  institution_type?: string;
  institution_classification?: string;
  address: string;
  longitude?: number;
  latitude?: number;
  center_manager?: string;
  telephone?: string;
  sector: string;
  course_name: string;
  duration?: string;
  program_reg_no: string;
  date_issued?: string;
  status: string; // 'WTR' or 'Recognized TVET Program (RTP)'
}

export interface PublicPractitioner {
  accreditation_id: string;
  practitioner_id: string;
  region: string;
  province: string;
  name: string;
  present_designation: string;
  company_name: string;
  is_assessor: boolean;
  is_trainer: boolean;
  role_type: string;
  sector: string;
  qualification_title: string;
  accreditation_number: string;
  date_accredited: string;
  valid_until: string;
  status_badge: 'Active' | 'Expiring Soon' | 'Expired';
}

// Admin Practitioner Type (With RA 10173 Protected PII)
export interface AdminPractitioner {
  id: string;
  region: string;
  province: string;
  full_name: string;
  home_address?: string; // SENSITIVE PII
  sex?: 'Male' | 'Female' | 'Other'; // Protected Demographic
  date_of_birth?: string; // SENSITIVE PII
  educational_attainment?: string; // Confidential HR Record
  present_designation?: string;
  company_name?: string;
  is_assessor: boolean;
  is_trainer: boolean;
  created_at?: string;
  updated_at?: string;
  accreditations?: {
    id: string;
    qualification_title: string;
    sector: string;
    accreditation_number: string;
    date_accredited: string;
    valid_until: string;
    status_badge: 'Active' | 'Expiring Soon' | 'Expired';
  }[];
}

export interface AuditLog {
  id: string;
  actor_user_id?: string;
  action: string;
  target_table: string;
  target_record_id?: string;
  metadata?: any;
  created_at: string;
}

export interface ExpiryAlertItem {
  id: string;
  type: 'Assessment Center' | 'Practitioner (Assessor/Trainer)';
  name: string;
  entity: string; // Center Name or Practitioner Name
  qualification: string;
  accreditation_number: string;
  valid_until: string;
  days_remaining: number;
  urgency: 'critical' | 'warning' | 'expired'; // <30 days: critical, 30-90: warning, <0: expired
  contact?: string;
}
