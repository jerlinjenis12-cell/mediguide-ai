export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  healthScore?: number;
  language?: string;
  emergencyContacts?: EmergencyContact[];
}

export interface MedicalReport {
  id: string;
  userId: string;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  uploadedAt: Date | string;
  reportType?: string;
  analysis?: {
    summary: string;
    riskLevel: RiskLevel;
    abnormalValues: string[];
    suggestions: string[];
    foodsToAvoid: string[];
    doctorAdvice: string;
  };
}

export interface Reminder {
  id: string;
  userId: string;
  type: 'medicine' | 'water' | 'exercise' | 'sleep' | 'appointment';
  title: string;
  time: string;
  days: string[];
  active: boolean;
}

export interface HealthLog {
  id: string;
  userId: string;
  date: string;
  steps: number;
  waterIntake: number;
  sleepHours: number;
  mood: string;
  bpSystolic?: number;
  bpDiastolic?: number;
  heartRate?: number;
}

export interface FamilyMember {
  id: string;
  ownerId: string;
  name: string;
  relationship: string;
  gender: string;
  age: number;
}
