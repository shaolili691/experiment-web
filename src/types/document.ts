export type DocumentStatus = 'Draft' | 'Review' | 'Approved' | 'Obsolete';

export interface DocumentVersion {
  version: string;
  createdAt: string;
  createdBy: string;
  changes: string;
  status: DocumentStatus;
  isActive: boolean;
  fileUrl?: string;
  fileSize?: number;
}

export interface Document {
  id: string;
  documentNumber: string;
  title: string;
  description: string;
  category: string;
  status: DocumentStatus;
  currentVersion: string;
  versions: DocumentVersion[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  tags: string[];
  approvalHistory: ApprovalRecord[];
}

export interface ApprovalRecord {
  id: string;
  documentId: string;
  version: string;
  approver: string;
  action: 'Approved' | 'Rejected' | 'Pending';
  comments: string;
  timestamp: string;
  level: number;
}

export interface Permission {
  id: string;
  role: string;
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canManagePermissions: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  documentId?: string;
  documentNumber?: string;
  details: string;
  ipAddress: string;
}

export interface DocumentNumberRule {
  id: string;
  prefix: string;
  category: string;
  sequenceFormat: string;
  separator: string;
  includeYear: boolean;
  includeMonth: boolean;
  example: string;
}
