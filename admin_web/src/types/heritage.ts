export type ControlRole =
  | "admin"
  | "security_officer"
  | "conservation_officer"
  | "maintenance_officer"
  | "visitor";

export interface AuthUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: ControlRole;
  preferredLanguage?: string;
}

export interface MonumentModel {
  id: string;
  name: string;
  nameTa?: string;
  city: string;
  region: string;
  entryFeeInr?: number;
  lat: number;
  lng: number;
  weather?: {
    tempC: number;
    condition: string;
    humidityPct: number;
    windKmh: number;
  };
}

export interface ZoneModel {
  id: string;
  monumentId?: string;
  name: string;
  nameTa?: string;
  nodeId: string;
  capacity: number;
  occupancy: number;
  fragilityFactor: number;
  sheltered?: boolean;
  exitGate?: { id: string; name: string; widthMeters?: number };
  temperatureC: number;
  humidityPct: number;
  co2Ppm: number;
  noiseDb: number;
  vibrationG: number;
  stressScore: number;
  warningThreshold?: number;
  criticalThreshold?: number;
  recoveryLocked?: boolean;
  bleMinor?: number;
  coords?: { lat: number; lng: number };
  neighbors?: string[];
  updatedAt?: string;
}

export interface HardwareNodeModel {
  nodeId: string;
  zoneId: string;
  zoneName: string;
  bleMinor: number;
  protocol: string;
  firmwareVersion: string;
  status: "online" | "stale" | "offline" | string;
  lastSeenAt?: string | null;
  packetCount?: number;
  lastSeq?: number | null;
  droppedSeqCount?: number;
  ipAddress?: string | null;
  calibrationStatus?: string;
  health?: Record<string, unknown>;
}

export interface SosAlertModel {
  id: string;
  zoneId: string;
  source: string;
  visitorName: string;
  message: string;
  status: string;
  assignedExit?: string;
  assignedOfficerId?: string | null;
  deliveryConfirmed?: boolean;
  coords?: { lat?: number; lng?: number } | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface DamageReportModel {
  id: string;
  zoneId: string;
  category: string;
  severity: string;
  description: string;
  reporterName?: string;
  photoHint?: string | null;
  photoDataUrl?: string | null;
  reportCount: number;
  status: string;
  assignedTo?: string | null;
  assignedOfficerId?: string | null;
  createdAt: string;
}

export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  dir: "ltr" | "rtl";
  region: string;
  bcp47: string;
}

export interface HeritageTranslation {
  id: string;
  recordId: string;
  lang: string;
  title: string;
  subtitle: string;
  originHistory: string;
  timeline: Array<{ year: string; event: string }>;
  architecturalSignificance: string;
  culturalImportance: string;
  interestingFacts: string[];
  audioScript: string;
  preservedTerms: string[];
  status: "approved" | "pending_review" | "draft" | "ai_generated" | string;
  reviewerId?: string | null;
  updatedAt: string;
}

export interface HeritageQrRecord {
  id: string;
  qrCode: string;
  siteId?: string | null;
  category: string;
  city: string;
  region: string;
  era: string;
  lat?: number | null;
  lng?: number | null;
  imageUrls: string[];
  videoUrls: Array<{ title?: string; url: string }>;
  scanCount: number;
  active: boolean;
  translation: HeritageTranslation | null;
  availableLanguages: Array<{ lang: string; status: string; updatedAt: string }>;
  translations: HeritageTranslation[];
}

export interface BookingRow {
  id: string;
  user_id: string;
  monument_id: string;
  visit_date: string;
  time_slot: string;
  visitor_count: number;
  status: string;
  qr_token: string;
  checked_in_at?: string | null;
  created_at: string;
  visitor_name?: string;
  visitor_email?: string;
  visitor_phone?: string;
  monument_name?: string;
}

export interface EvacuationIncident {
  id: string;
  site_id: string;
  trigger_reason: string;
  status: string;
  approvedRoutes: string[];
  blockedExits: string[];
  started_by?: string;
  started_at: string;
  closed_at?: string | null;
}

export interface DispersalRoute {
  fromZoneId: string;
  fromZoneName: string;
  assignedExitId: string;
  assignedExitName: string;
  estimatedMinutes: number;
}
