import api from './api';
import { AccountImportResult, AccountStatement, MembershipPayment, PublicAccountStatement } from '../types';

export const accountService = {
  getPublicStatement: async (matricula: string, year: number): Promise<PublicAccountStatement> => {
    const params = new URLSearchParams({ matricula, year: String(year) });
    const response = await api.get<PublicAccountStatement>(`/public/accounts?${params.toString()}`);
    return response.data;
  },

  getStatement: async (year: number, courseId?: number | null): Promise<AccountStatement> => {
    const params = new URLSearchParams({ year: String(year) });
    if (courseId) params.set('courseId', String(courseId));
    const response = await api.get<AccountStatement>(`/accounts?${params.toString()}`);
    return response.data;
  },

  createPayment: async (data: {
    playerId: number;
    courseId?: number | null;
    year: number;
    month: number;
    amount: number;
    paymentDate: string;
  }): Promise<MembershipPayment> => {
    const response = await api.post<MembershipPayment>('/accounts/payments', data);
    return response.data;
  },

  updatePayment: async (
    id: number,
    data: { amount: number; paymentDate: string }
  ): Promise<MembershipPayment> => {
    const response = await api.put<MembershipPayment>(`/accounts/payments/${id}`, data);
    return response.data;
  },

  cancelPayment: async (id: number): Promise<void> => {
    await api.delete(`/accounts/payments/${id}`);
  },

  importFile: async (file: File, courseId?: number | null): Promise<AccountImportResult> => {
    const formData = new FormData();
    formData.append('file', file);
    const params = courseId ? `?courseId=${courseId}` : '';
    const response = await api.post<AccountImportResult>(`/accounts/import${params}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  importFromSheet: async (courseId?: number | null): Promise<AccountImportResult> => {
    const params = courseId ? `?courseId=${courseId}` : '';
    const response = await api.post<AccountImportResult>(`/accounts/import/from-sheet${params}`);
    return response.data;
  },
};
