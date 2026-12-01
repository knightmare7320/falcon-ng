import { apiFetch } from "./api";
import { tableRequestType, kpiTableType, GroupType, RegionGroupRaw, L4MarketGroupRaw, L5MarketGroupRaw, OrgClusterGroupRaw } from "./browse.model";

const API_URL = import.meta.env.VITE_REACT_APP_API_URL;

export async function fetchBrowsePerfData({
  // signal,
  id = undefined,
  type,
  pageNumber = 1,
  pageSize= 10,
  orderBy = 'name',
  orderDir = 'asc',
  filterString=''
}: tableRequestType):Promise<kpiTableType> {

  let url = API_URL;
  if (type === "national") {
    url += '/regions/perf?';
  } else if (type === "region") {
    url += '/l4Markets/perf/' + id + '?';
  } else if (type === "l4Market") {
    url += '/l5Markets/perf/' + id + '?';
  } else if (type === "l5Market") {
    url += '/orgClusters/perf/' + id + '?';
  } else if (type === "orgCluster") {
    url += '/sites/perf/?type=orgClusterId&id=' + id + '&';
  }
  let params = {
    pageNumber: pageNumber.toString(),
    pageSize: pageSize.toString(),
    orderBy,
    orderDir,
    filterString,
  };

  const response = await apiFetch(url + new URLSearchParams(params));

  if (!response.ok) {
    const info = await response.json();
    const error = new Error(info?.message || 'There has been an error.');
    throw error;
  }

  return await response.json();
}

/**
 * Fetch a hierarchy group list (regions, l4Markets, l5Markets, orgClusters)
 * and normalize the API's domain-named keys (regionId/regionName, etc.)
 * into the uniform { id, name, parentId } shape the UI consumes.
 */
export async function fetchGroup(type:string):Promise<GroupType[]> {
  const response = await apiFetch(API_URL + '/' + type);

  if (!response.ok) {
    const info = await response.json();
    const error = new Error(info?.message || 'There has been an error.');
    throw error;
  }

  const rows = await response.json();

  switch (type) {
    case 'regions':
      return (rows as RegionGroupRaw[]).map(
        (r) => ({ id: r.regionId, name: r.regionName })
      );
    case 'l4Markets':
      return (rows as L4MarketGroupRaw[]).map(
        (r) => ({ id: r.l4MarketId, name: r.l4MarketName, parentId: r.regionId })
      );
    case 'l5Markets':
      return (rows as L5MarketGroupRaw[]).map(
        (r) => ({ id: r.l5MarketId, name: r.l5MarketName, parentId: r.l4MarketId })
      );
    case 'orgClusters':
      return (rows as OrgClusterGroupRaw[]).map(
        (r) => ({ id: r.orgClusterId, name: r.orgClusterName, parentId: r.l5MarketId })
      );
    default:
      return rows as GroupType[];
  }
}
