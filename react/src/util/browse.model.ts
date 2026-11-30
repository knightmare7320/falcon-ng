export type tableRequestType = {
  // signal: AbortSignal,
  type: string,
  id?: number,
  pageNumber?: number,
  pageSize?: number,
  orderBy?: string,
  orderDir?: string,
  filterString?: string,
}

export type kpiRowType = {
  id: number,
  name: string,
  description?: string,
  setupAttempts: number;
  accessFailures: number,
  equipmentBlocks: number,
  successfulCalls: number,
  primaryDrops: number,
  primaryErlangs: number,
}

export type kpiTableType = {
  id?: number,
  name?: string,
  parentId?: number,
  parentName?: string,
  totalRowCount: number,
  rows: kpiRowType[],
}

export type GroupType = {
  id: number,
  name: string,
  parentId?: number,
}

// Raw shapes returned by the API (domain-named keys from stored procedures)
export type RegionGroupRaw    = { regionId: number,    regionName: string }
export type L4MarketGroupRaw  = { l4MarketId: number,  l4MarketName: string,  regionId?: number }
export type L5MarketGroupRaw  = { l5MarketId: number,  l5MarketName: string,  l4MarketId?: number }
export type OrgClusterGroupRaw = { orgClusterId: number, orgClusterName: string, l5MarketId?: number }
