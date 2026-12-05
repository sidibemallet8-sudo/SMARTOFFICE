import type { UserRole } from './roles';

export type OrganizationType =
  | 'Entreprise privée'
  | 'Association'
  | 'Établissement public'
  | 'Cabinet / Studio'
  | 'Autre';

export interface OrganizationProfile {
  /** Identifiant généré uniquement par le serveur backend */
  id: string;
  name: string;
  type: OrganizationType;
  sector: string;
  country: string;
  city: string;
  address?: string;
  businessEmail: string;
  businessPhone?: string;
  createdAt?: string;
}

export interface WorkspaceMember {
  id: string;
  organizationId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  jobTitle: string;
  department?: string;
  employeeCode?: string;
  role: UserRole;
  status: 'active' | 'pending_approval' | 'suspended';
}

export interface InvitationRecord {
  id: string;
  organizationId: string;
  email?: string;
  codePreview: string;
  targetRole: UserRole;
  requiresAdminApproval: boolean;
  expiresAt: string;
  status: 'active' | 'used' | 'revoked';
}

export interface OrganizationRegistrationPayload {
  organization: {
    name: string;
    type: OrganizationType;
    sector: string;
    country: string;
    city: string;
    address?: string;
    businessEmail: string;
    businessPhone?: string;
  };
  responsible: {
    lastName: string;
    firstName: string;
    email: string;
    phone?: string;
    jobTitle: string;
    password: string;
  };
  acceptedTerms: boolean;
}

export interface EmployeeJoinPayload {
  invitationCode: string;
  lastName: string;
  firstName: string;
  email: string;
  phone?: string;
  jobTitle: string;
  department?: string;
  employeeCode?: string;
  password: string;
}
