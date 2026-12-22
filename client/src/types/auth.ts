export type UserRole = 'member' | 'librarian' | 'admin';
export type UserStatus = 'active' | 'suspended';

export interface MemberProfile {
  memberNo: string;
  phone: string | null;
  address: string | null;
  joinedOn: string;
  membershipExpiry: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified?: boolean;
  hasPassword?: boolean;
  googleLinked?: boolean;
  createdAt: string;
  memberProfile: MemberProfile | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  data: T;
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; message: string }>;
  } | null;
  pagination: PaginationMeta | null;
}
