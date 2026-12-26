import { Request } from 'express';
import type { BranchScope } from '../../membership/branch-scope.util';

export interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    sub: string;
    email: string;
    role: string;
    tenantId: string;
    personalSettings?: any;
    isNewUser?: boolean;
    allowedPages?: string[];
    allowedLocationIds?: string[];
    allowedServiceIds?: string[];
    branchScope?: BranchScope;
  };
}
