// 门户与三个远程子系统共享的领域类型（源码级共享，各应用独立打包）

export type RoleKey = 'center_admin' | 'school_general' | 'school_academic';

export interface User {
  id: string;
  username: string;
  name: string;
  role: RoleKey;
  roleLabel: string;
  org: string;
  schoolId: string | null;
}

export interface School {
  id: string;
  name: string;
  shortName: string;
  type: string;
  stageMaxBackMm: number;
  address: string;
  contact: string;
  phone: string;
}

export interface Supplier {
  id: string;
  name: string;
  region: string;
  contact: string;
  phone: string;
  rating: number;
  certifications: string[];
}

export type CategoryKey = 'desk-chair' | 'lab-table' | 'podium' | 'locker';
export type SubjectKey =
  | 'general' | 'chinese' | 'math' | 'english' | 'physics' | 'chemistry'
  | 'biology' | 'science' | 'politics' | 'history' | 'geography' | 'tech'
  | 'music' | 'art' | 'pe';
export type GradeKey =
  | 'g1' | 'g2' | 'g3' | 'g4' | 'g5' | 'g6'
  | 'g7' | 'g8' | 'g9' | 'g10' | 'g11' | 'g12';

export interface Footprint {
  /** 占地宽（mm，x 方向） */
  w: number;
  /** 占地深（mm，y 方向） */
  d: number;
  /** 可容纳座位数（0 表示讲台/柜类） */
  seats: number;
}

export interface Offer {
  id: string;
  supplierId: string;
  supplierName: string;
  price: number;
  leadDays: number;
  rating: number;
  note: string;
}

export interface Product {
  id: string;
  category: CategoryKey;
  name: string;
  unit: string;
  spec: string;
  subjects: SubjectKey[];
  grades: GradeKey[];
  footprint: Footprint;
  offers: Offer[];
  // 列表接口附加的比价摘要
  priceMin?: number;
  priceMax?: number;
  priceSpread?: number;
  cheapestOfferId?: string | null;
  offerCount?: number;
}

export type BatchStatus = 'draft' | 'submitted' | 'rejected' | 'approved';

export interface Batch {
  id: string;
  schoolId: string;
  name: string;
  status: BatchStatus;
  budgetTotal: number;
  current: boolean;
  createdAt: string;
  createdBy: string;
  note?: string;
  submitNote?: string;
  submittedAt?: string;
  rejectReason?: string;
  rejectedAt?: string;
  approveNote?: string;
  approvedAt?: string;
}

export interface BatchItem {
  id: string;
  batchId: string;
  productId: string;
  productName: string;
  category: CategoryKey;
  unit: string;
  spec: string;
  footprint: Footprint;
  offerId: string;
  supplierId: string;
  supplierName: string;
  unitPrice: number;
  qty: number;
  subtotal: number;
  addedBy: string;
  addedById: string;
  addedAt: string;
}

export interface BudgetInfo {
  budgetTotal: number;
  used: number;
  remaining: number;
  itemCount?: number;
}

export interface BatchDetail extends Batch, BudgetInfo {
  items: BatchItem[];
}

export interface AuditLog {
  id: string;
  batchId: string;
  time: string;
  userId: string;
  userName: string;
  role: RoleKey | 'anonymous';
  action: string;
  detail: string;
  reason?: string;
  note?: string;
}

export interface RoomDoor {
  id: string;
  /** 门区矩形左上角 x（mm） */
  x: number;
  /** 门区内缘 y（mm），门区 = y..depthMm */
  y: number;
  w: number;
  wall: 'bottom' | 'top' | 'left' | 'right';
}

export interface Room {
  id: string;
  name: string;
  kind: string;
  widthMm: number;
  depthMm: number;
  capacity: number;
  doors: RoomDoor[];
}

export interface PlacedInstance {
  /** 布局内唯一 uid */
  uid: string;
  /** 关联批次明细行（已选教具） */
  batchItemId?: string;
  productId: string;
  /** 左上角坐标 mm */
  x: number;
  y: number;
  rotated?: boolean;
}

export interface RoomLayout {
  roomId: string;
  instances: PlacedInstance[];
}

export interface LayoutDoc {
  batchId: string;
  rooms: RoomLayout[];
  updatedAt: string | null;
}

/** 远程容器通过 mount 协议接收的门户上下文（PortalStore 实例，结构化消费） */
export interface PortalMountProps {
  portal: unknown; // 实际为 PortalStore，避免远程与门户共享同一 React 上下文实例
}

export interface RemoteModule {
  mount: (container: HTMLElement, props: PortalMountProps) => void | Promise<void>;
  unmount?: (container: HTMLElement) => void;
}
