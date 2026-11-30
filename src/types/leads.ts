
/* =========================================
   FINTELIS WORKPLACE
   LEAD MANAGEMENT DATA CONTRACTS
   ========================================= */

export type ListingType = 'sale' | 'rent';

export type AssignmentStatus =
  | 'available'
  | 'assigned';

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'confirmed'
  | 'no_reply'
  | 'not_proceeding';

export type PropertyAvailability =
  | 'available'
  | 'tenanted'
  | 'future_availability'
  | 'unknown';

export type FurnishingType =
  | 'fully'
  | 'partially'
  | 'other';

export interface LeadPropertyDetails {
  price: number | null;
  builtUpSize: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  carPark: boolean | null;

  furnishing: FurnishingType | null;
  furnishingOther: string | null;

  furnishingDetails: string | null;
  specialRequirements: string | null;
}

export interface LeadMedia {
  information: boolean;
  photos: boolean;
  videos: boolean;
}

export interface Lead {
  id: string;

  // Owner information
  ownerName: string;
  ownerContact: string;

  // Property information
  propertyName: string;
  projectId: string | null;
  towerId: string | null;
  unitId: string | null;
  unitNumber: string;
  propertyType: string;

  // Listing information
  listingType: ListingType;
  propertyDetails: LeadPropertyDetails;
  availabilityStatus: PropertyAvailability;

  // Assignment
  agentId: string | null;
  assignmentStatus: AssignmentStatus;

  // Lead progress
  leadStatus: LeadStatus;

  // Follow-up tracking
  receivedAt: Date;
  lastContactedAt: Date | null;
  nextFollowUpAt: Date | null;

  // Supporting information
  media: LeadMedia;
  remarks: string | null;

  // Audit information
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateLeadInput {
  ownerName: string;
  ownerContact: string;

  propertyName: string;
  projectId?: string | null;
  towerId?: string | null;
  unitId?: string | null;
  unitNumber: string;
  propertyType: string;

  listingType: ListingType;
  propertyDetails: LeadPropertyDetails;
  availabilityStatus: PropertyAvailability;

  agentId?: string | null;

  receivedAt: Date;
  nextFollowUpAt?: Date | null;

  media: LeadMedia;
  remarks?: string | null;
}

export interface UpdateLeadInput {
  ownerName?: string;
  ownerContact?: string;
  propertyName?: string;
  unitNumber?: string;
  propertyType?: string;

  listingType?: ListingType;
  propertyDetails?: Partial<LeadPropertyDetails>;
  availabilityStatus?: PropertyAvailability;

  leadStatus?: LeadStatus;
  lastContactedAt?: Date | null;
  nextFollowUpAt?: Date | null;

  media?: Partial<LeadMedia>;
  remarks?: string | null;
}

export interface AssignLeadInput {
  leadId: string;
  agentId: string;
  assignedBy: string;
  reason?: string;
}

export interface LeadAssignment {
  id: string;
  leadId: string;
  previousAgentId: string | null;
  newAgentId: string;
  assignedBy: string;
  assignedAt: Date;
  reason: string | null;
}

export type LeadActivityType =
  | 'created'
  | 'updated'
  | 'contacted'
  | 'details_received'
  | 'photos_received'
  | 'videos_received'
  | 'follow_up_completed'
  | 'confirmed'
  | 'reassigned'
  | 'closed';

export interface LeadActivity {
  id: string;
  leadId: string;
  actorId: string;
  activityType: LeadActivityType;
  description: string;
  createdAt: Date;
}

export interface LeadSummary {
  total: number;
  available: number;
  assigned: number;

  new: number;
  contacted: number;
  confirmed: number;
  noReply: number;
  notProceeding: number;

  sale: number;
  rent: number;

  availableProperties: number;
  followUpsDue: number;
}

export interface AgentLeadPerformance {
  agentId: string;
  totalAssigned: number;
  confirmed: number;
  noReply: number;
  saleLeads: number;
  rentalLeads: number;
  followUpsCompleted: number;
  successfulTransactions: number;
  confirmationRate: number;
  conversionRate: number;
}
