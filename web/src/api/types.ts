// 由 OpenAPI 契约（shared/openapi.yaml）经 openapi-typescript 生成，禁止手改
import type { components } from './schema';

type S = components['schemas'];

export type User = S['User'];
export type TokenBundle = S['TokenBundle'];
export type MetaResponse = S['MetaResponse'];
export type Aid = S['Aid'];
export type AidDetail = S['AidDetail'];
export type AidListResponse = S['AidListResponse'];
export type Quote = S['Quote'];
export type Supplier = S['Supplier'];
export type Subject = S['Subject'];
export type Grade = S['Grade'];
export type ClassSize = S['ClassSize'];
export type OrderStatus = S['OrderStatus'];
export type OrderDetail = S['OrderDetail'];
export type OrderSummary = S['OrderSummary'];
export type OrderListResponse = S['OrderListResponse'];
export type OrderItem = S['OrderItem'];
export type CreateOrderRequest = S['CreateOrderRequest'];
export type UpdateItemRequest = S['UpdateItemRequest'];
export type ApproveRequest = S['ApproveRequest'];
export type RejectRequest = S['RejectRequest'];
export type VersionSummary = S['VersionSummary'];
export type VersionListResponse = S['VersionListResponse'];
export type VersionDetail = S['VersionDetail'];
export type AuditRow = S['AuditRow'];
export type DiffResponse = S['DiffResponse'];
export type StatsOverview = S['StatsOverview'];
export type DemoConfig = S['DemoConfig'];

export interface ApiErrorBody {
  code: string;
  message: string;
  itemIds?: number[];
}

export class ApiError extends Error {
  status: number;
  code: string;
  itemIds?: number[];
  constructor(status: number, body: ApiErrorBody) {
    super(body.message || `HTTP ${status}`);
    this.status = status;
    this.code = body.code || 'UNKNOWN';
    this.itemIds = body.itemIds;
  }
}
